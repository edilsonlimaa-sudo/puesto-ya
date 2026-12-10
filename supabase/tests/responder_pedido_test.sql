-- PY-103 · recibo e responder_pedido (arq §4.3, §4.5; D-019, D-028, D-055)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(22);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0103-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.75, -63.18, 400 + 100 * n) FROM generate_series(1, 4) n;
CREATE TEMP TABLE bs AS SELECT n, testes.busca(pg_temp.u('a' || n), 9.75, -63.18) AS b FROM generate_series(1, 5) n;

-- o relógio anda nos testes: mantém os carros "vindo" (ping e pontos em movimento recentes)
CREATE FUNCTION pg_temp.refrescar() RETURNS void LANGUAGE sql AS $$
  UPDATE public.posicoes_chofer SET atualizado_em = interno.agora() - interval '5 seconds',
         m1_em = interno.agora() - interval '5 seconds', m2_em = interno.agora() - interval '25 seconds',
         m3_em = interno.agora() - interval '45 seconds';
  UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() - interval '5 seconds' $$;
CREATE FUNCTION pg_temp.apartar(a int, c int) RETURNS uuid LANGUAGE sql AS $$
  SELECT pg_temp.refrescar();
  SELECT (testes.chamar(pg_temp.u('a' || a), format('SELECT public.apartar(%L, %L, 1)',
            (SELECT b FROM bs WHERE n = a), pg_temp.u('c' || c))) #>> '{pedido,id}')::uuid $$;
CREATE FUNCTION pg_temp.recibo(c int, p uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || c), format('SELECT public.recibo(''pedido'', %L, ''push'')', p)) $$;
CREATE FUNCTION pg_temp.responder(c int, p uuid, r text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || c), format('SELECT public.responder_pedido(%L, %L)', p, r)) $$;
CREATE FUNCTION pg_temp.dados(c text, tipo text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT envelope -> 'dados' FROM public.fila_push WHERE usuario_id = pg_temp.u(c) AND fila_push.tipo = dados.tipo
   ORDER BY id DESC LIMIT 1 $$;

-- ── recibo no prazo, e Sí aos 64,9 s (D-096) ───────────────────────────────────────
CREATE TEMP TABLE p1 AS SELECT pg_temp.apartar(1, 1) AS id;
SELECT testes.avancar(2);
CREATE TEMP TABLE rec AS SELECT pg_temp.recibo(1, (SELECT id FROM p1)) AS r;
SELECT is((SELECT r ->> 'estado' FROM rec), 'entregue', 'recibo dentro de 30 s: entregue');
SELECT is((SELECT expira_em - recibo_em FROM public.pedidos WHERE id = (SELECT id FROM p1)), interval '65 seconds',
  'prazo da resposta: recibo + 60 + 5 s (D-096)');
SELECT is((SELECT dados ->> 'canal' FROM public.eventos WHERE ts >= now() AND tipo = 'pedido_entregue'), 'push', 'evento pedido_entregue');
SELECT is(pg_temp.recibo(1, (SELECT id FROM p1)) ->> 'expira_em', (SELECT r ->> 'expira_em' FROM rec),
  'segundo recibo só devolve o prazo');
SELECT testes.avancar(64.9);
CREATE TEMP TABLE si AS SELECT pg_temp.responder(1, (SELECT id FROM p1), 'si') AS r;
SELECT is((SELECT estado FROM public.pedidos WHERE id = (SELECT id FROM p1)), 'aceito', 'Sí aos 64,9 s: aceito');
SELECT is((SELECT r #>> '{apartado,nome}' FROM si), 'María', 'o nome da passageira só aparece depois do Sí (D-019)');
SELECT is((SELECT jsonb_build_array(livres, apartados_n) FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c1')),
  '[2, 1]'::jsonb, 'livres − N, apartados + N');
SELECT is((SELECT jsonb_build_array(estado, puestos, distancia_atual_m, teto_em - aceito_em) FROM public.apartados
            WHERE pedido_id = (SELECT id FROM p1)),
  jsonb_build_array('ativo', 1, 500, interval '30 minutes'), 'apartado ativo a 500 m, teto de 30 min (D-075)');
SELECT is((SELECT pg_temp.dados('a1', 'B1') - 'chofer_id' - 'pedido_id'),
  '{"nome_chofer":"José","modelo":"Corsa","cor":"gris","placa":"AB123CD","ponta_origem":"Centro","ponta_destino":"Tipuro","viagens":0,"calificacao":null}'::jsonb,
  'B1 leva o carro, a placa, o letreiro e os sinais do chofer (sem frase)');

-- ── sem recibo em 30 s (D-102) ─────────────────────────────────────────────
CREATE TEMP TABLE p2 AS SELECT pg_temp.apartar(2, 2) AS id;
SELECT testes.avancar(30.1);
SELECT is(pg_temp.recibo(2, (SELECT id FROM p2)) ->> 'erro', 'vencido', 'recibo depois de 30 s: vencido');
SELECT is((SELECT estado FROM public.pedidos WHERE id = (SELECT id FROM p2)), 'sem_recibo', 'pedido sem_recibo');
SELECT ok((SELECT sem_sinal_forcado FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c2')),
  'sem recibo: chofer tratado como sem sinal');
SELECT is(pg_temp.dados('a2', 'B3b') ->> 'motivo', 'sem_recibo', 'B3b à passageira');
SELECT ok(pg_temp.dados('c2', 'A3') IS NOT NULL, 'A3 ao chofer');

-- ── Sí aos 65,1 s: vencido; e o 3º silêncio manda o A9 ─────────────────────
UPDATE public.sessoes_rodar SET silencios_seguidos = 2 WHERE chofer_id = pg_temp.u('c3');
CREATE TEMP TABLE p3 AS SELECT pg_temp.apartar(3, 3) AS id;
SELECT pg_temp.recibo(3, (SELECT id FROM p3));
SELECT testes.avancar(65.1);
SELECT is(pg_temp.responder(3, (SELECT id FROM p3), 'si') ->> 'erro', 'vencido', 'Sí aos 65,1 s: vencido');
SELECT is((SELECT estado FROM public.pedidos WHERE id = (SELECT id FROM p3)), 'sem_resposta', 'pedido sem_resposta');
SELECT is((SELECT jsonb_build_array(silencios_seguidos, (SELECT dados FROM pg_temp.dados('c3', 'A9') dados))
             FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c3')),
  '[0, {"motivo":"silencios"}]'::jsonb, '3º silêncio: A9 "¿Sigues rodando?" e zera');

-- ── No ─────────────────────────────────────────────────────────────────────
UPDATE public.sessoes_rodar SET silencios_seguidos = 2 WHERE chofer_id = pg_temp.u('c4');
CREATE TEMP TABLE p4 AS SELECT pg_temp.apartar(4, 4) AS id;
SELECT is(pg_temp.responder(4, (SELECT id FROM p4), 'no') ->> 'ok', 'true', 'No antes do recibo vale (o toque é o recibo)');
SELECT is((SELECT jsonb_build_array(p.estado, p.recibo_canal, s.silencios_seguidos)
             FROM public.pedidos p JOIN public.sessoes_rodar s ON s.id = p.sessao_id WHERE p.id = (SELECT id FROM p4)),
  '["recusado", "resposta", 0]'::jsonb, 'recusado; recibo pela resposta; zera os silêncios');
SELECT is(pg_temp.dados('a4', 'B3a') - 'tem_proximo', '{"motivo":"recusado","nome_chofer":"José"}'::jsonb, 'B3a à passageira');

-- ── Sí sem puestos livres ──────────────────────────────────────────────────
CREATE TEMP TABLE p5 AS SELECT pg_temp.apartar(5, 4) AS id;
UPDATE public.sessoes_rodar SET livres = 0, ocupados = 4 WHERE chofer_id = pg_temp.u('c4');
SELECT is(pg_temp.responder(4, (SELECT id FROM p5), 'si') ->> 'erro', 'sem_puestos', 'Sí sem livres: sem_puestos');

-- ── chofer que não é o do pedido ───────────────────────────────────────────
SELECT is(pg_temp.responder(2, (SELECT id FROM p5), 'si') ->> 'erro', 'estado_mudou', 'pedido de outro chofer: estado_mudou');

SELECT * FROM finish();
ROLLBACK;
