-- PY-338 · RPCs dos trayectos do chofer e trayecto_publico (arq §4.2, §12.1; D-090, D-094)
BEGIN;
SELECT plan(53);
-- O banco local é compartilhado (seed, simulador, trilhas): os trayectos que já existem vão
-- para longe (> 20 km), fora do alcance de ya_existe e parecidos (o ROLLBACK devolve).
UPDATE public.trayectos SET zona_aprox = extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326);

CREATE FUNCTION pg_temp.u(n text) RETURNS uuid LANGUAGE sql AS $$
  SELECT ('00000000-0000-0000-0000-000000338' || lpad(n, 3, '0'))::uuid $$;
CREATE FUNCTION pg_temp.ch(n text, q text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(n), q) $$;
-- criar_trayecto pelo chofer n, a `lat` (lng fixo)
CREATE FUNCTION pg_temp.criar(n text, a text, b text, pasa text default null, lat float8 default 9.75)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.ch(n, format('SELECT public.criar_trayecto(%L, %L, %L, %s, -63.18)', a, b, pasa, lat)) $$;

-- hora fixa: 10/12 às 10:00 em Caracas
SELECT set_config('teste.agora', '2026-12-10 10:00:00-04', true);
SELECT testes.usuario(pg_temp.u(n::text), 'chofer') FROM generate_series(1, 9) n;
SELECT testes.usuario(pg_temp.u('20'), 'passageiro');
SELECT testes.usuario(pg_temp.u('30'), 'chofer', NULL, 'en_revision');
UPDATE public.parametros SET valor = 1 WHERE chave = 'verificacao_obrigatoria';

-- ── criar ────────────────────────────────────────────────────────────────────
CREATE TEMP TABLE zi AS SELECT pg_temp.criar('1', ' Zona Industrial ', 'Centro', '  ') AS r;
SELECT ok((SELECT (r ->> 'ok')::boolean FROM zi), 'cria o trayecto');
SELECT row_eq($$ SELECT r #>> '{trayecto,ponta_a}', r #>> '{trayecto,pasa_por}', r #> '{trayecto}' ? 'criado_por'
                   FROM zi $$,
  ROW('Zona Industrial'::text, NULL::text, false), 'pontas sem espaços, "Pasa por" vazio vira null, sem criado_por');
