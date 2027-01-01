CREATE TABLE "streak_freeze" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"bought_on" date NOT NULL,
	"used_on" date
);
--> statement-breakpoint
CREATE TABLE "owned_item" (
	"user_id" text NOT NULL,
	"item" text NOT NULL,
	"bought_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owned_item_user_id_item_pk" PRIMARY KEY("user_id","item")
);
--> statement-breakpoint
CREATE TABLE "student_look" (
	"user_id" text PRIMARY KEY NOT NULL,
	"border" text,
	"banner" text,
	"outfit" text
);
--> statement-breakpoint
CREATE TABLE "showcase" (
	"user_id" text PRIMARY KEY NOT NULL,
	"level" text DEFAULT 'everyone' NOT NULL,
	"streak" text DEFAULT 'friends' NOT NULL,
	"achievements" text DEFAULT 'friends' NOT NULL,
	"subjects" text DEFAULT 'friends' NOT NULL,
	"results" text DEFAULT 'friends' NOT NULL,
	"coins" text DEFAULT 'me' NOT NULL,
	"pins" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "streak_freeze" ADD CONSTRAINT "streak_freeze_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owned_item" ADD CONSTRAINT "owned_item_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_look" ADD CONSTRAINT "student_look_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showcase" ADD CONSTRAINT "showcase_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "streak_freeze_user_idx" ON "streak_freeze" USING btree ("user_id");