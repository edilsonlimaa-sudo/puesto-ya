-- PY-083/084/085 · "Vienen hacia ti" (D-036, D-055): núcleo, movimento e motivos de saída.
-- Esquina em (9.75, -63.18); os carros vêm do sul, na mesma longitude: a distância
-- até a esquina é a diferença de latitude (≈ 110,6 km por grau aqui).
BEGIN;
-- O banco local é compartilhado (simulador, trilhas): o teste começa sem sessões
DELETE FROM public.sessoes_rodar;
SELECT plan(16);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0083-0000000000a1', '584149983000', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0083-0000000000a2', '584149983099', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0083-0000000000a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);
SELECT testes.chamar('00000000-0000-0000-0083-0000000000a2', $$ SELECT public.salvar_perfil('Ana', 'passageiro', true) $$);

CREATE TEMP TABLE b AS SELECT (testes.chamar('00000000-0000-0000-0083-0000000000a1',
  $$ SELECT public.criar_busca('Tipuro', 9.75, -63.18, null, null) $$) ->> 'busca_id')::uuid AS id;

CREATE FUNCTION pg_temp.uid(n int) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0083-%s', lpad(n::text, 12, '0'))::uuid $$;
-- ponto a `m` metros ao sul da esquina
CREATE FUNCTION pg_temp.sul(m float8) RETURNS extensions.geography LANGUAGE sql AS $$
  SELECT extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75 - m / 110600.0), 4326)::extensions.geography $$;

-- Chofer n rodando para `destino` com a posição atual (d0) e os 3 últimos pontos em
-- movimento (d1 mais recente). `ping_s`: idade da posição; `m2_s`: idade de m2.
CREATE FUNCTION pg_temp.chofer(n int, d0 float8, d1 float8, d2 float8, d3 float8,
                               destino text default 'Tipuro', livres int default 3,
                               ping_s int default 5, m2_s int default 25, parado_s int default null)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v uuid := pg_temp.uid(n);
  ag timestamptz := interno.agora();
BEGIN
  INSERT INTO auth.users (id, phone, aud, role)
  VALUES (v, '58414998' || lpad(n::text, 4, '0'), 'authenticated', 'authenticated');
  PERFORM testes.chamar(v, $q$ SELECT public.salvar_perfil('Chofer', 'chofer', true) $q$);
  PERFORM testes.chamar(v, $q$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $q$);
  PERFORM testes.chamar(v, format('SELECT public.sair_a_rodar(''Centro'', ''Tipuro'', %L, %s, 9.74, -63.18)',
                                  CASE destino WHEN 'Tipuro' THEN 'b' ELSE 'a' END, livres));
  INSERT INTO public.posicoes_chofer (sessao_id, chofer_id, geo, precisao_m, atualizado_em, parado_desde,
                                      m1_geo, m1_em, m2_geo, m2_em, m3_geo, m3_em)
  SELECT s.id, v, pg_temp.sul(d0), 10, ag - make_interval(secs => ping_s),
         CASE WHEN parado_s IS NOT NULL THEN ag - make_interval(secs => parado_s) END,
         pg_temp.sul(d1), ag - make_interval(secs => ping_s),
         pg_temp.sul(d2), ag - make_interval(secs => m2_s),
         pg_temp.sul(d3), ag - make_interval(secs => m2_s + 20)
    FROM public.sessoes_rodar s WHERE s.chofer_id = v AND s.estado = 'rodando';
END $$;

SELECT pg_temp.chofer(1,  500,  500,  600,  700);                      -- vem chegando
SELECT pg_temp.chofer(2,  500,  500,  600,  700, ping_s => 45);        -- ping velho
SELECT pg_temp.chofer(3,  500,  500,  600,  700, destino => 'Centro'); -- sentido errado
SELECT pg_temp.chofer(4,  600,  600,  700,  800, livres => 1);         -- 1 libre
SELECT pg_temp.chofer(5,  100,  100,  200,  300);                      -- a < 150 m
SELECT pg_temp.chofer(6, 1200, 1200, 1300, 1400);                      -- a > 1 km
SELECT pg_temp.chofer(7,  800,  800,  900, 1000);                      -- vem chegando
SELECT pg_temp.chofer(8,  500,  500,  510,  520);                      -- caiu só 20 m
SELECT pg_temp.chofer(9,  400,  400,  500,  600, parado_s => 59);      -- parado há 59 s
SELECT pg_temp.chofer(10, 400,  400,  500,  600, parado_s => 61);      -- parado há 61 s
SELECT pg_temp.chofer(11, 600,  500,  600,  700);                      -- se afastando de m1
SELECT pg_temp.chofer(12, 500,  500,  600,  700, m2_s => 100);         -- pontos em movimento velhos
SELECT pg_temp.chofer(13, 700,  700,  600,  500);                      -- já passou, se afasta

