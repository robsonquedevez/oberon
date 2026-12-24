GRANT SELECT, INSERT, UPDATE ON checkpoint_codes TO oberon_app;
--> statement-breakpoint
ALTER TABLE checkpoint_codes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON checkpoint_codes
  USING (company_id = (SELECT current_company_id()))
  WITH CHECK (company_id = (SELECT current_company_id()));
--> statement-breakpoint
-- A aplicação não tem permissão para apagar trajetos. Esta função é a única exceção, e o prazo
-- de 90 dias fica aqui, fora do alcance de quem a chama. Devolve quantos pontos apagou no lote.
CREATE FUNCTION purge_expired_track_points() RETURNS integer
  LANGUAGE sql SECURITY DEFINER SET search_path = ''
  AS $$
    WITH deleted AS (
      DELETE FROM public.track_points WHERE ctid = ANY (ARRAY(
        SELECT ctid FROM public.track_points
        WHERE recorded_at < now() - interval '90 days' LIMIT 10000
      )) RETURNING 1
    )
    SELECT count(*)::integer FROM deleted
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION purge_expired_track_points FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION purge_expired_track_points TO oberon_app;
