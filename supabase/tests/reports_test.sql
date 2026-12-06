-- PY-200 · reportar (arq §4.2; D-020; spec C7)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(13);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0200-0000000000%s', x)::uuid $$;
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
SELECT testes.usuario(pg_temp.u('f9'), 'passageiro', 'Ana');
CREATE FUNCTION pg_temp.rep(quem text, n int, motivo text, texto text default null) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(quem), format('SELECT public.reportar(%L, %L, %L)',
                                               (SELECT id FROM ap WHERE ap.n = $2), motivo, texto)) $$;

-- o chofer 1 fechou "se subió" (B8): ela contesta
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.acao_apartado(%L, ''subiu'')', (SELECT id FROM ap WHERE n = 1)));

SELECT is(pg_temp.rep('f9', 1, 'outro') ->> 'erro', 'estado_mudou', 'quem não fez parte do apartado não reporta');
SELECT is(pg_temp.rep('c1', 1, 'letreiro_falso') #>> '{erro}', 'invalido', 'chofer só tem "Me trató mal" e "Otro"');
SELECT is(pg_temp.rep('a2', 2, 'marcou_que_subi') #>> '{erro}', 'invalido',
  '"Marcó que me subí" só quando o chofer fechou como subiu');
SELECT is(pg_temp.rep('a1', 1, 'outro', repeat('x', 301)) #>> '{erro}', 'invalido', 'texto com mais de 300: invalido');

CREATE TEMP TABLE r1 AS SELECT pg_temp.rep('a1', 1, 'marcou_que_subi', '  No me monté.  ') AS r;
SELECT ok((SELECT r ->> 'report_id' FROM r1) IS NOT NULL, 'report criado');
SELECT is((SELECT ARRAY[autor_id::text, contra_usuario_id::text, motivo, texto, revisado::text] FROM public.reports
            WHERE id = (SELECT (r ->> 'report_id')::uuid FROM r1)),
  ARRAY[pg_temp.u('a1')::text, pg_temp.u('c1')::text, 'marcou_que_subi', 'No me monté.', 'false'],
  'autor, contra quem (o chofer), motivo e texto aparado');
SELECT ok((SELECT subida_contestada FROM public.apartados WHERE id = (SELECT id FROM ap WHERE n = 1)),
  'marcou_que_subi marca subida_contestada');
SELECT is((SELECT dados FROM public.eventos WHERE ts >= now() AND tipo = 'report_criado' AND usuario_id = pg_temp.u('a1')),
  jsonb_build_object('report_id', (SELECT id FROM public.reports WHERE autor_id = pg_temp.u('a1')), 'motivo', 'marcou_que_subi', 'apartado_id', (SELECT id FROM ap WHERE n = 1), 'contra_usuario_id', pg_temp.u('c1')),
  'evento report_criado');
SELECT is(pg_temp.rep('a1', 1, 'outro') ->> 'erro', 'ja_reportado', 'segundo report do mesmo apartado: ja_reportado');

-- o chofer também pode reportar a mesma viagem; com o apartado ainda ativo também vale
SELECT ok(pg_temp.rep('c1', 1, 'me_tratou_mal') ? 'report_id', 'o outro lado reporta a mesma viagem');
SELECT ok(pg_temp.rep('a2', 2, 'carro_nao_confere', '') ? 'report_id', 'apartado ativo: reporta; texto vazio vira null');
SELECT is((SELECT texto FROM public.reports WHERE autor_id = pg_temp.u('a2')), NULL, 'texto vazio guardado como null');

-- retenção: 90 dias
UPDATE public.reports SET criado_em = interno.agora() - interval '91 days' WHERE autor_id = pg_temp.u('c1');
SELECT interno.reter_dados();
SELECT is((SELECT count(*) FROM public.reports WHERE autor_id IN (pg_temp.u('a1'), pg_temp.u('c1'), pg_temp.u('a2'))),
  2::bigint, 'report de 91 dias apagado na retenção');

SELECT * FROM finish();
ROLLBACK;
