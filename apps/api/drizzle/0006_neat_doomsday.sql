CREATE TABLE "study_plan" (
	"user_id" text PRIMARY KEY NOT NULL,
	"goal" text NOT NULL,
	"minutes_per_day" integer NOT NULL,
	"weekdays" jsonb NOT NULL,
	"made_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_task" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"position" integer NOT NULL,
	"activity" text NOT NULL,
	"focus" text NOT NULL,
	"reason" text NOT NULL,
	"minutes" integer NOT NULL,
	"topic_id" uuid,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "study_plan" ADD CONSTRAINT "study_plan_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_task" ADD CONSTRAINT "study_task_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_task" ADD CONSTRAINT "study_task_topic_id_topic_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topic"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_task_user_date_idx" ON "study_task" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "study_task_topic_idx" ON "study_task" USING btree ("topic_id");