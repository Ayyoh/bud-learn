CREATE TABLE "flashcard" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"set_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"front" text NOT NULL,
	"back" text NOT NULL,
	"difficulty" text NOT NULL,
	"origin" jsonb,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"interval_days" integer DEFAULT 0 NOT NULL,
	"ease" real DEFAULT 2.5 NOT NULL,
	"streak" integer DEFAULT 0 NOT NULL,
	"review_count" integer DEFAULT 0 NOT NULL,
	"missed_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flashcard_review" (
	"id" uuid PRIMARY KEY NOT NULL,
	"card_id" uuid NOT NULL,
	"rating" text NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_answer" (
	"attempt_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"response" text NOT NULL,
	"verdict" text NOT NULL,
	"feedback" text DEFAULT '' NOT NULL,
	CONSTRAINT "quiz_answer_attempt_id_question_id_pk" PRIMARY KEY("attempt_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "quiz_attempt" (
	"id" uuid PRIMARY KEY NOT NULL,
	"set_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"score" integer NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_question" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"set_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"type" text NOT NULL,
	"concept" text NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb NOT NULL,
	"answer" text NOT NULL,
	"accepted" jsonb NOT NULL,
	"explanation" text NOT NULL,
	"origin" jsonb
);
--> statement-breakpoint
CREATE TABLE "study_set" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"source" jsonb NOT NULL,
	"focus" text NOT NULL,
	"count" integer NOT NULL,
	"difficulty" text,
	"question_types" jsonb,
	"topic_id" uuid,
	"document_id" uuid,
	"status" text DEFAULT 'processing' NOT NULL,
	"error" text,
	"coverage" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flashcard" ADD CONSTRAINT "flashcard_set_id_study_set_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."study_set"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcard_review" ADD CONSTRAINT "flashcard_review_card_id_flashcard_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."flashcard"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_answer" ADD CONSTRAINT "quiz_answer_attempt_id_quiz_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."quiz_attempt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_answer" ADD CONSTRAINT "quiz_answer_question_id_quiz_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."quiz_question"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempt" ADD CONSTRAINT "quiz_attempt_set_id_study_set_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."study_set"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempt" ADD CONSTRAINT "quiz_attempt_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_question" ADD CONSTRAINT "quiz_question_set_id_study_set_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."study_set"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_set" ADD CONSTRAINT "study_set_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_set" ADD CONSTRAINT "study_set_topic_id_topic_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topic"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_set" ADD CONSTRAINT "study_set_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "flashcard_set_position_idx" ON "flashcard" USING btree ("set_id","position");--> statement-breakpoint
CREATE INDEX "flashcard_due_idx" ON "flashcard" USING btree ("set_id","due_at");--> statement-breakpoint
CREATE INDEX "flashcard_review_card_idx" ON "flashcard_review" USING btree ("card_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "quiz_answer_question_idx" ON "quiz_answer" USING btree ("question_id");--> statement-breakpoint
CREATE INDEX "quiz_attempt_set_idx" ON "quiz_attempt" USING btree ("set_id","completed_at");--> statement-breakpoint
CREATE INDEX "quiz_attempt_user_idx" ON "quiz_attempt" USING btree ("user_id","completed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_question_set_position_idx" ON "quiz_question" USING btree ("set_id","position");--> statement-breakpoint
CREATE INDEX "study_set_user_kind_created_idx" ON "study_set" USING btree ("user_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "study_set_queue_idx" ON "study_set" USING btree ("available_at") WHERE "study_set"."status" = 'processing';--> statement-breakpoint
CREATE INDEX "study_set_topic_idx" ON "study_set" USING btree ("topic_id");--> statement-breakpoint
CREATE INDEX "study_set_document_idx" ON "study_set" USING btree ("document_id");