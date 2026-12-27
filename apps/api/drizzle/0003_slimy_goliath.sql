ALTER TABLE "events" ADD COLUMN "page_x" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "page_y" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "document_w" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "document_h" integer;--> statement-breakpoint
ALTER TABLE "screenshots" ADD COLUMN "device" text DEFAULT 'desktop' NOT NULL;--> statement-breakpoint
CREATE INDEX "screenshots_page_captured_idx" ON "screenshots" USING btree ("page_id","source","captured_at");