CREATE TABLE "calendar_note" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"time" text,
	"text" text NOT NULL,
	"dismissed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_schedule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"color" integer NOT NULL,
	"goal" text,
	"minutes_per_day" integer,
	"made_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "study_task" ADD COLUMN "schedule_id" uuid;--> statement-breakpoint
ALTER TABLE "study_task" ADD COLUMN "time" text;--> statement-breakpoint
ALTER TABLE "study_task" ADD COLUMN "by_ai" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "study_task" ALTER COLUMN "by_ai" DROP DEFAULT;--> statement-breakpoint
-- Each student's one plan becomes their first schedule.
INSERT INTO "study_schedule" ("user_id", "title", "start_date", "end_date", "color", "goal", "minutes_per_day", "made_at")
SELECT t."user_id", coalesce(nullif(left(p."goal", 60), ''), 'Study schedule'), min(t."date"), max(t."date"), 0,
  coalesce(p."goal", ''), coalesce(p."minutes_per_day", 30), coalesce(p."made_at", now())
FROM "study_task" t LEFT JOIN "study_plan" p ON p."user_id" = t."user_id"
GROUP BY t."user_id", p."goal", p."minutes_per_day", p."made_at";--> statement-breakpoint
UPDATE "study_task" t SET "schedule_id" = s."id" FROM "study_schedule" s WHERE s."user_id" = t."user_id";--> statement-breakpoint
ALTER TABLE "study_task" ALTER COLUMN "schedule_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "calendar_note" ADD CONSTRAINT "calendar_note_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_schedule" ADD CONSTRAINT "study_schedule_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_note_user_date_idx" ON "calendar_note" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "study_schedule_user_start_idx" ON "study_schedule" USING btree ("user_id","start_date");--> statement-breakpoint
ALTER TABLE "study_task" ADD CONSTRAINT "study_task_schedule_id_study_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."study_schedule"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_task_schedule_idx" ON "study_task" USING btree ("schedule_id");