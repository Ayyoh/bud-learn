CREATE TABLE "direct_message" (
	"id" uuid PRIMARY KEY NOT NULL,
	"position" bigserial NOT NULL,
	"user_id" text NOT NULL,
	"to_id" text NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"set_id" uuid,
	"set_kind" text,
	"set_title" text DEFAULT '' NOT NULL,
	"set_added" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "direct_message" ADD CONSTRAINT "direct_message_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_message" ADD CONSTRAINT "direct_message_to_id_user_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_message" ADD CONSTRAINT "direct_message_set_id_study_set_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."study_set"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direct_message_sent_idx" ON "direct_message" USING btree ("user_id","to_id","position");--> statement-breakpoint
CREATE INDEX "direct_message_received_idx" ON "direct_message" USING btree ("to_id","user_id","position");--> statement-breakpoint
CREATE INDEX "direct_message_unread_idx" ON "direct_message" USING btree ("to_id") WHERE "direct_message"."read_at" is null;--> statement-breakpoint
CREATE INDEX "direct_message_set_idx" ON "direct_message" USING btree ("set_id");--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "direct_message" FOR EACH ROW EXECUTE FUNCTION announce_change('messages', 'user_id', 'to_id');
