-- D-101 · letreiros_rodando (P1), criar_busca com origem e candidatos pelo letreiro
BEGIN;
-- O banco local é compartilhado (simulador, trilhas): o teste começa sem sessões
-- (o ROLLBACK do fim devolve tudo).
DELETE FROM public.sessoes_rodar;
SELECT plan(11);
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';
UPDATE public.parametros SET valor = 2000 WHERE chave = 'grade_raio_m';

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000101a1', '584149101001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000101c1', '584149101011', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000101c2', '584149101012', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000101c3', '584149101013', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000101c4', '584149101014', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000101c5', '584149101015', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000101c6', '584149101016', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000101a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);
INSERT INTO public.apelidos_ponta (variante, principal) VALUES ('Zona Ind', 'Zona Industrial');

-- chofer rodando no sentido `sentido` a `lat` (lng -63.18), ping e movimento agora
CREATE FUNCTION pg_temp.rodar(uid uuid, a text, b text, sentido text, lat float8)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_perfil('Juan', 'chofer', true) $q$);
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $q$);
  PERFORM testes.chamar(uid, format('SELECT public.sair_a_rodar(%L, %L, %L, 2, %s, -63.18)', a, b, sentido, lat));
  UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() WHERE chofer_id = uid;
  INSERT INTO public.posicoes_chofer (sessao_id, chofer_id, geo, atualizado_em, ultimo_movimento_em)
  SELECT id, uid, extensions.st_setsrid(extensions.st_makepoint(-63.18, lat), 4326)::extensions.geography,
         interno.agora(), interno.agora()
    FROM public.sessoes_rodar WHERE chofer_id = uid;
END $$;

-- passageira em 9.750; 0.001° de latitude ≈ 111 m
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000101c1', 'Zona Industrial', 'Centro', 'b', 9.758); -- ~900 m
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000101c2', 'Zona Ind', 'centro', 'b', 9.760);        -- ~1,1 km
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000101c3', 'Viboral', 'Centro', 'b', 9.752);         -- ~220 m
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000101c4', 'Zona Industrial', 'Centro', 'a', 9.753); -- volta
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000101c5', 'Terminal', 'Centro', 'b', 9.775);        -- ~2,8 km

CREATE FUNCTION pg_temp.letreiros() RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000101a1',
    'SELECT public.letreiros_rodando(9.75, -63.18)') -> 'letreiros' $$;

SELECT is(pg_temp.letreiros(),
  '[{"origem":"Viboral","destino":"Centro","carros":1},
    {"origem":"Centro","destino":"Zona Industrial","carros":1},
    {"origem":"Zona Industrial","destino":"Centro","carros":2}]'::jsonb,
  'um item por letreiro no sentido atual; grafias juntadas; o do carro mais perto primeiro; fora de 2 km não entra');

UPDATE public.parametros SET valor = 3000 WHERE chave = 'grade_raio_m';
SELECT is(jsonb_array_length(pg_temp.letreiros()), 4, 'o raio é o parâmetro grade_raio_m');
UPDATE public.parametros SET valor = 2000 WHERE chave = 'grade_raio_m';

SELECT testes.chamar('00000000-0000-0000-0000-0000000101c3',
  $$ SELECT public.atualizar_rodar('assentos', '{"mov":"lleno","origem":"lleno"}') $$);
SELECT ok(NOT pg_temp.letreiros() @> '[{"origem":"Viboral"}]'::jsonb, 'lotado não conta (D-069)');

SELECT is(testes.chamar('00000000-0000-0000-0000-0000000101c1',
  'SELECT public.letreiros_rodando(9.75, -63.18)') #> '{letreiros,0,origem}', '"Centro"'::jsonb,
  'o chofer não conta o próprio carro');

SELECT is(testes.chamar('00000000-0000-0000-0000-0000000101a1',
  'SELECT public.letreiros_rodando(91, -63.18)') ->> 'erro', 'invalido', 'posição inválida');

-- ── criar_busca com origem e candidatos pelo letreiro ───────────────────────
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000101a1',
  $$ SELECT public.criar_busca('Centro', 9.75, -63.18, 'Calle 1', null, repeat('x', 31)) $$) ->> 'campo',
  'origem', 'origem longa é recusada');

CREATE FUNCTION pg_temp.busca(origem text) RETURNS uuid LANGUAGE sql AS $$
  SELECT (testes.chamar('00000000-0000-0000-0000-0000000101a1',
    format('SELECT public.criar_busca(%L, 9.75, -63.18, %L, null, %L)', 'Centro', 'Calle 1', origem))
    ->> 'busca_id')::uuid $$;
CREATE FUNCTION pg_temp.lista(b uuid) RETURNS text[] LANGUAGE sql AS $$
  SELECT array_agg(c.chofer_id::text ORDER BY c.chofer_id) FROM interno.candidatos(b, 1, true) c $$;

SELECT is(pg_temp.lista(pg_temp.busca('Zona Industrial')),
  ARRAY['00000000-0000-0000-0000-0000000101c1', '00000000-0000-0000-0000-0000000101c2'],
  'com origem: só os carros desse letreiro nesse sentido (inclui a grafia "Zona Ind")');
SELECT is((SELECT origem_norm FROM public.buscas WHERE passageiro_id = '00000000-0000-0000-0000-0000000101a1'
            AND encerrada_em IS NULL), 'zona industrial', 'a busca guarda a origem normalizada');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000101a1', 'SELECT public.estado_atual()')
  #>> '{busca,origem}', 'Zona Industrial', 'o estado devolve a origem da busca');

SELECT is(pg_temp.lista(pg_temp.busca(null)),
  ARRAY['00000000-0000-0000-0000-0000000101c1', '00000000-0000-0000-0000-0000000101c2',
        '00000000-0000-0000-0000-0000000101c5'],
  'sem origem (app antigo): todos que vão para o Centro, como antes (lotado fora)');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000101a1', 'SELECT public.estado_atual()')
  #> '{busca,origem}', 'null'::jsonb, 'busca sem origem: origem null');

SELECT * FROM finish();
ROLLBACK;
