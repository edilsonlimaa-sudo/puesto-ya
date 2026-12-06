-- PY-205 · apagar conta: recusa com pendência; nada com o telefone depois; eventos anônimos (spec C6, §7.3)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(13);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0205-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 300);
CREATE TEMP TABLE ap AS SELECT NULL::uuid AS id;
UPDATE ap SET id = (
  SELECT (testes.chamar(pg_temp.u('c1'), format('SELECT public.responder_pedido(%L, ''si'')',
    testes.chamar(pg_temp.u('a1'), format('SELECT public.apartar(%L, %L, 1)',
      testes.busca(pg_temp.u('a1'), 9.75, -63.18), pg_temp.u('c1'))) #>> '{pedido,id}')) #>> '{apartado,id}')::uuid);
CREATE TEMP TABLE tel AS SELECT id, telefone FROM public.usuarios WHERE id IN (pg_temp.u('c1'), pg_temp.u('a1'));
INSERT INTO public.otp_envios (telefone, instalacao_id, canal, estado)
SELECT telefone, 'inst-205', 'sms', 'enviado' FROM tel;
CREATE FUNCTION pg_temp.apagar(x text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(x), 'SELECT public.apagar_conta()') $$;
CREATE FUNCTION pg_temp.rastro(x text) RETURNS bigint LANGUAGE sql AS $$
  SELECT (SELECT count(*) FROM public.usuarios WHERE telefone = (SELECT telefone FROM tel WHERE id = pg_temp.u(x)))
       + (SELECT count(*) FROM auth.users WHERE id = pg_temp.u(x))
       + (SELECT count(*) FROM public.otp_envios WHERE telefone = (SELECT telefone FROM tel WHERE id = pg_temp.u(x)))
       + (SELECT count(*) FROM public.eventos WHERE usuario_id = pg_temp.u(x)) $$;

-- com pendência: recusa
SELECT is(pg_temp.apagar('c1') ->> 'erro', 'rodando', 'chofer rodando com apartado: rodando');
SELECT is(pg_temp.apagar('a1') ->> 'erro', 'rodando', 'passageira com apartado ativo: rodando');
SELECT is(interno.apagar_conta_por_telefone((SELECT telefone FROM tel WHERE id = pg_temp.u('a1'))),
  'A conta está rodando ou com pedido/apartado aberto. Tente de novo mais tarde.', 'K-9 também recusa com pendência');

-- termina: ela se subiu, ele deixa de rodar
SELECT testes.chamar(pg_temp.u('a1'), format('SELECT public.acao_apartado(%L, ''ja_subi'')', (SELECT id FROM ap)));
SELECT ok(pg_temp.rastro('c1') > 0, 'antes de apagar, o chofer tem rastro');
SELECT is(pg_temp.apagar('c1') ->> 'erro', 'rodando', 'ainda rodando: rodando');
SELECT testes.chamar(pg_temp.u('c1'), 'SELECT public.deixar_de_rodar(true)');

-- chofer apaga pelo app (suspenso também pode)
UPDATE public.usuarios SET suspenso = true WHERE id = pg_temp.u('c1');
SELECT is(pg_temp.apagar('c1') ->> 'ok', 'true', 'chofer suspenso, sem pendência: apagado');
SELECT is(pg_temp.rastro('c1'), 0::bigint, 'nenhuma linha com o telefone dele; eventos sem o usuario_id');
SELECT is((SELECT count(*) FROM public.carros WHERE chofer_id = pg_temp.u('c1')), 0::bigint, 'carro apagado');
SELECT is((SELECT chofer_id FROM public.apartados WHERE id = (SELECT id FROM ap)), NULL, 'o apartado fica, sem o chofer');
SELECT ok(EXISTS (SELECT 1 FROM public.eventos WHERE ts >= now() AND tipo = 'conta_apagada' AND dados = '{"origem": "app"}' AND usuario_id IS NULL),
  'evento conta_apagada (app), anônimo');

-- passageira pelo K-9
SELECT is(interno.apagar_conta_por_telefone((SELECT telefone FROM tel WHERE id = pg_temp.u('a1'))), 'Conta apagada.',
  'K-9 apaga pelo telefone');
SELECT is(pg_temp.rastro('a1'), 0::bigint, 'nenhuma linha com o telefone dela');
SELECT is(interno.apagar_conta_por_telefone('+584160000000'), 'Nenhuma conta com esse telefone (use +58…).',
  'telefone desconhecido: avisa');

SELECT * FROM finish();
ROLLBACK;