CREATE TEMP TABLE ids AS SELECT 'zi'::text AS nome, (r #>> '{trayecto,id}')::uuid AS id FROM zi;
CREATE FUNCTION pg_temp.id(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM ids WHERE nome = n $$;
SELECT is((SELECT count(*)::int FROM public.trayecto_choferes WHERE chofer_id = pg_temp.u('1')
             AND trayecto_id = pg_temp.id('zi')), 1, 'ao criar, o chofer já entra');
SELECT row_eq($$ SELECT round(extensions.st_y(zona_aprox::extensions.geometry)::numeric, 2), criado_por
                   FROM public.trayectos WHERE id = pg_temp.id('zi') $$,
  ROW(9.75::numeric, pg_temp.u('1')), 'zona_aprox na grade de ~1 km e criado_por gravado');
SELECT is((SELECT dados ->> 'trayecto_id' FROM public.eventos WHERE tipo = 'trayecto_criado'
             AND usuario_id = pg_temp.u('1')), pg_temp.id('zi')::text, 'evento trayecto_criado com o id');
SELECT ok((SELECT dados ? 'celula' FROM public.eventos WHERE tipo = 'trayecto_criado' AND usuario_id = pg_temp.u('1')),
  'evento trayecto_criado com a célula');

SELECT is(pg_temp.criar('2', 'Centro', ' CENTRÓ ') ->> 'motivo', 'iguais', 'pontas iguais depois de normalizar → iguais');
SELECT is(pg_temp.criar('2', repeat('a', 31), 'Centro') ->> 'motivo', 'longa', 'ponta de 31 → invalido longa');
SELECT is(pg_temp.criar('2', 'Tipuro', 'Centro', repeat('a', 61)) ->> 'campo', 'pasa_por', '"Pasa por" de 61 → invalido');
SELECT is(pg_temp.criar('2', 'Tipuro', '') ->> 'motivo', 'vazia', 'ponta vazia → invalido vazia');
SELECT is(pg_temp.criar('30', 'Tipuro', 'Centro') ->> 'erro', 'nao_aprovado', 'conta não aprovada → nao_aprovado');
SELECT throws_ok($$ SELECT pg_temp.ch('20', 'SELECT public.criar_trayecto(''A'', ''B'', null, 9.75, -63.18)') $$,
  'PY002', 'papel_errado', 'passageira não cria trayecto');

-- ── texto bloqueado ──────────────────────────────────────────────────────────
SELECT row_eq($$ SELECT r ->> 'erro', r ->> 'campo', r ->> 'motivo'
                   FROM (SELECT pg_temp.criar('2', 'Línea 4', 'Centro') r) x $$,
  ROW('texto_bloqueado'::text, 'ponta_a'::text, 'palavra'::text), '"Línea 4" → texto_bloqueado palavra na ponta_a');
SELECT row_eq($$ SELECT r ->> 'campo', r ->> 'motivo'
                   FROM (SELECT pg_temp.criar('2', 'Tipuro', 'Centro', 'Llama al 0414 1234567') r) x $$,
  ROW('pasa_por'::text, 'telefone'::text), 'telefone no "Pasa por" → texto_bloqueado telefone');
SELECT is((SELECT array_agg(dados ->> 'motivo' ORDER BY id) FROM public.eventos
            WHERE tipo = 'letreiro_bloqueado' AND usuario_id = pg_temp.u('2')),
  ARRAY['palavra', 'telefone'], 'evento letreiro_bloqueado com o motivo');
SELECT row_eq($$ SELECT (SELECT dados ->> 'texto' FROM public.eventos WHERE tipo = 'letreiro_bloqueado'
                            AND usuario_id = pg_temp.u('2') AND dados ->> 'motivo' = 'palavra'),
                        (SELECT dados ? 'texto' FROM public.eventos WHERE tipo = 'letreiro_bloqueado'
                            AND usuario_id = pg_temp.u('2') AND dados ->> 'motivo' = 'telefone') $$,
  ROW('Línea 4'::text, false), 'o texto vai no evento só com motivo palavra (telefone nunca é gravado)');

-- ── ya_existe ────────────────────────────────────────────────────────────────
-- a ~5 km, na ordem inversa, com acento e maiúscula diferentes
CREATE TEMP TABLE ye AS SELECT pg_temp.criar('2', 'céntro', 'ZONA industrial', null, 9.795) AS r;
SELECT row_eq($$ SELECT r ->> 'erro', r #>> '{trayecto,id}', (r #>> '{trayecto,n_choferes_30d}')::int FROM ye $$,
  ROW('ya_existe'::text, pg_temp.id('zi')::text, 0), '"Centro ⇄ Zona Industrial" a 5 km → ya_existe com o id certo');
SELECT is(pg_temp.criar('2', 'Centro', 'Zona Industrial', null, 9.92) ->> 'erro', 'ya_existe', 'a 19 km ainda é ya_existe');
INSERT INTO ids SELECT 'zi25', (r #>> '{trayecto,id}')::uuid
  FROM (SELECT pg_temp.criar('2', 'Centro', 'Zona Industrial', null, 9.98) r) x;
SELECT isnt(pg_temp.id('zi25'), NULL, 'a 25 km cria outro (ya_existe não consumiu a criação do dia)');

-- ── limites ──────────────────────────────────────────────────────────────────
SELECT row_eq($$ SELECT r ->> 'erro', r ->> 'motivo' FROM (SELECT pg_temp.criar('1', 'Tipuro', 'Centro') r) x $$,
  ROW('limite'::text, 'dia'::text), '2ª criação no mesmo dia de Caracas → limite dia');
SELECT set_config('teste.agora', '2026-12-10 23:59:00-04', true);
SELECT is(pg_temp.criar('1', 'Tipuro', 'Centro') ->> 'motivo', 'dia', 'às 23:59 de Caracas ainda é o mesmo dia');
SELECT testes.avancar(120);   -- 00:01 de Caracas
INSERT INTO ids SELECT 'tip', (r #>> '{trayecto,id}')::uuid
  FROM (SELECT pg_temp.criar('1', 'Tipuro', 'Centro', 'Av. Bolívar') r) x;
SELECT isnt(pg_temp.id('tip'), NULL, 'às 00:01 de Caracas do dia seguinte cria');

-- chofer 3 entra em 3 trayectos (entrar não tem limite por dia)
SELECT pg_temp.ch('3', format('SELECT public.entrar_trayecto(%L)', id)) FROM ids WHERE nome IN ('zi', 'zi25', 'tip');
SELECT is((SELECT count(*)::int FROM public.trayecto_choferes WHERE chofer_id = pg_temp.u('3')), 3, 'entrou em 3');
SELECT row_eq($$ SELECT r ->> 'erro', r ->> 'motivo' FROM (SELECT pg_temp.criar('3', 'Las Cocuizas', 'Centro') r) x $$,
  ROW('limite'::text, 'trayectos'::text), '4º trayecto por criar → limite trayectos');
SELECT testes.avancar(86400);
INSERT INTO ids SELECT 'coc', (r #>> '{trayecto,id}')::uuid
  FROM (SELECT pg_temp.criar('4', 'Las Cocuizas', 'Centro') r) x;
SELECT is(pg_temp.ch('3', format('SELECT public.entrar_trayecto(%L)', pg_temp.id('coc'))) ->> 'motivo', 'trayectos',
  '4º trayecto por entrar → limite trayectos');
SELECT is(pg_temp.ch('3', format('SELECT public.entrar_trayecto(%L)', pg_temp.id('zi'))) ->> 'ok', 'true',
  'entrar de novo num que já está → ok (idempotente)');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE tipo = 'trayecto_entrou' AND usuario_id = pg_temp.u('3')), 3,
  'o idempotente não grava outro trayecto_entrou');
SELECT is(pg_temp.ch('3', format('SELECT public.sair_trayecto(%L)', pg_temp.id('zi25'))) ->> 'ok', 'true', 'sair → ok');
SELECT testes.avancar(60);
SELECT is(pg_temp.ch('3', format('SELECT public.entrar_trayecto(%L)', pg_temp.id('coc'))) ->> 'ok', 'true',
  'sair devolve a vaga');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE tipo = 'trayecto_saiu'
             AND dados ->> 'trayecto_id' = pg_temp.id('zi25')::text), 1, 'evento trayecto_saiu com o id');
-- o chofer 1 sai do que criou hoje: a criação do dia não volta
SELECT pg_temp.ch('1', format('SELECT public.sair_trayecto(%L)', pg_temp.id('tip')));
SELECT testes.avancar(-86400);
SELECT is(pg_temp.criar('1', 'Juanico', 'Centro') ->> 'motivo', 'dia', 'sair_trayecto não devolve a criação do dia');
SELECT testes.avancar(86400);

-- ── meus_trayectos (o chofer vê só os dele) ──────────────────────────────────
CREATE TEMP TABLE meus AS SELECT pg_temp.ch('3', 'SELECT public.meus_trayectos()') AS r;
SELECT is((SELECT array_agg(e ->> 'id' ORDER BY e ->> 'id') FROM meus, jsonb_array_elements(r -> 'trayectos') e),
  (SELECT array_agg(id::text ORDER BY id::text) FROM ids WHERE nome IN ('zi', 'tip', 'coc')),
  'meus_trayectos traz os 3 dele');
SELECT is((SELECT r #>> '{trayectos,0,id}' FROM meus), pg_temp.id('coc')::text, 'mais recente primeiro');
SELECT is((SELECT jsonb_array_length(pg_temp.ch('5', 'SELECT public.meus_trayectos()') -> 'trayectos')), 0,
  'o chofer B não vê os trayectos do A');

-- ── parecidos ────────────────────────────────────────────────────────────────
CREATE FUNCTION pg_temp.parecidos(a text, b text, lat float8 default 9.75) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.ch('6', format('SELECT public.trayectos_parecidos(%L, %L, %s, -63.18)', a, b, lat)) -> 'trayectos' $$;
SELECT is((SELECT pg_temp.parecidos('Zona Industral', 'Centro') #>> '{0,id}'), pg_temp.id('zi')::text,
  '"Zona Industral" acha "Zona Industrial ⇄ Centro"');
SELECT is((SELECT pg_temp.parecidos('Centro', 'Zona Industrial') #>> '{0,id}'), pg_temp.id('zi')::text,
  'ordem inversa conta');
SELECT ok(NOT (SELECT pg_temp.parecidos('Centro', 'Zona Industrial') -> 0 ?| ARRAY['criado_por', 'zona_aprox']),
  'a saída não tem criado_por nem zona_aprox');
-- 2 choferes rodaram com o zi nos últimos 30 dias; o 3 só entrou
INSERT INTO public.sessoes_rodar (chofer_id, trayecto_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm, sentido,
                                  puestos_total, livres, ocupados, estado, iniciou_em, terminou_em, motivo_fim)
SELECT pg_temp.u(n), pg_temp.id('zi'), 'Zona Industrial', 'Centro', 'zona industrial', 'centro', 'b', 4, 4, 0,
       'fora', interno.agora() - interval '2 days', interno.agora() - interval '1 day', 'dejar_de_rodar'
  FROM unnest(ARRAY['1', '7', '7']) n;
SELECT is((SELECT (pg_temp.parecidos('Zona Industrial', 'Centro') #>> '{0,n_choferes_30d}')::int), 2,
  'n_choferes_30d conta quem rodou (distintos), não quem só entrou');
UPDATE public.trayectos SET ultimo_uso = interno.agora() - interval '61 days' WHERE id = pg_temp.id('tip');
SELECT is((SELECT count(*)::int FROM jsonb_array_elements(pg_temp.parecidos('Tipuro', 'Centro')) e
            WHERE e ->> 'id' = pg_temp.id('tip')::text), 0, 'sem uso há 61 dias não aparece');
SELECT is((SELECT count(*)::int FROM jsonb_array_elements(pg_temp.parecidos('Zona Industrial', 'Centro', 10.0)) e
            WHERE e ->> 'id' = pg_temp.id('zi')::text), 0, 'a mais de 20 km não aparece');
-- 6 parecidos perto: no máximo 5
INSERT INTO public.trayectos (ponta_a, ponta_b, zona_aprox)
SELECT 'Zona Industrial ' || n, 'Centro', extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)
  FROM generate_series(1, 6) n;
SELECT is(jsonb_array_length(pg_temp.parecidos('Zona Industrial', 'Centro')), 5, 'no máximo 5');
SELECT is(pg_temp.parecidos('Zona Industrial', 'Centro') #>> '{0,id}', pg_temp.id('zi')::text,
  'o igual vem primeiro');

-- ── unido e oculto ───────────────────────────────────────────────────────────
-- "El Centro ⇄ Zona Industrial" unido ao zi (invertido); o 25 km oculto
WITH x AS (
  INSERT INTO public.trayectos (ponta_a, ponta_b, zona_aprox, unido_a, invertido)
  VALUES ('Zona Ind', 'El Centro', extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326),
          pg_temp.id('zi'), true) RETURNING id)
INSERT INTO ids SELECT 'dup', id FROM x;
UPDATE public.trayectos SET oculto = true WHERE id = pg_temp.id('zi25');
SELECT is((SELECT count(*)::int FROM jsonb_array_elements(pg_temp.parecidos('Zona Ind', 'El Centro')) e
            WHERE e ->> 'id' = pg_temp.id('dup')::text), 0, 'unido não aparece em parecidos');
SELECT is(pg_temp.criar('8', 'El Centro', 'Zona Ind') #>> '{trayecto,id}', pg_temp.id('zi')::text,
  'par igual a um trayecto unido → ya_existe com o canônico');
SELECT row_eq($$ SELECT r ->> 'erro', r ->> 'motivo'
                   FROM (SELECT pg_temp.criar('8', 'Centro', 'Zona Industrial', null, 9.98) r) x $$,
  ROW('texto_bloqueado'::text, 'oculto'::text), 'par igual a um oculto → texto_bloqueado (a grafia não volta)');
SELECT is((SELECT count(*)::int FROM jsonb_array_elements(pg_temp.parecidos('Centro', 'Zona Industrial', 9.98)) e
            WHERE e ->> 'id' = pg_temp.id('zi25')::text), 0, 'oculto não aparece em parecidos');
SELECT is(pg_temp.ch('9', format('SELECT public.entrar_trayecto(%L)', pg_temp.id('zi25'))) ->> 'erro', 'indisponivel',
  'entrar num oculto → indisponivel');
SELECT is(pg_temp.ch('9', format('SELECT public.entrar_trayecto(%L)', pg_temp.id('dup'))) #>> '{trayecto,id}',
  pg_temp.id('zi')::text, 'entrar por um id unido entra no canônico');

-- ── sair rodando ─────────────────────────────────────────────────────────────
INSERT INTO public.sessoes_rodar (chofer_id, trayecto_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm, sentido,
                                  puestos_total, livres, ocupados)
VALUES (pg_temp.u('9'), pg_temp.id('zi'), 'Zona Industrial', 'Centro', 'zona industrial', 'centro', 'b', 4, 4, 0);
SELECT is(pg_temp.ch('9', format('SELECT public.sair_trayecto(%L)', pg_temp.id('zi'))) ->> 'erro', 'rodando',
  'sair do trayecto com que está rodando → rodando');

-- ── trayecto_publico ─────────────────────────────────────────────────────────
CREATE TEMP TABLE pub AS
SELECT nome, testes.chamar(NULL, format('SELECT public.trayecto_publico(%L)', pg_temp.id(nome))) AS r
  FROM unnest(ARRAY['tip', 'dup']) nome;
SELECT row_eq($$ SELECT r #>> '{trayecto,id}', r #>> '{trayecto,pasa_por}', r #> '{trayecto}' ? 'criado_por',
                        r #> '{trayecto}' ? 'zona_aprox', r ? 'estado' FROM pub WHERE nome = 'tip' $$,
  ROW(pg_temp.id('tip')::text, 'Av. Bolívar'::text, false, false, false),
  'anon executa trayecto_publico: pontas e "Pasa por", sem criado_por nem zona_aprox');
SELECT row_eq($$ SELECT r #>> '{trayecto,id}', r #>> '{trayecto,unido_a}', (r #>> '{trayecto,invertido}')::boolean,
                        r #>> '{trayecto,ponta_a}' FROM pub WHERE nome = 'dup' $$,
  ROW(pg_temp.id('zi')::text, pg_temp.id('zi')::text, true, 'Zona Industrial'::text),
  'trayecto unido → o canônico, com unido_a e invertido');
SELECT is(testes.chamar(NULL, format('SELECT public.trayecto_publico(%L)', pg_temp.id('zi25'))) ->> 'erro',
  'indisponivel', 'oculto → indisponivel');
SELECT is(testes.chamar(NULL, format('SELECT public.trayecto_publico(%L)', gen_random_uuid())) ->> 'erro',
  'indisponivel', 'inexistente → indisponivel');

SELECT * FROM finish();
ROLLBACK;
