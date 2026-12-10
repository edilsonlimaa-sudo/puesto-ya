-- PY-340 · trayecto canônico nas comparações (arq §4.6, §12.1): candidatos, motivo_saida e
-- proximo_intervalo casam por (trayecto canônico, sentido) = any(buscas.alvos) (D-090, D-036)
-- PY-341 · busca com até 3 alvos (D-094 item 4): validação, colapso, carros dos 3 alvos, estado_atual
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(22);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0340-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.na_lista(b uuid) RETURNS text[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(right(c.chofer_id::text, 2) ORDER BY c.chofer_id), '{}')
    FROM interno.candidatos(b, 1) c $$;

-- B = Centro ⇄ Tipuro (canônico). A = Tipuro ⇄ El Centro, com dois carros rodando nele antes
-- da fusão: c1 indo a Tipuro (sentido a de A) e c2 indo a El Centro (sentido b de A)
CREATE TEMP TABLE tr AS SELECT testes.trayecto('Centro', 'Tipuro') AS b, testes.trayecto('Tipuro', 'El Centro') AS a;
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 500);
SELECT testes.chofer_vindo(pg_temp.u('c2'), 9.75, -63.18, 600);
SELECT testes.chofer_vindo(pg_temp.u('c3'), 9.75, -63.18, 700);                   -- em B, indo a Tipuro
UPDATE public.sessoes_rodar SET trayecto_id = (SELECT a FROM tr), sentido = 'a' WHERE chofer_id = pg_temp.u('c1');
UPDATE public.sessoes_rodar SET trayecto_id = (SELECT a FROM tr), sentido = 'b' WHERE chofer_id = pg_temp.u('c2');
UPDATE public.trayectos SET unido_a = (SELECT b FROM tr), invertido = true WHERE id = (SELECT a FROM tr);

CREATE TEMP TABLE bs AS SELECT testes.busca(pg_temp.u('a1'), 9.75, -63.18, 'Tipuro') AS tipuro,
                               testes.busca(pg_temp.u('a2'), 9.75, -63.18, 'Centro') AS centro;
SELECT is((SELECT alvos FROM public.buscas WHERE id = (SELECT tipuro FROM bs)), ARRAY[(SELECT b FROM tr)::text || '_b'],
  'a busca guarda o par canônico');
SELECT is(pg_temp.na_lista((SELECT tipuro FROM bs)), ARRAY['c1', 'c3'],
  'depois de unir A em B com invertido, o carro de A indo a Tipuro aparece na busca de B para Tipuro');
SELECT is(pg_temp.na_lista((SELECT centro FROM bs)), ARRAY['c2'],
  '... e o de A no outro sentido aparece na busca para Centro');

-- busca pelo id unido: criar_busca grava o canônico, com o sentido desfeito
CREATE TEMP TABLE b3 AS SELECT (testes.chamar(pg_temp.u('a1'), format('SELECT public.criar_busca(%L, 9.75, -63.18)',
  jsonb_build_array(jsonb_build_object('trayecto_id', (SELECT a FROM tr), 'sentido', 'a'))))) AS r;
SELECT is((SELECT alvos FROM public.buscas WHERE id = (SELECT (r ->> 'busca_id')::uuid FROM b3)),
  ARRAY[(SELECT b FROM tr)::text || '_b'], 'criar_busca pelo id unido e invertido grava o canônico com o sentido desfeito');

-- motivo_saida: o carro que sai dos alvos (troca de sentido) → trocou_sentido
UPDATE public.sessoes_rodar SET sentido = 'a' WHERE chofer_id = pg_temp.u('c3');
SELECT is((SELECT motivo FROM interno.motivo_saida((SELECT (r ->> 'busca_id')::uuid FROM b3), 1, ARRAY[pg_temp.u('c3')])),
  'trocou_sentido', 'par do carro fora dos alvos → trocou_sentido');
