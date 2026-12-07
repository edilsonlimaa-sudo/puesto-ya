-- PY-061 · sair_a_rodar: validações, criação, reabertura e estado_atual.sessao
BEGIN;
SELECT plan(17);
-- A trava de D-080 tem teste próprio (identidade_verificacao); aqui ela fica desligada,
-- qualquer que seja o parâmetro no banco local.
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000061a1', '584149961001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000061c1', '584149961002', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000061a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);
SELECT testes.chamar('00000000-0000-0000-0000-0000000061c1', $$ SELECT public.salvar_perfil('Juan', 'chofer', true) $$);
SELECT testes.chamar('00000000-0000-0000-0000-0000000061c1',
  $$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $$);
INSERT INTO public.apelidos_ponta (variante, principal) VALUES ('Zona Ind', 'Zona Industrial');

SELECT throws_ok($$ SELECT testes.chamar('00000000-0000-0000-0000-0000000061a1',
                    'SELECT public.sair_a_rodar(''Centro'', ''Tipuro'', ''b'', 2, 9.75, -63.18)') $$,
  'PY002', 'papel_errado', 'passageiro não sai a rodar');

-- ── validações (o app monta a frase pelo motivo) ──────────────────────────
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1',
            $$ SELECT public.sair_a_rodar('Centro', ' céntro ', 'b', 2, 9.75, -63.18) $$) ->> 'motivo', 'iguais',
  'pontas iguais depois de normalizar → invalido/iguais');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1',
            $$ SELECT public.sair_a_rodar('Zona Ind', 'Zona Industrial', 'b', 2, 9.75, -63.18) $$) ->> 'motivo', 'iguais',
  'apelido juntado à mão conta como a mesma ponta');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1',
            $$ SELECT public.sair_a_rodar('Centro', repeat('a', 31), 'b', 2, 9.75, -63.18) $$) ->> 'motivo', 'longa',
  'ponta com mais de 30 → invalido/longa');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1',
            $$ SELECT public.sair_a_rodar('Centro', 'La Verga', 'b', 2, 9.75, -63.18) $$) ->> 'erro', 'texto_bloqueado',
  'ponta bloqueada → texto_bloqueado');
SELECT is((SELECT dados ->> 'texto' FROM public.eventos WHERE ts >= now() AND tipo = 'letreiro_bloqueado'
             AND usuario_id = '00000000-0000-0000-0000-0000000061c1'), 'La Verga',
  'evento letreiro_bloqueado com o texto');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1',
            $$ SELECT public.sair_a_rodar('Centro', 'Tipuro', 'b', 5, 9.75, -63.18) $$) ->> 'campo', 'livres',
  'livres acima dos puestos do carro → invalido/livres');
SELECT is((SELECT count(*)::int FROM public.sessoes_rodar
            WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1'), 0,
  'nenhuma recusa criou sessão');

-- ── cria ──────────────────────────────────────────────────────────────────
CREATE TEMP TABLE r1 AS SELECT testes.chamar('00000000-0000-0000-0000-0000000061c1',
  $$ SELECT public.sair_a_rodar(' Centro ', 'Tipuro', 'b', 1, 9.7512, -63.1834) $$) AS r;
SELECT row_eq($$ SELECT r #>> '{sessao,estado}', (r #>> '{sessao,livres}')::int, (r #>> '{sessao,ocupados}')::int,
                        r #>> '{sessao,ponta_a}', (r ->> 'proximo_intervalo')::int FROM r1 $$,
  ROW('rodando'::text, 1, 3, 'Centro'::text, 20), 'sessão rodando: ocupados = total − livres, ponta sem espaços, intervalo 20 s');
SELECT row_eq($$ SELECT round(extensions.st_y(inicio_aprox::extensions.geometry)::numeric, 4),
                        round(extensions.st_x(inicio_aprox::extensions.geometry)::numeric, 4),
                        char_length(celula_inicio)
                   FROM public.sessoes_rodar WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1' $$,
  ROW(9.75::numeric, -63.18::numeric, 6), 'início arredondado a ~1 km e célula geohash 6');
SELECT is((SELECT dados ->> 'celula' FROM public.eventos WHERE ts >= now() AND tipo = 'rodar_inicio'
             AND usuario_id = '00000000-0000-0000-0000-0000000061c1'),
          (SELECT celula_inicio FROM public.sessoes_rodar WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1'),
  'evento rodar_inicio com a célula');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1', $$ SELECT public.estado_atual() $$) #>> '{sessao,estado}',
  'rodando', 'estado_atual traz a sessão rodando');

-- ── reabertura ────────────────────────────────────────────────────────────
SELECT testes.avancar(20 * 60);
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1',
            $$ SELECT public.sair_a_rodar('Otra', 'Cosa', 'a', 4, 9.75, -63.18) $$) #>> '{sessao,id}',
          (SELECT r #>> '{sessao,id}' FROM r1),
  'reabrir em ≤ 30 min devolve a mesma sessão');

SELECT testes.avancar(11 * 60);
CREATE TEMP TABLE r2 AS SELECT testes.chamar('00000000-0000-0000-0000-0000000061c1',
  $$ SELECT public.sair_a_rodar('Centro', 'Tipuro', 'a', 4, 9.75, -63.18) $$) AS r;
SELECT isnt((SELECT r #>> '{sessao,id}' FROM r2), (SELECT r #>> '{sessao,id}' FROM r1),
  'sem ping há mais de 30 min: abre outra sessão');
SELECT row_eq($$ SELECT estado, motivo_fim FROM public.sessoes_rodar
                  WHERE id = (SELECT (r #>> '{sessao,id}')::uuid FROM r1) $$,
  ROW('fora'::text, 'sem_ping'::text), 'a antiga ficou fora por sem_ping');
SELECT is((SELECT dados ->> 'motivo' FROM public.eventos WHERE ts >= now() AND tipo = 'rodar_fim'
             AND usuario_id = '00000000-0000-0000-0000-0000000061c1'), 'sem_ping',
  'evento rodar_fim com o motivo');

SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1',
            $$ SELECT public.sair_a_rodar('Centro', 'Tipuro', 'a', 4, 200, -63.18) $$) #>> '{sessao,id}',
          (SELECT r #>> '{sessao,id}' FROM r2),
  'com sessão rodando viva, nem a posição é revalidada: devolve a mesma');

SELECT * FROM finish();
ROLLBACK;
