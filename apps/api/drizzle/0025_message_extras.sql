CREATE TABLE "study_group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_group_member" (
	"group_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"position" bigserial NOT NULL,
	"from_position" bigint DEFAULT 0 NOT NULL,
	"read_position" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "study_group_member_group_id_user_id_pk" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "message_copy" (
	"message_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "message_copy_message_id_user_id_pk" PRIMARY KEY("message_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "message_reaction" (
	"message_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"face" text NOT NULL,
	CONSTRAINT "message_reaction_message_id_user_id_pk" PRIMARY KEY("message_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "moderator" (
	"user_id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"about_id" text NOT NULL,
	"reason" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"message" text,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "direct_message" ALTER COLUMN "to_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "set_score" integer;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "extra" jsonb;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "username" ADD COLUMN "show_seen" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "study_group_member" ADD CONSTRAINT "study_group_member_group_id_study_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."study_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_group_member" ADD CONSTRAINT "study_group_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_copy" ADD CONSTRAINT "message_copy_message_id_direct_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."direct_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_copy" ADD CONSTRAINT "message_copy_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_reaction" ADD CONSTRAINT "message_reaction_message_id_direct_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."direct_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_reaction" ADD CONSTRAINT "message_reaction_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderator" ADD CONSTRAINT "moderator_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_about_id_user_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_group_member_user_idx" ON "study_group_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "report_user_created_idx" ON "report" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "report_about_idx" ON "report" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "report_created_idx" ON "report" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "direct_message" ADD CONSTRAINT "direct_message_group_id_study_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."study_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direct_message_group_idx" ON "direct_message" USING btree ("group_id","position");--> statement-breakpoint
ALTER TABLE "direct_message" ADD CONSTRAINT "direct_message_one_place" CHECK (("direct_message"."to_id" is null) <> ("direct_message"."group_id" is null));--> statement-breakpoint
CREATE FUNCTION announce_to_group(topic text, which uuid) RETURNS void LANGUAGE sql AS $$
  SELECT pg_notify('changes', topic || ' ' || user_id) FROM study_group_member WHERE group_id = which;
$$;
--> statement-breakpoint
-- What happens to a message in a group, or to what belongs to any message, is news for everyone who sees it.
CREATE FUNCTION announce_message() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  about uuid;
  told direct_message%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME = 'direct_message' THEN
    IF TG_OP = 'DELETE' THEN told := OLD; ELSE told := NEW; END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN about := OLD.message_id; ELSE about := NEW.message_id; END IF;
    SELECT * INTO told FROM direct_message WHERE id = about;
    IF NOT FOUND THEN RETURN NULL; END IF;
  END IF;
  IF told.group_id IS NOT NULL THEN
    PERFORM announce_to_group('messages', told.group_id);
  ELSE
    PERFORM pg_notify('changes', 'messages ' || told.user_id);
    PERFORM pg_notify('changes', 'messages ' || told.to_id);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION announce_group() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'study_group' THEN
    PERFORM announce_to_group('groups', NEW.id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM announce_to_group('groups', OLD.group_id);
  ELSE
    PERFORM announce_to_group('groups', NEW.group_id);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- Only the reader's other pages and whoever wrote last show it, so a busy group doesn't keep everyone loading.
CREATE FUNCTION announce_group_read() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('changes', 'messages ' || NEW.user_id);
  PERFORM pg_notify('changes', 'messages ' || user_id) FROM direct_message WHERE group_id = NEW.group_id ORDER BY position DESC LIMIT 1;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION announce_to_moderators() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('changes', 'reports ' || user_id) FROM moderator;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER announce_message AFTER INSERT OR UPDATE OR DELETE ON "direct_message" FOR EACH ROW EXECUTE FUNCTION announce_message();
--> statement-breakpoint
CREATE TRIGGER announce_message AFTER INSERT OR UPDATE OR DELETE ON "message_reaction" FOR EACH ROW EXECUTE FUNCTION announce_message();
--> statement-breakpoint
CREATE TRIGGER announce_message AFTER INSERT OR UPDATE OR DELETE ON "message_copy" FOR EACH ROW EXECUTE FUNCTION announce_message();
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR DELETE ON "study_group_member" FOR EACH ROW EXECUTE FUNCTION announce_change('groups', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_group AFTER INSERT OR DELETE ON "study_group_member" FOR EACH ROW EXECUTE FUNCTION announce_group();
--> statement-breakpoint
CREATE TRIGGER announce_group_read AFTER UPDATE OF read_position ON "study_group_member" FOR EACH ROW EXECUTE FUNCTION announce_group_read();
--> statement-breakpoint
CREATE TRIGGER announce_group AFTER UPDATE ON "study_group" FOR EACH ROW EXECUTE FUNCTION announce_group();
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR DELETE ON "moderator" FOR EACH ROW EXECUTE FUNCTION announce_change('reports', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_to_moderators AFTER INSERT OR UPDATE OR DELETE ON "report" FOR EACH ROW EXECUTE FUNCTION announce_to_moderators();
--> statement-breakpoint
CREATE TRIGGER announce_seen AFTER UPDATE OF show_seen ON "username" FOR EACH ROW EXECUTE FUNCTION announce_change('friends', 'user_id');
