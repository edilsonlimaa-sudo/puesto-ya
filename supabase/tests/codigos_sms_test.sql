-- PY-047/048 · limites do código (arq §8.2, D-055): 3/h por número, 5/24 h por aparelho,
-- teto global com alerta a 80% (1 por hora), hook só manda o que foi liberado há < 60 s.
BEGIN;
SELECT plan(19);

DELETE FROM public.otp_envios;
DELETE FROM public.eventos WHERE tipo IN ('sms_teto', 'otp_pedido');
UPDATE public.config SET valor = 'sms' WHERE chave = 'otp_canal';
UPDATE public.config SET valor = '10' WHERE chave = 'sms_teto_hora';
SELECT set_config('teste.agora', '2027-01-10 08:00:00-04', true);

-- ── Normalização e número ───────────────────────────────────────────────────
SELECT is(interno.telefone_e164('+58 414-123 4567'), '+584141234567', 'E.164 a partir de texto solto');
SELECT is(public.otp_liberar('584111234567', 'cel-a') ->> 'erro', 'numero_invalido', 'prefixo 411 recusado');

-- ── Liberar e consumir ──────────────────────────────────────────────────────
SELECT is(public.otp_liberar('584141230001', 'cel-a'), '{"ok":true,"canal":"sms","alertar":false}'::jsonb,
  'primeiro pedido liberado pelo canal do config');
SELECT is((SELECT dados FROM public.eventos WHERE ts >= now() AND tipo = 'otp_pedido'), '{"canal":"sms","tentativa":1}'::jsonb,
  'evento otp_pedido com canal e tentativa');
SELECT is(public.otp_consumir('584141230001'), '{"ok":true,"canal":"sms"}'::jsonb,
  'hook consome a liberação (telefone da Auth sem "+")');
SELECT is((SELECT estado FROM public.otp_envios WHERE telefone = '+584141230001'), 'enviado', 'liberado → enviado');
SELECT is(public.otp_consumir('584141230001'), '{"ok":false}'::jsonb, 'a mesma liberação não serve duas vezes');
SELECT is((SELECT count(*)::int FROM public.otp_envios WHERE estado = 'recusado'), 1, 'chamada sem liberação vira recusado');

SELECT public.otp_liberar('584141230002', 'cel-b');
SELECT testes.avancar(61);
SELECT is(public.otp_consumir('584141230002'), '{"ok":false}'::jsonb, 'liberação com mais de 60 s não manda');

-- ── 3 por hora por número ───────────────────────────────────────────────────
SELECT public.otp_liberar('584141230001', 'cel-a'), public.otp_consumir('584141230001');
SELECT testes.avancar(30);
SELECT public.otp_liberar('584141230001', 'cel-a'), public.otp_consumir('584141230001');
SELECT is(public.otp_liberar('584141230001', 'cel-a') ->> 'erro', 'limite', '4º código na hora → limite');
SELECT is(public.otp_liberar('584141230001', 'cel-z') ->> 'erro', 'limite', 'outro aparelho não fura o limite do número');
SELECT testes.avancar(3600);
SELECT is(public.otp_liberar('584141230001', 'cel-a') ->> 'ok', 'true', 'uma hora depois, libera de novo');

-- ── 5 por dia por aparelho ──────────────────────────────────────────────────
DELETE FROM public.otp_envios;
INSERT INTO public.otp_envios (telefone, instalacao_id, canal, estado, criado_em)
SELECT '+58414123010' || g, 'cel-c', 'sms', 'enviado', interno.agora() - interval '20 hours'
  FROM generate_series(1, 5) g;
SELECT is(public.otp_liberar('584141239999', 'cel-c') ->> 'erro', 'limite', '6º código do aparelho em 24 h → limite');
SELECT testes.avancar(4 * 3600 + 1);
SELECT is(public.otp_liberar('584141239999', 'cel-c') ->> 'ok', 'true', 'depois de 24 h, o aparelho volta');

-- ── Teto global e alerta (teto 10 → alerta a partir de 8) ──────────────────
DELETE FROM public.otp_envios;
INSERT INTO public.otp_envios (telefone, instalacao_id, canal, estado, criado_em)
SELECT '+58414555000' || g, 'cel-t' || g, 'sms', 'enviado', interno.agora() - interval '10 minutes'
  FROM generate_series(1, 8) g;
SELECT is(public.otp_liberar('584141238888', 'cel-x'),
  '{"ok":true,"canal":"sms","alertar":true,"contato_alerta":"+580000000001","enviados":8,"teto":10}'::jsonb,
  '80% do teto: libera e pede alerta ao contato_alerta');
SELECT is(public.otp_liberar('584141238887', 'cel-y') ->> 'alertar', 'false', 'segundo pedido na hora não alerta de novo');
INSERT INTO public.otp_envios (telefone, instalacao_id, canal, estado, criado_em)
VALUES ('+584145550009', 'cel-t9', 'sms', 'enviado', interno.agora()),
       ('+584145550010', 'cel-t10', 'sms', 'enviado', interno.agora());
SELECT is(public.otp_liberar('584141238886', 'cel-w'), '{"ok":false,"erro":"teto","alertar":false}'::jsonb,
  'teto atingido → erro teto, sem liberar');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'sms_teto'), 1, 'um evento sms_teto por hora');

-- ── Quem chama ──────────────────────────────────────────────────────────────
SELECT ok(has_function_privilege('service_role', 'public.otp_liberar(text, text, text)', 'EXECUTE')
          AND has_function_privilege('service_role', 'public.otp_consumir(text)', 'EXECUTE'),
  'as Edges (service role) chamam as duas funções');

SELECT * FROM finish();
ROLLBACK;
