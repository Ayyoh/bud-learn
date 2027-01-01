CREATE TABLE "session_member" (
	"message_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "session_member_message_id_user_id_pk" PRIMARY KEY("message_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "is_group_quiz" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "session_start" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "session_minutes" integer;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "direct_message" ADD COLUMN "pinned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "message_copy" ADD COLUMN "set_id" uuid;--> statement-breakpoint
ALTER TABLE "message_copy" ADD COLUMN "score" integer;--> statement-breakpoint
ALTER TABLE "calendar_note" ADD COLUMN "session_id" uuid;--> statement-breakpoint
ALTER TABLE "session_member" ADD CONSTRAINT "session_member_message_id_direct_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."direct_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_member" ADD CONSTRAINT "session_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_copy" ADD CONSTRAINT "message_copy_set_id_study_set_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."study_set"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_note" ADD CONSTRAINT "calendar_note_session_id_direct_message_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."direct_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direct_message_pinned_idx" ON "direct_message" USING btree ("group_id","to_id") WHERE "direct_message"."pinned_at" is not null;--> statement-breakpoint
CREATE INDEX "direct_message_session_idx" ON "direct_message" USING btree ("group_id","session_start") WHERE "direct_message"."session_start" is not null;--> statement-breakpoint
CREATE INDEX "message_copy_set_idx" ON "message_copy" USING btree ("set_id");--> statement-breakpoint
CREATE INDEX "calendar_note_session_idx" ON "calendar_note" USING btree ("session_id");--> statement-breakpoint
CREATE TRIGGER announce_message AFTER INSERT OR DELETE ON "session_member" FOR EACH ROW EXECUTE FUNCTION announce_message();
