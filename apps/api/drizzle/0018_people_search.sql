CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
ALTER TABLE "username" ADD COLUMN "listed" boolean DEFAULT true NOT NULL;