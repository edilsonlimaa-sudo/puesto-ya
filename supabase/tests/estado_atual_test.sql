-- PY-045 · estado_atual v1: o que a rotaPara usa (spec §1.4, itens 3 e 4)
BEGIN;
SELECT plan(9);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000005a1', '584149995001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000005c1', '584149995002', 'authenticated', 'authenticated');

SELECT throws_ok($$ SELECT testes.chamar(NULL, 'SELECT public.estado_atual()') $$, '42501', NULL,
  'anon não chama estado_atual');

-- Sem papel → C3
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000005a1', $$ SELECT public.estado_atual() $$) ->> 'cadastro',
  'C3', 'conta sem papel → cadastro C3');

-- Passageiro completo
SELECT testes.chamar('00000000-0000-0000-0000-0000000005a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000005a1', $$ SELECT public.estado_atual() $$) ->> 'cadastro',
  'completo', 'passageiro com nome, papel e termos → completo');

-- Chofer sem carro → C4; com carro → completo, com o carro no estado
SELECT testes.chamar('00000000-0000-0000-0000-0000000005c1', $$ SELECT public.salvar_perfil('Pablo', 'chofer', true) $$);
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000005c1', $$ SELECT public.estado_atual() $$) ->> 'cadastro',
  'C4', 'chofer sem carro → cadastro C4');
SELECT testes.chamar('00000000-0000-0000-0000-0000000005c1',
  $$ SELECT public.salvar_carro('Corsa', 'gris', 'AA111BB', 4, true) $$);
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000005c1', $$ SELECT public.estado_atual() $$) #>> '{carro,placa}',
  'AA111BB', 'chofer com carro → carro no estado');

-- Suspenso: estado_atual responde (o app vai à C8); as outras RPCs recusam
UPDATE public.usuarios SET suspenso = true WHERE id = '00000000-0000-0000-0000-0000000005a1';
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000005a1', $$ SELECT public.estado_atual() $$) #>> '{usuario,suspenso}',
  'true', 'suspenso recebe o estado com suspenso = true');
SELECT throws_ok($$ SELECT testes.chamar('00000000-0000-0000-0000-0000000005a1',
                    'SELECT public.salvar_perfil(''Rosa'')') $$,
  'PY001', 'suspenso', 'suspenso em outra RPC → suspenso');

-- Todo {ok:false} traz o estado
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000005c1',
            $$ SELECT public.salvar_perfil('P4blo') $$) #>> '{estado,usuario,nome}',
  'Pablo', 'erro de negócio vem com o estado real');

SELECT ok(testes.chamar('00000000-0000-0000-0000-0000000005c1', $$ SELECT public.estado_atual(true) $$) ? 'viagens',
  'com_viagens traz a lista de viagens');

SELECT * FROM finish();
ROLLBACK;
