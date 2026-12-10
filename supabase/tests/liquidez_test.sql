-- PY-220 · foto_liquidez (arq §2.7, §5; D-033)
BEGIN;
DELETE FROM public.sessoes_rodar;
DELETE FROM public.liquidez;  -- o cron do banco local já pode ter tirado fotos de verdade
SELECT plan(6);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0220-0000000000%s', x)::uuid $$;
-- 3 carros na mesma célula (2 para Tipuro, 1 para Centro), 1 longe, 1 de teste, 1 com GPS simulado, 1 sem sinal
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.7500, -63.1800, 100);
SELECT testes.chofer_vindo(pg_temp.u('c2'), 9.7500, -63.1801, 100);
SELECT testes.chofer_vindo(pg_temp.u('c3'), 9.7500, -63.1802, 100, 'Centro');
SELECT testes.chofer_vindo(pg_temp.u('c4'), 9.8000, -63.1000, 100);
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.7500, -63.1800, 100) FROM generate_series(5, 7) n;
UPDATE public.usuarios SET teste = true WHERE id = pg_temp.u('c5');
UPDATE public.sessoes_rodar SET gps_simulado = true WHERE chofer_id = pg_temp.u('c6');
UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() - interval '41 seconds' WHERE chofer_id = pg_temp.u('c7');
CREATE TEMP TABLE cel AS SELECT extensions.st_geohash(geo::extensions.geometry, 6) AS c
  FROM public.posicoes_chofer WHERE chofer_id = pg_temp.u('c1');

SELECT interno.foto_liquidez();
SELECT is((SELECT ARRAY[carros_rodando::text, carros_por_trayecto::text] FROM public.liquidez WHERE celula = (SELECT c FROM cel)),
  ARRAY['3', jsonb_build_object(testes.trayecto() || '_a', 1, testes.trayecto() || '_b', 2)::text],
  'célula com 3 carros vivos: 2 indo para Tipuro e 1 para Centro, pela chave do trayecto canônico');
SELECT is((SELECT count(*) FROM public.liquidez), 2::bigint, 'duas células com carro');
SELECT ok((SELECT bool_and(extract(minute from foto_em)::int % 5 = 0 AND extract(second from foto_em) = 0) FROM public.liquidez),
  'foto_em truncado a 5 min');

-- duas fotos no mesmo intervalo não duplicam
SELECT testes.avancar(1);
SELECT lives_ok($$ SELECT interno.foto_liquidez() $$, 'segunda foto no mesmo intervalo não quebra');
SELECT is((SELECT count(*) FROM public.liquidez), 2::bigint, 'e não duplica');
SELECT ok(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'liquidez' AND schedule = '*/5 * * * *'), 'cron de 5 min');

SELECT * FROM finish();
ROLLBACK;
