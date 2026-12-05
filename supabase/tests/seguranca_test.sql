-- Segurança (arq §3, §12.1). Cresce com cada RPC (PY-043).
BEGIN;
SELECT plan(5);

-- anon e authenticated não têm nenhum privilégio em nenhuma tabela de public
SELECT is(
  (SELECT array_agg(c.relname || ':' || r.papel ORDER BY 1)
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
     CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(papel)
    WHERE c.relkind IN ('r', 'v', 'm', 'p')
      AND has_table_privilege(r.papel, c.oid, 'SELECT, INSERT, UPDATE, DELETE')),
  NULL,
  'anon e authenticated não acessam nenhuma tabela de public'
);

-- Tabela criada depois também nasce fechada (default privileges)
CREATE TABLE public._teste_default (id int);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public._teste_default', 'SELECT'),
  'tabela nova nasce sem acesso para authenticated'
);

-- Esquemas internos fechados
SELECT ok(NOT has_schema_privilege('authenticated', 'interno', 'USAGE'), 'interno fechado para authenticated');
SELECT ok(NOT has_schema_privilege('anon', 'painel', 'USAGE'), 'painel fechado para anon');

-- Conta nova da Auth vira linha em usuarios, com telefone em E.164
INSERT INTO auth.users (id, phone, aud, role)
VALUES ('00000000-0000-0000-0000-0000000000aa', '584149990000', 'authenticated', 'authenticated');
SELECT is(
  (SELECT telefone FROM public.usuarios WHERE id = '00000000-0000-0000-0000-0000000000aa'),
  '+584149990000', 'trigger cria o usuário com +58…'
);

SELECT * FROM finish();
ROLLBACK;
