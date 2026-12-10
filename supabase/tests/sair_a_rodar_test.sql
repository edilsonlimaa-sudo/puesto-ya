-- PY-061 · PY-339 · sair_a_rodar(trayecto_id, sentido, livres, lat, lng): validações, criação com a
-- cópia das pontas do trayecto canônico, reabertura e estado_atual.sessao (D-090)
BEGIN;
SELECT plan(21);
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

-- trayectos: zi (o dele), fora (não é dele), oc (oculto) e dup (unido a zi, invertido)
CREATE TEMP TABLE tr AS SELECT 'zi'::text AS nome, testes.trayecto('Zona Industrial', 'Centro', 'Av. Bolívar') AS id;
INSERT INTO tr VALUES ('fora', testes.trayecto('Los Guaritos', 'Centro')), ('oc', testes.trayecto('Juanico', 'Centro'));
UPDATE public.trayectos SET oculto = true WHERE id = (SELECT id FROM tr WHERE nome = 'oc');
WITH x AS (INSERT INTO public.trayectos (ponta_a, ponta_b, zona_aprox, unido_a, invertido)
           VALUES ('El Centro', 'Zona Ind', extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326),
                   (SELECT id FROM tr WHERE nome = 'zi'), true) RETURNING id)
INSERT INTO tr SELECT 'dup', id FROM x;
CREATE FUNCTION pg_temp.t(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM tr WHERE nome = n $$;
UPDATE public.trayectos SET ultimo_uso = interno.agora() - interval '10 days' WHERE id = pg_temp.t('zi');
INSERT INTO public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
VALUES ('00000000-0000-0000-0000-0000000061c1', pg_temp.t('zi'), interno.agora() - interval '10 days');
CREATE FUNCTION pg_temp.rodar(t uuid, sentido text, livres int, lat text default '9.75') RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000061c1',
    format('SELECT public.sair_a_rodar(%L, %L, %s, %s, -63.18)', t, sentido, livres, lat)) $$;

SELECT throws_ok($$ SELECT testes.chamar('00000000-0000-0000-0000-0000000061a1',
                    format('SELECT public.sair_a_rodar(%L, ''b'', 2, 9.75, -63.18)', pg_temp.t('zi'))) $$,
  'PY002', 'papel_errado', 'passageiro não sai a rodar');

-- ── validações ────────────────────────────────────────────────────────────
SELECT is(pg_temp.rodar(pg_temp.t('fora'), 'b', 2) ->> 'campo', 'trayecto',
  'trayecto de que o chofer não faz parte → invalido/trayecto');
SELECT is(pg_temp.rodar(gen_random_uuid(), 'b', 2) ->> 'campo', 'trayecto', 'trayecto inexistente → invalido/trayecto');
SELECT is(pg_temp.rodar(pg_temp.t('oc'), 'b', 2) ->> 'erro', 'indisponivel', 'trayecto oculto → indisponivel');
SELECT is(pg_temp.rodar(pg_temp.t('zi'), 'x', 2) ->> 'campo', 'sentido', 'sentido fora de a/b → invalido/sentido');
SELECT is(pg_temp.rodar(pg_temp.t('zi'), 'b', 5) ->> 'campo', 'livres',
  'livres acima dos puestos do carro → invalido/livres');
