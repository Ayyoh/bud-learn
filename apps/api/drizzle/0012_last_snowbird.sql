CREATE TABLE "picture" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "picture_user_kind" UNIQUE("user_id","kind")
);
--> statement-breakpoint
ALTER TABLE "wallet" ADD COLUMN "earned" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "picture" ADD CONSTRAINT "picture_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- What was earned before this was kept: the coins left, plus what the shop took for items and streak freezes.
UPDATE "wallet" SET "earned" = "coins"
	+ coalesce((
		SELECT sum(price) FROM "owned_item" JOIN (VALUES
			('ink', 60), ('ember', 120), ('ocean', 120), ('forest', 120), ('candy', 200), ('gold', 350), ('aurora', 500),
			('notebook', 80), ('hills', 150), ('waves', 150), ('chalkboard', 200), ('sunset', 250), ('night', 300), ('party', 350),
			('bow_tie', 50), ('glasses', 80), ('scarf', 120), ('headphones', 200), ('cap', 250), ('wizard_hat', 350), ('crown', 500)
		) AS prices(item, price) USING (item) WHERE "owned_item"."user_id" = "wallet"."user_id"
	), 0)
	+ 100 * (SELECT count(*) FROM "streak_freeze" WHERE "streak_freeze"."user_id" = "wallet"."user_id");
