-- PY-046 · registrar_eventos: só tipos de cliente, 24 h, 50 por lote (segurança)
BEGIN;
SELECT plan(7);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000006a1', '584149996001', 'authenticated', 'authenticated');
UPDATE public.usuarios SET papel = 'passageiro', primeiro_nome = 'Lia' WHERE id = '00000000-0000-0000-0000-0000000006a1';
SELECT set_config('teste.agora', '2027-01-10 08:00:00-04', true);

SELECT is(
  testes.chamar('00000000-0000-0000-0000-0000000006a1', $$ SELECT public.registrar_eventos('[
    {"tipo":"cadastro_passo","ts_cliente":"2027-01-10T07:59:00-04:00","versao_app":"1.0.0","dados":{"tela":"C3","acao":"vista"}},
    {"tipo":"pedido_criado","ts_cliente":"2027-01-10T07:59:00-04:00"},
    {"tipo":"conta_criada","ts_cliente":"2027-01-10T07:59:00-04:00"},
    {"tipo":"permissao","ts_cliente":"2027-01-09T07:00:00-04:00"},
    {"tipo":"permissao","ts_cliente":"ontem"},
    {"tipo":"permissao"},
    {"tipo":"reconexao","ts_cliente":"2027-01-10T07:58:00-04:00","dados":[1,2]}
  ]') $$) - 'agora',
  '{"ok":true,"aceitos":1,"recusados":6}'::jsonb,
  'lote misto: 1 aceito, 6 recusados'
);

SELECT is((SELECT count(*)::int FROM public.eventos WHERE tipo IN ('pedido_criado', 'conta_criada')
             AND usuario_id = '00000000-0000-0000-0000-0000000006a1'), 0,
  'tipo de servidor mandado pelo app é recusado');

SELECT row_eq($$ SELECT ts, ts_cliente, papel, versao_app, dados ->> 'tela' FROM public.eventos
                  WHERE tipo = 'cadastro_passo' AND usuario_id = '00000000-0000-0000-0000-0000000006a1' $$,
  ROW('2027-01-10 08:00:00-04'::timestamptz, '2027-01-10 07:59:00-04'::timestamptz,
      'passageiro'::text, '1.0.0'::text, 'C3'::text),
  'ts do servidor, ts_cliente, papel, versão e dados gravados');

SELECT throws_ok($$ SELECT testes.chamar('00000000-0000-0000-0000-0000000006a1',
  'SELECT public.registrar_eventos((SELECT jsonb_agg(''{}''::jsonb) FROM generate_series(1, 51)))') $$,
  '22023', 'lote_invalido', 'lote com 51 itens → lote_invalido');

SELECT throws_ok($$ SELECT testes.chamar(NULL, 'SELECT public.registrar_eventos(''[]'')') $$,
  '42501', NULL, 'anon não registra eventos');

UPDATE public.usuarios SET suspenso = true WHERE id = '00000000-0000-0000-0000-0000000006a1';
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000006a1', $$ SELECT public.registrar_eventos(
  '[{"tipo":"c8_exibida","ts_cliente":"2027-01-10T07:59:30-04:00","dados":{"motivo":"suspendida"}}]') $$) ->> 'aceitos',
  '1', 'suspenso registra c8_exibida');

SELECT ok(NOT ('sem_aproximacao_exibida' = ANY (interno.tipos_evento_cliente()))
          AND ('estrelas_pedidas' = ANY (interno.tipos_evento_cliente())),
  'tipo [v1.1] fora da lista; estrelas_pedidas dentro (PY-315, D-083)');

SELECT * FROM finish();
ROLLBACK;
