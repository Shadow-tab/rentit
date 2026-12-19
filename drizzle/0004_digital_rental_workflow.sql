CREATE TABLE "demo_verifications" (
	"user_id" text PRIMARY KEY NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rental_actions" (
	"booking_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"kind" text NOT NULL,
	"checklist" text,
	"damage" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rental_action_unique" UNIQUE("booking_id","actor_id","kind"),
	CONSTRAINT "rental_action_kind_valid" CHECK ("rental_actions"."kind" IN ('DEPOSIT_COMMITTED','DEPOSIT_ACK','DEPOSIT_RECEIVED','PICKUP_ACK','RETURN_ACK','RELEASE_ACK','DEPOSIT_RELEASED','DEPOSIT_ADMIN_DECISION'))
);
--> statement-breakpoint
CREATE TABLE "rental_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"purpose" text NOT NULL,
	"encoded" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rental_evidence_actor_stage" UNIQUE("booking_id","actor_id","purpose"),
	CONSTRAINT "rental_evidence_valid" CHECK ("rental_evidence"."purpose" IN ('PICKUP','RETURN','DISPUTE') AND length("rental_evidence"."encoded") <= 800000)
);
--> statement-breakpoint
CREATE TABLE "rental_terms" (
	"booking_id" uuid PRIMARY KEY NOT NULL,
	"method" "deposit_method" NOT NULL,
	"fee_bps" integer NOT NULL,
	CONSTRAINT "rental_terms_fee_valid" CHECK ("rental_terms"."fee_bps" BETWEEN 0 AND 10000 AND ("rental_terms"."method" <> 'DIRECT_ARRANGEMENT' OR "rental_terms"."fee_bps" = 0))
);
--> statement-breakpoint
ALTER TABLE "disputes" DROP CONSTRAINT "disputes_booking_id_unique";--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "prior_status" "booking_status";--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "resolution_reason" text;--> statement-breakpoint
ALTER TABLE "demo_verifications" ADD CONSTRAINT "demo_verifications_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_actions" ADD CONSTRAINT "rental_actions_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_actions" ADD CONSTRAINT "rental_actions_actor_id_auth_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_evidence" ADD CONSTRAINT "rental_evidence_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_evidence" ADD CONSTRAINT "rental_evidence_actor_id_auth_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_terms" ADD CONSTRAINT "rental_terms_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "disputes_one_open" ON "disputes" USING btree ("booking_id") WHERE "disputes"."status" = 'OPEN';
--> statement-breakpoint
CREATE FUNCTION rentit_prevent_history_update() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Rental history is immutable' USING ERRCODE = '23514';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER booking_events_immutable BEFORE UPDATE ON booking_events
  FOR EACH ROW EXECUTE FUNCTION rentit_prevent_history_update();
--> statement-breakpoint
CREATE TRIGGER rental_actions_immutable BEFORE UPDATE ON rental_actions
  FOR EACH ROW EXECUTE FUNCTION rentit_prevent_history_update();
--> statement-breakpoint
CREATE TRIGGER rental_terms_immutable BEFORE UPDATE ON rental_terms
  FOR EACH ROW EXECUTE FUNCTION rentit_prevent_history_update();

--> statement-breakpoint
CREATE FUNCTION rentit_check_digital_transition() RETURNS trigger LANGUAGE plpgsql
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
         (case_status = 'DEPOSIT_RECORDED' AND NEW.status = 'CANCELLED')) AND
        EXISTS (SELECT 1 FROM public.rental_actions WHERE booking_id = NEW.id AND kind = 'DEPOSIT_ADMIN_DECISION')
      ), false)
    THEN RAISE EXCEPTION 'Unresolved dispute blocks this transition' USING ERRCODE = '23514'; END IF;
    RETURN NEW;
  END IF;

  CASE
    WHEN OLD.status = 'REQUESTED' AND NEW.status IN ('ACCEPTED', 'REJECTED', 'CANCELLED') THEN RETURN NEW;
    WHEN OLD.status = 'ACCEPTED' AND NEW.status = 'CANCELLED' THEN RETURN NEW;
    WHEN OLD.status = 'ACCEPTED' AND NEW.status = 'DEPOSIT_RECORDED' THEN required_action := 'DEPOSIT_ACK';
    WHEN OLD.status = 'DEPOSIT_RECORDED' AND NEW.status = 'PICKED_UP' THEN required_action := 'PICKUP_ACK';
    WHEN OLD.status = 'PICKED_UP' AND NEW.status = 'RETURNED' THEN required_action := 'RETURN_ACK';
    WHEN OLD.status = 'RETURNED' AND NEW.status = 'COMPLETED' THEN required_action := 'RELEASE_ACK';
    WHEN OLD.status IN ('DEPOSIT_RECORDED', 'PICKED_UP', 'RETURNED') AND NEW.status = 'DISPUTED' THEN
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
--> statement-breakpoint
CREATE TRIGGER bookings_workflow_rules BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION rentit_check_digital_transition();
