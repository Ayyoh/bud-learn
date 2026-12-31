ALTER TABLE "username" ADD COLUMN "show_online" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "username" ADD COLUMN "online_at" timestamp with time zone;