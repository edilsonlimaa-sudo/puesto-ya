-- PY-109 · ping passo 7 mínimo e proximo_intervalo de 10 s (arq §4.4; D-049, D-057)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(9);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0109-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 500);
SELECT testes.chofer_vindo(pg_temp.u('c2'), 9.75, -63.18, 1500);   -- fora da lista, a ≤ 2 km
CREATE TEMP TABLE bs AS SELECT n, testes.busca(pg_temp.u('a' || n), 9.75, -63.18) AS b FROM generate_series(1, 2) n;
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.responder_pedido(%L, ''si'')',
  testes.chamar(pg_temp.u('a1'), format('SELECT public.apartar(%L, %L, 1)', (SELECT b FROM bs WHERE n = 1),
    pg_temp.u('c1'))) #>> '{pedido,id}'));
CREATE TEMP TABLE ap AS SELECT id FROM public.apartados WHERE passageiro_id = pg_temp.u('a1');

-- ping do chofer a `m` metros ao sul da esquina
CREATE FUNCTION pg_temp.ping(c text, m float8, precisao int default 10) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.avancar(10);
  SELECT testes.chamar(pg_temp.u(c), format('SELECT public.ping(%s, -63.18, 20, %s, %L, false)',
                                            9.75 - m / 110600.0, precisao, interno.agora())) $$;
CREATE FUNCTION pg_temp.dist() RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_array(distancia_atual_m, menor_distancia_m) FROM public.apartados WHERE id = (SELECT id FROM ap) $$;

CREATE TEMP TABLE r1 AS SELECT pg_temp.ping('c1', 400) AS r;
SELECT is(pg_temp.dist(), '[400, 400]'::jsonb, 'ping atualiza a distância do apartado');
SELECT is((SELECT r -> 'distancias' FROM r1),
  jsonb_build_array(jsonb_build_object('apartado_id', (SELECT id FROM ap), 'nome', 'María', 'distancia_m', 400, 'estado', 'perto')),
  'apartados no retorno (nome e estado para a notificação fixa; a 400 m já é perto)');
SELECT is((SELECT r ->> 'proximo_intervalo' FROM r1), '2', 'a 400 m já é perto: embarque, 2 s (D-077)');
SELECT ok(EXISTS (SELECT 1 FROM realtime.messages WHERE topic = 'usuario:' || pg_temp.u('a1') AND event = 'posicao'
                    AND (payload ->> 'distancia_m')::int = 400),
  'posicao à passageira pelo canal privado');

SELECT pg_temp.ping('c1', 450);
SELECT is(pg_temp.dist(), '[450, 400]'::jsonb, 'menor_distancia_m só diminui (D-049)');
SELECT pg_temp.ping('c1', 300, 80);
SELECT is(pg_temp.dist(), '[450, 400]'::jsonb, 'precisão > 50 m não mexe na distância');

-- proximo_intervalo do carro sem apartado: 20 s, ou 10 s se alguém olha a lista para o destino dele
SELECT is(pg_temp.ping('c2', 1400) ->> 'proximo_intervalo', '20', 'sem apartado nem P3 aberta perto: 20 s');
SELECT testes.chamar(pg_temp.u('a2'), format('SELECT public.vienen_hacia_ti(%L, 1)', (SELECT b FROM bs WHERE n = 2)));
SELECT is(pg_temp.ping('c2', 1300) ->> 'proximo_intervalo', '10', 'P3 aberta há < 60 s a ≤ 2 km, mesmo destino: 10 s');
SELECT testes.avancar(55);
SELECT is(pg_temp.ping('c2', 1200) ->> 'proximo_intervalo', '20', 'a P3 parou de consultar: 20 s de novo');

SELECT * FROM finish();
ROLLBACK;
