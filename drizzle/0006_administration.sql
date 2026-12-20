CREATE TABLE "listing_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"reporter_id" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "listing_report_once" UNIQUE("listing_id","reporter_id"),
	CONSTRAINT "listing_report_reason_valid" CHECK (length(trim("listing_reports"."reason")) BETWEEN 5 AND 1000)
);
--> statement-breakpoint
CREATE TABLE "dispute_statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"statement" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dispute_statement_once" UNIQUE("dispute_id","actor_id"),
	CONSTRAINT "dispute_statement_length" CHECK (length(trim("dispute_statements"."statement")) BETWEEN 5 AND 2000)
);
--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "moderated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "restricted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "subject_user_id" text;--> statement-breakpoint
ALTER TABLE "listing_reports" ADD CONSTRAINT "listing_reports_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_reports" ADD CONSTRAINT "listing_reports_reporter_id_auth_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_statements" ADD CONSTRAINT "dispute_statements_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_statements" ADD CONSTRAINT "dispute_statements_actor_id_auth_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."auth_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_subject_user_id_auth_user_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."auth_user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE FUNCTION rentit_guard_marketplace_access() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
DECLARE
  hidden_at timestamptz;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status <> 'ACCEPTED' OR OLD.status <> 'REQUESTED' THEN RETURN NEW; END IF;
  END IF;
  SELECT moderated_at INTO hidden_at FROM public.listings WHERE id = NEW.listing_id FOR SHARE;
  IF hidden_at IS NOT NULL THEN RAISE EXCEPTION 'Listing is restricted' USING ERRCODE = '23514'; END IF;
  PERFORM 1 FROM public.profiles WHERE user_id IN (NEW.owner_id, NEW.renter_id) ORDER BY user_id FOR SHARE;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id IN (NEW.owner_id, NEW.renter_id) AND restricted_at IS NOT NULL)
  THEN RAISE EXCEPTION 'Marketplace account is restricted' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER bookings_marketplace_access BEFORE INSERT OR UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION rentit_guard_marketplace_access();
