-- A API conecta com um usuário membro de oberon_app, que não é dono das tabelas.
-- Por isso as políticas abaixo sempre valem para ela.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'oberon_app') THEN
    CREATE ROLE oberon_app NOLOGIN;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO oberon_app;
--> statement-breakpoint
-- Sem DELETE: a aplicação nunca apaga registros. A auditoria também não pode ser alterada.
GRANT SELECT, INSERT, UPDATE ON companies, users, user_tokens, sessions TO oberon_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON audit_entries TO oberon_app;
--> statement-breakpoint
CREATE FUNCTION current_company_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.company_id', true), '')::uuid $$;
--> statement-breakpoint
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON companies
  USING (id = (SELECT current_company_id())) WITH CHECK (id = (SELECT current_company_id()));
--> statement-breakpoint
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON users
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
--> statement-breakpoint
ALTER TABLE user_tokens ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON user_tokens
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
--> statement-breakpoint
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON sessions
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
--> statement-breakpoint
ALTER TABLE audit_entries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON audit_entries
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
--> statement-breakpoint
-- Antes do login não há empresa definida. Estas funções são a única leitura entre empresas
-- e devolvem somente o identificador da empresa.
CREATE FUNCTION company_id_by_email(p_email text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
  AS $$ SELECT company_id FROM public.users WHERE email = p_email $$;
--> statement-breakpoint
CREATE FUNCTION company_id_by_user_token(p_hash text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
  AS $$ SELECT company_id FROM public.user_tokens WHERE token_hash = p_hash $$;
--> statement-breakpoint
CREATE FUNCTION company_id_by_session(p_hash text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
  AS $$ SELECT company_id FROM public.sessions WHERE token_hash = p_hash $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION company_id_by_email, company_id_by_user_token, company_id_by_session FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION company_id_by_email, company_id_by_user_token, company_id_by_session TO oberon_app;
