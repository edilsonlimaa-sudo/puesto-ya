-- PY-173 · A11 aos 60 s sem ping e encerrar_sem_ping aos 30 min (arq §4.7, §5; D-058)
-- PY-179 · A9 por 20 min parado, no máximo 1 vez por parada (spec §3.1; D-040)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(17);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0173-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.74 + n / 100.0, -63.18, 300) FROM generate_series(1, 3) n;
CREATE FUNCTION pg_temp.ses(n int) RETURNS public.sessoes_rodar LANGUAGE sql AS $$
  SELECT * FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c' || $1) ORDER BY iniciou_em DESC LIMIT 1 $$;
CREATE FUNCTION pg_temp.ping(n int, vel float8 default 0) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c' || n), format('SELECT public.ping(%s, -63.18, %s, 10, %L, false)',
                                                   9.74 + n / 100.0 - 300 / 110600.0, vel, interno.agora())) $$;
CREATE FUNCTION pg_temp.avisos(n int, tipo text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.fila_push f WHERE f.tipo = $2 AND f.usuario_id = pg_temp.u('c' || $1) $$;

-- o 2 tem uma passageira esperando
SELECT testes.chamar(pg_temp.u('c2'), format('SELECT public.responder_pedido(%L, ''si'')',
  testes.chamar(pg_temp.u('a2'), format('SELECT public.apartar(%L, %L, 1)',
    testes.busca(pg_temp.u('a2'), 9.76, -63.18), pg_temp.u('c2'))) #>> '{pedido,id}'));

-- ── A11 (PY-173) ───────────────────────────────────────────────────────────
-- chofer_vindo deixa o último ping 5 s atrás; o 3 continua pingando
SELECT testes.avancar(54);
SELECT pg_temp.ping(3);
SELECT interno.vencer_prazos();
SELECT is(pg_temp.avisos(1, 'A11'), 0::bigint, '59 s sem ping: nada');
SELECT testes.avancar(2);
SELECT interno.vencer_prazos();
SELECT interno.vencer_prazos();
SELECT is(ARRAY[pg_temp.avisos(1, 'A11'), pg_temp.avisos(3, 'A11')], ARRAY[1, 0]::bigint[], '61 s sem ping: A11 uma vez, só para quem parou de pingar');
SELECT is((SELECT vence_em FROM public.fila_push WHERE tipo = 'A11' AND usuario_id = pg_temp.u('c1')),
  (pg_temp.ses(1)).ultimo_ping_em + interval '30 minutes', 'A11 vale até a sessão cair');
SELECT is((SELECT dados FROM public.eventos WHERE ts >= now() AND tipo = 'aviso_sem_ping' AND usuario_id = pg_temp.u('c1')),
  '{"segundos_sem_ping": 61, "voltou": false}'::jsonb, 'evento aviso_sem_ping');

SELECT testes.avancar(9);
SELECT pg_temp.ping(1);
SELECT is((pg_temp.ses(1)).aviso_sem_ping_em, NULL, 'o ping limpa o aviso');
SELECT is((SELECT dados FROM public.eventos WHERE ts >= now() AND tipo = 'aviso_sem_ping' AND usuario_id = pg_temp.u('c1')),
  '{"segundos_sem_ping": 61, "voltou": true, "voltou_apos_s": 9}'::jsonb, 'o próximo ping preenche o voltou');
SELECT testes.avancar(61);
SELECT interno.vencer_prazos();
SELECT is(pg_temp.avisos(1, 'A11'), 2::bigint, 'nova queda: novo A11');

-- ── encerrar_sem_ping (PY-173): 30 min sem ping → fora ─────────────────────
-- o 2 está sem ping desde o início (5 s antes do primeiro avancar): 54 + 2 + 9 + 61 = 126 s atrás + 5
SELECT testes.avancar(30 * 60 - 131 - 1);
SELECT interno.encerrar_sem_ping();
SELECT is((pg_temp.ses(2)).estado, 'rodando', '29:59 sem ping: ainda rodando');
SELECT testes.avancar(2);
SELECT interno.encerrar_sem_ping();
SELECT is(ARRAY[(pg_temp.ses(2)).estado, (pg_temp.ses(2)).motivo_fim], ARRAY['fora', 'sem_ping'], '30:01 sem ping: fora (sem_ping)');
SELECT is((SELECT resultado FROM public.apartados WHERE chofer_id = pg_temp.u('c2')), 'chofer_parou',
  'apartado ativo fecha como chofer_parou');
SELECT is((SELECT count(*) FROM public.fila_push WHERE tipo = 'B7' AND usuario_id = pg_temp.u('a2')), 1::bigint, 'B7 à passageira');
SELECT ok(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'encerrar-sem-ping' AND schedule = '* * * * *'),
  'cron encerrar-sem-ping de 1 min');

-- ── A9 por parado (PY-179) ─────────────────────────────────────────────────
-- o 3 está parado (vel 0) desde o primeiro ping deste teste
UPDATE public.posicoes_chofer SET parado_desde = interno.agora() - interval '19 minutes 50 seconds'
 WHERE sessao_id = (pg_temp.ses(3)).id;
SELECT testes.avancar(5);
SELECT pg_temp.ping(3);
SELECT is(pg_temp.avisos(3, 'A9'), 0::bigint, '19:55 parado: nada');
SELECT testes.avancar(10);
SELECT pg_temp.ping(3);
SELECT is((SELECT envelope -> 'dados' FROM public.fila_push WHERE tipo = 'A9' AND usuario_id = pg_temp.u('c3')),
  '{"motivo": "parado"}'::jsonb, '20 min parado: A9 (parado)');
SELECT testes.avancar(10);
SELECT pg_temp.ping(3);
SELECT interno.contar_silencio((pg_temp.ses(3)).id) FROM generate_series(1, 3);
SELECT is(pg_temp.avisos(3, 'A9'), 1::bigint, 'na mesma parada a A9 não volta, nem por silêncios');

-- andou e parou de novo: nova parada, nova A9
SELECT testes.avancar(10);
SELECT pg_temp.ping(3, 30);
SELECT testes.avancar(10);
SELECT pg_temp.ping(3, 0);
SELECT testes.avancar(20 * 60);
SELECT pg_temp.ping(3, 0);
SELECT is(pg_temp.avisos(3, 'A9'), 2::bigint, 'nova parada: a A9 volta uma vez');
SELECT interno.contar_silencio((pg_temp.ses(3)).id) FROM generate_series(1, 3);
SELECT is(pg_temp.avisos(3, 'A9'), 2::bigint, 'e os silêncios não repetem nesta parada');

SELECT * FROM finish();
ROLLBACK;
