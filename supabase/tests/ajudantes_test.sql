-- PY-042 · Ajudantes do servidor e do pgTAP (arq §4.1, §4.8, §12.1)
BEGIN;
SELECT plan(26);

-- Contas próprias do teste (o trigger cria a linha em usuarios)
INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000000c1', '584149990001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a1', '584149990002', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', '584149990003', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d1', '584149990004', 'authenticated', 'authenticated');
UPDATE public.usuarios SET papel = 'chofer'     WHERE id = '00000000-0000-0000-0000-0000000000c1';
UPDATE public.usuarios SET papel = 'passageiro' WHERE id = '00000000-0000-0000-0000-0000000000a1';
-- b1 fica sem papel (parou na C3)
UPDATE public.usuarios SET papel = 'chofer', suspenso = true WHERE id = '00000000-0000-0000-0000-0000000000d1';

-- ── interno.exigir ──────────────────────────────────────────────────────────
SELECT throws_ok($$ SELECT interno.exigir() $$, 'PY003', 'sem_sessao', 'sem jwt → sem_sessao');

SELECT testes.jwt('00000000-0000-0000-0000-0000000000c1');
SELECT is(interno.exigir('chofer'), '00000000-0000-0000-0000-0000000000c1'::uuid, 'chofer passa em exigir(chofer)');

SELECT testes.jwt('00000000-0000-0000-0000-0000000000a1');
SELECT throws_ok($$ SELECT interno.exigir('chofer') $$, 'PY002', 'papel_errado', 'passageiro em RPC de chofer → papel_errado');
SELECT is(interno.exigir(), '00000000-0000-0000-0000-0000000000a1'::uuid, 'exigir() aceita qualquer papel');

SELECT testes.jwt('00000000-0000-0000-0000-0000000000b1');
SELECT is(interno.exigir(), '00000000-0000-0000-0000-0000000000b1'::uuid, 'conta sem papel passa em exigir()');
SELECT throws_ok($$ SELECT interno.exigir('passageiro') $$, 'PY002', 'papel_errado', 'conta sem papel → papel_errado');

SELECT testes.jwt('00000000-0000-0000-0000-0000000000d1');
SELECT throws_ok($$ SELECT interno.exigir('chofer') $$, 'PY001', 'suspenso', 'suspenso → suspenso, mesmo com o papel certo');
SELECT throws_ok($$ SELECT interno.exigir() $$, 'PY001', 'suspenso', 'suspenso → suspenso em RPC comum');

SELECT testes.jwt('00000000-0000-0000-0000-0000000000ff');
SELECT throws_ok($$ SELECT interno.exigir() $$, 'PY003', 'sem_sessao', 'jwt sem linha em usuarios → sem_sessao');

-- ── ok / erro ───────────────────────────────────────────────────────────────
SELECT ok((interno.ok('{"x":1}') ->> 'ok')::boolean AND interno.ok('{"x":1}') ->> 'x' = '1'
          AND interno.ok() ? 'agora', 'ok() → {ok:true, agora, ...}');
SELECT is(interno.erro('limite') ->> 'erro', 'limite', 'erro(limite) → {ok:false, erro:limite}');
SELECT throws_ok($$ SELECT interno.erro('inventado') $$, 'P0001', NULL, 'código fora da lista da §4.1 → exceção');

-- ── param ───────────────────────────────────────────────────────────────────
CREATE TEMP TABLE tr AS SELECT testes.trayecto('Centro', 'Tipuro') AS b, testes.trayecto('La Cruz', 'Centro') AS c;
INSERT INTO public.trayectos (ponta_a, ponta_b, zona_aprox, unido_a, invertido)
SELECT 'Tipuro', 'El Centro', extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326), b, true FROM tr;
ALTER TABLE tr ADD COLUMN a uuid;
UPDATE tr SET a = (SELECT id FROM public.trayectos WHERE unido_a = tr.b AND ponta_b = 'El Centro');
INSERT INTO public.parametros_trayecto (trayecto_id, chave, valor) SELECT b, 'lista_raio_min_m', 200 FROM tr;
SELECT is(interno.param('lista_raio_min_m'), 150::numeric, 'param sem trayecto → valor global');
SELECT is(interno.param('lista_raio_min_m', (SELECT b FROM tr)), 200::numeric, 'param com trayecto sobrescrito → valor do trayecto');
SELECT is(interno.param('lista_raio_min_m', (SELECT c FROM tr)), 150::numeric, 'param com outro trayecto → valor global');
SELECT is(interno.param('lista_raio_min_m', (SELECT a FROM tr)), 200::numeric, 'param de um trayecto unido → valor do canônico');
SELECT throws_ok($$ SELECT interno.param('nao_existe') $$, 'P0001', 'parâmetro inexistente: nao_existe', 'parâmetro inexistente → exceção');

-- ── trayecto_canonico (D-090) ───────────────────────────────────────────────
SELECT is(interno.trayecto_canonico((SELECT b FROM tr), 'a'), (SELECT b FROM tr)::text || '_a', 'canônico → o próprio par');
SELECT is(interno.trayecto_canonico((SELECT a FROM tr), 'a'), (SELECT b FROM tr)::text || '_b',
  'unido e invertido → o destino, com o sentido desfeito');
UPDATE public.trayectos SET invertido = false WHERE id = (SELECT a FROM tr);
SELECT is(interno.trayecto_canonico((SELECT a FROM tr), 'a'), (SELECT b FROM tr)::text || '_a',
  'unido sem inverter → o destino, mesmo sentido');

-- ── texto_bloqueado ─────────────────────────────────────────────────────────
SELECT ok(interno.texto_bloqueado('¡PUTA!'), 'palavrão com pontuação e maiúscula é bloqueado');
SELECT ok(interno.texto_bloqueado('Hijo  de   puta'), 'expressão de várias palavras com espaços extras é bloqueada');
SELECT ok(NOT interno.texto_bloqueado('Computadora'), 'palavra que só contém o palavrão passa');

-- ── registrar_evento + relógio ──────────────────────────────────────────────
SELECT set_config('teste.agora', '2027-01-10 08:00:00-04', true);
SELECT is(testes.avancar(90), '2027-01-10 08:01:30-04'::timestamptz, 'avancar(90) anda o relógio 90 s');

SELECT testes.jwt('00000000-0000-0000-0000-0000000000c1');
SELECT interno.registrar_evento('teste_py042', '{"a":1}');
SELECT row_eq(
  $$ SELECT usuario_id, papel, ts, dados FROM public.eventos WHERE ts >= now() AND tipo = 'teste_py042' $$,
  ROW('00000000-0000-0000-0000-0000000000c1'::uuid, 'chofer'::text,
      '2027-01-10 08:01:30-04'::timestamptz, '{"a":1}'::jsonb),
  'registrar_evento grava usuário, papel, ts do relógio e dados'
);

-- ── testes.como: vira authenticated e não enxerga interno ───────────────────
SELECT testes.como('00000000-0000-0000-0000-0000000000a1');
SELECT throws_ok($$ SELECT interno.exigir() $$, '42501', NULL, 'authenticated não chama interno.* direto');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
