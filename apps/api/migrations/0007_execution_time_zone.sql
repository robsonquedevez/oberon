ALTER TABLE "executions" ADD COLUMN "time_zone" text;--> statement-breakpoint
UPDATE "executions" SET "time_zone" = "rounds"."time_zone" FROM "rounds" WHERE "rounds"."id" = "executions"."round_id";--> statement-breakpoint
ALTER TABLE "executions" ALTER COLUMN "time_zone" SET NOT NULL;