SELECT is((SELECT count(*)::int FROM public.sessoes_rodar
            WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1'), 0,
  'nenhuma recusa criou sessão');

-- ── cria (por um id unido e invertido: vai para o canônico, sentido desfeito) ──
CREATE TEMP TABLE r1 AS SELECT pg_temp.rodar(pg_temp.t('dup'), 'a', 1, '9.7512') AS r;
SELECT row_eq($$ SELECT r #>> '{sessao,estado}', (r #>> '{sessao,livres}')::int, (r #>> '{sessao,ocupados}')::int,
                        (r ->> 'proximo_intervalo')::int FROM r1 $$,
  ROW('rodando'::text, 1, 3, 20), 'sessão rodando: ocupados = total − livres, intervalo 20 s');
SELECT row_eq($$ SELECT trayecto_id, sentido::text, ponta_a, ponta_b, ponta_a_norm, char_length(celula_inicio)
                   FROM public.sessoes_rodar WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1' $$,
  ROW(pg_temp.t('zi'), 'b'::text, 'Zona Industrial'::text, 'Centro'::text, 'zona industrial'::text, 6),
  'id unido e invertido → sessão com o canônico, sentido invertido e pontas copiadas do canônico');
SELECT is((SELECT r #>> '{sessao,trayecto_id}' FROM r1), pg_temp.t('zi')::text, 'a sessão devolvida traz o trayecto_id');
SELECT ok((SELECT ultimo_uso = interno.agora() FROM public.trayectos WHERE id = pg_temp.t('zi'))
          AND (SELECT ultima_vez = interno.agora() FROM public.trayecto_choferes
                WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1'),
  'ultimo_uso do trayecto e ultima_vez do chofer atualizados');
SELECT row_eq($$ SELECT dados ->> 'trayecto_id', dados ->> 'sentido', dados ->> 'celula'
                   FROM public.eventos WHERE ts >= now() AND tipo = 'rodar_inicio'
                    AND usuario_id = '00000000-0000-0000-0000-0000000061c1' $$,
  ROW(pg_temp.t('zi')::text, 'b'::text,
      (SELECT celula_inicio FROM public.sessoes_rodar WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1')),
  'evento rodar_inicio com trayecto_id, sentido e célula');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000061c1', $$ SELECT public.estado_atual() $$) #>> '{sessao,trayecto_id}',
  pg_temp.t('zi')::text, 'estado_atual traz a sessão com o trayecto');

-- a cópia das pontas não muda se o trayecto for unido depois (a fusão é que ajusta, PY-342)
UPDATE public.trayectos SET unido_a = pg_temp.t('fora') WHERE id = pg_temp.t('zi');
SELECT row_eq($$ SELECT ponta_a, ponta_b FROM public.sessoes_rodar
                  WHERE chofer_id = '00000000-0000-0000-0000-0000000061c1' $$,
  ROW('Zona Industrial'::text, 'Centro'::text), 'a cópia das pontas fica como na saída');
UPDATE public.trayectos SET unido_a = NULL WHERE id = pg_temp.t('zi');

-- ── reabertura ────────────────────────────────────────────────────────────
SELECT testes.avancar(20 * 60);
SELECT is(pg_temp.rodar(pg_temp.t('fora'), 'a', 4) #>> '{sessao,id}', (SELECT r #>> '{sessao,id}' FROM r1),
  'reabrir em ≤ 30 min devolve a mesma sessão');

SELECT testes.avancar(11 * 60);
CREATE TEMP TABLE r2 AS SELECT pg_temp.rodar(pg_temp.t('zi'), 'a', 4) AS r;
SELECT isnt((SELECT r #>> '{sessao,id}' FROM r2), (SELECT r #>> '{sessao,id}' FROM r1),
  'sem ping há mais de 30 min: abre outra sessão');
SELECT row_eq($$ SELECT estado, motivo_fim FROM public.sessoes_rodar
                  WHERE id = (SELECT (r #>> '{sessao,id}')::uuid FROM r1) $$,
  ROW('fora'::text, 'sem_ping'::text), 'a antiga ficou fora por sem_ping');
SELECT is((SELECT dados ->> 'motivo' FROM public.eventos WHERE ts >= now() AND tipo = 'rodar_fim'
             AND usuario_id = '00000000-0000-0000-0000-0000000061c1'), 'sem_ping',
  'evento rodar_fim com o motivo');
SELECT is((SELECT sentido::text FROM public.sessoes_rodar WHERE id = (SELECT (r #>> '{sessao,id}')::uuid FROM r2)), 'a',
  'pelo id canônico, o sentido vale como veio');

SELECT is(pg_temp.rodar(pg_temp.t('zi'), 'a', 4, '200') #>> '{sessao,id}', (SELECT r #>> '{sessao,id}' FROM r2),
  'com sessão rodando viva, nem a posição é revalidada: devolve a mesma');
SELECT is((SELECT count(*)::int FROM public.sessoes_rodar s JOIN public.trayectos t ON t.id = s.trayecto_id
            WHERE s.chofer_id = '00000000-0000-0000-0000-0000000061c1' AND t.unido_a IS NOT NULL), 0,
  'nenhuma sessão aponta para um trayecto unido');

SELECT * FROM finish();
ROLLBACK;
