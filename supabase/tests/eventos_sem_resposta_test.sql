-- PY-224 · sigues_rodando e vencido_resposta com resposta 'nenhuma' (spec §6)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(7);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0224-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.74 + n / 100.0, -63.18, 300) FROM generate_series(1, 2) n;
CREATE FUNCTION pg_temp.ses(n int) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c' || $1) AND estado = 'rodando' $$;
CREATE FUNCTION pg_temp.apartar(n int) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE b uuid := testes.busca(pg_temp.u('a' || n), 9.74 + n / 100.0, -63.18);
BEGIN
  PERFORM testes.chamar(pg_temp.u('c' || n), format('SELECT public.responder_pedido(%L, ''si'')',
    testes.chamar(pg_temp.u('a' || n), format('SELECT public.apartar(%L, %L, 1)', b, pg_temp.u('c' || n)))
      #>> '{pedido,id}'));
  RETURN (SELECT id FROM public.apartados WHERE passageiro_id = pg_temp.u('a' || n));
END $$;
CREATE FUNCTION pg_temp.ev(tipo text, chofer text) RETURNS SETOF jsonb LANGUAGE sql AS $$
  SELECT dados FROM public.eventos WHERE ts >= now() AND tipo = $1 AND usuario_id = pg_temp.u($2) ORDER BY id $$;

-- ── A10: c1 não responde em 30 min; c2 responde ────────────────────────────
CREATE TEMP TABLE ap AS SELECT n, pg_temp.apartar(n) AS id FROM generate_series(1, 2) n;
UPDATE public.apartados SET teto_em = interno.agora() - interval '1 second' WHERE id IN (SELECT id FROM ap);
SELECT interno.vencer_prazos();
SELECT testes.chamar(pg_temp.u('c2'), format('SELECT public.acao_apartado(%L, ''vencido_no'')', (SELECT id FROM ap WHERE n = 2)));
SELECT interno.registrar_sem_resposta();
SELECT is((SELECT count(*) FROM pg_temp.ev('vencido_resposta', 'c1')), 0::bigint, 'A10 ainda dentro dos 30 min: nada');
SELECT testes.avancar(30 * 60 + 1);
SELECT interno.registrar_sem_resposta();
SELECT interno.registrar_sem_resposta();
SELECT is((SELECT jsonb_agg(d) FROM pg_temp.ev('vencido_resposta', 'c1') d),
  jsonb_build_array(jsonb_build_object('apartado_id', (SELECT id FROM ap WHERE n = 1), 'resposta', 'nenhuma', 'puestos', 1)),
  'A10 sem resposta em 30 min: nenhuma, uma vez só');
SELECT is((SELECT jsonb_agg(d ->> 'resposta') FROM pg_temp.ev('vencido_resposta', 'c2') d),
  '["no"]'::jsonb, 'quem respondeu No não ganha nenhuma');


-- ── A9: c1 não responde; c2 responde [Sí] ─────────────────────────────────
SELECT interno.avisar(pg_temp.u('c1'), 'A9', pg_temp.ses(1), 1, interno.agora() + interval '10 minutes', '{"motivo":"parado"}');
SELECT interno.avisar(pg_temp.u('c2'), 'A9', pg_temp.ses(2), 1, interno.agora() + interval '10 minutes', '{"motivo":"silencios"}');
SELECT testes.chamar(pg_temp.u('c2'), $$SELECT public.atualizar_rodar('sigues', '{"motivo":"silencios"}')$$);
SELECT interno.registrar_sem_resposta();
SELECT is((SELECT count(*) FROM pg_temp.ev('sigues_rodando', 'c1')), 0::bigint, 'A9 ainda valendo: nada');
SELECT testes.avancar(601);
SELECT interno.registrar_sem_resposta();
SELECT is((SELECT jsonb_agg(d - 'aviso_id') FROM pg_temp.ev('sigues_rodando', 'c1') d),
  '[{"motivo": "parado", "resposta": "nenhuma"}]'::jsonb, 'A9 vencido sem resposta: nenhuma, com o motivo');
SELECT is((SELECT jsonb_agg(d ->> 'resposta') FROM pg_temp.ev('sigues_rodando', 'c2') d),
  '["si"]'::jsonb, 'quem respondeu Sí não ganha nenhuma');
SELECT interno.registrar_sem_resposta();
SELECT is((SELECT count(*) FROM pg_temp.ev('sigues_rodando', 'c1')), 1::bigint, 'o cron de novo não repete');

SELECT * FROM finish();
ROLLBACK;