-- ... e a troca de trayecto, parado, também
UPDATE public.sessoes_rodar SET sentido = 'b', trayecto_id = testes.trayecto('La Pica', 'Tipuro') WHERE chofer_id = pg_temp.u('c3');
SELECT is((SELECT motivo FROM interno.motivo_saida((SELECT (r ->> 'busca_id')::uuid FROM b3), 1, ARRAY[pg_temp.u('c3')])),
  'trocou_sentido', 'trocou de trayecto (mesmo destino em texto) → trocou_sentido');
SELECT is((SELECT motivo FROM interno.motivo_saida((SELECT (r ->> 'busca_id')::uuid FROM b3), 1, ARRAY[pg_temp.u('c1')])),
  NULL, 'carro de A unido, no sentido certo → continua (null)');

-- proximo_intervalo: 10 s com busca aberta a ≤ 2 km que tem o par do carro (P3 aberta)
UPDATE public.buscas SET ultima_consulta_em = interno.agora() WHERE id = (SELECT (r ->> 'busca_id')::uuid FROM b3);
SELECT is(interno.proximo_intervalo((SELECT id FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c1'))), 10,
  'carro de A (unido) com busca de B aberta perto → 10 s');
SELECT is(interno.proximo_intervalo((SELECT id FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c3'))), 20,
  'carro de outro trayecto → 20 s');

-- ── PY-341 · busca com até 3 alvos (D-094 item 4) ───────────────────────────────────────
CREATE FUNCTION pg_temp.alvo(t uuid, sentido text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('trayecto_id', t, 'sentido', sentido) $$;
CREATE FUNCTION pg_temp.buscar(alvos jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u('a4'), format('SELECT public.criar_busca(%L, 9.75, -63.18, null, null)', alvos)) $$;
SELECT testes.usuario(pg_temp.u('a4'), 'passageiro');
ALTER TABLE tr ADD COLUMN p uuid, ADD COLUMN g uuid, ADD COLUMN o uuid, ADD COLUMN c uuid;
UPDATE tr SET p = testes.trayecto('La Pica', 'Tipuro'), g = testes.trayecto('Los Guaritos', 'Tipuro'),
              o = testes.trayecto('Juanico', 'Tipuro'), c = testes.trayecto('Centro', 'La Cruz');
UPDATE public.trayectos SET oculto = true, pasa_por = NULL WHERE id = (SELECT o FROM tr);
UPDATE public.trayectos SET pasa_por = 'Av. Bolívar' WHERE id = (SELECT p FROM tr);

SELECT is(pg_temp.buscar('[]') ->> 'campo', 'alvos', '0 alvos → invalido/alvos');
SELECT is(pg_temp.buscar(jsonb_build_array(pg_temp.alvo((SELECT b FROM tr), 'b'), pg_temp.alvo((SELECT p FROM tr), 'b'),
                                           pg_temp.alvo((SELECT g FROM tr), 'b'), pg_temp.alvo((SELECT c FROM tr), 'a')))
          ->> 'campo', 'alvos', '4 alvos → invalido/alvos');
SELECT is(pg_temp.buscar(jsonb_build_array(pg_temp.alvo((SELECT b FROM tr), 'x'))) ->> 'campo', 'alvos',
  'sentido fora de a/b → invalido/alvos');
SELECT is(pg_temp.buscar('[{"trayecto_id":"nao-e-uuid","sentido":"a"}]') ->> 'campo', 'alvos',
  'trayecto_id que não é uuid → invalido/alvos');
SELECT is(pg_temp.buscar(jsonb_build_array(pg_temp.alvo((SELECT o FROM tr), 'b'))) ->> 'erro', 'indisponivel',
  'alvo oculto → indisponivel');
SELECT is(pg_temp.buscar(jsonb_build_array(pg_temp.alvo(gen_random_uuid(), 'b'))) ->> 'erro', 'indisponivel',
  'alvo inexistente → indisponivel');

-- repetidos e unidos colapsam: [B_b, A_a (= B_b), B_b] → [B_b]
CREATE TEMP TABLE r4 AS SELECT pg_temp.buscar(jsonb_build_array(
  pg_temp.alvo((SELECT b FROM tr), 'b'), pg_temp.alvo((SELECT a FROM tr), 'a'), pg_temp.alvo((SELECT b FROM tr), 'b'))) AS r;
SELECT is((SELECT alvos FROM public.buscas WHERE id = (SELECT (r ->> 'busca_id')::uuid FROM r4)),
  ARRAY[(SELECT b FROM tr)::text || '_b'], 'repetidos e unidos colapsam num alvo só');

-- carros dos 3 alvos entram; o sentido errado de um alvo não
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.75, -63.18, 300 + n * 10) FROM generate_series(4, 7) n;
UPDATE public.sessoes_rodar SET trayecto_id = (SELECT p FROM tr), sentido = 'b' WHERE chofer_id = pg_temp.u('c4');
UPDATE public.sessoes_rodar SET trayecto_id = (SELECT g FROM tr), sentido = 'b' WHERE chofer_id = pg_temp.u('c5');
UPDATE public.sessoes_rodar SET trayecto_id = (SELECT g FROM tr), sentido = 'a' WHERE chofer_id = pg_temp.u('c6');  -- volta
UPDATE public.sessoes_rodar SET trayecto_id = (SELECT c FROM tr), sentido = 'b' WHERE chofer_id = pg_temp.u('c7');  -- fora
CREATE TEMP TABLE r5 AS SELECT pg_temp.buscar(jsonb_build_array(
  pg_temp.alvo((SELECT b FROM tr), 'b'), pg_temp.alvo((SELECT p FROM tr), 'b'), pg_temp.alvo((SELECT g FROM tr), 'b'))) AS r;
SELECT is(pg_temp.na_lista((SELECT (r ->> 'busca_id')::uuid FROM r5)), ARRAY['c1', 'c3', 'c4', 'c5'],
  'carros dos 3 alvos entram (B pelo c1 unido, La Pica pelo c3 e c4, Los Guaritos); o sentido errado e outro trayecto não');
SELECT is((SELECT motivo FROM interno.motivo_saida((SELECT (r ->> 'busca_id')::uuid FROM r5), 1, ARRAY[pg_temp.u('c6')])),
  'trocou_sentido', 'o de sentido errado de um alvo → trocou_sentido');

-- proximo_intervalo = 10 com busca aberta de qualquer alvo (P3 aberta)
UPDATE public.buscas SET ultima_consulta_em = interno.agora() WHERE id = (SELECT (r ->> 'busca_id')::uuid FROM r5);
SELECT is(interno.proximo_intervalo((SELECT id FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c5'))), 10,
  'carro do 3º alvo com a busca aberta perto → 10 s');

-- estado_atual: os alvos com as pontas e o "Pasa por" do canônico
SELECT is(testes.chamar(pg_temp.u('a4'), 'SELECT public.estado_atual()') #> '{busca,alvos}',
  jsonb_build_array(
    jsonb_build_object('trayecto_id', (SELECT b FROM tr), 'sentido', 'b', 'ponta_origem', 'Centro',
                       'ponta_destino', 'Tipuro', 'pasa_por', NULL),
    jsonb_build_object('trayecto_id', (SELECT p FROM tr), 'sentido', 'b', 'ponta_origem', 'La Pica',
                       'ponta_destino', 'Tipuro', 'pasa_por', 'Av. Bolívar'),
    jsonb_build_object('trayecto_id', (SELECT g FROM tr), 'sentido', 'b', 'ponta_origem', 'Los Guaritos',
                       'ponta_destino', 'Tipuro', 'pasa_por', NULL)),
  'estado_atual traz os alvos com pontas e pasa_por, na ordem da escolha');

-- o check de buscas.alvos recusa formato errado e busca aberta sem alvo
SELECT throws_ok(format($$ UPDATE public.buscas SET alvos = ARRAY['%s_c'] WHERE id = %L $$,
                        (SELECT b FROM tr), (SELECT (r ->> 'busca_id')::uuid FROM r5)),
  '23514', NULL, 'check: sentido fora de a/b');
SELECT throws_ok(format($$ UPDATE public.buscas SET alvos = NULL WHERE id = %L $$, (SELECT (r ->> 'busca_id')::uuid FROM r5)),
  '23514', NULL, 'check: busca aberta sem alvos');

SELECT * FROM finish();
ROLLBACK;
