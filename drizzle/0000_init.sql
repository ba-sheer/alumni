CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TYPE "member_status" AS ENUM ('visitor', 'alumni');
CREATE TYPE "application_status" AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE "audit_action" AS ENUM ('approved', 'rejected', 'reopened', 'removed');
CREATE TABLE "members" (
  "id" text PRIMARY KEY NOT NULL, "name" text DEFAULT '' NOT NULL, "email" text, "slack_id" text,
  "status" "member_status" DEFAULT 'visitor' NOT NULL, "bio" text, "github" text, "socials" text, "avatar" text,
  "grad_year" integer, "location" text, "currently" text, "skills" text[] DEFAULT '{}'::text[] NOT NULL,
  "listed" boolean DEFAULT true NOT NULL, "show_slack" boolean DEFAULT true NOT NULL, "show_email" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "members_grad_year_range" CHECK ("grad_year" is null or "grad_year" between 1990 and 2100)
);
CREATE TABLE "applications" (
  "id" serial PRIMARY KEY NOT NULL, "member_id" text NOT NULL UNIQUE REFERENCES "members"("id") ON DELETE CASCADE,
  "answers" jsonb DEFAULT '[]'::jsonb NOT NULL, "status" "application_status" DEFAULT 'pending' NOT NULL, "score" integer, "note" text,
  "reviewed_by" text REFERENCES "members"("id") ON DELETE SET NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "applications_score_range" CHECK ("score" is null or "score" between 0 and 5)
);
CREATE TABLE "contributions" (
  "id" serial PRIMARY KEY NOT NULL, "application_id" integer NOT NULL REFERENCES "applications"("id") ON DELETE CASCADE, "repo_url" text NOT NULL,
  CONSTRAINT "contributions_app_repo" UNIQUE ("application_id", "repo_url"), CONSTRAINT "contributions_http" CHECK ("repo_url" ~ '^https?://')
);
CREATE TABLE "audit" (
  "id" serial PRIMARY KEY NOT NULL, "application_id" integer REFERENCES "applications"("id") ON DELETE CASCADE,
  "member_id" text REFERENCES "members"("id") ON DELETE SET NULL, "actor" text REFERENCES "members"("id") ON DELETE SET NULL,
  "action" "audit_action" NOT NULL, "score" integer, "note" text, "at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE "rate_limits" ("key" text PRIMARY KEY NOT NULL, "count" integer NOT NULL, "reset_at" timestamp with time zone NOT NULL);
CREATE TABLE "webhook_events" ("event_id" text PRIMARY KEY NOT NULL, "source" text NOT NULL, "received_at" timestamp with time zone DEFAULT now() NOT NULL);
CREATE INDEX "members_alumni_order" ON "members" ("name", "id") WHERE "status" = 'alumni';
CREATE INDEX "members_alumni_search" ON "members" USING gin ("name" gin_trgm_ops) WHERE "status" = 'alumni';
CREATE INDEX "members_skills" ON "members" USING gin ("skills");
CREATE INDEX "audit_app" ON "audit" ("application_id", "at");
CREATE INDEX "rate_limits_reset" ON "rate_limits" ("reset_at");
CREATE INDEX "webhook_events_received" ON "webhook_events" ("received_at");
CREATE FUNCTION applications_check_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  IF OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN RETURN NEW; END IF;
  IF OLD.status IN ('approved', 'rejected') AND NEW.status = 'pending' THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'invalid application transition % -> %', OLD.status, NEW.status USING ERRCODE = '23514';
END $$;
CREATE TRIGGER applications_transition BEFORE UPDATE OF status ON applications FOR EACH ROW EXECUTE FUNCTION applications_check_transition();
CREATE TABLE "session" ("sid" varchar PRIMARY KEY NOT NULL, "sess" json NOT NULL, "expire" timestamp(6) NOT NULL);
CREATE INDEX "session_expire" ON "session" ("expire");
CREATE INDEX "session_uid" ON "session" ((sess->>'uid'));
