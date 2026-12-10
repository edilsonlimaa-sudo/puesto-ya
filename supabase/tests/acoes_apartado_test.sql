-- PY-172 · acao_apartado completa: fechos e papel errado (arq §4.2, §4.3; D-051; sem faltas pela D-089)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(21);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0172-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.74 + n / 100.0, -63.18, 300) FROM generate_series(1, 6) n;
CREATE FUNCTION pg_temp.apartar(n int, cuantos int) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE b uuid := testes.busca(pg_temp.u('a' || n), 9.74 + n / 100.0, -63.18);
BEGIN
  PERFORM testes.chamar(pg_temp.u('c' || n), format('SELECT public.responder_pedido(%L, ''si'')',
    testes.chamar(pg_temp.u('a' || n), format('SELECT public.apartar(%L, %L, %s)', b, pg_temp.u('c' || n), cuantos))
      #>> '{pedido,id}'));
  RETURN (SELECT id FROM public.apartados WHERE passageiro_id = pg_temp.u('a' || n));
END $$;
CREATE TEMP TABLE ap AS SELECT n, pg_temp.apartar(n, CASE WHEN n IN (1, 3, 5) THEN 2 ELSE 1 END) AS id
  FROM generate_series(1, 6) n;
CREATE FUNCTION pg_temp.id(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM ap WHERE ap.n = $1 $$;
CREATE FUNCTION pg_temp.a(n int) RETURNS public.apartados LANGUAGE sql AS $$
  SELECT * FROM public.apartados WHERE id = pg_temp.id($1) $$;
CREATE FUNCTION pg_temp.s(n int) RETURNS int[] LANGUAGE sql AS $$
  SELECT ARRAY[livres, ocupados, apartados_n]::int[] FROM public.sessoes_rodar
   WHERE chofer_id = pg_temp.u('c' || $1) AND estado = 'rodando' $$;
CREATE FUNCTION pg_temp.acao(quem text, n int, acao text, motivo text default null) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(quem || n), format('SELECT public.acao_apartado(%L, %L, %L)', pg_temp.id(n), acao, motivo)) $$;
CREATE FUNCTION pg_temp.ping(n int, m float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.ping(%s, -63.18, 20, 10, %L, false)',
                                                   9.74 + n / 100.0 - m / 110600.0, interno.agora())) $$;
CREATE FUNCTION pg_temp.avisos(n int, tipo text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.fila_push f WHERE f.tipo = $2 AND f.envelope ->> 'entidade_id' = pg_temp.id($1)::text $$;

-- ── papel errado e motivo ──────────────────────────────────────────────────
SELECT throws_ok($$ SELECT pg_temp.acao('a', 4, 'nao_vou_poder_passar') $$, 'PY002', 'papel_errado',
  'passageira não faz ação do chofer');
SELECT throws_ok($$ SELECT pg_temp.acao('c', 4, 'cancelar', 'nao_preciso') $$, 'PY002', 'papel_errado',
  'chofer não faz ação da passageira');
SELECT is(pg_temp.acao('a', 1, 'cancelar', 'sem_aproximacao') #>> '{erro}', 'estado_mudou',
  'sem_aproximacao com o carro vindo agora: estado_mudou (D-075)');
SELECT is(testes.chamar(pg_temp.u('c2'), format('SELECT public.acao_apartado(%L, ''subiu'')', pg_temp.id(1))) ->> 'erro',
  'estado_mudou', 'chofer não mexe no apartado de outro chofer');

-- ── "José no llegó" (1, 2 puestos): só resultado, para métrica (D-089) ──────────
SELECT testes.avancar(10);
SELECT pg_temp.ping(1, 250);
SELECT testes.avancar(10);
SELECT pg_temp.ping(1, 420);
SELECT pg_temp.acao('a', 1, 'cancelar', 'nao_chegou');
SELECT is(ARRAY[(pg_temp.a(1)).resultado, (pg_temp.a(1)).menor_distancia_m::text],
  ARRAY['nao_chegou', '250'], 'nao_chegou com a menor distância');
SELECT is(pg_temp.avisos(1, 'A5'), 1::bigint, 'o chofer vê só "María canceló" (A5)');
SELECT is(pg_temp.s(1), ARRAY[3, 1, 0], 'os 2 puestos voltam a Libre');
SELECT is((SELECT dados ->> 'com_llegue' FROM public.eventos
            WHERE tipo = 'apartado_fechado' AND dados ->> 'apartado_id' = pg_temp.id(1)::text), 'false',
  'apartado_fechado diz se houve Llegué');

-- ── "No estaba": só depois do [Llegué], na hora (D-089) ──────────────────────────
SELECT is(pg_temp.acao('c', 2, 'nao_estava') ->> 'erro', 'estado_mudou', 'No estaba antes do Llegué: estado_mudou');
SELECT pg_temp.ping(2, 140), pg_temp.ping(3, 140);
SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.llegue(%L)', pg_temp.id(n))) FROM generate_series(2, 3) n;
SELECT is(ARRAY[(pg_temp.a(2)).estado, (pg_temp.a(3)).estado], ARRAY['chegou', 'chegou'], 'os dois chegou');
SELECT pg_temp.acao('c', 2, 'nao_estava'), pg_temp.acao('c', 3, 'nao_estava');
SELECT is(ARRAY[(pg_temp.a(2)).resultado, (pg_temp.a(3)).resultado], ARRAY['nao_estava', 'nao_estava'],
  'No estaba logo depois do Llegué: fecha, sem esperar nada');
SELECT is(ARRAY[pg_temp.avisos(2, 'B6'), pg_temp.avisos(3, 'B6')], ARRAY[1, 1]::bigint[], 'B6 às duas');
SELECT is(pg_temp.s(3), ARRAY[3, 1, 0], 'No estaba devolve os puestos a Libre');

-- ── "No voy a poder pasar" (D-051): B10, sem falta ─────────────────────────
SELECT is(pg_temp.acao('c', 4, 'nao_vou_poder_passar') #>> '{apartado,resultado}', 'chofer_nao_pode', 'chofer_nao_pode');
SELECT is(pg_temp.avisos(4, 'B10'), 1::bigint, 'B10 à passageira');

-- ── A10 respondido ─────────────────────────────────────────────────────────
UPDATE public.apartados SET teto_em = interno.agora() - interval '1 second' WHERE id IN (pg_temp.id(5), pg_temp.id(6));
SELECT interno.vencer_prazos();
SELECT is(ARRAY[(pg_temp.a(5)).resultado, pg_temp.s(5)::text], ARRAY['vencido', '{3,1,0}'], 'teto: vencido, puestos Libres');
SELECT is(pg_temp.acao('c', 4, 'vencido_si') ->> 'erro', 'estado_mudou', 'A10 só responde apartado vencido');
SELECT is(pg_temp.acao('c', 5, 'vencido_si') #>> '{sessao,livres}', '1', 'Sí: os 2 puestos dela viram Ocupado');
SELECT is(ARRAY[(pg_temp.a(5)).resposta_vencido, pg_temp.s(5)::text], ARRAY['si', '{1,3,0}'], 'resposta gravada; livres 1, ocupados 3');
SELECT is(pg_temp.acao('c', 5, 'vencido_no') ->> 'erro', 'estado_mudou', 'responder de novo: estado_mudou');
UPDATE public.apartados SET fechado_em = interno.agora() - interval '31 minutes' WHERE id = pg_temp.id(6);
SELECT is(pg_temp.acao('c', 6, 'vencido_no') ->> 'erro', 'estado_mudou', 'depois de 30 min o A10 não vale mais');

SELECT * FROM finish();
ROLLBACK;
