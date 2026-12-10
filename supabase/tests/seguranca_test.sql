-- Segurança (arq §3, §12.1). Cresce com cada RPC (PY-043).
BEGIN;
SELECT plan(11);

-- ── Lista permitida (arq §4.2) ──────────────────────────────────────────────
-- Toda RPC nova entra aqui junto com o seu `grant execute`. Uma função executável
-- que não está na lista, ou uma da lista que não é executável, deixa o CI vermelho.
CREATE TEMP TABLE permitidas (funcao text, papel text);
INSERT INTO permitidas (funcao, papel) VALUES
  -- PY-044
  ('public.config_app', 'anon'),
  ('public.config_app', 'authenticated'),
  ('public.salvar_perfil', 'authenticated'),
  ('public.salvar_carro', 'authenticated'),
  ('public.registrar_push_token', 'authenticated'),
  -- PY-045
  ('public.estado_atual', 'authenticated'),
  -- PY-046
  ('public.registrar_eventos', 'authenticated'),
  -- PY-061
  ('public.sair_a_rodar', 'authenticated'),
  -- PY-062
  ('public.ping', 'authenticated'),
  -- PY-063
  ('public.atualizar_rodar', 'authenticated'),
  ('public.deixar_de_rodar', 'authenticated'),
  -- PY-064 (sugerir_pontas saiu no PY-338)
  ('public.rodando_ahora', 'authenticated'),
  -- PY-081, PY-082
  ('public.esquina_mais_proxima', 'authenticated'),
  ('public.criar_busca', 'authenticated'),
  -- PY-085
  ('public.vienen_hacia_ti', 'authenticated'),
  -- PY-102
  ('public.apartar', 'authenticated'),
  -- PY-103
  ('public.recibo', 'authenticated'),
  ('public.responder_pedido', 'authenticated'),
  -- PY-104
  ('public.cancelar_pedido', 'authenticated'),
  -- PY-107
  ('public.acao_apartado', 'authenticated'),
  -- PY-200
  ('public.reportar', 'authenticated'),
  -- PY-205
  ('public.apagar_conta', 'authenticated'),
  -- PY-309
  ('public.posicao_embarque', 'authenticated'),
  ('public.llegue', 'authenticated'),                     -- PY-335 (D-089)
  -- PY-313
  ('public.avaliar', 'authenticated'),                    -- PY-315
  ('public.salvar_identidade', 'authenticated'),
  ('public.iniciar_verificacao', 'authenticated'),
  ('public.enviar_verificacao', 'authenticated'),
  ('public.foto_permitida', 'authenticated'),
  ('public.fila_verificacao', 'authenticated'),
  ('public.decidir_verificacao', 'authenticated'),
  ('public.dar_outro_intento', 'authenticated'),
  ('public.aprovar_conta_de_prueba', 'authenticated'),
  -- PY-338 (D-090)
  ('public.criar_trayecto', 'authenticated'),
  ('public.trayectos_parecidos', 'authenticated'),
  ('public.entrar_trayecto', 'authenticated'),
  ('public.sair_trayecto', 'authenticated'),
  ('public.meus_trayectos', 'authenticated'),
  ('public.trayecto_publico', 'anon'),
  ('public.trayecto_publico', 'authenticated');

-- Funções nossas: esquemas do app, sem as que pertencem a extensões (pgTAP, etc.)
CREATE TEMP VIEW nossas AS
SELECT p.oid, n.nspname || '.' || p.proname AS funcao, p.proconfig
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname IN ('public', 'interno', 'painel', 'testes')
   AND NOT EXISTS (SELECT 1 FROM pg_depend d
                    WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e');

CREATE TEMP VIEW executaveis AS
SELECT f.funcao, r.papel
  FROM nossas f
 CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(papel)
 WHERE has_function_privilege(r.papel, f.oid, 'EXECUTE');

CREATE TEMP VIEW sem_search_path AS
SELECT funcao FROM nossas
 WHERE proconfig IS NULL OR NOT ('search_path=""' = ANY (proconfig));

SELECT is_empty($$ SELECT * FROM executaveis EXCEPT SELECT * FROM permitidas $$,
  'nenhuma função executável por anon/authenticated fora da lista permitida');
SELECT is_empty($$ SELECT * FROM permitidas EXCEPT SELECT * FROM executaveis $$,
  'toda função da lista permitida é executável pelo papel indicado');
SELECT is_empty($$ SELECT * FROM sem_search_path $$,
  'toda função de public, interno, painel e testes tem search_path vazio');

-- ── Tabelas ─────────────────────────────────────────────────────────────────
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

-- ── Esquemas internos fechados ──────────────────────────────────────────────
SELECT ok(NOT has_schema_privilege('authenticated', 'interno', 'USAGE'), 'interno fechado para authenticated');
SELECT ok(NOT has_schema_privilege('anon', 'painel', 'USAGE'), 'painel fechado para anon');

-- ── O teste morde: funções novas erradas aparecem nas listas acima ─────────
CREATE FUNCTION public._teste_rpc() RETURNS int LANGUAGE sql SET search_path = '' AS $$ SELECT 1 $$;
SELECT ok(
  NOT has_function_privilege('authenticated', 'public._teste_rpc()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public._teste_rpc()', 'EXECUTE'),
  'função nova em public nasce sem execute para anon/authenticated'
);

GRANT EXECUTE ON FUNCTION public._teste_rpc() TO authenticated;
SELECT set_eq($$ SELECT * FROM executaveis EXCEPT SELECT * FROM permitidas $$,
  $$ VALUES ('public._teste_rpc', 'authenticated') $$,
  'grant sem entrada na lista permitida é detectado');

CREATE FUNCTION interno._teste_sem_sp() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;
SELECT set_eq($$ SELECT * FROM sem_search_path $$,
  $$ VALUES ('interno._teste_sem_sp') $$,
  'função sem search_path vazio é detectada');

-- ── Auth ────────────────────────────────────────────────────────────────────
-- Conta nova da Auth vira linha em usuarios, com telefone em E.164
INSERT INTO auth.users (id, phone, aud, role)
VALUES ('00000000-0000-0000-0000-0000000000aa', '584149990000', 'authenticated', 'authenticated');
SELECT is(
  (SELECT telefone FROM public.usuarios WHERE id = '00000000-0000-0000-0000-0000000000aa'),
  '+584149990000', 'trigger cria o usuário com +58…'
);

SELECT * FROM finish();
ROLLBACK;
