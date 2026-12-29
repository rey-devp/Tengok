CREATE TABLE "heatmap_cells" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"layout_class" text NOT NULL,
	"cell_x" integer NOT NULL,
	"cell_y" integer NOT NULL,
	"bucket_start" timestamp with time zone NOT NULL,
	"event_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "heatmap_cells_key_uq" UNIQUE("project_id","page_id","mode","layout_class","cell_x","cell_y","bucket_start")
);
--> statement-breakpoint
CREATE TABLE "page_daily_summaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"day" timestamp with time zone NOT NULL,
	"sessions" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"scroll_depth_avg" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_daily_summaries_page_day_uq" UNIQUE("page_id","day")
);
--> statement-breakpoint
CREATE TABLE "session_summaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"visitor_id" uuid,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"pages_count" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"scrolls" integer DEFAULT 0 NOT NULL,
	"moves" integer DEFAULT 0 NOT NULL,
	"max_scroll_depth" integer DEFAULT 0 NOT NULL,
	"platform" text DEFAULT 'web' NOT NULL,
	"device" text DEFAULT 'desktop' NOT NULL,
	"browser" text,
	"primary_layout_class" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_summaries_project_session_uq" UNIQUE("project_id","session_id")
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "screenshot_retention_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "heatmap_cells" ADD CONSTRAINT "heatmap_cells_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heatmap_cells" ADD CONSTRAINT "heatmap_cells_page_id_tracked_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."tracked_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_daily_summaries" ADD CONSTRAINT "page_daily_summaries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_daily_summaries" ADD CONSTRAINT "page_daily_summaries_page_id_tracked_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."tracked_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_summaries" ADD CONSTRAINT "session_summaries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "heatmap_cells_page_mode_idx" ON "heatmap_cells" USING btree ("page_id","mode","layout_class","bucket_start");