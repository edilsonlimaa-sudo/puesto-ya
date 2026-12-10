-- PY-044 · RPCs comuns: fumaça das 4 + papel imutável (segurança)
BEGIN;
SELECT plan(22);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000004a1', '584149994001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000004c1', '584149994002', 'authenticated', 'authenticated');

-- ── config_app ──────────────────────────────────────────────────────────────
INSERT INTO public.parametros_ponta (ponta_norm, chave, valor) VALUES ('centro', 'lista_raio_min_m', 200);
SELECT is(testes.chamar(NULL, $$ SELECT public.config_app() $$) #>> '{parametros,lista_raio_min_m}', '150',
  'anon lê config_app (parâmetros)');
SELECT is(testes.chamar(NULL, $$ SELECT public.config_app() $$) #>> '{parametros_ponta,centro,lista_raio_min_m}', '200',
  'config_app traz a sobrescrita por ponta');
SELECT is(testes.chamar(NULL, $$ SELECT public.config_app() $$) #>> '{config,versao_minima}', '1.0.0',
  'config_app traz versao_minima');
SELECT ok(NOT (testes.chamar(NULL, $$ SELECT public.config_app() $$) -> 'config' ?| ARRAY['contato_alerta', 'sms_teto_hora']),
  'config_app não expõe contato_alerta nem sms_teto_hora');

-- ── salvar_perfil ───────────────────────────────────────────────────────────
SELECT throws_ok($$ SELECT testes.chamar(NULL, 'SELECT public.salvar_perfil(''Ana'', ''passageiro'', true)') $$,
  '42501', NULL, 'anon não chama salvar_perfil');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004a1',
            $$ SELECT public.salvar_perfil('Ana3', 'passageiro', true) $$) #>> '{campo}', 'nome',
  'nome com número → invalido/nome');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004a1',
            $$ SELECT public.salvar_perfil('Verga', 'passageiro', true) $$) ->> 'erro', 'texto_bloqueado',
  'nome bloqueado → texto_bloqueado');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004a1',
            $$ SELECT public.salvar_perfil('Ana', 'passageiro', false) $$) #>> '{campo}', 'aceito',
  'sem aceitar os termos → invalido/aceito');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004a1',
            $$ SELECT public.salvar_perfil(' Ana ', 'passageiro', true) $$) ->> 'ok', 'true',
  'perfil completo salva');
SELECT row_eq($$ SELECT primeiro_nome, papel, termos_aceitos_em IS NOT NULL FROM public.usuarios
                  WHERE id = '00000000-0000-0000-0000-0000000004a1' $$,
  ROW('Ana'::text, 'passageiro'::text, true), 'nome sem espaços, papel e termos gravados');
SELECT is((SELECT dados ->> 'papel' FROM public.eventos WHERE ts >= now() AND tipo = 'conta_criada'
             AND usuario_id = '00000000-0000-0000-0000-0000000004a1'), 'passageiro',
  'evento conta_criada com o papel');

-- Papel imutável (D-040/K-5)
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004a1',
            $$ SELECT public.salvar_perfil('Ana', 'chofer', true) $$) #>> '{campo}', 'papel',
  'trocar o papel → invalido/papel');
SELECT is((SELECT papel FROM public.usuarios WHERE id = '00000000-0000-0000-0000-0000000004a1'), 'passageiro',
  'o papel continua passageiro');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004a1',
            $$ SELECT public.salvar_perfil('Anita') $$) ->> 'ok', 'true',
  'trocar só o nome (C6) funciona');

-- ── salvar_carro ────────────────────────────────────────────────────────────
SELECT throws_ok($$ SELECT testes.chamar('00000000-0000-0000-0000-0000000004a1',
                    'SELECT public.salvar_carro(''Aveo'', ''blanco'', ''AB123CD'', 4, true)') $$,
  'PY002', 'papel_errado', 'passageiro não salva carro');

SELECT testes.chamar('00000000-0000-0000-0000-0000000004c1', $$ SELECT public.salvar_perfil('Juan', 'chofer', true) $$);
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004c1',
            $$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB-12', 4, true) $$) #>> '{campo}', 'placa',
  'placa curta → invalido/placa');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004c1',
            $$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 7, true) $$) #>> '{campo}', 'puestos',
  '7 puestos → invalido/puestos');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004c1',
            $$ SELECT public.salvar_carro('Aveo', 'blanco', 'ab 123-cd', 4, true) $$) ->> 'ok', 'true',
  'carro válido salva');
SELECT is((SELECT placa FROM public.carros WHERE chofer_id = '00000000-0000-0000-0000-0000000004c1'), 'AB123CD',
  'placa gravada em maiúsculas, sem espaço nem hífen');

-- ── registrar_push_token ────────────────────────────────────────────────────
SELECT testes.chamar('00000000-0000-0000-0000-0000000004a1', $$ SELECT public.registrar_push_token('tok-1', 'inst-1') $$);
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004c1',
            $$ SELECT public.registrar_push_token('tok-2', 'inst-1') $$) ->> 'ok', 'true',
  'outra conta no mesmo aparelho registra o token');
SELECT is((SELECT array_agg(usuario_id::text) FROM public.push_tokens WHERE instalacao_id = 'inst-1'),
  ARRAY['00000000-0000-0000-0000-0000000004c1'], 'o aparelho fica só com a conta nova');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000004c1',
            $$ SELECT public.registrar_push_token('', 'inst-1') $$) ->> 'erro', 'invalido',
  'token vazio → invalido');

SELECT * FROM finish();
ROLLBACK;
