ALTER TABLE "synthetic_monitors" ADD COLUMN "run_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "synthetic_monitors" ADD COLUMN "last_run_at" timestamp with time zone;