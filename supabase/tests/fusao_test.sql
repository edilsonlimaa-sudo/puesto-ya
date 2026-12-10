-- PY-342 · fusão e moderação de trayectos pelo fundador (arq §4.9, §11.2, §12.1; D-090, D-094)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(25);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0342-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.na_lista(b uuid) RETURNS text[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(right(c.chofer_id::text, 2) ORDER BY c.chofer_id), '{}')
    FROM interno.candidatos(b, 1) c $$;

-- A = Tipuro ⇄ El Centro (origem), B = Centro ⇄ Tipuro (destino), C já unido a A (invertido)
CREATE TEMP TABLE tr AS SELECT testes.trayecto('Tipuro', 'El Centro') AS a, testes.trayecto('Centro', 'Tipuro') AS b,
                               testes.trayecto('Tipuro', 'Centro Viejo') AS c, testes.trayecto('La Pica', 'Centro') AS x;
-- o banco local é compartilhado (seed, simulador): os outros trayectos vão para longe (> 20 km)
UPDATE public.trayectos SET zona_aprox = CASE WHEN id IN (SELECT unnest(ARRAY[a, b, c, x]) FROM tr)
  THEN extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326) ELSE extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326) END;
UPDATE public.trayectos SET unido_a = (SELECT a FROM tr), invertido = true WHERE id = (SELECT c FROM tr);
UPDATE public.trayectos SET ultimo_uso = interno.agora() + interval '1 hour' WHERE id = (SELECT a FROM tr);
INSERT INTO public.parametros_trayecto (trayecto_id, chave, valor)
SELECT a, 'lista_raio_min_m', 250 FROM tr UNION ALL SELECT a, 'aproximacao_m', 70 FROM tr
UNION ALL SELECT b, 'lista_raio_min_m', 200 FROM tr;

-- choferes: c1 só em A, rodando em A indo a Tipuro (sentido a); c2 em A e em B; c3 com 3 trayectos (A, B, X)
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 500);
UPDATE public.sessoes_rodar SET trayecto_id = (SELECT a FROM tr), sentido = 'a', ponta_a = 'Tipuro', ponta_b = 'El Centro',
       ponta_a_norm = 'tipuro', ponta_b_norm = 'el centro' WHERE chofer_id = pg_temp.u('c1');
DELETE FROM public.trayecto_choferes WHERE chofer_id = pg_temp.u('c1');
INSERT INTO public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
SELECT pg_temp.u('c1'), a, interno.agora() FROM tr;
SELECT testes.usuario(pg_temp.u('c2'), 'chofer');
SELECT testes.usuario(pg_temp.u('c3'), 'chofer');
INSERT INTO public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
SELECT pg_temp.u('c2'), a, interno.agora() FROM tr
UNION ALL SELECT pg_temp.u('c2'), b, interno.agora() - interval '1 day' FROM tr
UNION ALL SELECT pg_temp.u('c3'), a, interno.agora() FROM tr
UNION ALL SELECT pg_temp.u('c3'), b, interno.agora() FROM tr
UNION ALL SELECT pg_temp.u('c3'), x, interno.agora() FROM tr;
-- busca aberta com [A_a, B_b] (as duas vão a Tipuro: depois da fusão ficam 1)
SELECT testes.usuario(pg_temp.u('a1'), 'passageiro');
INSERT INTO public.buscas (passageiro_id, alvos, esquina)
SELECT pg_temp.u('a1'), ARRAY[a::text || '_a', b::text || '_b'],
       extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326) FROM tr;
CREATE TEMP TABLE seq0 AS SELECT seq FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c1');

-- ── o app não alcança o painel ──────────────────────────────────────────────
SELECT throws_ok(format($$ SELECT testes.chamar(%L, format('SELECT painel.unir_trayectos(%%L, %%L, true)', %L, %L)) $$,
                        pg_temp.u('c2'), (SELECT a FROM tr), (SELECT b FROM tr)),
  '42501', NULL, 'authenticated não executa painel.unir_trayectos');
SELECT throws_ok(format($$ SELECT testes.chamar(NULL, %L) $$, format('SELECT painel.ocultar_trayecto(%L)', (SELECT b FROM tr))),
  '42501', NULL, 'anon não executa painel.ocultar_trayecto');
SELECT ok(NOT has_function_privilege('authenticated', 'painel.unir_trayectos(uuid, uuid, boolean)', 'execute')
          AND NOT has_function_privilege('anon', 'painel.ocultar_trayecto(uuid)', 'execute')
          AND NOT has_table_privilege('authenticated', 'painel.k5_trayectos', 'select')
          AND NOT has_table_privilege('anon', 'painel.k6_trayectos_parecidos', 'select'),
  'nem as funções nem as views K-5/K-6 têm grant para o app');

-- ── recusas ───────────────────────────────────────────────────────────────
SELECT throws_ok(format('SELECT painel.unir_trayectos(%L, %L, false)', (SELECT b FROM tr), (SELECT b FROM tr)),
  'P0001', NULL, 'origem = destino → erro');
SELECT throws_ok(format('SELECT painel.unir_trayectos(%L, %L, false)', (SELECT a FROM tr), (SELECT c FROM tr)),
  'P0001', NULL, 'destino não canônico → erro');

-- K-6 sugere o par (Centro ⇄ Tipuro × Tipuro ⇄ El Centro, invertido)
SELECT ok(EXISTS (SELECT 1 FROM painel.k6_trayectos_parecidos
                   WHERE invertido_sugerido AND sql_k6 LIKE '%' || (SELECT a FROM tr) || '%'
                     AND sql_k6 LIKE '%' || (SELECT b FROM tr) || '%'),
  'K-6 mostra o par parecido com o invertido sugerido');

