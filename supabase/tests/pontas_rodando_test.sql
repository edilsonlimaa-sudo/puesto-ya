-- PY-064 · sugerir_pontas e rodando_ahora (fumaça)
BEGIN;
-- O banco local é compartilhado (simulador, trilhas): o teste começa sem sessões
-- (o ROLLBACK do fim devolve tudo).
DELETE FROM public.sessoes_rodar;
SELECT plan(13);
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
INSERT INTO public.apelidos_ponta (variante, principal) VALUES ('Zona Ind', 'Zona Industrial');

-- chofer saindo a rodar (sentido b: vai para a ponta_b), com ping e movimento de N s atrás
CREATE FUNCTION pg_temp.rodar(uid uuid, a text, b text, lat float8, ping_s int, mov_s int)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_perfil('Juan', 'chofer', true) $q$);
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $q$);
  PERFORM testes.chamar(uid, format('SELECT public.sair_a_rodar(%L, %L, ''b'', 2, %s, -63.18)', a, b, lat));
  UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() - make_interval(secs => ping_s)
   WHERE chofer_id = uid;
  INSERT INTO public.posicoes_chofer (sessao_id, chofer_id, geo, atualizado_em, ultimo_movimento_em)
  SELECT id, uid, extensions.st_setsrid(extensions.st_makepoint(-63.18, lat), 4326)::extensions.geography,
         interno.agora(), interno.agora() - make_interval(secs => mov_s)
    FROM public.sessoes_rodar WHERE chofer_id = uid;
END $$;

SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c1', 'Centro', 'Tipuro', 9.751, 5, 5);
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c2', 'Los Guaritos', 'tipuro ', 9.752, 10, 30);
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c3', 'Tipuro', 'Zona Ind', 9.753, 5, 60);
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c4', 'Centro', 'Juanico', 9.900, 5, 5);    -- 16 km
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c5', 'Centro', 'La Pica', 9.754, 60, 60);  -- sem ping
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c6', 'Centro', 'Tipuro', 9.755, 5, 660);   -- parado 11 min
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000064c7', 'Centro', 'Tipuro', 9.756, 5, 5);

CREATE FUNCTION pg_temp.ahora(uid uuid, lat text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(uid, format('SELECT public.rodando_ahora(%s, -63.18)', lat)) $$;
CREATE FUNCTION pg_temp.sugerir(texto text, lng float8 default -63.18) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000064a1',
    format('SELECT public.sugerir_pontas(%L, 9.75, %s)', texto, lng)) -> 'pontas' $$;

-- ── rodando_ahora ─────────────────────────────────────────────────────────
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '9.75') #> '{pontas,0,carros}', '3'::jsonb,
  'com puesto livre, o carro conta');
SELECT testes.chamar('00000000-0000-0000-0000-0000000064c7',
  $$ SELECT public.atualizar_rodar('assentos', '{"mov":"lleno","origem":"lleno"}') $$);
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '9.75') -> 'pontas',
  '[{"ponta":"Tipuro","carros":2},{"ponta":"Zona Industrial","carros":1}]'::jsonb,
  'agrupa pelo destino canônico; fora: lotado (D-069), longe, sem ping, parado há 10+ min');
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064c2', '9.75') -> 'pontas',
  '[{"ponta":"Tipuro","carros":1},{"ponta":"Zona Industrial","carros":1}]'::jsonb,
  'o chofer não conta o próprio carro');
SELECT is(pg_temp.ahora('00000000-0000-0000-0000-0000000064a1', '10.5') -> 'pontas', '[]'::jsonb,
  'longe de todos: grade vazia');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000064a1',
            $$ SELECT public.rodando_ahora(null, -63.18) $$) ->> 'campo', 'posicao',
  'sem posição → invalido/posicao');

-- ── sugerir_pontas ────────────────────────────────────────────────────────
SELECT is(pg_temp.sugerir('tip'), '["Tipuro"]'::jsonb, 'prefixo normalizado junta "Tipuro" e "tipuro"');
SELECT is(pg_temp.sugerir('zona'), '["Zona Industrial"]'::jsonb, 'apelido mostra o nome principal');
SELECT is(pg_temp.sugerir('CÉN'), '["Centro"]'::jsonb, 'maiúsculas e acento não importam');
SELECT is(pg_temp.sugerir('juan'), '["Juanico"]'::jsonb, 'sessão iniciada a 16 km entra (≤ 20 km)');
SELECT is(pg_temp.sugerir('juan', -63.40), '[]'::jsonb, 'a mais de 20 km não entra');
SELECT is(jsonb_array_length(pg_temp.sugerir('')), 6, 'texto vazio: as pontas mais usadas (até 8)');

UPDATE public.sessoes_rodar SET iniciou_em = interno.agora() - interval '15 days'
 WHERE chofer_id = '00000000-0000-0000-0000-0000000064c5';
SELECT is(pg_temp.sugerir('la p'), '[]'::jsonb, 'sessão de mais de 14 dias não sugere');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000064a1',
            format('SELECT public.sugerir_pontas(%L, 9.75, -63.18)', repeat('a', 31))) ->> 'campo', 'texto',
  'texto com mais de 30 → invalido/texto');

SELECT * FROM finish();
ROLLBACK;
