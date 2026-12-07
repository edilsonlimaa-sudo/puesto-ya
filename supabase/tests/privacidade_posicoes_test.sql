-- PY-304 · D-074: grade de ~250 m e nada de coordenada guardada no tempo real.
BEGIN;
SELECT plan(4);

SELECT is(interno.posicao_grade(9.7393, -63.2026), '{"lat": 9.74025, "lng": -63.2025}'::jsonb,
  'posição encaixada na grade de 0,00225°');
SELECT ok((SELECT abs((interno.posicao_grade(9.7393, -63.2026) ->> 'lat')::float8 - 9.7393) * 110600 <= 125),
  'o erro máximo é meia célula (~125 m)');

-- mensagens de tempo real: a velha some, a nova fica
INSERT INTO realtime.messages (topic, extension, event, payload, private, inserted_at, updated_at)
VALUES ('usuario:teste-304', 'broadcast', 'posicao', '{"lat": 9.7, "lng": -63.2}', true,
        now() - interval '2 minutes', now() - interval '2 minutes'),
       ('usuario:teste-304', 'broadcast', 'posicao', '{"lat": 9.7, "lng": -63.2}', true, now(), now());
SELECT interno.limpar_realtime();
SELECT is((SELECT count(*)::int FROM realtime.messages WHERE topic = 'usuario:teste-304'), 1,
  'mensagem com mais de 1 min apagada; a recente fica');
SELECT ok(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'limpar-realtime' AND schedule = '30 seconds'),
  'cron limpar-realtime a cada 30 s');

SELECT * FROM finish();
ROLLBACK;
