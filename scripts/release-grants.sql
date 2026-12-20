-- Run as the migration owner, after bootstrap and before allowing signups.
BEGIN;

DO $$
BEGIN
  IF current_database() <> 'rentit_release' OR
     EXISTS (SELECT FROM public.auth_user) OR
     EXISTS (SELECT FROM public.auth_account) OR
     EXISTS (SELECT FROM public.auth_session) OR
     EXISTS (SELECT FROM public.auth_verification) OR
     EXISTS (SELECT FROM public.administrators) OR
     EXISTS (SELECT FROM public.listings) THEN
    RAISE EXCEPTION 'Expected a clean Rent!t release database';
  END IF;

  IF NOT EXISTS (
    SELECT FROM pg_roles WHERE rolname = 'rentit_runtime' AND rolcanlogin
      AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
  ) OR EXISTS (
    SELECT FROM pg_auth_members
    WHERE member = (SELECT oid FROM pg_roles WHERE rolname = 'rentit_runtime')
  ) OR EXISTS (
    SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_roles r ON r.oid = c.relowner
    WHERE n.nspname IN ('public', 'drizzle') AND r.rolname = 'rentit_runtime'
  ) OR EXISTS (
    SELECT FROM pg_database d JOIN pg_roles r ON r.oid = d.datdba
    WHERE d.datname = current_database() AND r.rolname = 'rentit_runtime'
  ) THEN
    RAISE EXCEPTION 'Expected a separate, unprivileged rentit_runtime login';
  END IF;
END $$;

REVOKE CREATE, TEMPORARY ON DATABASE rentit_release FROM PUBLIC, rentit_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, rentit_runtime;
REVOKE ALL ON SCHEMA drizzle FROM PUBLIC, rentit_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA public, drizzle FROM PUBLIC, rentit_runtime;
GRANT CONNECT ON DATABASE rentit_release TO rentit_runtime;
GRANT USAGE ON SCHEMA public TO rentit_runtime;

SET LOCAL search_path = public, pg_catalog;

GRANT SELECT ON administrators, categories, cities, neighborhoods TO rentit_runtime;
GRANT SELECT, INSERT ON audit_logs, booking_events, deposit_records, demo_verifications,
  dispute_statements, handovers, rental_actions, rental_evidence, rental_terms TO rentit_runtime;
GRANT SELECT, INSERT, DELETE ON favorites, listing_blocks, listing_images TO rentit_runtime;
GRANT SELECT, INSERT, DELETE ON listing_drafts TO rentit_runtime;
GRANT SELECT, INSERT ON auth_user, auth_account, auth_rate_limit, businesses, bookings,
  disputes, listing_reports, listings, profiles TO rentit_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_session, auth_verification TO rentit_runtime;
GRANT DELETE ON auth_account TO rentit_runtime;
GRANT UPDATE (name, email, email_verified, image, updated_at) ON auth_user TO rentit_runtime;
GRANT UPDATE (provider_id, access_token, refresh_token, id_token, access_token_expires_at,
  refresh_token_expires_at, scope, password, updated_at) ON auth_account TO rentit_runtime;
GRANT UPDATE (count, last_request) ON auth_rate_limit TO rentit_runtime;
GRANT UPDATE (name, description, category, neighborhood_id, updated_at) ON businesses TO rentit_runtime;
GRANT UPDATE (status, updated_at) ON bookings TO rentit_runtime;
GRANT UPDATE (status, resolved_at, resolution_reason) ON disputes TO rentit_runtime;
GRANT UPDATE (reviewed_at) ON listing_reports TO rentit_runtime;
GRANT UPDATE (data, updated_at) ON listing_drafts TO rentit_runtime;
GRANT UPDATE (restricted_at, updated_at) ON profiles TO rentit_runtime;
GRANT UPDATE (title, description, condition, public_owner_name, category_id, neighborhood_id,
  business_id, daily_rate_minor, deposit_minor, accessories, fulfillment, rental_rules,
  state, published, moderated_at, updated_at) ON listings TO rentit_runtime;

-- PostgreSQL requires UPDATE on at least one column of each table read FOR SHARE.
-- This grants only the unused timestamp column, never membership or taxonomy changes.
GRANT UPDATE (created_at) ON administrators, categories, neighborhoods TO rentit_runtime;

COMMIT;
