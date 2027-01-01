CREATE TYPE "member_role" AS ENUM ('member','reviewer','admin');
--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "role" "member_role" DEFAULT 'member' NOT NULL;
--> statement-breakpoint
ALTER TYPE "application_status" ADD VALUE IF NOT EXISTS 'revoked';
--> statement-breakpoint
ALTER TYPE "audit_action" ADD VALUE IF NOT EXISTS 'role_changed';
--> statement-breakpoint
CREATE OR REPLACE FUNCTION application_check_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  IF OLD.status = 'pending' AND NEW.status IN('approved','rejected') THEN RETURN NEW; END IF;
  IF OLD.status IN ('approved','rejected','revoked') AND NEW.status = 'pending' THEN RETURN NEW; END IF;
  IF OLD.status = 'approved' AND NEW.status ='revoked' THEN RETURN NEW;
  RAISE EXCEPTION 'invalid application transition % -> %', OLD.status, NEW.status USING ERRCODE = '23514';
END $$;