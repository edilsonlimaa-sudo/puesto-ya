-- D-103 · rutas: criar_ruta, gatilho da saída a rodar e rutas_cerca
BEGIN;
-- O banco local é compartilhado (simulador, trilhas): começa sem sessões nem rutas
-- (o ROLLBACK do fim devolve tudo).
DELETE FROM public.sessoes_rodar;
DELETE FROM public.rutas;
SELECT plan(14);
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000103a1', '584149103001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000103c1', '584149103011', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000103c2', '584149103012', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000103c3', '584149103013', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000103a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);
SELECT testes.chamar('00000000-0000-0000-0000-0000000103c1', $$ SELECT public.salvar_perfil('Juan', 'chofer', true) $$);
INSERT INTO public.apelidos_ponta (variante, principal) VALUES ('Zona Ind', 'Zona Industrial');
INSERT INTO public.textos_bloqueados (texto) VALUES ('palabrota') ON CONFLICT DO NOTHING;

CREATE FUNCTION pg_temp.criar(uid uuid, a text, b text, lat float8 DEFAULT 9.75) RETURNS jsonb
LANGUAGE sql AS $$
  SELECT testes.chamar(uid, format('SELECT public.criar_ruta(%L, %L, %s, -63.18)', a, b, lat)) $$;

-- ── criar_ruta ─────────────────────────────────────────────────────────────
SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103c1', 'Zona Industrial', 'Centro') -> 'nova',
  'true'::jsonb, 'o chofer cria uma ruta');
SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103a1', ' centro ', 'zona ind') #>> '{ruta,ponta_a}',
  'Zona Industrial', 'mesma par de pontas (outra ordem, apelido, minúsculas) devolve a que existe');
SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103a1', 'Viboral', 'Centro') -> 'nova',
  'true'::jsonb, 'o passageiro também cria');
SELECT is((SELECT count(*) FROM public.rutas), 2::bigint, 'nenhuma ruta duplicada');

SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103c1', 'Centro', 'centro') ->> 'campo',
  'ponta_b', 'pontas iguais são recusadas');
SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103c1', '', 'Centro') ->> 'campo',
  'ponta_a', 'ponta vazia é recusada');
SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103c1', 'Palabrota', 'Centro') ->> 'erro',
  'texto_bloqueado', 'texto bloqueado é recusado');

-- limite: 10 rutas novas por pessoa em 24 h (o chofer já criou 1)
SELECT pg_temp.criar('00000000-0000-0000-0000-0000000103c1', 'Ponta ' || i, 'Centro') FROM generate_series(1, 9) i;
SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103c1', 'Ponta 10', 'Centro') ->> 'erro',
  'limite', 'a 11ª ruta nova no dia é recusada');
SELECT is(pg_temp.criar('00000000-0000-0000-0000-0000000103c1', 'Viboral', 'Centro') ->> 'ok',
  'true', 'escolher uma que já existe não conta no limite');
DELETE FROM public.rutas WHERE ponta_a LIKE 'Ponta %';

-- ── saída a rodar cria a ruta (apps antigos) ───────────────────────────────
CREATE FUNCTION pg_temp.rodar(uid uuid, a text, b text, lat float8) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_perfil('Juan', 'chofer', true) $q$);
  PERFORM testes.chamar(uid, $q$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $q$);
  PERFORM testes.chamar(uid, format('SELECT public.sair_a_rodar(%L, %L, %L, 2, %s, -63.18)', a, b, 'b', lat));
  UPDATE public.sessoes_rodar SET ultimo_ping_em = interno.agora() WHERE chofer_id = uid;
  INSERT INTO public.posicoes_chofer (sessao_id, chofer_id, geo, atualizado_em, ultimo_movimento_em)
  SELECT id, uid, extensions.st_setsrid(extensions.st_makepoint(-63.18, lat), 4326)::extensions.geography,
         interno.agora(), interno.agora()
    FROM public.sessoes_rodar WHERE chofer_id = uid;
END $$;

SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000103c2', 'Tipuro', 'Centro', 9.76);
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000103c3', 'Centro', 'Viboral', 9.76);
SELECT is((SELECT ponta_a || ' ⇄ ' || ponta_b FROM public.rutas WHERE canon_1 = 'centro' AND canon_2 = 'tipuro'),
  'Tipuro ⇄ Centro', 'sair a rodar com pontas novas cria a ruta');
SELECT is((SELECT count(*) FROM public.rutas), 3::bigint, 'sair a rodar numa ruta que existe não duplica');

-- ── rutas_catalogo ─────────────────────────────────────────────────────────
-- uma ruta nascida a ~55 km também aparece: o chofer vê o catálogo inteiro
SELECT pg_temp.criar('00000000-0000-0000-0000-0000000103a1', 'Caripito', 'Centro', 10.25);
-- Tipuro usada duas vezes nos últimos 14 dias; Viboral uma
SELECT pg_temp.rodar('00000000-0000-0000-0000-0000000103c1', 'Tipuro', 'Centro', 9.70);

CREATE FUNCTION pg_temp.catalogo(uid uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_agg(r - 'id' ORDER BY n) FROM jsonb_array_elements(
    testes.chamar(uid, 'SELECT public.rutas_catalogo()') -> 'rutas') WITH ORDINALITY AS x(r, n) $$;

SELECT is(pg_temp.catalogo('00000000-0000-0000-0000-0000000103a1'),
  '[{"ponta_a":"Tipuro","ponta_b":"Centro","rodando":2},
    {"ponta_a":"Viboral","ponta_b":"Centro","rodando":1},
    {"ponta_a":"Caripito","ponta_b":"Centro","rodando":0},
    {"ponta_a":"Zona Industrial","ponta_b":"Centro","rodando":0}]'::jsonb,
  'todas, sem raio; as mais usadas em 14 dias primeiro, depois o nome');
SELECT is(pg_temp.catalogo('00000000-0000-0000-0000-0000000103c2') -> 0 -> 'rodando',
  '1'::jsonb, 'o chofer não conta o próprio carro');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000103c2',
  'SELECT public.rutas_catalogo()') #>> '{rutas,0,ponta_a}', 'Tipuro', 'a ordem não muda com quem pergunta');

SELECT * FROM finish();
ROLLBACK;
