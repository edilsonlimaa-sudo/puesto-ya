-- PY-108 · estado_atual completo: P4, P5, CH2/CH3, com_viagens e sem_ping (spec §1.4; arq §4.2)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(10);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0108-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.estado(quem text, viagens boolean default false) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(quem), format('SELECT public.estado_atual(%L)', viagens)) $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.75, -63.18, 400 + 100 * n) FROM generate_series(1, 2) n;
CREATE TEMP TABLE bs AS SELECT n, testes.busca(pg_temp.u('a' || n), 9.75, -63.18) AS b FROM generate_series(1, 2) n;

-- passageira com pedido aberto → P4; chofer com o pedido → CH2 (sem o nome dela)
CREATE TEMP TABLE p1 AS SELECT (testes.chamar(pg_temp.u('a1'), format('SELECT public.apartar(%L, %L, 1)',
  (SELECT b FROM bs WHERE n = 1), pg_temp.u('c1'))) #>> '{pedido,id}')::uuid AS id;
SELECT is(pg_temp.estado('a1') #>> '{pedido,estado}', 'criado', 'passageira reaberta no meio de um pedido: pedido (P4)');
SELECT is((pg_temp.estado('c1') -> 'pedido') - 'id'::text - 'expira_em'::text - 'seq'::text - 'recibo_em'::text,
  '{"estado":"criado","cuantos":1,"distancia_m":500,"repostado":false,"referencia":"frente a la panadería","esquina_nome":"Av. Orinoco con Av. Juncal","viagens":null,"cuenta_nueva":true,"lat":9.75,"lng":-63.18}'::jsonb,
  'chofer: o pedido aberto, sem o nome da passageira (CH2)');

-- Sí → apartado: passageira na P5, chofer com o cartão "Te espera María"
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.responder_pedido(%L, ''si'')', (SELECT id FROM p1)));
CREATE TEMP TABLE e AS SELECT pg_temp.estado('a1') AS r;
SELECT is((SELECT jsonb_build_array(r -> 'pedido', r #>> '{apartado,estado}', r #>> '{apartado,carro,placa}') FROM e),
  '[null, "ativo", "AB123CD"]'::jsonb, 'reaberta no meio de um apartado: apartado com o carro e a placa (P5)');
SELECT is(pg_temp.estado('c1') #>> '{apartados,0,nome}', 'María', 'chofer: apartados ativos com o nome (depois do Sí)');
SELECT is(pg_temp.estado('c1') #>> '{sessao,apartados_n}', '1', 'sessão com o apartado');

-- com_viagens: as últimas 24 h, com o nome do outro
SELECT testes.chamar(pg_temp.u('a1'), format('SELECT public.acao_apartado(%L, ''ja_subi'')',
  (SELECT id FROM public.apartados WHERE pedido_id = (SELECT id FROM p1))));
SELECT is(pg_temp.estado('a1', true) #>> '{viagens,0,nome}', 'José', 'com_viagens: o apartado de hoje, com o nome do chofer');
SELECT is((pg_temp.estado('a1', true) #> '{viagens,0}') - ARRAY['apartado_id','aceito_em','fechado_em','resultado','esquina_nome','nome']::text[],
  '{"modelo": "Corsa", "cor": "gris", "placa": "AB123CD"}'::jsonb, 'viagem da passageira traz o carro do chofer (C7)');
SELECT ok(NOT (pg_temp.estado('a1') ? 'viagens'), 'sem com_viagens, sem a lista');

-- chofer com o último ping há > 30 min: o estado_atual o põe fora (sem_ping)
UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() - interval '31 minutes'
 WHERE chofer_id = pg_temp.u('c2');
SELECT is(pg_temp.estado('c2') #>> '{sessao,estado}', 'fora', 'ping > 30 min: fora');
SELECT is(pg_temp.estado('c2') #>> '{sessao,motivo_fim}', 'sem_ping', '... com motivo sem_ping (faixa da CH1)');

SELECT * FROM finish();
ROLLBACK;
