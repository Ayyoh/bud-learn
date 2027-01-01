CREATE TABLE "declined_request" (
	"user_id" text NOT NULL,
	"declined_by" text NOT NULL,
	"declined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "declined_request_user_id_declined_by_pk" PRIMARY KEY("user_id","declined_by")
);
--> statement-breakpoint
ALTER TABLE "username" ADD COLUMN "takes_requests" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "declined_request" ADD CONSTRAINT "declined_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "declined_request" ADD CONSTRAINT "declined_request_declined_by_user_id_fk" FOREIGN KEY ("declined_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;