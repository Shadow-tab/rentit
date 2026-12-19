CREATE TYPE "public"."listing_state" AS ENUM('PUBLISHED', 'PAUSED', 'ARCHIVED');--> statement-breakpoint
CREATE TABLE "listing_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	CONSTRAINT "listing_blocks_dates" CHECK (isfinite("listing_blocks"."start_date") AND isfinite("listing_blocks"."end_date") AND "listing_blocks"."end_date" > "listing_blocks"."start_date")
);
--> statement-breakpoint
CREATE TABLE "listing_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "state" "listing_state";--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "accessories" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "fulfillment" text DEFAULT 'PICKUP' NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "rental_rules" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "category" text DEFAULT 'Equipment rental' NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "neighborhood_id" uuid;--> statement-breakpoint
ALTER TABLE "listing_blocks" ADD CONSTRAINT "listing_blocks_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_drafts" ADD CONSTRAINT "listing_drafts_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_blocks_listing_idx" ON "listing_blocks" USING btree ("listing_id","start_date");--> statement-breakpoint
CREATE INDEX "listing_draft_owner_idx" ON "listing_drafts" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_neighborhood_id_neighborhoods_id_fk" FOREIGN KEY ("neighborhood_id") REFERENCES "public"."neighborhoods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listing_state_visible" CHECK ("listings"."state" IS NULL OR "listings"."published" = ("listings"."state" = 'PUBLISHED'));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listing_fulfillment_valid" CHECK ("listings"."fulfillment" IN ('PICKUP', 'DELIVERY', 'BOTH'));
--> statement-breakpoint
CREATE FUNCTION rentit_booking_owner_blocks() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status = OLD.status OR NEW.status <> 'ACCEPTED' THEN RETURN NEW; END IF;
  END IF;
  -- The existing bookings_guard takes the listing's shared lock first.
  -- The owner availability writer takes the exclusive lock before checking bookings.
  IF EXISTS (
    SELECT 1 FROM public.listing_blocks b
    WHERE b.listing_id = NEW.listing_id AND b.start_date < NEW.end_date AND b.end_date > NEW.start_date
  ) THEN
    RAISE EXCEPTION 'Dates are blocked by the owner' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER bookings_owner_availability BEFORE INSERT OR UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION rentit_booking_owner_blocks();
