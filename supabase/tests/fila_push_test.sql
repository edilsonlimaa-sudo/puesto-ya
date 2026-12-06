-- PY-024 (banco) · interno.avisar, fila_push, reivindicar/marcar, trigger → pg_net (arq §6.1, §7.1)
BEGIN;
SELECT plan(17);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0024-0000000000a1', '584149924001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0024-0000000000a2', '584149924002', 'authenticated', 'authenticated');
INSERT INTO public.push_tokens (usuario_id, token, instalacao_id) VALUES
  ('00000000-0000-0000-0024-0000000000a1', 'token-a1', 'inst-a1');

-- Vault com URL e segredo de teste (a transação desfaz tudo no fim)
DELETE FROM vault.secrets WHERE name IN ('enviar_push_url', 'enviar_push_segredo');
SELECT vault.create_secret('http://127.0.0.1:9/teste', 'enviar_push_url');
SELECT vault.create_secret('segredo-de-teste', 'enviar_push_segredo');
CREATE TEMP TABLE fila0 AS SELECT count(*) AS n FROM net.http_request_queue;

SELECT interno.avisar('00000000-0000-0000-0024-0000000000a1', 'A2', '00000000-0000-0000-0024-00000000e001',
                      3, interno.agora() + interval '2 minutes', '{"cuantos": 2}');

SELECT is((SELECT jsonb_build_object('tipo', envelope ->> 'tipo', 'seq', envelope -> 'seq',
                                     'entidade', envelope ->> 'entidade_id', 'dados', envelope -> 'dados',
                                     'aviso_ok', envelope ->> 'aviso_id' = aviso_id::text)
             FROM public.fila_push WHERE usuario_id = '00000000-0000-0000-0024-0000000000a1'),
  '{"tipo":"A2","seq":3,"entidade":"00000000-0000-0000-0024-00000000e001","dados":{"cuantos":2},"aviso_ok":true}'::jsonb,
  'avisar grava o envelope na fila (tipo, seq, entidade, dados; sem frase)');
SELECT is((SELECT count(*)::int FROM realtime.messages
            WHERE topic = 'usuario:00000000-0000-0000-0024-0000000000a1' AND event = 'aviso' AND private),
  1, 'avisar publica no canal privado usuario:{id}');
SELECT ok((SELECT count(*) FROM net.http_request_queue) > (SELECT n FROM fila0),
  'o insert na fila aciona a Edge pelo pg_net');

SELECT lives_ok($$ SELECT interno.avisar(null, 'B1', gen_random_uuid(), 1, interno.agora()) $$,
  'usuário null (conta apagada): não faz nada');
SELECT throws_ok($$ SELECT interno.avisar('00000000-0000-0000-0024-0000000000a1', 'X9', gen_random_uuid(), 1, interno.agora()) $$,
  'P0001', 'tipo de aviso desconhecido: X9', 'tipo fora da spec §3: erro');

-- a2 sem token; um aviso já vencido
SELECT interno.avisar('00000000-0000-0000-0024-0000000000a2', 'B1', gen_random_uuid(), 1, interno.agora() + interval '5 min');
SELECT interno.avisar('00000000-0000-0000-0024-0000000000a1', 'A3', gen_random_uuid(), 4, interno.agora() - interval '1 second');

CREATE TEMP TABLE r1 AS SELECT public.reivindicar_push(50) -> 'avisos' AS a;
SELECT is((SELECT jsonb_agg(jsonb_build_object('tipo', x ->> 'tipo', 'token', x ->> 'token') ORDER BY x ->> 'tipo')
             FROM r1, jsonb_array_elements(r1.a) x),
  '[{"tipo":"A2","token":"token-a1"},{"tipo":"B1","token":null}]'::jsonb,
  'reivindica os pendentes não vencidos, com o token (null = sem token)');
SELECT is(jsonb_array_length(public.reivindicar_push(50) -> 'avisos'), 0, 'reivindicado não sai de novo');

SELECT testes.avancar(31);
SELECT is(jsonb_array_length(public.reivindicar_push(50) -> 'avisos'), 2,
  'reivindicado há > 30 s sem marca (Edge morreu) volta para a fila');

-- marcações (só as linhas deste teste: o banco local é compartilhado)
CREATE TEMP TABLE ids AS SELECT
  (SELECT id FROM public.fila_push WHERE tipo = 'A2' AND usuario_id = '00000000-0000-0000-0024-0000000000a1') AS a2,
  (SELECT id FROM public.fila_push WHERE tipo = 'B1' AND usuario_id = '00000000-0000-0000-0024-0000000000a2') AS b1;
SELECT public.marcar_push((SELECT a2 FROM ids), false, 'INTERNAL');
SELECT is((SELECT tentativas::int FROM public.fila_push WHERE id = (SELECT a2 FROM ids)), 1,
  'erro temporário: tentativas + 1');
SELECT public.marcar_push((SELECT b1 FROM ids), false, 'sem_token');
SELECT is(jsonb_array_length(public.reivindicar_push(50) -> 'avisos'), 0,
  'erro temporário não volta na hora (não gasta as 3 tentativas no mesmo segundo)');
SELECT testes.avancar(31);
SELECT is((SELECT jsonb_agg(x ->> 'tipo') FROM jsonb_array_elements(public.reivindicar_push(50) -> 'avisos') x),
  '["A2"]'::jsonb, 'o erro temporário volta depois de 30 s; sem_token é final');
SELECT public.marcar_push((SELECT a2 FROM ids), true);
SELECT ok((SELECT enviado_em IS NOT NULL FROM public.fila_push WHERE id = (SELECT a2 FROM ids)), 'ok marca enviado');
SELECT ok(NOT (SELECT simulado FROM public.fila_push WHERE id = (SELECT a2 FROM ids)), 'envio pelo FCM não é simulado');
UPDATE public.fila_push SET enviado_em = NULL WHERE id = (SELECT a2 FROM ids);
SELECT public.marcar_push((SELECT a2 FROM ids), true, NULL, true);
SELECT ok((SELECT simulado AND enviado_em IS NOT NULL FROM public.fila_push WHERE id = (SELECT a2 FROM ids)),
  'envio a seco (local sem chave) marca simulado');
SELECT testes.avancar(31);
SELECT is(jsonb_array_length(public.reivindicar_push(50) -> 'avisos'), 0, 'enviado não volta');

-- token morto
SELECT interno.avisar('00000000-0000-0000-0024-0000000000a1', 'A4', gen_random_uuid(), 5, interno.agora() + interval '10 seconds');
SELECT public.marcar_push((SELECT (x ->> 'id')::bigint FROM jsonb_array_elements(public.reivindicar_push(50) -> 'avisos') x),
                          false, 'UNREGISTERED');
SELECT is((SELECT count(*)::int FROM public.push_tokens WHERE usuario_id = '00000000-0000-0000-0024-0000000000a1'), 0,
  'UNREGISTERED apaga o token');

-- repescar: sem pendente não chama a Edge
CREATE TEMP TABLE fila1 AS SELECT count(*) AS n FROM net.http_request_queue;
SELECT interno.repescar_push();
SELECT is((SELECT count(*) FROM net.http_request_queue), (SELECT n FROM fila1),
  'repescar sem pendente não chama a Edge');

SELECT * FROM finish();
ROLLBACK;
