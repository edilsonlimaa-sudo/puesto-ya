-- PY-171 · vencer_prazos passos 3 a 5: chegando → tolerancia → A7 → vencido (arq §4.3, §4.7; D-044, D-056)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(15);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0171-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.74 + n / 100.0, -63.18, 300) FROM generate_series(1, 2) n;
CREATE FUNCTION pg_temp.apartar(n int) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE b uuid := testes.busca(pg_temp.u('a' || n), 9.74 + n / 100.0, -63.18);
BEGIN
  PERFORM testes.chamar(pg_temp.u('c' || n), format('SELECT public.responder_pedido(%L, ''si'')',
    testes.chamar(pg_temp.u('a' || n), format('SELECT public.apartar(%L, %L, 1)', b, pg_temp.u('c' || n)))
      #>> '{pedido,id}'));
  RETURN (SELECT id FROM public.apartados WHERE passageiro_id = pg_temp.u('a' || n));
END $$;
CREATE TEMP TABLE ap AS SELECT n, pg_temp.apartar(n) AS id FROM generate_series(1, 2) n;
CREATE FUNCTION pg_temp.ping(n int, m float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.ping(%s, -63.18, 20, 10, %L, false)',
                                                   9.74 + n / 100.0 - m / 110600.0, interno.agora())) $$;
CREATE FUNCTION pg_temp.a(n int) RETURNS public.apartados LANGUAGE sql AS $$
  SELECT * FROM public.apartados WHERE id = (SELECT id FROM ap WHERE ap.n = $1) $$;
CREATE FUNCTION pg_temp.avisos(n int, tipo text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.fila_push f WHERE f.tipo = $2 AND f.envelope ->> 'entidade_id' = (SELECT id FROM ap WHERE ap.n = $1)::text $$;

-- os dois chegam aos 140 m no mesmo instante; o teto do 1 vai vencer no meio da tolerância
SELECT testes.avancar(10);
SELECT pg_temp.ping(1, 140), pg_temp.ping(2, 140);
UPDATE public.apartados SET teto_em = interno.agora() + interval '40 seconds' WHERE id = (SELECT id FROM ap WHERE n = 1);
SELECT is(ARRAY[(pg_temp.a(1)).estado, (pg_temp.a(2)).estado], ARRAY['chegando', 'chegando'], 'os dois chegando');

-- 2: o B5 chegou e o celular dela confirmou
SELECT testes.avancar(3);
SELECT testes.chamar(pg_temp.u('a2'), format('SELECT public.recibo(''chegada'', %L, ''push'')', (SELECT id FROM ap WHERE n = 2)));
SELECT is(ARRAY[(pg_temp.a(2)).estado, (pg_temp.a(2)).sem_recibo::text], ARRAY['tolerancia', 'false'], 'com recibo: tolerancia na hora');

-- 1: sem recibo
SELECT testes.avancar(26.9);   -- 29,9 s depois da chegada
SELECT interno.vencer_prazos();
SELECT is((pg_temp.a(1)).estado, 'chegando', 'aos 29,9 s sem recibo: ainda chegando');
SELECT testes.avancar(0.2);
SELECT interno.vencer_prazos();
SELECT is(ARRAY[(pg_temp.a(1)).estado, (pg_temp.a(1)).sem_recibo::text,
                ((pg_temp.a(1)).tolerancia_fim = interno.agora() + interval '60 seconds')::text],
  ARRAY['tolerancia', 'true', 'true'], 'aos 30,1 s sem recibo: tolerancia de 60 s, sem_recibo (D-044)');
SELECT is((SELECT dados FROM public.eventos WHERE ts >= now() AND tipo = 'tolerancia_inicio' AND dados ->> 'apartado_id' = (SELECT id FROM ap WHERE n = 1)::text),
  jsonb_build_object('apartado_id', (SELECT id FROM ap WHERE n = 1), 'com_recibo', false), 'evento tolerancia_inicio sem recibo');

-- o teto passa no meio da tolerância: nada vence; o ping também não mexe no estado
SELECT testes.avancar(15);
SELECT interno.vencer_prazos();
SELECT pg_temp.ping(1, 60);
SELECT ok((pg_temp.a(1)).teto_em < interno.agora() AND (pg_temp.a(1)).estado = 'tolerancia',
  'teto vencido na tolerância: continua tolerancia (D-056)');

-- fim da tolerância do 2 (começou 27,1 s antes): A7
SELECT testes.avancar(30);   -- 2: 75 s depois do recibo; 1: 45 s de tolerância
SELECT interno.vencer_prazos();
SELECT is(ARRAY[(pg_temp.a(1)).estado, (pg_temp.a(2)).estado], ARRAY['tolerancia', 'tolerancia_vencida'],
  'acabou a tolerância do 2, não a do 1');
SELECT is(pg_temp.avisos(2, 'A7'), 1::bigint, 'A7 ao chofer do 2');
SELECT is((SELECT envelope -> 'dados' FROM public.fila_push WHERE tipo = 'A7' AND envelope ->> 'entidade_id' = (pg_temp.a(2)).id::text), '{"nome": "María", "puestos": 1}'::jsonb,
  'A7 com o nome dela (já houve Sí)');

-- fim da tolerância do 1, depois do teto: SEMPRE A7
SELECT testes.avancar(16);
SELECT interno.vencer_prazos();
SELECT interno.vencer_prazos();
SELECT is(ARRAY[(pg_temp.a(1)).estado, pg_temp.avisos(1, 'A7')::text], ARRAY['tolerancia_vencida', '1'],
  'tolerância que termina depois do teto: A7 mesmo assim, uma vez só');
SELECT is((SELECT vence_em FROM public.fila_push f WHERE tipo = 'A7' AND f.envelope ->> 'entidade_id' = (SELECT id FROM ap WHERE n = 1)::text),
  (pg_temp.a(1)).tolerancia_fim + interval '2 minutes', 'A7 vale até o vencimento');

-- 2 min depois do fim da tolerância: vencido
SELECT testes.avancar(120 - 1.1 - 1);   -- 1:59 depois do fim da tolerância do 1
SELECT interno.vencer_prazos();
SELECT is((pg_temp.a(1)).estado, 'tolerancia_vencida', '1:59 depois: ainda não venceu');
SELECT testes.avancar(2);
SELECT interno.vencer_prazos();
SELECT is(ARRAY[(pg_temp.a(1)).resultado, pg_temp.avisos(1, 'B9')::text, pg_temp.avisos(1, 'A10')::text],
  ARRAY['vencido', '1', '1'], '2:01 depois: vencido, B9 e A10');
SELECT is((SELECT ARRAY[livres, apartados_n]::int[] FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c1') AND estado = 'rodando'),
  ARRAY[3, 0], 'vencido devolve o puesto como Libre (nunca Ocupado sozinho)');
SELECT is((pg_temp.a(2)).resultado, 'vencido', 'o 2 venceu antes, do mesmo jeito');

SELECT * FROM finish();
ROLLBACK;
