-- PY-081 · esquina_mais_proxima: os 3 casos (fumaça)
BEGIN;
-- dados próprios: o recorte do OSM carregado no local não interfere
DELETE FROM public.cruzamentos;
DELETE FROM public.ruas;
SELECT plan(8);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000081a1', '584149981001', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000081a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);

INSERT INTO public.cruzamentos (id, geo, rua_1, rua_2) VALUES
  (1, 'SRID=4326;POINT(-63.1833 9.7457)', 'Av. Orinoco', 'Av. Juncal');
INSERT INTO public.ruas (id, geo, nome) VALUES
  (2, 'SRID=4326;LINESTRING(-63.1900 9.7500, -63.1800 9.7500)', 'Av. Bolívar');

CREATE FUNCTION pg_temp.esquina(lat float8, lng float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000081a1',
    format('SELECT public.esquina_mais_proxima(%s, %s)', lat, lng)) $$;

SELECT is(pg_temp.esquina(9.7459, -63.1834) - 'ok' - 'agora',
  '{"tipo":"cruzamento","nome":"Av. Orinoco con Av. Juncal"}'::jsonb,
  'cruzamento a ~25 m → nome do cruzamento');
SELECT is(pg_temp.esquina(9.7502, -63.1850) - 'ok' - 'agora',
  '{"tipo":"rua","nome":"Av. Bolívar"}'::jsonb,
  'sem cruzamento perto, rua a ~22 m → a rua (o app diz "Cerca de …")');
SELECT is(pg_temp.esquina(9.7600, -63.2000) - 'ok' - 'agora',
  '{"tipo":"sem_nome","nome":null}'::jsonb,
  'nada a ≤ 60 m → sem_nome');
SELECT is(pg_temp.esquina(9.7463, -63.1833) ->> 'tipo', 'sem_nome',
  'cruzamento a ~67 m já não conta');
-- D-088: a rua com nome vale até 150 m
SELECT is(pg_temp.esquina(9.7489, -63.1850) - 'ok' - 'agora',
  '{"tipo":"rua","nome":"Av. Bolívar"}'::jsonb,
  'rua a ~122 m → a rua (D-088: até 150 m)');
SELECT is(pg_temp.esquina(9.7482, -63.1850) ->> 'tipo', 'sem_nome',
  'rua a ~200 m já não conta → a P2 pede a rua');
-- D-088: o nome escrito por ela passa pelo filtro, como a referência
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000081a1',
  format('SELECT public.criar_busca(%L, 9.75, -63.18, %L, null)', testes.alvos('Centro'), 'Calle de puta'))
  #>> '{erro}' || '/' || (testes.chamar('00000000-0000-0000-0000-0000000081a1',
  format('SELECT public.criar_busca(%L, 9.75, -63.18, %L, null)', testes.alvos('Centro'), 'Calle de puta')) ->> 'campo'),
  'texto_bloqueado/esquina', 'rua escrita com palavrão → texto_bloqueado no campo esquina');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000081a1', 'SELECT public.esquina_mais_proxima(null, -63.18)') ->> 'campo', 'posicao', 'sem posição → invalido/posicao');

SELECT * FROM finish();
ROLLBACK;
