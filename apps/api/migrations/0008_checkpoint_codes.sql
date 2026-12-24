CREATE TABLE "checkpoint_codes" (
	"company_id" uuid NOT NULL,
	"round_id" uuid NOT NULL,
	"checkpoint_id" uuid NOT NULL,
	"code" text NOT NULL,
	"issued_at" timestamp with time zone NOT NULL,
	CONSTRAINT "checkpoint_codes_pkey" PRIMARY KEY("company_id","checkpoint_id"),
	CONSTRAINT "checkpoint_codes_code_key" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "checkpoint_codes" ADD CONSTRAINT "checkpoint_codes_round_fk" FOREIGN KEY ("company_id","round_id") REFERENCES "public"."rounds"("company_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checkpoint_codes_round_idx" ON "checkpoint_codes" USING btree ("company_id","round_id");--> statement-breakpoint
CREATE INDEX "track_points_recorded_at_idx" ON "track_points" USING brin ("recorded_at");