CREATE FUNCTION pg_temp.lista(cuantos int default 1, perto boolean default false) RETURNS int[]
LANGUAGE sql AS $$
  SELECT array_agg(right(c.chofer_id::text, 2)::int ORDER BY c.distancia_m)
    FROM interno.candidatos((SELECT id FROM b), cuantos, perto) c $$;

-- ── PY-083 · núcleo ───────────────────────────────────────────────────────
-- fora: ping velho (2), sentido (3), < 150 m (5), > 1 km (6); ordem por distância
SELECT is(pg_temp.lista(), ARRAY[9, 1, 4, 7],
  'só quem vem chegando, entre 150 m e 1 km, com ping < 40 s e no sentido certo, por distância');
SELECT is(pg_temp.lista(2), ARRAY[9, 1, 7], '¿Cuántos? 2: o carro com 1 libre sai');
SELECT ok(5 = ANY(pg_temp.lista(1, true)), 'incluir_perto traz o carro a < 150 m');
SELECT is((SELECT distancia_m FROM interno.candidatos((SELECT id FROM b), 1)
            WHERE chofer_id = pg_temp.uid(9)), 400, 'distância arredondada a 50 m');
UPDATE public.parametros SET valor = 2 WHERE chave = 'lista_max_carros';
SELECT is(pg_temp.lista(), ARRAY[9, 1], 'limite de carros (lista_max_carros)');
UPDATE public.parametros SET valor = 5 WHERE chave = 'lista_max_carros';

-- ── PY-084 · movimento ────────────────────────────────────────────────────
SELECT ok(NOT 8 = ANY(pg_temp.lista()), 'não se aproxima (caiu < 50 m): fora');
SELECT ok(9 = ANY(pg_temp.lista()) AND NOT 10 = ANY(pg_temp.lista()), 'parado 59 s fica; 61 s sai');
SELECT ok(NOT 11 = ANY(pg_temp.lista()), 'se afastando do último ponto em movimento: fora');
SELECT ok(NOT 12 = ANY(pg_temp.lista()), 'pontos em movimento com mais de 90 s não contam: fora');

-- ── PY-085 · vienen_hacia_ti e motivos ────────────────────────────────────
CREATE FUNCTION pg_temp.vienen(cuantos int, exibidos int[], modo text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0083-0000000000a1',
    format('SELECT public.vienen_hacia_ti(%L, %s, %L::uuid[], %L)', (SELECT id FROM b), cuantos,
           (SELECT coalesce(array_agg(pg_temp.uid(x)), '{}') FROM unnest(exibidos) x), modo)) $$;

SELECT is(jsonb_array_length(pg_temp.vienen(1, '{}', 'abertura') -> 'carros'), 4, 'abertura devolve os carros');
-- PY-304 (D-074): a lista não entrega a posição exata de quem ela não apartou
SELECT ok((SELECT bool_and((c ->> 'lat')::numeric % 0.00225 = 0 AND (c ->> 'lng')::numeric % 0.00225 = 0
             AND (c ->> 'lat')::numeric <> round((9.75 - 500 / 110600.0)::numeric, 6))
             FROM jsonb_array_elements(pg_temp.vienen(1, '{}', 'lista') -> 'carros') c),
  'posição dos carros em grade de ~250 m, nunca a exata');
SELECT pg_temp.vienen(1, '{}', 'lista');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'lista_exibida'
             AND usuario_id = '00000000-0000-0000-0083-0000000000a1'), 1,
  'lista_exibida só na abertura, não na atualização de 10 s');
SELECT is(jsonb_array_length(pg_temp.vienen(1, '{}', 'proximo') -> 'carros'), 1, 'proximo: só o primeiro carro');

-- o carro 1 deixa de rodar; os outros estão fora da lista por um motivo cada
SELECT testes.chamar(pg_temp.uid(1), $$ SELECT public.deixar_de_rodar(true) $$);
UPDATE public.usuarios SET suspenso = true WHERE id = pg_temp.uid(12);
SELECT is((SELECT jsonb_object_agg(right(s ->> 'chofer_id', 2), s ->> 'motivo')
             FROM jsonb_array_elements(pg_temp.vienen(1, ARRAY[1, 2, 3, 5, 8, 10, 12, 13], 'lista') -> 'saidas') s),
  '{"01":"deixou_de_rodar","02":"sem_sinal","03":"trocou_sentido","05":"chegando","13":"ja_passou"}'::jsonb,
  'um motivo por saída; não se aproximar (8), parado demais (10) e suspenso (12) somem sem cartão cinza');
SELECT is(pg_temp.vienen(2, ARRAY[4], 'lista') #>> '{saidas,0,motivo}', 'lotou', 'livres < ¿Cuántos? → lotou');
SELECT is(testes.chamar('00000000-0000-0000-0083-0000000000a2',
            format('SELECT public.vienen_hacia_ti(%L, 1)', (SELECT id FROM b))) ->> 'erro', 'estado_mudou',
  'busca de outra pessoa → estado_mudou');

SELECT * FROM finish();
ROLLBACK;
