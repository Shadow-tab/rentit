ALTER TABLE "listings" ADD COLUMN "condition" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "public_owner_name" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "demonstration" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listing_condition_valid" CHECK ("listings"."condition" IN ('Like new', 'Good', 'Fair'));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listing_public_owner_name_valid" CHECK (length(trim("listings"."public_owner_name")) BETWEEN 1 AND 80);