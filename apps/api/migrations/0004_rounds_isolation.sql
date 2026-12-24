GRANT SELECT, INSERT, UPDATE ON rounds TO oberon_app;
--> statement-breakpoint
ALTER TABLE rounds ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON rounds
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
