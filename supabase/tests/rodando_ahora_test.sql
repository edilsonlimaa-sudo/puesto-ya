-- PY-064 · PY-340 · rodando_ahora(lat, lng): grupos (trayecto canônico, sentido) com os nomes
-- do canônico, carros, célula; fora: lotado (D-069), longe, sem ping, parado, oculto (D-090)
BEGIN;
-- O banco local é compartilhado (simulador, trilhas): o teste começa sem sessões
-- (o ROLLBACK do fim devolve tudo).
DELETE FROM public.sessoes_rodar;
SELECT plan(8);
-- A trava de D-080 tem teste próprio (identidade_verificacao); aqui ela fica desligada,
-- qualquer que seja o parâmetro no banco local.
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000064a1', '584149964001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000064c1', '584149964011', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000064c2', '584149964012', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000064c3', '584149964013', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000064c4', '584149964014', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000064c5', '584149964015', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000064c6', '584149964016', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000064c7', '584149964017', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000064a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);

-- chofer saindo a rodar no trayecto a ⇄ b, no sentido dado, com ping e movimento de N s atrás
CREATE FUNCTION pg_temp.rodar(uid uuid, a text, b text, sentido text, lat float8, ping_s int, mov_s int)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_perfil('Juan', 'chofer', true) $q$);
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $q$);
  PERFORM testes.rodar(uid, a, b, sentido, 2, lat);
  UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() - make_interval(secs => ping_s)
   WHERE chofer_id = uid;
  INSERT INTO public.posicoes_chofer (sessao_id, chofer_id, geo, atualizado_em, ultimo_movimento_em)
  SELECT id, uid, extensions.st_setsrid(extensions.st_makepoint(-63.18, lat), 4326)::extensions.geography,
         interno.agora(), interno.agora() - make_interval(secs => mov_s)
    FROM public.sessoes_rodar WHERE chofer_id = uid;
END $$;

SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c1', 'Centro', 'Tipuro', 'b', 9.751, 5, 5);
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c2', 'Tipuro', 'El Centro', 'a', 9.752, 10, 30);  -- vai a Tipuro
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c3', 'Tipuro', 'Zona Industrial', 'b', 9.753, 5, 60);
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c4', 'Centro', 'Juanico', 'b', 9.900, 5, 5);    -- 16 km
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c5', 'Centro', 'La Pica', 'b', 9.754, 60, 60);  -- sem ping
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c6', 'Centro', 'Tipuro', 'b', 9.755, 5, 660);   -- parado 11 min
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c7', 'Centro', 'Tipuro', 'b', 9.756, 5, 5);
-- "Tipuro ⇄ El Centro" é unido (invertido) a "Centro ⇄ Tipuro" com o c2 já rodando nele
UPDATE public.trayectos SET unido_a = testes.trayecto('Centro', 'Tipuro'), invertido = true
 WHERE id = testes.trayecto('Tipuro', 'El Centro');
UPDATE public.trayectos SET pasa_por = 'Av. Bolívar' WHERE id = testes.trayecto('Tipuro', 'Zona Industrial');

CREATE FUNCTION pg_temp.ahora(uid uuid, lat text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(uid, format('SELECT public.rodando_ahora(%s, -63.18)', lat)) $$;
CREATE FUNCTION pg_temp.grupo(a text, b text, sentido text, origem text, destino text, pasa text, n int)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('trayecto_id', testes.trayecto(a, b), 'sentido', sentido, 'ponta_origem', origem,
                            'ponta_destino', destino, 'pasa_por', pasa, 'carros', n) $$;

SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '9.75') #> '{trayectos,0,carros}', '3'::jsonb,
  'com puesto livre, o carro conta; o carro do trayecto unido soma no canônico');
SELECT testes.chamar('00000000-0000-0000-0000-0000000064c7',
  $$ SELECT public.atualizar_rodar('assentos', '{"mov":"lleno","origem":"lleno"}') $$);
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '9.75') -> 'trayectos',
  jsonb_build_array(pg_temp.grupo('Centro', 'Tipuro', 'b', 'Centro', 'Tipuro', NULL, 2),
                    pg_temp.grupo('Tipuro', 'Zona Industrial', 'b', 'Tipuro', 'Zona Industrial', 'Av. Bolívar', 1)),
  'agrupa por (trayecto canônico, sentido) com os nomes do canônico; fora: lotado, longe, sem ping, parado há 10+ min');
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064c2', '9.75') -> 'trayectos',
  jsonb_build_array(pg_temp.grupo('Centro', 'Tipuro', 'b', 'Centro', 'Tipuro', NULL, 1),
                    pg_temp.grupo('Tipuro', 'Zona Industrial', 'b', 'Tipuro', 'Zona Industrial', 'Av. Bolívar', 1)),
  'o chofer não conta o próprio carro');
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '9.75') ->> 'celula',
  extensions.st_geohash(extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326), 6),
  'devolve a célula (geohash 6) da posição dela, para o oferta_vazia');
UPDATE public.trayectos SET oculto = true WHERE id = testes.trayecto('Tipuro', 'Zona Industrial');
SELECT is(jsonb_array_length(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '9.75') -> 'trayectos'), 1,
  'trayecto oculto fica fora');
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '10.5') -> 'trayectos', '[]'::jsonb,
  'longe de todos: lista vazia');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000064a1',
            $$ SELECT public.rodando_ahora(null, -63.18) $$) ->> 'campo', 'posicao',
  'sem posição → invalido/posicao');
SELECT throws_ok($$ SELECT testes.chamar(NULL, 'SELECT public.rodando_ahora(9.75, -63.18)') $$,
  '42501', NULL, 'anon não chama rodando_ahora');

SELECT * FROM finish();
ROLLBACK;
