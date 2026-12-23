CREATE TABLE "lighthouse_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"device" text DEFAULT 'desktop' NOT NULL,
	"source" text DEFAULT 'analyze' NOT NULL,
	"run_id" uuid,
	"status" text DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "lighthouse_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid,
	"monitor_id" uuid,
	"run_id" uuid,
	"url" text NOT NULL,
	"device" text NOT NULL,
	"scores" jsonb NOT NULL,
	"metrics" jsonb NOT NULL,
	"page_weight" jsonb NOT NULL,
	"audits" jsonb NOT NULL,
	"raw_path" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lighthouse_jobs" ADD CONSTRAINT "lighthouse_jobs_run_id_synthetic_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."synthetic_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lighthouse_reports" ADD CONSTRAINT "lighthouse_reports_job_id_lighthouse_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."lighthouse_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lighthouse_reports" ADD CONSTRAINT "lighthouse_reports_monitor_id_synthetic_monitors_id_fk" FOREIGN KEY ("monitor_id") REFERENCES "public"."synthetic_monitors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lighthouse_reports" ADD CONSTRAINT "lighthouse_reports_run_id_synthetic_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."synthetic_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reports_url_idx" ON "lighthouse_reports" USING btree ("url");--> statement-breakpoint
CREATE INDEX "reports_created_idx" ON "lighthouse_reports" USING btree ("created_at");