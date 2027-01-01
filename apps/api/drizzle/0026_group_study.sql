CREATE TABLE "group_goal" (
	"group_id" uuid NOT NULL,
	"week" date NOT NULL,
	"target" integer,
	CONSTRAINT "group_goal_group_id_week_pk" PRIMARY KEY("group_id","week")
);
--> statement-breakpoint
CREATE TABLE "group_goal_reward" (
	"user_id" text NOT NULL,
	"week" date NOT NULL,
	CONSTRAINT "group_goal_reward_user_id_week_pk" PRIMARY KEY("user_id","week")
);
--> statement-breakpoint
CREATE TABLE "muted_person" (
	"user_id" text NOT NULL,
	"person_id" text NOT NULL,
	CONSTRAINT "muted_person_user_id_person_id_pk" PRIMARY KEY("user_id","person_id")
);
--> statement-breakpoint
ALTER TABLE "study_group_member" ADD COLUMN "muted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "picture" jsonb;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "reply_to_id" uuid;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "bud" text;--> statement-breakpoint
ALTER TABLE "report" ADD COLUMN "has_picture" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "group_goal" ADD CONSTRAINT "group_goal_group_id_study_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."study_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_goal_reward" ADD CONSTRAINT "group_goal_reward_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "muted_person" ADD CONSTRAINT "muted_person_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "muted_person" ADD CONSTRAINT "muted_person_person_id_user_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_message" ADD CONSTRAINT "direct_message_reply_to_id_direct_message_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."direct_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direct_message_reply_idx" ON "direct_message" USING btree ("reply_to_id");--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR DELETE ON "muted_person" FOR EACH ROW EXECUTE FUNCTION announce_change('messages', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_muted AFTER UPDATE OF muted ON "study_group_member" FOR EACH ROW EXECUTE FUNCTION announce_change('messages', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT ON "group_goal_reward" FOR EACH ROW EXECUTE FUNCTION announce_change('goals', 'user_id');
--> statement-breakpoint
CREATE FUNCTION announce_goal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM announce_to_group('goals', NEW.group_id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER announce_goal AFTER INSERT OR UPDATE ON "group_goal" FOR EACH ROW EXECUTE FUNCTION announce_goal();
--> statement-breakpoint
-- XP counts toward the goals of every group a student is in.
CREATE FUNCTION announce_earned() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('changes', 'goals ' || person.user_id) FROM (
    SELECT DISTINCT other.user_id
    FROM study_group_member mine JOIN study_group_member other ON other.group_id = mine.group_id
    WHERE mine.user_id = NEW.user_id
  ) person;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER announce_earned AFTER INSERT OR UPDATE OF xp ON "study_day" FOR EACH ROW EXECUTE FUNCTION announce_earned();
