ALTER TABLE "events" ADD COLUMN "platform" text DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "app_version" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "screen_name" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "screen_w" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "screen_h" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "locale" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "element_key" text;