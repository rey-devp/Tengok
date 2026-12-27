ALTER TABLE "events" ADD COLUMN "visitor_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "visitor_type" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "referrer_host" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "utm_source" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "utm_medium" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "utm_campaign" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "browser" text;--> statement-breakpoint
CREATE INDEX "events_page_visitor_created_idx" ON "events" USING btree ("page_id","visitor_type","created_at");--> statement-breakpoint
CREATE INDEX "events_page_utm_created_idx" ON "events" USING btree ("page_id","utm_source","created_at");--> statement-breakpoint
CREATE INDEX "events_visitor_idx" ON "events" USING btree ("visitor_id");