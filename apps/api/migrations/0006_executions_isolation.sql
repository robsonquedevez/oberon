GRANT SELECT, INSERT, UPDATE ON executions TO oberon_app;
--> statement-breakpoint
-- O trajeto gravado não pode ser alterado pela aplicação.
GRANT SELECT, INSERT ON track_points TO oberon_app;
--> statement-breakpoint
ALTER TABLE executions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON executions
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
--> statement-breakpoint
ALTER TABLE track_points ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON track_points
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