-- ── une A em B, invertido ─────────────────────────────────────────────────
SELECT lives_ok(format('SELECT painel.unir_trayectos(%L, %L, true)', (SELECT a FROM tr), (SELECT b FROM tr)),
  'une A em B com invertido');
SELECT row_eq($$ SELECT unido_a, invertido FROM public.trayectos WHERE id = (SELECT a FROM tr) $$,
  ROW((SELECT b FROM tr), true), 'A.unido_a = B, invertido');
SELECT is(interno.trayecto_canonico((SELECT a FROM tr), 'a'), (SELECT b FROM tr)::text || '_b', 'trayecto_canonico(A, a) = B_b');
SELECT row_eq($$ SELECT unido_a, invertido FROM public.trayectos WHERE id = (SELECT c FROM tr) $$,
  ROW((SELECT b FROM tr), false), 'C, que estava unido a A, aponta para B com o invertido composto');
SELECT is((SELECT array_agg(right(chofer_id::text, 2) ORDER BY chofer_id) FROM public.trayecto_choferes
            WHERE trayecto_id = (SELECT b FROM tr) AND chofer_id::text LIKE '%-0342-%'), ARRAY['c1', 'c2', 'c3'],
  'chofer só em A passa para B; quem estava nos dois fica com 1 linha');
SELECT is((SELECT count(*)::int FROM public.trayecto_choferes WHERE trayecto_id = (SELECT a FROM tr)), 0, 'A fica sem linhas');
SELECT is((SELECT ultima_vez FROM public.trayecto_choferes WHERE chofer_id = pg_temp.u('c2')), interno.agora(),
  'fica a maior ultima_vez');
SELECT is((SELECT count(*)::int FROM public.trayecto_choferes WHERE chofer_id = pg_temp.u('c3')), 2,
  'ninguém passa de 3: quem tinha A e B (e X) perde a linha de A, não ganha');
SELECT row_eq($$ SELECT trayecto_id, sentido::text, ponta_a, ponta_b, ponta_a_norm,
                        seq = (SELECT seq FROM seq0) + 1
                   FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c1') $$,
  ROW((SELECT b FROM tr), 'b'::text, 'El Centro'::text, 'Tipuro'::text, 'el centro'::text, true),
  'sessão aberta em A sentido a vira B sentido b, pontas trocadas (mesmo destino na cópia), seq + 1');
SELECT is((SELECT alvos FROM public.buscas WHERE passageiro_id = pg_temp.u('a1') AND encerrada_em IS NULL),
  ARRAY[(SELECT b FROM tr)::text || '_b'], 'busca aberta com [A_a, B_b] vira [B_b]');
SELECT is(pg_temp.na_lista((SELECT id FROM public.buscas WHERE passageiro_id = pg_temp.u('a1') AND encerrada_em IS NULL)),
  ARRAY['c1'], 'o carro de A aparece na busca de B');
SELECT is((SELECT array_agg(chave || '=' || valor ORDER BY chave) FROM public.parametros_trayecto
            WHERE trayecto_id = (SELECT b FROM tr)), ARRAY['aproximacao_m=70', 'lista_raio_min_m=200'],
  'parametros da origem passam sem sobrescrever os do destino');
SELECT is((SELECT ultimo_uso FROM public.trayectos WHERE id = (SELECT b FROM tr)), interno.agora() + interval '1 hour',
  'destino.ultimo_uso = o maior');
SELECT is((SELECT dados FROM public.eventos WHERE ts >= now() AND tipo = 'trayecto_unido'),
  jsonb_build_object('origem', (SELECT a FROM tr), 'destino', (SELECT b FROM tr), 'invertido', true),
  'evento trayecto_unido');

-- ── ocultar ───────────────────────────────────────────────────────────────
UPDATE public.posicoes_chofer SET ultimo_movimento_em = interno.agora() WHERE chofer_id = pg_temp.u('c1');
SELECT is(jsonb_array_length(testes.chamar(pg_temp.u('a1'), 'SELECT public.rodando_ahora(9.75, -63.18)') -> 'trayectos'), 1,
  'antes de ocultar, o carro aparece em rodando_ahora');
SELECT painel.ocultar_trayecto((SELECT a FROM tr));    -- pelo id unido: oculta o canônico B
SELECT ok((SELECT oculto FROM public.trayectos WHERE id = (SELECT b FROM tr))
          AND NOT EXISTS (SELECT 1 FROM public.trayecto_choferes WHERE trayecto_id = (SELECT b FROM tr)),
  'ocultar: o canônico fica oculto e as linhas de trayecto_choferes saem');
SELECT is((SELECT estado FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c1')), 'rodando',
  'a sessão aberta continua rodando');
SELECT is(testes.chamar(pg_temp.u('a1'), 'SELECT public.rodando_ahora(9.75, -63.18)') -> 'trayectos', '[]'::jsonb,
  'oculto some de rodando_ahora');
SELECT is((SELECT array_agg(t ->> 'id') FROM jsonb_array_elements(testes.chamar(pg_temp.u('c3'),
            'SELECT public.trayectos_parecidos(''Centro'', ''Tipuro'', 9.75, -63.18)') -> 'trayectos') t),
  ARRAY[(SELECT x FROM tr)::text],
  'oculto some de trayectos_parecidos');

SELECT * FROM finish();
ROLLBACK;
