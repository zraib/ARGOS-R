ALTER TABLE "work_orders" ADD COLUMN "unit_id" text;--> statement-breakpoint
ALTER TABLE "work_orders" ADD COLUMN "opened_by" text;--> statement-breakpoint
ALTER TABLE "work_orders" ADD COLUMN "return_reason" text;--> statement-breakpoint
ALTER TABLE "work_orders" ADD COLUMN "late_alerted_at" timestamp with time zone;