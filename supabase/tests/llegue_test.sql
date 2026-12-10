-- PY-335 · D-089: [Llegué] do chofer, sem cronômetro e sem faltas (arq §4.3, §4.4, §4.7)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(18);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0335-0000000000%s', x)::uuid $$;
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
CREATE FUNCTION pg_temp.id(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM ap WHERE ap.n = $1 $$;
CREATE FUNCTION pg_temp.ping(n int, m float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.ping(%s, -63.18, 20, 10, %L, false)',
                                                   9.74 + n / 100.0 - m / 110600.0, interno.agora())) $$;
CREATE FUNCTION pg_temp.a(n int) RETURNS public.apartados LANGUAGE sql AS $$
  SELECT * FROM public.apartados WHERE id = pg_temp.id($1) $$;
CREATE FUNCTION pg_temp.llegue(n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.llegue(%L)', pg_temp.id(n))) $$;
CREATE FUNCTION pg_temp.acao(quem text, n int, acao text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(quem || n), format('SELECT public.acao_apartado(%L, %L)', pg_temp.id(n), acao)) $$;
CREATE FUNCTION pg_temp.avisos(n int, tipo text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.fila_push f WHERE f.tipo = $2 AND f.envelope ->> 'entidade_id' = pg_temp.id($1)::text $$;
CREATE FUNCTION pg_temp.pode(n int) RETURNS boolean LANGUAGE sql AS $$
  SELECT (interno.apartado_para_chofer(pg_temp.a($1)) ->> 'pode_llegar')::boolean $$;

-- longe do pino (300 m > llegue_max_m = 250): sem botão e o servidor recusa
SELECT testes.avancar(10);
SELECT pg_temp.ping(1, 300), pg_temp.ping(2, 300);
SELECT is(ARRAY[(pg_temp.a(1)).estado, pg_temp.pode(1)::text], ARRAY['perto', 'false'], 'a 300 m: perto, sem [Llegué]');
SELECT is(pg_temp.llegue(1) ->> 'erro', 'longe', '[Llegué] a 300 m: longe');
SELECT is(pg_temp.acao('c', 1, 'nao_estava') ->> 'erro', 'estado_mudou', '"No estaba" antes do Llegué: recusado');

-- a 140 m o GPS não inicia nada (sem chegando, sem B5, sem A6)
SELECT testes.avancar(5);
SELECT pg_temp.ping(1, 140), pg_temp.ping(2, 200);
SELECT is(ARRAY[(pg_temp.a(1)).estado, pg_temp.avisos(1, 'B5')::text, pg_temp.pode(1)::text],
  ARRAY['perto', '0', 'true'], 'a 140 m: continua perto, sem aviso; [Llegué] liberado');

-- [Llegué]
SELECT testes.avancar(5);
SELECT is(pg_temp.llegue(1) #>> '{apartado,estado}', 'chegou', '[Llegué] a 140 m: chegou');
SELECT is((pg_temp.a(1)).chegou_em, interno.agora(), 'chegou_em = hora do toque');
SELECT is((SELECT ARRAY[envelope #>> '{dados,nome_chofer}', envelope #>> '{dados,placa}'] FROM public.fila_push
            WHERE tipo = 'B5' AND envelope ->> 'entidade_id' = pg_temp.id(1)::text),
  ARRAY['José', 'AB123CD'], 'B5 "José llegó" com o carro');
SELECT is(pg_temp.llegue(1) #>> '{apartado,estado}', 'chegou', 'repetir o [Llegué] é idempotente');
SELECT is(pg_temp.avisos(1, 'B5'), 1::bigint, '... sem segundo B5');
SELECT is((SELECT dados ->> 'distancia_m' FROM public.eventos WHERE ts >= now() AND tipo = 'apartado_llegue'
            AND dados ->> 'apartado_id' = pg_temp.id(1)::text), '140', 'evento apartado_llegue com a distância');

-- quanto esperar é do chofer: nem o teto nem o cron fecham depois do Llegué
SELECT pg_temp.llegue(2);
SELECT testes.avancar(45 * 60);
SELECT pg_temp.ping(1, 100), pg_temp.ping(2, 100);
SELECT interno.vencer_prazos();
SELECT is(ARRAY[(pg_temp.a(1)).estado, (pg_temp.a(2)).estado], ARRAY['chegou', 'chegou'],
  '45 min depois do Llegué: o cron não fecha (sem tolerância nem teto)');

-- 1: "No estaba" na hora, sem falta nenhuma
SELECT is(pg_temp.acao('c', 1, 'nao_estava') #>> '{apartado,resultado}', 'nao_estava', '"No estaba" depois do Llegué');
SELECT is(pg_temp.avisos(1, 'B6'), 1::bigint, 'B6 a ela');
SELECT hasnt_table('public', 'faltas', 'D-089: sem tabela de faltas');

-- 2: foi embora sem marcar nada → chofer_saiu, A10 a ele, nada a ela
SELECT testes.avancar(5);
SELECT pg_temp.ping(2, 380);
SELECT is((pg_temp.a(2)).estado, 'chegou', 'a 380 m depois do Llegué: ainda chegou');
SELECT testes.avancar(5);
SELECT pg_temp.ping(2, 450);
SELECT is(ARRAY[(pg_temp.a(2)).resultado, pg_temp.avisos(2, 'A10')::text, pg_temp.avisos(2, 'B9')::text],
  ARRAY['chofer_saiu', '1', '0'], 'a 450 m: chofer_saiu, A10 ao chofer, sem B9 a ela');
SELECT is(pg_temp.acao('c', 2, 'vencido_si') #>> '{apartado,resposta_vencido}', 'si', 'A10 Sí também no chofer_saiu');
SELECT is((SELECT ARRAY[livres, ocupados, apartados_n]::int[] FROM public.sessoes_rodar
            WHERE chofer_id = pg_temp.u('c2') AND estado = 'rodando'),
  ARRAY[2, 2, 0], 'Sí: o puesto dela vira Ocupado (já tinha 1 ocupado)');

SELECT * FROM finish();
ROLLBACK;
