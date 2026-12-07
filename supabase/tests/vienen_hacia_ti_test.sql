-- PY-083/084/085 + PY-305 · Lista (D-036 → D-075, D-055): núcleo, direção, histerese e motivos de saída.
-- Esquina em (9.75, -63.18); os carros vêm do sul, na mesma longitude: a distância
-- até a esquina é a diferença de latitude (≈ 110,6 km por grau aqui).
BEGIN;
-- O banco local é compartilhado (simulador, trilhas): o teste começa sem sessões
DELETE FROM public.sessoes_rodar;
SELECT plan(21);
-- A trava de D-080 tem teste próprio (identidade_verificacao); aqui ela fica desligada,
-- qualquer que seja o parâmetro no banco local.
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';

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
  SELECT array_agg(right(c.chofer_id::text, 2)::int ORDER BY o)
    FROM interno.candidatos((SELECT id FROM b), cuantos, perto) WITH ORDINALITY AS x(chofer_id, sessao_id, nome,
         modelo, cor, ponta_origem, ponta_destino, livres, distancia_m, lat, lng, direcao, perto, o)
    JOIN LATERAL (SELECT x.chofer_id) c ON true $$;
CREATE FUNCTION pg_temp.campo(n int, col text, perto boolean default true) RETURNS text LANGUAGE sql AS $$
  SELECT to_jsonb(c) ->> col FROM interno.candidatos((SELECT id FROM b), 1, perto) c
   WHERE c.chofer_id = pg_temp.uid(n) $$;

-- ── PY-305 (D-075) · todos os carros do letreiro num raio de 5 km ─────────────
UPDATE public.parametros SET valor = 8 WHERE chave = 'lista_max_carros';
-- fora: ping velho (2), sentido (3), < 150 m sem incluir_perto (5). Primeiro os que vêm, por
-- distância (9, 1, 4, 7, 6 — o de 1,2 km agora entra); depois os outros (10, 8, 12 a 400–500 m);
-- 11 e 13 ficam fora pelo limite de 8.
SELECT is((pg_temp.lista())[1:5], ARRAY[9, 1, 4, 7, 6], 'primeiro os que vêm, por distância, até 5 km');
SELECT is((SELECT array_agg(x ORDER BY x) FROM unnest((pg_temp.lista())[6:]) x), ARRAY[8, 10, 12],
  'depois os outros, por distância, até lista_max_carros');
SELECT ok(NOT (pg_temp.lista() && ARRAY[2, 3, 5]), 'ping velho, sentido errado e < 150 m (sem incluir_perto) ficam fora');
SELECT ok(NOT 4 = ANY(pg_temp.lista(2)), '¿Cuántos? 2: o carro com 1 libre sai');
UPDATE public.parametros SET valor = 2 WHERE chave = 'lista_max_carros';
SELECT is(pg_temp.lista(), ARRAY[9, 1], 'limite de carros (lista_max_carros)');
UPDATE public.parametros SET valor = 20 WHERE chave = 'lista_max_carros';

-- direção bruta: vem / outra / parado
SELECT is(ARRAY[pg_temp.campo(9, 'direcao'), pg_temp.campo(8, 'direcao'), pg_temp.campo(11, 'direcao'),
                pg_temp.campo(13, 'direcao'), pg_temp.campo(10, 'direcao'), pg_temp.campo(12, 'direcao')],
  ARRAY['vem', 'outra', 'outra', 'outra', 'parado', 'parado'],
  'vem (caiu ≥ 50 m); outra (caiu pouco, se afasta, já passou); parado (> 60 s ou sem pontos em movimento)');
SELECT is(pg_temp.campo(5, 'perto'), 'true', 'incluir_perto traz o carro a < 150 m marcado como perto');
SELECT is(ARRAY[pg_temp.campo(9, 'distancia_m'), pg_temp.campo(6, 'distancia_m')], ARRAY['400', '1000'],
  'distância em passos de 100 m abaixo de 1 km e de 500 m acima');
UPDATE public.parametros SET valor = 8 WHERE chave = 'lista_max_carros';

-- ── PY-085 · vienen_hacia_ti e motivos ────────────────────────────────────
CREATE FUNCTION pg_temp.vienen(cuantos int, exibidos int[], modo text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0083-0000000000a1',
    format('SELECT public.vienen_hacia_ti(%L, %s, %L::uuid[], %L)', (SELECT id FROM b), cuantos,
           (SELECT coalesce(array_agg(pg_temp.uid(x)), '{}') FROM unnest(exibidos) x), modo)) $$;
CREATE FUNCTION pg_temp.dir(n int) RETURNS text LANGUAGE sql AS $$
  SELECT e ->> 'direcao' FROM jsonb_array_elements(pg_temp.vienen(1, '{}', 'lista') -> 'carros') e
   WHERE e ->> 'chofer_id' = pg_temp.uid(n)::text $$;

