-- PY-344 (servidor) · fumaça dos eventos dos trayectos e regra de D-093 (arq §11.1; spec §10):
-- nenhum evento leva o par (usuária, trayecto seguido) nem o texto do filtro
BEGIN;
SELECT plan(16);
UPDATE public.trayectos SET zona_aprox = extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0344-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.ev(tipo text, uid uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT e.dados FROM public.eventos e WHERE e.ts >= now() AND e.tipo = $1 AND e.usuario_id IS NOT DISTINCT FROM $2
   ORDER BY e.id DESC LIMIT 1 $$;
CREATE FUNCTION pg_temp.lote(uid uuid, itens jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(uid, format('SELECT public.registrar_eventos(%L)',
    (SELECT jsonb_agg(i || jsonb_build_object('ts_cliente', now())) FROM jsonb_array_elements(itens) i))) $$;
SELECT testes.usuario(pg_temp.u('c1'), 'chofer');
SELECT testes.usuario(pg_temp.u('c2'), 'chofer');
SELECT testes.usuario(pg_temp.u('a1'), 'passageiro');

-- ── servidor ──────────────────────────────────────────────────────────────
CREATE TEMP TABLE t AS SELECT (testes.chamar(pg_temp.u('c1'),
  $$ SELECT public.criar_trayecto('Punta Uno', 'Punta Dos', null, 9.75, -63.18) $$) #>> '{trayecto,id}')::uuid AS id;
SELECT is(pg_temp.ev('trayecto_criado', pg_temp.u('c1')),
  jsonb_build_object('trayecto_id', (SELECT id FROM t), 'celula',
                     extensions.st_geohash(extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326), 6)),
  'trayecto_criado (id, célula)');
SELECT testes.chamar(pg_temp.u('c2'), format('SELECT public.entrar_trayecto(%L)', (SELECT id FROM t)));
SELECT is(pg_temp.ev('trayecto_entrou', pg_temp.u('c2')), jsonb_build_object('trayecto_id', (SELECT id FROM t)),
  'trayecto_entrou (id)');
SELECT testes.chamar(pg_temp.u('c2'), format('SELECT public.sair_trayecto(%L)', (SELECT id FROM t)));
SELECT is(pg_temp.ev('trayecto_saiu', pg_temp.u('c2')), jsonb_build_object('trayecto_id', (SELECT id FROM t)),
  'trayecto_saiu (id)');
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.sair_a_rodar(%L, ''a'', 2, 9.75, -63.18)', (SELECT id FROM t)));
SELECT is(pg_temp.ev('rodar_inicio', pg_temp.u('c1')) - 'celula' - 'livres',
  jsonb_build_object('trayecto_id', (SELECT id FROM t), 'sentido', 'a', 'ponta_a', 'Punta Uno', 'ponta_b', 'Punta Dos'),
  'rodar_inicio com trayecto_id e sentido');
SELECT is(testes.chamar(pg_temp.u('c2'), $$ SELECT public.criar_trayecto('Línea 5', 'Centro', null, 9.75, -63.18) $$) ->> 'erro',
  'texto_bloqueado', 'nome com "línea" é recusado');
SELECT is(pg_temp.ev('letreiro_bloqueado', pg_temp.u('c2')) ->> 'motivo', 'palavra', 'letreiro_bloqueado no criar_trayecto');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'letreiro_editado'), 0,
  'letreiro_editado não existe mais (virou trayecto_trocado)');

-- ── app ───────────────────────────────────────────────────────────────────
SELECT is(pg_temp.lote(pg_temp.u('a1'), jsonb_build_array(
  jsonb_build_object('tipo', 'trayecto_escolhido',
                     'dados', jsonb_build_object('n_alvos', 2, 'origem', 'filtro', 'trayecto_id', (SELECT id FROM t), 'filtro', 'punta')),
  jsonb_build_object('tipo', 'oferta_vazia', 'dados', '{"celula":"d6xbpz","filtro":"punta uno"}'::jsonb),
  jsonb_build_object('tipo', 'seguir_alterado', 'dados', jsonb_build_object('delta', -1, 'trayecto_id', (SELECT id FROM t))),
  jsonb_build_object('tipo', 'destino_escolhido', 'dados', '{"ponta":"Centro"}'::jsonb),
  jsonb_build_object('tipo', 'trayecto_escolhido', 'dados', '{"n_alvos":1,"origem":"seguidos"}'::jsonb),
  jsonb_build_object('tipo', 'seguir_alterado', 'dados', '{"delta":5}'::jsonb)))
  - 'ok' - 'agora', '{"aceitos":3,"recusados":3}'::jsonb,
  'aceita os 3 válidos; destino_escolhido saiu; origem e delta fora do contrato são recusados');
SELECT is(pg_temp.ev('trayecto_escolhido', pg_temp.u('a1')), '{"n_alvos":2,"origem":"filtro"}'::jsonb,
  'trayecto_escolhido guarda só n_alvos e origem (sem id, sem filtro)');
SELECT is(pg_temp.ev('oferta_vazia', pg_temp.u('a1')), '{"celula":"d6xbpz"}'::jsonb,
  'oferta_vazia guarda só a célula (sem o texto do filtro)');
SELECT is(pg_temp.ev('seguir_alterado', pg_temp.u('a1')), '{"delta":-1}'::jsonb, 'seguir_alterado só com o delta');
SELECT is(pg_temp.lote(pg_temp.u('c1'), jsonb_build_array(
  jsonb_build_object('tipo', 'link_trayecto_compartilhado', 'dados', jsonb_build_object('trayecto_id', (SELECT id FROM t))),
  jsonb_build_object('tipo', 'trayecto_ya_existe_aceito', 'dados', jsonb_build_object('trayecto_id', (SELECT id FROM t)))))
  ->> 'aceitos', '2', 'chofer manda link_trayecto_compartilhado e trayecto_ya_existe_aceito');
SELECT is(pg_temp.ev('link_trayecto_compartilhado', NULL), jsonb_build_object('trayecto_id', (SELECT id FROM t)),
  'link_trayecto_compartilhado gravado sem usuário');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'link_trayecto_compartilhado'
             AND usuario_id IS NOT NULL), 0, '... nenhum com usuario_id');
SELECT is(pg_temp.ev('trayecto_ya_existe_aceito', pg_temp.u('c1')), jsonb_build_object('trayecto_id', (SELECT id FROM t)),
  'trayecto_ya_existe_aceito (id)');

-- ── D-093 ─────────────────────────────────────────────────────────────────
SELECT is((SELECT count(*)::int FROM public.eventos e
            WHERE e.ts >= now() AND e.papel = 'passageiro'
              AND (e.dados::text LIKE '%' || (SELECT id FROM t) || '%' OR e.dados::text LIKE '%punta%')), 0,
  'nenhum evento da passageira leva id de trayecto nem texto do filtro');

SELECT * FROM finish();
ROLLBACK;
