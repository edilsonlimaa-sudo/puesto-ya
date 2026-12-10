-- PY-340 · trayecto canônico nas comparações (arq §4.6, §12.1): candidatos, motivo_saida e
-- proximo_intervalo casam por (trayecto canônico, sentido) = any(buscas.alvos) (D-090, D-036)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(9);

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

SELECT * FROM finish();
ROLLBACK;
