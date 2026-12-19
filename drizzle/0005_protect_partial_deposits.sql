CREATE OR REPLACE FUNCTION rentit_check_digital_transition() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
DECLARE
  required_action text;
  case_status public.booking_status;
BEGIN
  IF NEW.status = OLD.status OR NOT EXISTS (
    SELECT 1 FROM public.rental_terms WHERE booking_id = NEW.id
  ) THEN RETURN NEW; END IF;

  IF OLD.status = 'DISPUTED' THEN
    SELECT prior_status INTO case_status FROM public.disputes
      WHERE booking_id = NEW.id AND status = 'RESOLVED' ORDER BY resolved_at DESC LIMIT 1;
    IF EXISTS (SELECT 1 FROM public.disputes WHERE booking_id = NEW.id AND status = 'OPEN') OR
      NOT COALESCE(NEW.status = case_status OR (
        ((case_status = 'RETURNED' AND NEW.status = 'COMPLETED') OR
         (case_status IN ('ACCEPTED', 'DEPOSIT_RECORDED') AND NEW.status = 'CANCELLED')) AND
        EXISTS (SELECT 1 FROM public.rental_actions WHERE booking_id = NEW.id AND kind = 'DEPOSIT_ADMIN_DECISION')
      ), false)
    THEN RAISE EXCEPTION 'Unresolved dispute blocks this transition' USING ERRCODE = '23514'; END IF;
    RETURN NEW;
  END IF;

  CASE
    WHEN OLD.status = 'REQUESTED' AND NEW.status IN ('ACCEPTED', 'REJECTED', 'CANCELLED') THEN RETURN NEW;
    WHEN OLD.status = 'ACCEPTED' AND NEW.status = 'CANCELLED' THEN
      IF NOT EXISTS (SELECT 1 FROM public.rental_actions WHERE booking_id = NEW.id AND kind = 'DEPOSIT_ACK')
      THEN RETURN NEW; END IF;
    WHEN OLD.status = 'ACCEPTED' AND NEW.status = 'DEPOSIT_RECORDED' THEN required_action := 'DEPOSIT_ACK';
    WHEN OLD.status = 'DEPOSIT_RECORDED' AND NEW.status = 'PICKED_UP' THEN required_action := 'PICKUP_ACK';
    WHEN OLD.status = 'PICKED_UP' AND NEW.status = 'RETURNED' THEN required_action := 'RETURN_ACK';
    WHEN OLD.status = 'RETURNED' AND NEW.status = 'COMPLETED' THEN required_action := 'RELEASE_ACK';
    WHEN NEW.status = 'DISPUTED' AND (OLD.status IN ('DEPOSIT_RECORDED', 'PICKED_UP', 'RETURNED') OR
      (OLD.status = 'ACCEPTED' AND EXISTS (SELECT 1 FROM public.rental_actions WHERE booking_id = NEW.id AND kind = 'DEPOSIT_ACK'))) THEN
      IF EXISTS (SELECT 1 FROM public.disputes WHERE booking_id = NEW.id AND status = 'OPEN') THEN RETURN NEW; END IF;
    ELSE NULL;
  END CASE;

  IF NEW.status IN ('DEPOSIT_RECORDED', 'PICKED_UP') AND NOT EXISTS (
    SELECT 1 FROM public.deposit_records WHERE booking_id = NEW.id AND amount_minor = NEW.deposit_minor AND amount_minor > 0
  ) THEN RAISE EXCEPTION 'A positive matched deposit is required' USING ERRCODE = '23514'; END IF;
  IF NEW.status = 'PICKED_UP' AND (
    SELECT count(*) FROM public.demo_verifications WHERE user_id IN (NEW.owner_id, NEW.renter_id)
  ) <> 2 THEN RAISE EXCEPTION 'Both demo verification records are required' USING ERRCODE = '23514'; END IF;

  IF required_action IS NULL OR (
    SELECT count(*) FROM public.rental_actions
    WHERE booking_id = NEW.id AND kind = required_action AND actor_id IN (NEW.owner_id, NEW.renter_id)
  ) <> 2 THEN RAISE EXCEPTION 'Required rental acknowledgements are missing' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
