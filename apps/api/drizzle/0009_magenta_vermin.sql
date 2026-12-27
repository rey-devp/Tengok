ALTER TABLE "events" ADD COLUMN "menu_key" text;--> statement-breakpoint
CREATE INDEX "events_project_menu_created_idx" ON "events" USING btree ("project_id","menu_key","created_at");