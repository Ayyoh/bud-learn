ALTER TABLE "student_look" ADD COLUMN "outfits" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "student_look" SET "outfits" = jsonb_build_array("outfit") WHERE "outfit" IS NOT NULL;
