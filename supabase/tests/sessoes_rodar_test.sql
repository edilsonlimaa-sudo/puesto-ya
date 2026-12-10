-- PY-060 · sessoes_rodar e posicoes_chofer: invariante de assentos, uma sessão
-- rodando por chofer, posição apagada com a sessão, salvar_carro recusa rodando.
BEGIN;
-- O banco local é compartilhado (simulador, trilhas): o teste começa sem sessões
-- (o ROLLBACK do fim devolve tudo).
DELETE FROM public.sessoes_rodar;
SELECT plan(9);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000006c1', '584149996001', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000006c1', $$ SELECT public.salvar_perfil('Juan', 'chofer', true) $$);
SELECT testes.chamar('00000000-0000-0000-0000-0000000006c1',
  $$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $$);

-- ── invariante de assentos ─────────────────────────────────────────────────
SELECT throws_ok($$
  INSERT INTO public.sessoes_rodar (chofer_id, trayecto_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm, sentido,
                                    puestos_total, livres, ocupados)
  VALUES ('00000000-0000-0000-0000-0000000006c1', testes.trayecto(), 'Centro', 'Tipuro', 'centro', 'tipuro', 'b', 4, 3, 0) $$,
  '23514', NULL, 'livres + ocupados + apartados_n ≠ total é recusado');
SELECT throws_ok($$
  INSERT INTO public.sessoes_rodar (chofer_id, trayecto_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm, sentido,
                                    puestos_total, livres, ocupados)
  VALUES ('00000000-0000-0000-0000-0000000006c1', testes.trayecto(), 'Centro', 'Tipuro', 'centro', 'tipuro', 'b', 4, 5, -1) $$,
  '23514', NULL, 'assento negativo é recusado');

INSERT INTO public.sessoes_rodar (id, chofer_id, trayecto_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm, sentido,
                                  puestos_total, livres, ocupados)
VALUES ('00000000-0000-0000-0000-00000000a601', '00000000-0000-0000-0000-0000000006c1', testes.trayecto(),
        'Centro', 'Tipuro', 'centro', 'tipuro', 'b', 4, 3, 1);
SELECT throws_ok($$ UPDATE public.sessoes_rodar SET ocupados = 2
                     WHERE id = '00000000-0000-0000-0000-00000000a601' $$,
  '23514', NULL, 'update que quebra a soma é recusado');
SELECT lives_ok($$ UPDATE public.sessoes_rodar SET ocupados = 2, livres = 2
                    WHERE id = '00000000-0000-0000-0000-00000000a601' $$,
  'update que mantém a soma passa');

-- ── uma sessão rodando por chofer ─────────────────────────────────────────
SELECT throws_ok($$
  INSERT INTO public.sessoes_rodar (chofer_id, trayecto_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm, sentido,
                                    puestos_total, livres, ocupados)
  VALUES ('00000000-0000-0000-0000-0000000006c1', testes.trayecto(), 'Centro', 'Tipuro', 'centro', 'tipuro', 'a', 4, 4, 0) $$,
  '23505', NULL, 'segunda sessão rodando do mesmo chofer é recusada');

-- ── salvar_carro recusa rodando ───────────────────────────────────────────
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000006c1',
            $$ SELECT public.salvar_carro('Malibu', 'gris', 'AB123CD', 4, true) $$) ->> 'erro', 'rodando',
  'trocar o carro rodando → rodando');

-- ── posição: só enquanto roda ─────────────────────────────────────────────
INSERT INTO public.posicoes_chofer (sessao_id, chofer_id, geo, atualizado_em)
VALUES ('00000000-0000-0000-0000-00000000a601', '00000000-0000-0000-0000-0000000006c1',
        extensions.st_makepoint(-63.18, 9.75)::extensions.geography, now());
DELETE FROM public.sessoes_rodar WHERE id = '00000000-0000-0000-0000-00000000a601';
SELECT is((SELECT count(*)::int FROM public.posicoes_chofer), 0, 'apagar a sessão apaga a posição');

SELECT is(testes.chamar('00000000-0000-0000-0000-0000000006c1',
            $$ SELECT public.salvar_carro('Malibu', 'gris', 'AB123CD', 4, true) $$) ->> 'ok', 'true',
  'sem sessão rodando, o carro troca');

-- ── ninguém lê as tabelas pela API ────────────────────────────────────────
SELECT ok(NOT has_table_privilege('authenticated', 'public.posicoes_chofer', 'SELECT')
          AND NOT has_table_privilege('authenticated', 'public.sessoes_rodar', 'SELECT'),
  'authenticated não lê sessoes_rodar nem posicoes_chofer');

SELECT * FROM finish();
ROLLBACK;
