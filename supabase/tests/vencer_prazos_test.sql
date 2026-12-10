-- PY-105 · vencer_prazos passos 1 e 2 · PY-106 · tem_proximo e proximo (arq §4.7; D-029, D-055; P-56)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(14);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0105-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.75, -63.18, 400 + 100 * n) FROM generate_series(1, 4) n;
CREATE TEMP TABLE bs AS SELECT n, testes.busca(pg_temp.u('a' || n), 9.75, -63.18) AS b FROM generate_series(1, 4) n;
CREATE FUNCTION pg_temp.apartar(a int, c int) RETURNS uuid LANGUAGE sql AS $$
  SELECT (testes.chamar(pg_temp.u('a' || a), format('SELECT public.apartar(%L, %L, 1)',
            (SELECT b FROM bs WHERE n = a), pg_temp.u('c' || c))) #>> '{pedido,id}')::uuid $$;
CREATE FUNCTION pg_temp.n(c text, tipo text) RETURNS int LANGUAGE sql AS $$
  SELECT count(*)::int FROM public.fila_push WHERE usuario_id = pg_temp.u(c) AND fila_push.tipo = n.tipo $$;
CREATE FUNCTION pg_temp.estado(p uuid) RETURNS text LANGUAGE sql AS $$
  SELECT estado FROM public.pedidos WHERE id = p $$;

CREATE TEMP TABLE p1 AS SELECT pg_temp.apartar(1, 1) AS id;   -- vai ficar sem recibo
CREATE TEMP TABLE p2 AS SELECT pg_temp.apartar(2, 2) AS id;   -- recibo, depois silêncio
SELECT testes.chamar(pg_temp.u('c2'), format('SELECT public.recibo(''pedido'', %L, ''realtime'')', (SELECT id FROM p2)));

-- ── PY-106: tem_proximo vê os outros carros desta busca ────────────────────
SELECT ok(interno.tem_proximo((SELECT p FROM public.pedidos p WHERE id = (SELECT id FROM p1))),
  'com outro carro vindo: tem_proximo');
SELECT is(testes.chamar(pg_temp.u('a3'), format('SELECT public.vienen_hacia_ti(%L, 1, ''{}'', ''proximo'')',
            (SELECT b FROM bs WHERE n = 3))) #>> '{carros,0,chofer_id}', pg_temp.u('c3')::text,
  'modo proximo: o primeiro carro livre (sem quem tem pedido aberto)');

-- ── passo 2: reapresentar aos 10 s do recibo ───────────────────────────────
SELECT testes.avancar(10.1);
SELECT interno.vencer_prazos();
SELECT is((SELECT jsonb_build_array(count(*), bool_and((envelope -> 'dados' ->> 'repost') IS NOT NULL OR id = min_id))
             FROM public.fila_push, (SELECT min(id) min_id FROM public.fila_push WHERE tipo = 'A2' AND usuario_id = pg_temp.u('c2')) m
            WHERE tipo = 'A2' AND usuario_id = pg_temp.u('c2')),
  '[2, true]'::jsonb, 'aos 10 s o A2 sai de novo, marcado repost');
SELECT interno.vencer_prazos();
SELECT is(pg_temp.n('c2', 'A2'), 2, 'reapresenta uma vez só');

-- ── passo 1: sem recibo em 30 s (D-102) ────────────────────────────────────
SELECT testes.avancar(19.8);  -- 29,9 s
SELECT interno.vencer_prazos();
SELECT is(pg_temp.estado((SELECT id FROM p1)), 'criado', 'antes do prazo: nada');
SELECT testes.avancar(0.2);   -- 30,1 s
SELECT interno.vencer_prazos();
SELECT is(pg_temp.estado((SELECT id FROM p1)), 'sem_recibo', 'passou de 30 s sem recibo: sem_recibo');
SELECT is(jsonb_build_array(pg_temp.n('c1', 'A3'), pg_temp.n('a1', 'B3b')), '[1, 1]'::jsonb, 'A3 e B3b');
SELECT interno.vencer_prazos();
SELECT is(pg_temp.n('a1', 'B3b'), 1, 'idempotente: a segunda volta não avisa de novo');

-- ── passo 1 de novo: sem resposta em recibo + 65 s (D-096) ────────────────
SELECT testes.avancar(34.8);  -- 64,9 s
SELECT interno.vencer_prazos();
SELECT is(pg_temp.estado((SELECT id FROM p2)), 'entregue', 'recibo + 64,9 s: ainda esperando');
SELECT testes.avancar(0.2);  -- 65,1 s
SELECT interno.vencer_prazos();
SELECT is(pg_temp.estado((SELECT id FROM p2)), 'sem_resposta', 'recibo + 65 s sem resposta: sem_resposta');
SELECT is((SELECT dados ->> 'repostado' FROM public.eventos WHERE ts >= now() AND tipo = 'pedido_resposta'
            AND dados ->> 'pedido_id' = (SELECT id FROM p2)::text), 'true', 'evento pedido_resposta com repostado');

-- ── item podre não trava os outros (begin…exception) ───────────────────────
-- depois de 65 s o relógio dos testes deixou os carros sem ping: volta a deixá-los "vindo"
UPDATE public.posicoes_chofer SET atualizado_em = interno.agora() - interval '5 seconds',
       m1_em = interno.agora() - interval '5 seconds', m2_em = interno.agora() - interval '25 seconds',
       m3_em = interno.agora() - interval '45 seconds';
UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() - interval '5 seconds';
CREATE TEMP TABLE p3 AS SELECT pg_temp.apartar(3, 3) AS id;
CREATE TEMP TABLE p4 AS SELECT pg_temp.apartar(4, 4) AS id;
CREATE FUNCTION public.teste_falhar() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF old.id = (SELECT id FROM pg_temp.p3) THEN RAISE EXCEPTION 'dado podre'; END IF;
  RETURN new;
END $$;
CREATE TRIGGER teste_falhar BEFORE UPDATE ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.teste_falhar();
SELECT testes.avancar(30.1);  -- passou do recibo (D-102)
SELECT interno.vencer_prazos();
SELECT is(jsonb_build_array(pg_temp.estado((SELECT id FROM p3)), pg_temp.estado((SELECT id FROM p4))),
  '["criado", "sem_recibo"]'::jsonb, 'o item que dá erro é pulado; o outro vence');
SELECT interno.vencer_prazos();
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'cron_erro' AND dados ->> 'id' = (SELECT id FROM p3)::text),
  1, 'cron_erro no máximo 1 vez a cada 5 min por item');

SELECT is((SELECT schedule FROM cron.job WHERE jobname = 'vencer-prazos'), '2 seconds', 'job vencer-prazos a cada 2 s');

SELECT * FROM finish();
ROLLBACK;
