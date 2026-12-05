-- PY-110 · canal privado: B não escuta o canal de A; ninguém publica pelo cliente (arq §3, §12.1)
BEGIN;
SELECT plan(6);

\set a '\'00000000-0000-0000-0000-00000000c0a1\''
\set b '\'00000000-0000-0000-0000-00000000c0b2\''

SELECT realtime.send('{"x":1}', 'aviso', 'usuario:' || :a, true);
SELECT realtime.send('{"x":2}', 'aviso', 'usuario:' || :b, true);

-- A escutando o próprio canal: o Realtime libera
SELECT testes.como(:a);
SELECT set_config('realtime.topic', 'usuario:' || :a, true);
SELECT ok((SELECT count(*) FROM realtime.messages WHERE extension = 'broadcast') > 0,
  'A escuta usuario:A');

-- A tentando o canal de B: nada
SELECT set_config('realtime.topic', 'usuario:' || :b, true);
SELECT is((SELECT count(*) FROM realtime.messages), 0::bigint, 'A não escuta usuario:B');

-- Sem topic (fora do Realtime, lendo a tabela direto): nada
SELECT set_config('realtime.topic', '', true);
SELECT is((SELECT count(*) FROM realtime.messages), 0::bigint, 'sem topic, nada');

-- Publicar pelo cliente: recusado
SELECT set_config('realtime.topic', 'usuario:' || :a, true);
SELECT throws_ok(
  format($$INSERT INTO realtime.messages (topic, extension, event, payload, private)
           VALUES ('usuario:%s', 'broadcast', 'aviso', '{}', true)$$, :a),
  '42501', NULL, 'authenticated não publica nem no próprio canal');
RESET ROLE;

-- anon: nada, nem com o topic de alguém
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
SELECT set_config('realtime.topic', 'usuario:' || :a, true);
SELECT is((SELECT count(*) FROM realtime.messages), 0::bigint, 'anon não escuta');
RESET ROLE;

-- A política é exatamente uma, só de SELECT
SELECT is((SELECT array_agg(polcmd::text) FROM pg_policy WHERE polrelid = 'realtime.messages'::regclass),
  ARRAY['r'], 'realtime.messages: só a política de SELECT');

SELECT * FROM finish();
ROLLBACK;
