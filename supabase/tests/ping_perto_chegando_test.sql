-- PY-170 · ping passo 7 completo: perto (B4), chegando (B5 + A6), marco de queda (arq §4.4; D-037, D-048)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(17);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0170-0000000000%s', x)::uuid $$;
-- c1 vem de 900 m (apartado nasce ativo); c2 de 300 m (nasce perto); c3 de 900 m e pula direto para 140 m
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 900);
SELECT testes.chofer_vindo(pg_temp.u('c2'), 9.76, -63.18, 300);
SELECT testes.chofer_vindo(pg_temp.u('c3'), 9.77, -63.18, 900);
CREATE FUNCTION pg_temp.apartar(n text, lat float8) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE b uuid := testes.busca(pg_temp.u('a' || n), lat, -63.18);
BEGIN
  PERFORM testes.chamar(pg_temp.u('c' || n), format('SELECT public.responder_pedido(%L, ''si'')',
    testes.chamar(pg_temp.u('a' || n), format('SELECT public.apartar(%L, %L, 1)', b, pg_temp.u('c' || n)))
      #>> '{pedido,id}'));
  RETURN (SELECT id FROM public.apartados WHERE passageiro_id = pg_temp.u('a' || n));
END $$;
CREATE TEMP TABLE ap AS SELECT n, pg_temp.apartar(n::text, 9.74 + n / 100.0) AS id FROM generate_series(1, 3) n;

-- ping do chofer n a `m` metros ao sul da esquina dele
CREATE FUNCTION pg_temp.ping(n int, m float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.avancar(10);
  SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.ping(%s, -63.18, 20, 10, %L, false)',
                                                   9.74 + n / 100.0 - m / 110600.0, interno.agora())) $$;
CREATE FUNCTION pg_temp.a(n int) RETURNS public.apartados LANGUAGE sql AS $$
  SELECT * FROM public.apartados WHERE id = (SELECT id FROM ap WHERE ap.n = $1) $$;
CREATE FUNCTION pg_temp.avisos(n int, tipo text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.fila_push f WHERE f.tipo = $2 AND f.envelope ->> 'entidade_id' = (SELECT id FROM ap WHERE ap.n = $1)::text $$;

SELECT is(ARRAY[(pg_temp.a(1)).estado, (pg_temp.a(2)).estado], ARRAY['ativo', 'perto'], 'nascem ativo (900 m) e perto (300 m)');

-- marco de queda (D-048): só anda com 50 m de queda
SELECT pg_temp.ping(1, 870);
SELECT is((pg_temp.a(1)).marco_queda_m, 900, '30 m mais perto: o marco fica');
SELECT pg_temp.ping(1, 840);
SELECT is(ARRAY[(pg_temp.a(1)).marco_queda_m::text, ((pg_temp.a(1)).ultima_queda_em = interno.agora())::text],
  ARRAY['840', 'true'], '60 m mais perto: marco e ultima_queda_em andam');
SELECT pg_temp.ping(1, 880);
SELECT is((pg_temp.a(1)).marco_queda_m, 840, 'afastando: o marco não volta');

-- 400 m
SELECT pg_temp.ping(1, 410);
SELECT is((pg_temp.a(1)).estado, 'ativo', 'a 410 m continua ativo');
SELECT pg_temp.ping(1, 390);
SELECT is(ARRAY[(pg_temp.a(1)).estado, ((pg_temp.a(1)).perto_em = interno.agora())::text], ARRAY['perto', 'true'],
  'a 390 m vira perto');
SELECT is(pg_temp.avisos(1, 'B4'), 1::bigint, 'B4 à passageira');
SELECT is((SELECT envelope -> 'dados' FROM public.fila_push WHERE tipo = 'B4' AND envelope ->> 'entidade_id' = (pg_temp.a(1)).id::text),
  '{"nome_chofer": "José", "distancia_m": 390}'::jsonb, 'B4 leva o nome do chofer e a distância');
SELECT pg_temp.ping(1, 300);
SELECT is(pg_temp.avisos(1, 'B4'), 1::bigint, 'B4 uma vez só');
SELECT pg_temp.ping(2, 250);
SELECT is(pg_temp.avisos(2, 'B4'), 0::bigint, 'nasceu perto: sem B4');

-- 150 m (chegada_m)
SELECT pg_temp.ping(1, 160);
SELECT is((pg_temp.a(1)).estado, 'perto', 'a 160 m ainda perto');
CREATE TEMP TABLE r1 AS SELECT pg_temp.ping(1, 140) AS r;
SELECT is(ARRAY[(pg_temp.a(1)).estado, ((pg_temp.a(1)).chegou_em = interno.agora())::text], ARRAY['chegando', 'true'],
  'a 140 m vira chegando, com chegou_em');
SELECT is(ARRAY[pg_temp.avisos(1, 'B5'), pg_temp.avisos(1, 'A6')], ARRAY[1, 1]::bigint[], 'B5 à passageira e A6 ao chofer');
SELECT is((SELECT vence_em FROM public.fila_push WHERE tipo = 'B5' AND envelope ->> 'entidade_id' = (pg_temp.a(1)).id::text), interno.agora() + interval '90 seconds',
  'B5 vale até o fim mais tardio da tolerância (30 s + 60 s)');
SELECT is((SELECT r #>> '{distancias,0,estado}' FROM r1), 'chegando', 'o retorno do ping já traz chegando');
SELECT pg_temp.ping(1, 100);
SELECT is(ARRAY[pg_temp.avisos(1, 'B5'), pg_temp.avisos(1, 'A6')], ARRAY[1, 1]::bigint[], 'B5 e A6 uma vez só');

-- de 900 m direto para 140 m: chegando, sem B4, os dois eventos
SELECT pg_temp.ping(3, 140);
SELECT is(ARRAY[(pg_temp.a(3)).estado, pg_temp.avisos(3, 'B4')::text, pg_temp.avisos(3, 'B5')::text,
                (SELECT count(*) FROM public.eventos WHERE tipo IN ('apartado_perto_400', 'apartado_chegou_150')
                   AND dados ->> 'apartado_id' = (SELECT id FROM ap WHERE n = 3)::text)::text],
  ARRAY['chegando', '0', '1', '2'], 'ativo direto para chegando: B5 sem B4, perto_400 e chegou_150');

SELECT * FROM finish();
ROLLBACK;
