CREATE TABLE "executions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"guard_id" uuid NOT NULL,
	"date" date NOT NULL,
	"round_title" text NOT NULL,
	"planned_start" timestamp with time zone NOT NULL,
	"planned_end" timestamp with time zone NOT NULL,
	"checkpoints" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"received_at" timestamp with time zone NOT NULL,
	CONSTRAINT "executions_company_id_id_key" UNIQUE("company_id","id"),
	CONSTRAINT "executions_round_date_key" UNIQUE("company_id","round_id","date")
);
--> statement-breakpoint
CREATE TABLE "track_points" (
	"company_id" uuid NOT NULL,
	"execution_id" uuid NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"accuracy_meters" double precision NOT NULL,
	"mocked" boolean NOT NULL,
	CONSTRAINT "track_points_pkey" PRIMARY KEY("execution_id","recorded_at")
);
--> statement-breakpoint
DROP INDEX "rounds_company_id_idx";--> statement-breakpoint
ALTER TABLE "rounds" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_company_id_id_key" UNIQUE("company_id","id");--> statement-breakpoint
ALTER TABLE "executions" ADD CONSTRAINT "executions_round_fk" FOREIGN KEY ("company_id","round_id") REFERENCES "public"."rounds"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "executions" ADD CONSTRAINT "executions_guard_fk" FOREIGN KEY ("company_id","guard_id") REFERENCES "public"."users"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "track_points" ADD CONSTRAINT "track_points_execution_fk" FOREIGN KEY ("company_id","execution_id") REFERENCES "public"."executions"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "executions_company_date_idx" ON "executions" USING btree ("company_id","date");