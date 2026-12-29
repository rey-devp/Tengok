ALTER TABLE "heatmap_cells" DROP CONSTRAINT "heatmap_cells_key_uq";--> statement-breakpoint
ALTER TABLE "heatmap_cells" ADD COLUMN "platform" text DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "heatmap_cells" ADD CONSTRAINT "heatmap_cells_key_uq" UNIQUE("project_id","page_id","mode","layout_class","platform","cell_x","cell_y","bucket_start");