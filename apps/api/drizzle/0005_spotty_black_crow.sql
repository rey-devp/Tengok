CREATE TABLE "screenshot_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"device" text DEFAULT 'desktop' NOT NULL,
	"viewport_w" integer,
	"viewport_h" integer,
	"reason" text DEFAULT 'manual' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"screenshot_id" uuid,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "tracked_pages" ADD COLUMN "origin" text;--> statement-breakpoint
ALTER TABLE "screenshot_jobs" ADD CONSTRAINT "screenshot_jobs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screenshot_jobs" ADD CONSTRAINT "screenshot_jobs_page_id_tracked_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."tracked_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screenshot_jobs" ADD CONSTRAINT "screenshot_jobs_screenshot_id_screenshots_id_fk" FOREIGN KEY ("screenshot_id") REFERENCES "public"."screenshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "screenshot_jobs_status_created_idx" ON "screenshot_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "screenshot_jobs_page_device_created_idx" ON "screenshot_jobs" USING btree ("page_id","device","created_at");