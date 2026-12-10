-- PY-361 · histerese na grade da P3 (D-074; rodada 13): o carro na fronteira de duas casas
-- não vai e volta; troca de casa só quando passa da borda com folga (65% da casa).
-- Casa de 0,00225°: a de centro 9.74025 vai até 9.741375; a vizinha tem centro 9.7425.
BEGIN;
SELECT plan(8);

-- ── a conta pura ──────────────────────────────────────────────────────────────
SELECT is(interno.grade_com_folga(9.7414, -63.2025, null, null), '{"lat": 9.7425, "lng": -63.2025}'::jsonb,
  'sem casa anterior: a casa do ponto');
SELECT is(interno.grade_com_folga(9.7414, -63.2025, 9.74025, -63.2025), '{"lat": 9.74025, "lng": -63.2025}'::jsonb,
  '3 m além da borda: fica na casa anterior');
SELECT is(interno.grade_com_folga(9.7420, -63.2025, 9.74025, -63.2025), '{"lat": 9.7425, "lng": -63.2025}'::jsonb,
  '~70 m além da borda: troca');
SELECT ok((SELECT max(abs((interno.grade_com_folga(9.74025 + x, -63.2025, 9.74025, -63.2025) ->> 'lat')::float8
                          - (9.74025 + x))) * 110600 <= 165
             FROM generate_series(-0.003, 0.003, 0.0001) x),
  'a casa mostrada nunca fica a mais de ~160 m do carro');

-- ── o gatilho em posicoes_chofer ─────────────────────────────────────────────
SELECT testes.usuario('00000000-0000-0000-0361-0000000000c1', 'chofer');
SELECT testes.chamar('00000000-0000-0000-0361-0000000000c1',
  $$ SELECT public.sair_a_rodar('Centro', 'Tipuro', 'b', 2, 9.75, -63.18) $$);
CREATE FUNCTION pg_temp.ir(lat float8) RETURNS jsonb LANGUAGE sql AS $$
  INSERT INTO public.posicoes_chofer (sessao_id, chofer_id, geo, atualizado_em)
  SELECT s.id, s.chofer_id,
         extensions.st_setsrid(extensions.st_makepoint(-63.2025, lat), 4326)::extensions.geography, now()
    FROM public.sessoes_rodar s
   WHERE s.chofer_id = '00000000-0000-0000-0361-0000000000c1' AND s.estado = 'rodando'
  ON CONFLICT (sessao_id) DO UPDATE SET geo = excluded.geo, atualizado_em = excluded.atualizado_em;
  SELECT jsonb_build_object('lat', pc.grade_lat, 'lng', pc.grade_lng)
    FROM public.posicoes_chofer pc
   WHERE pc.chofer_id = '00000000-0000-0000-0361-0000000000c1' $$;

SELECT is(pg_temp.ir(9.7410) ->> 'lat', '9.74025', 'primeira posição: a casa do ponto');
SELECT is(pg_temp.ir(9.7414) ->> 'lat', '9.74025', 'passou da borda por pouco: não troca');
SELECT is(pg_temp.ir(9.7420) ->> 'lat', '9.7425', 'passou com folga: troca');
SELECT is(pg_temp.ir(9.7412) ->> 'lat', '9.7425', 'voltou um pouco para trás: não volta de casa');

SELECT * FROM finish();
ROLLBACK;
