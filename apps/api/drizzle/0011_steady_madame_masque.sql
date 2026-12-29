ALTER TABLE "screenshots" ADD COLUMN "document_w" integer;--> statement-breakpoint
ALTER TABLE "screenshots" ADD COLUMN "document_h" integer;--> statement-breakpoint
ALTER TABLE "screenshots" ADD COLUMN "capture_complete" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "screenshots" ADD COLUMN "capture_warnings" jsonb DEFAULT '[]'::jsonb NOT NULL;