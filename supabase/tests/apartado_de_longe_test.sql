-- PY-306 · D-075: "José no se ha acercado", teto de 30 min e falta com margem de 10%.
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(9);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0306-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.74 + n / 100.0, -63.18, 3000) FROM generate_series(1, 3) n;
CREATE FUNCTION pg_temp.apartar(n int) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE b uuid := testes.busca(pg_temp.u('a' || n), 9.74 + n / 100.0, -63.18);
BEGIN
  PERFORM testes.chamar(pg_temp.u('c' || n), format('SELECT public.responder_pedido(%L, ''si'')',
    testes.chamar(pg_temp.u('a' || n), format('SELECT public.apartar(%L, %L, 1)', b, pg_temp.u('c' || n)))
      #>> '{pedido,id}'));
  RETURN (SELECT id FROM public.apartados WHERE passageiro_id = pg_temp.u('a' || n));
END $$;
CREATE TEMP TABLE ap AS SELECT n, pg_temp.apartar(n) AS id FROM generate_series(1, 3) n;
CREATE FUNCTION pg_temp.id(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM ap WHERE ap.n = $1 $$;
CREATE FUNCTION pg_temp.a(n int) RETURNS public.apartados LANGUAGE sql AS $$
  SELECT * FROM public.apartados WHERE id = pg_temp.id($1) $$;
CREATE FUNCTION pg_temp.sair(n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('a' || n),
    format('SELECT public.acao_apartado(%L, ''cancelar'', ''sem_aproximacao'')', pg_temp.id(n))) $$;
CREATE FUNCTION pg_temp.ping(n int, m float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.ping(%s, -63.18, 20, 10, %L, false)',
                                                   9.74 + n / 100.0 - m / 110600.0, interno.agora())) $$;

SELECT ok(pg_temp.id(1) IS NOT NULL AND (pg_temp.a(1)).estado = 'ativo', 'aparta um carro a 3 km (D-075)');
SELECT is(round(extract(epoch FROM (pg_temp.a(1)).teto_em - (pg_temp.a(1)).aceito_em) / 60)::int, 30,
  'teto do apartado: 30 min');

-- 1: vem chegando, mas depois fica 4 min sem cair 50 m (pinga sempre, então não é sinal)
SELECT pg_temp.ping(1, 2900);
SELECT testes.avancar(60);
SELECT is(pg_temp.sair(1) ->> 'erro', 'estado_mudou', 'com 1 min sem se aproximar ainda não pode sair');
SELECT testes.avancar(60);  SELECT pg_temp.ping(1, 2880);
SELECT testes.avancar(60);  SELECT pg_temp.ping(1, 2890);
SELECT testes.avancar(60);  SELECT pg_temp.ping(1, 2885);
SELECT testes.avancar(5);
SELECT ok((pg_temp.sair(1) ->> 'ok')::boolean, '4 min sem cair 50 m: sai com "no se ha acercado"');
SELECT is((pg_temp.a(1)).resultado, 'sem_aproximacao', 'resultado sem_aproximacao');
SELECT is((SELECT count(*) FROM public.faltas WHERE apartado_id = pg_temp.id(1)), 0::bigint, 'sem falta para ninguém');

-- 2: chofer sem ping há 2 min
SELECT testes.avancar(-245);
UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() - interval '121 seconds'
 WHERE chofer_id = pg_temp.u('c2') AND estado = 'rodando';
UPDATE public.apartados SET ultima_queda_em = interno.agora() WHERE id = pg_temp.id(2);
SELECT ok((pg_temp.sair(2) ->> 'ok')::boolean, 'carro sem sinal há 2 min: também sai');

-- falta de D-049 com margem max(100 m, 10%): menor 2000 m, toque a 2150 m não conta; a 2250 conta
UPDATE public.apartados SET resultado = 'nao_chegou', estado = 'fechado', fechado_em = now(),
       menor_distancia_m = 2000, dist_no_toque_m = 2150, trocou_sentido = false, ping_idade_no_toque_s = 5
 WHERE id = pg_temp.id(3);
UPDATE public.usuarios SET teste = false WHERE id IN (pg_temp.u('c3'), pg_temp.u('a3'));
SELECT is((SELECT conta_falta FROM painel.faltas_chofer WHERE apartado_id = pg_temp.id(3)), false,
  'longe (menor 2 km): afastar 150 m não é falta (margem 200 m)');
UPDATE public.apartados SET dist_no_toque_m = 2250 WHERE id = pg_temp.id(3);
SELECT is((SELECT conta_falta FROM painel.faltas_chofer WHERE apartado_id = pg_temp.id(3)), true,
  'afastar 250 m de 2 km é falta');

SELECT * FROM finish();
ROLLBACK;