SELECT is(jsonb_array_length(pg_temp.vienen(1, '{}', 'abertura') -> 'carros'), 8,
  'abertura devolve os carros (com o de < 150 m)');
SELECT is((SELECT e ->> 'perto' FROM jsonb_array_elements(pg_temp.vienen(1, '{}', 'lista') -> 'carros') e
            WHERE e ->> 'chofer_id' = pg_temp.uid(5)::text), 'true', 'o de < 150 m vem na lista com perto');
-- PY-304 (D-074): a lista não entrega a posição exata de quem ela não apartou
SELECT ok((SELECT bool_and((c ->> 'lat')::numeric % 0.00225 = 0 AND (c ->> 'lng')::numeric % 0.00225 = 0
             AND (c ->> 'lat')::numeric <> round((9.75 - 500 / 110600.0)::numeric, 6))
             FROM jsonb_array_elements(pg_temp.vienen(1, '{}', 'lista') -> 'carros') c),
  'posição dos carros em grade de ~250 m, nunca a exata');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'lista_exibida'
             AND usuario_id = '00000000-0000-0000-0083-0000000000a1'), 1,
  'lista_exibida só na abertura, não na atualização de 10 s');
SELECT is(pg_temp.vienen(1, '{}', 'proximo') #>> '{carros,0,chofer_id}', pg_temp.uid(9)::text,
  'proximo: só o primeiro que vem (o de < 150 m não, porque não se aparta)');

-- histerese (D-075): o 8 passa a vir; a tela só troca depois de 30 s
SELECT is(pg_temp.dir(8), 'outra', 'histerese: começa como outra');
UPDATE public.posicoes_chofer SET m3_geo = pg_temp.sul(700), m2_geo = pg_temp.sul(600)
 WHERE chofer_id = pg_temp.uid(8);
SELECT is(pg_temp.dir(8), 'outra', 'passou a vir, mas a tela ainda mostra outra (< 30 s)');
UPDATE public.direcao_exibida SET bruta_desde = bruta_desde - interval '31 seconds'
 WHERE sessao_id = (SELECT sessao_id FROM public.posicoes_chofer WHERE chofer_id = pg_temp.uid(8));
SELECT is(pg_temp.dir(8), 'vem', 'vindo há mais de 30 s: a tela troca para vem');

-- No há < 30 min, em outra busca: a mesma passageira não vê esse chofer
INSERT INTO public.buscas (id, passageiro_id, ponta, ponta_norm, esquina, encerrada_em, encerrada_motivo)
VALUES ('00000000-0000-0000-0083-00000000b0b0', '00000000-0000-0000-0083-0000000000a1', 'Tipuro', 'tipuro',
        pg_temp.sul(0), now(), 'substituida');
INSERT INTO public.pedidos (busca_id, passageiro_id, chofer_id, sessao_id, cuantos, distancia_m, origem, estado,
                            expira_em, respondido_em)
SELECT '00000000-0000-0000-0083-00000000b0b0', '00000000-0000-0000-0083-0000000000a1', s.chofer_id, s.id, 1, 500,
       'lista', 'recusado', now(), now() - interval '10 minutes'
  FROM public.sessoes_rodar s WHERE s.chofer_id = pg_temp.uid(7) AND s.estado = 'rodando';
SELECT ok(NOT 7 = ANY(pg_temp.lista()), 'No há 10 min (outra busca): o 7 some para ela');
UPDATE public.pedidos SET respondido_em = now() - interval '31 minutes'
 WHERE busca_id = '00000000-0000-0000-0083-00000000b0b0';
SELECT ok(7 = ANY(pg_temp.lista()), 'passados 30 min, o 7 volta');

-- o carro 1 deixa de rodar; 2 e 3 estão fora por um motivo cada
SELECT testes.chamar(pg_temp.uid(1), $$ SELECT public.deixar_de_rodar(true) $$);
UPDATE public.usuarios SET suspenso = true WHERE id = pg_temp.uid(12);
SELECT is((SELECT jsonb_object_agg(right(s ->> 'chofer_id', 2), s ->> 'motivo')
             FROM jsonb_array_elements(pg_temp.vienen(1, ARRAY[1, 2, 3, 12], 'lista') -> 'saidas') s),
  '{"01":"deixou_de_rodar","02":"sem_sinal","03":"trocou_sentido"}'::jsonb,
  'um motivo por saída; suspenso (12) some sem cartão cinza; sem chegando nem ja_passou (D-075)');
SELECT is(pg_temp.vienen(2, ARRAY[4], 'lista') #>> '{saidas,0,motivo}', 'lotou', 'livres < ¿Cuántos? → lotou');
SELECT is(testes.chamar('00000000-0000-0000-0083-0000000000a2',
            format('SELECT public.vienen_hacia_ti(%L, 1)', (SELECT id FROM b))) ->> 'erro', 'estado_mudou',
  'busca de outra pessoa → estado_mudou');

SELECT * FROM finish();
ROLLBACK;
