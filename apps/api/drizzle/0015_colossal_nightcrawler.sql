CREATE TABLE "battle" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject" text NOT NULL,
	"friend" boolean NOT NULL,
	"rated" boolean NOT NULL,
	"question_ids" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"cut_short" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "battle_answer" (
	"battle_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"position" integer NOT NULL,
	"question_id" uuid NOT NULL,
	"shown_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"response" text,
	"correct" boolean DEFAULT false NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "battle_answer_battle_id_user_id_position_pk" PRIMARY KEY("battle_id","user_id","position")
);
--> statement-breakpoint
CREATE TABLE "battle_player" (
	"battle_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"time_zone" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	"gave_up" boolean DEFAULT false NOT NULL,
	"mmr_before" integer NOT NULL,
	"mmr_change" integer DEFAULT 0 NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"outcome" text,
	CONSTRAINT "battle_player_battle_id_user_id_pk" PRIMARY KEY("battle_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "battle_question" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject" text NOT NULL,
	"prompt" text NOT NULL,
	"prompt_key" text NOT NULL,
	"options" jsonb NOT NULL,
	"answer" text NOT NULL,
	"explanation" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "battle_question_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"taken_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "battle_queue" (
	"user_id" text PRIMARY KEY NOT NULL,
	"subject" text NOT NULL,
	"code" text,
	"time_zone" text NOT NULL,
	"joined_at" timestamp with time zone NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "battle_queue_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "battle_rating" (
	"user_id" text PRIMARY KEY NOT NULL,
	"mmr" integer NOT NULL,
	"best" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "showcase" ADD COLUMN "battles" text DEFAULT 'friends' NOT NULL;--> statement-breakpoint
ALTER TABLE "battle_answer" ADD CONSTRAINT "battle_answer_battle_id_battle_id_fk" FOREIGN KEY ("battle_id") REFERENCES "public"."battle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_answer" ADD CONSTRAINT "battle_answer_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_answer" ADD CONSTRAINT "battle_answer_question_id_battle_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."battle_question"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_player" ADD CONSTRAINT "battle_player_battle_id_battle_id_fk" FOREIGN KEY ("battle_id") REFERENCES "public"."battle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_player" ADD CONSTRAINT "battle_player_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_queue" ADD CONSTRAINT "battle_queue_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_rating" ADD CONSTRAINT "battle_rating_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "battle_answer_user_question_idx" ON "battle_answer" USING btree ("user_id","question_id");--> statement-breakpoint
CREATE INDEX "battle_player_user_idx" ON "battle_player" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "battle_question_prompt_idx" ON "battle_question" USING btree ("subject","prompt_key");