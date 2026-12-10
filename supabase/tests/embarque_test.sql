-- PY-309 · D-077: pino exato e modo embarque. Fora das condições, nada sai.
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(25);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0309-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 2000);
SELECT testes.usuario(pg_temp.u('a2'), 'passageiro');
-- o pino que ela marcou fica a ~20 m da grade (9.75, -63.18)
CREATE TEMP TABLE b AS SELECT testes.busca(pg_temp.u('a1'), 9.75012, -63.18013) AS id;
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.responder_pedido(%L, ''si'')',
         testes.chamar(pg_temp.u('a1'), format('SELECT public.apartar(%L, %L, 1)', (SELECT id FROM b),
                                               pg_temp.u('c1'))) #>> '{pedido,id}'));
CREATE FUNCTION pg_temp.a() RETURNS public.apartados LANGUAGE sql AS $$
  SELECT * FROM public.apartados WHERE passageiro_id = pg_temp.u('a1') ORDER BY aceito_em DESC LIMIT 1 $$;
CREATE FUNCTION pg_temp.ping(m float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.ping(%s, -63.18, 20, 10, %L, false)',
                                               9.75 - m / 110600.0, interno.agora())) $$;
CREATE FUNCTION pg_temp.pos(quem text, lat float8, lng float8, prec float8 DEFAULT 10) RETURNS jsonb
LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(quem), format('SELECT public.posicao_embarque(%L, %s, %s, %s)',
                                               (pg_temp.a()).id, coalesce(lat::text, 'null'),
                                               coalesce(lng::text, 'null'), prec)) $$;
CREATE FUNCTION pg_temp.msgs() RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM realtime.messages
   WHERE topic = 'usuario:' || pg_temp.u('c1') AND event = 'embarque' $$;
CREATE FUNCTION pg_temp.llegue() RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.llegue(%L)', (pg_temp.a()).id)) $$;

-- pino exato
SELECT is(round(extensions.st_y((SELECT esquina_exata FROM public.buscas WHERE id = (SELECT id FROM b))::extensions.geometry)::numeric, 5),
  9.75012, 'a busca guarda o pino exato');
SELECT is(round(extensions.st_y((SELECT esquina FROM public.buscas WHERE id = (SELECT id FROM b))::extensions.geometry)::numeric, 5),
  9.75000, 'a esquina continua na grade');
SELECT is(round(extensions.st_x((pg_temp.a()).esquina_exata::extensions.geometry)::numeric, 5),
  -63.18013, 'o apartado copia o pino exato');
SELECT is(round(((testes.chamar(pg_temp.u('c1'), 'SELECT public.estado_atual(false)')
                   #>> '{apartados,0,lat}')::numeric), 5),
  9.75012, 'o chofer recebe o pino exato');

-- antes do embarque (carro a 2 km): nada sai
SELECT is((pg_temp.a()).estado, 'ativo', 'apartado ativo, longe');
SELECT is(pg_temp.pos('a1', 9.7501, -63.1801) ->> 'motivo', 'fim', 'sem embarque: não manda');
SELECT is(pg_temp.msgs(), 0::bigint, 'nada no canal do chofer');
SELECT testes.avancar(5);
SELECT is((pg_temp.ping(1500) ->> 'proximo_intervalo')::int, 10, 'apartado longe: ping a 10 s');

-- o carro chega a 300 m: perto = embarque, ping a 2 s
SELECT testes.avancar(5);
SELECT is((pg_temp.ping(300) ->> 'proximo_intervalo')::int, 2, 'no embarque o ping pede 2 s');
SELECT is((pg_temp.a()).estado, 'perto', 'perto (< 400 m)');
SELECT ok((testes.chamar(pg_temp.u('a1'), 'SELECT public.estado_atual(false)')
            #>> '{apartado,embarque_ate}') IS NOT NULL, 'ela sabe até quando vale o embarque');
SELECT testes.avancar(2.5);
SELECT ok(pg_temp.ping(290) ->> 'ignorado' IS NULL, 'piso do ping: 2 s no embarque');

-- fora das condições, nada sai
SELECT is(pg_temp.pos('a2', 9.7501, -63.1801) ->> 'motivo', 'fim', 'outra passageira: não manda');
SELECT is(pg_temp.pos('a1', 9.7550, -63.1801) ->> 'motivo', 'longe_do_pino', 'a > 150 m do pino (casa): não manda');
SELECT is(pg_temp.pos('a1', 9.7501, -63.1801, 200) ->> 'motivo', 'precisao', 'GPS ruim: não manda');
SELECT is(pg_temp.msgs(), 0::bigint, 'ainda nada no canal do chofer');

-- dentro: só para o chofer dela
SELECT ok((pg_temp.pos('a1', 9.7501, -63.1801) ->> 'enviado')::boolean, 'a ≤ 150 m do pino: manda');
SELECT is(pg_temp.msgs(), 1::bigint, 'uma posição no canal do chofer');
SELECT is(pg_temp.pos('a1', 9.7501, -63.1801) ->> 'motivo', 'rapido', 'a < 2 s da anterior: segura');

-- [Llegué] (D-089): só a ≤ 250 m; o embarque continua depois dele
SELECT is(pg_temp.llegue() ->> 'erro', 'longe', 'a 290 m o [Llegué] é recusado');
SELECT testes.avancar(3);
SELECT pg_temp.ping(100);
SELECT is(pg_temp.llegue() #>> '{apartado,estado}', 'chegou', 'a 100 m: [Llegué]');
SELECT pg_temp.llegue();
SELECT is((SELECT count(*) FROM public.fila_push WHERE usuario_id = pg_temp.u('a1') AND tipo = 'B5'),
  1::bigint, 'B5 "José llegó" para ela, uma vez só');
SELECT ok((pg_temp.pos('a1', 9.7501, -63.1801) ->> 'enviado')::boolean, 'depois do Llegué ela ainda compartilha');

-- 5 min depois de chegar, o embarque acaba
SELECT testes.avancar(301);
SELECT is(pg_temp.pos('a1', 9.7501, -63.1801) ->> 'motivo', 'fim', 'depois de 5 min não manda mais');

-- fechou: o pino exato some
UPDATE public.apartados SET estado = 'fechado', resultado = 'cancelado', fechado_em = now()
 WHERE id = (pg_temp.a()).id;
SELECT ok((SELECT esquina_exata IS NULL FROM public.apartados WHERE passageiro_id = pg_temp.u('a1')),
  'apartado fechado: pino exato apagado');

SELECT * FROM finish();
ROLLBACK;
