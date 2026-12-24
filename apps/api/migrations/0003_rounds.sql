CREATE TYPE "public"."round_status" AS ENUM('active', 'cancelled');--> statement-breakpoint
CREATE TABLE "rounds" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"guard_id" uuid NOT NULL,
	"title" text NOT NULL,
	"checkpoints" jsonb NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"time_zone" text NOT NULL,
	"status" "round_status" NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_guard_fk" FOREIGN KEY ("company_id","guard_id") REFERENCES "public"."users"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rounds_company_id_idx" ON "rounds" USING btree ("company_id","id");--> statement-breakpoint
CREATE INDEX "rounds_guard_ends_on_idx" ON "rounds" USING btree ("company_id","guard_id","ends_on");