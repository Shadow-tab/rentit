CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (listing_id WITH =, daterange(start_date, end_date, '[)') WITH &&)
  WHERE (status IN ('ACCEPTED', 'DEPOSIT_RECORDED', 'PICKED_UP', 'RETURNED', 'DISPUTED'));
--> statement-breakpoint
CREATE FUNCTION rentit_create_profile() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
BEGIN
  INSERT INTO public.profiles (user_id) VALUES (NEW.id);
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER auth_user_create_profile AFTER INSERT ON auth_user
  FOR EACH ROW EXECUTE FUNCTION rentit_create_profile();
--> statement-breakpoint
ALTER TABLE listings ADD CONSTRAINT listing_business_matches_owner
  FOREIGN KEY (business_id, owner_id) REFERENCES businesses (id, owner_id);
--> statement-breakpoint
CREATE FUNCTION rentit_booking_integrity() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.listing_id, NEW.renter_id, NEW.owner_id, NEW.start_date, NEW.end_date,
           NEW.daily_rate_minor, NEW.deposit_minor, NEW.currency)
       IS DISTINCT FROM
       ROW(OLD.listing_id, OLD.renter_id, OLD.owner_id, OLD.start_date, OLD.end_date,
           OLD.daily_rate_minor, OLD.deposit_minor, OLD.currency) THEN
      RAISE EXCEPTION 'Booking snapshots are immutable' USING ERRCODE = '23514';
    END IF;
    IF NEW.status = OLD.status OR NEW.status <> 'ACCEPTED' THEN
      RETURN NEW;
    END IF;
  END IF;

  PERFORM 1
  FROM public.listings l JOIN public.categories c ON c.id = l.category_id
  WHERE l.id = NEW.listing_id AND l.owner_id = NEW.owner_id
    AND l.published AND c.booking_enabled
  FOR SHARE OF l, c;
  IF NOT FOUND THEN
    -- Keep missing listings distinguishable via the normal foreign key.
    IF NOT EXISTS (SELECT 1 FROM public.listings WHERE id = NEW.listing_id) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Listing is unavailable for booking' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER bookings_guard BEFORE INSERT OR UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION rentit_booking_integrity();
