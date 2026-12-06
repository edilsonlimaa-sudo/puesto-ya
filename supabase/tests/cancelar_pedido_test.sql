-- PY-104 · cancelar_pedido e chofer_saiu (arq §4.2, §4.3; D-049)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(11);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0104-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.75, -63.18, 400 + 100 * n) FROM generate_series(1, 3) n;
CREATE TEMP TABLE bs AS SELECT n, testes.busca(pg_temp.u('a' || n), 9.75, -63.18) AS b FROM generate_series(1, 4) n;
CREATE FUNCTION pg_temp.apartar(a int, c int) RETURNS uuid LANGUAGE sql AS $$
  SELECT (testes.chamar(pg_temp.u('a' || a), format('SELECT public.apartar(%L, %L, 1)',
            (SELECT b FROM bs WHERE n = a), pg_temp.u('c' || c))) #>> '{pedido,id}')::uuid $$;
CREATE FUNCTION pg_temp.cancelar(a int, p uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('a' || a), format('SELECT public.cancelar_pedido(%L)', p)) $$;
CREATE FUNCTION pg_temp.dados(c text, tipo text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT envelope -> 'dados' FROM public.fila_push WHERE usuario_id = pg_temp.u(c) AND fila_push.tipo = dados.tipo
   ORDER BY id DESC LIMIT 1 $$;

-- ── cancelar ───────────────────────────────────────────────────────────────
CREATE TEMP TABLE p1 AS SELECT pg_temp.apartar(1, 1) AS id;
SELECT is(pg_temp.cancelar(1, (SELECT id FROM p1)) #>> '{pedido,estado}', 'cancelado', 'cancelar antes do Sí: cancelado');
SELECT is(pg_temp.dados('c1', 'A4'), '{}'::jsonb, 'A4 ao chofer, sem o nome da passageira');
SELECT is((SELECT dados - 'segundos' FROM public.eventos WHERE ts >= now() AND tipo = 'pedido_cancelado' AND usuario_id = pg_temp.u('a1')),
  jsonb_build_object('pedido_id', (SELECT id FROM p1), 'chofer_id', pg_temp.u('c1'), 'entregue', false),
  'evento pedido_cancelado (spec P4), gravado pelo servidor');
SELECT is(pg_temp.cancelar(1, (SELECT id FROM p1)) ->> 'erro', 'estado_mudou', 'cancelar de novo: estado_mudou');

CREATE TEMP TABLE p2 AS SELECT pg_temp.apartar(2, 1) AS id;
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.responder_pedido(%L, ''si'')', (SELECT id FROM p2)));
CREATE TEMP TABLE r2 AS SELECT pg_temp.cancelar(2, (SELECT id FROM p2)) AS r;
SELECT is((SELECT r ->> 'erro' FROM r2), 'estado_mudou', 'cancelar depois do Sí: estado_mudou');
SELECT ok((SELECT r ? 'estado' FROM r2), '... com o estado real junto (o app abre a P5)');

-- ── chofer troca de sentido com pedido aberto ──────────────────────────────
CREATE TEMP TABLE p3 AS SELECT pg_temp.apartar(3, 2) AS id;
SELECT testes.chamar(pg_temp.u('c2'), $$ SELECT public.atualizar_rodar('sentido') $$);
SELECT is((SELECT estado FROM public.pedidos WHERE id = (SELECT id FROM p3)), 'chofer_saiu', 'trocou de sentido: chofer_saiu');
SELECT is(pg_temp.dados('a3', 'B3a') - 'tem_proximo',
  '{"motivo":"chofer_saiu","por":"trocou_sentido","nome_chofer":"José"}'::jsonb, 'B3a à passageira');

-- ── chofer deixa de rodar com pedido aberto ────────────────────────────────
CREATE TEMP TABLE p4 AS SELECT pg_temp.apartar(4, 3) AS id;
SELECT testes.chamar(pg_temp.u('c3'), $$ SELECT public.deixar_de_rodar() $$);
SELECT is((SELECT estado FROM public.pedidos WHERE id = (SELECT id FROM p4)), 'chofer_saiu', 'deixou de rodar: chofer_saiu');
SELECT is(pg_temp.dados('a4', 'B3a') ->> 'por', 'deixou_de_rodar', 'B3a por deixou_de_rodar');

-- ── troca de sentido com apartado ativo (D-049) ────────────────────────────
SELECT testes.chamar(pg_temp.u('c1'), $$ SELECT public.atualizar_rodar('sentido', '{"confirmado": true}') $$);
SELECT ok((SELECT trocou_sentido FROM public.apartados WHERE pedido_id = (SELECT id FROM p2)),
  'apartado ativo marca trocou_sentido');

SELECT * FROM finish();
ROLLBACK;
