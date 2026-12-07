-- PY-313 · Identidade e verificação (D-080 a D-082): C3, fotos no Storage, envio,
-- painel (aprovar, rejeitar, 3ª rejeição bloqueia), apagar fotos, trava no apartar/rodar.
BEGIN;
SELECT plan(60);
-- Começa com a trava desligada (como na nuvem até o PY-330); o teste a liga mais abaixo.
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0313-0000000000%s', x)::uuid $$;
-- Conta recém-criada pelo SMS, ainda sem papel (vai pela C3)
CREATE FUNCTION pg_temp.conta(x text) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO auth.users (id, phone, aud, role)
  VALUES (pg_temp.u(x), '58416' || lpad((abs(hashtextextended(pg_temp.u(x)::text, 1)) % 10000000)::text, 7, '0'),
          'authenticated', 'authenticated')
  RETURNING id $$;
CREATE FUNCTION pg_temp.ch(x text, q text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(x), q) $$;
-- Verificação aberta de um tipo
CREATE FUNCTION pg_temp.v(x text, t text DEFAULT 'conta') RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.verificacoes
   WHERE usuario_id = pg_temp.u(x) AND tipo = t AND estado IN ('rascunho', 'en_revision', 'rechazada') $$;
CREATE FUNCTION pg_temp.caminho(x text, peca text, t text DEFAULT 'conta') RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.u(x) || '/' || pg_temp.v(x, t) || '/' || peca || '.jpg' $$;
-- Foto que o app subiu (como postgres). A 1ª fica 1 h no passado; trocar a foto é o
-- upsert do Storage, cujo trigger põe updated_at = now(). O pg_temp.decidir recua a
-- decisão 1 min, para a foto trocada depois dela contar como nova.
CREATE FUNCTION pg_temp.foto(x text, peca text, t text DEFAULT 'conta') RETURNS void LANGUAGE plpgsql AS $$
DECLARE c text := pg_temp.caminho(x, peca, t);
BEGIN
  UPDATE storage.objects SET metadata = '{}' WHERE bucket_id = 'verificacao' AND name = c;
  IF NOT FOUND THEN
    INSERT INTO storage.objects (bucket_id, name, created_at, updated_at)
    VALUES ('verificacao', c, now() - interval '1 hour', now() - interval '1 hour');
  END IF;
END $$;
-- O app subindo a foto pela API do Storage (RLS de authenticated)
CREATE FUNCTION pg_temp.subir_como(x text, nome text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM testes.como(pg_temp.u(x));
  INSERT INTO storage.objects (bucket_id, name) VALUES ('verificacao', nome);
  RESET ROLE;
END $$;
CREATE FUNCTION pg_temp.ver_como(x text, de text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int; v_pref text := pg_temp.u(de) || '/%';
BEGIN
  PERFORM testes.como(pg_temp.u(x));
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id = 'verificacao' AND name LIKE v_pref;
  RESET ROLE;
  RETURN n;
END $$;
CREATE FUNCTION pg_temp.decidir(v uuid, aprovar boolean, motivos text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb := pg_temp.ch('ad', format('SELECT public.decidir_verificacao(%L, %L, %L::text[])', v, aprovar, motivos));
BEGIN
  UPDATE public.verificacoes SET decidido_em = decidido_em - interval '1 minute' WHERE id = v;
  RETURN r;
END $$;
CREATE FUNCTION pg_temp.ident(x text, nombres text, cedula text, nasc date, papel text DEFAULT NULL) RETURNS jsonb
LANGUAGE sql AS $$
  SELECT pg_temp.ch(x, format('SELECT public.salvar_identidade(%L, %L, %L, %L, %L, true)',
                              nombres, 'Pérez Rojas', cedula, nasc, papel)) $$;
CREATE FUNCTION pg_temp.fila_apagar(x text) RETURNS text[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(split_part(caminho, '/', 3) ORDER BY caminho), '{}') FROM interno.fotos_apagar
   WHERE caminho LIKE pg_temp.u(x) || '/%' AND apagado_em IS NULL $$;

SELECT pg_temp.conta('a1'), pg_temp.conta('b1');
SELECT testes.usuario(pg_temp.u('ad'), 'passageiro');
INSERT INTO public.admins (usuario_id) VALUES (pg_temp.u('ad'));

-- ── C3 · salvar_identidade ─────────────────────────────────────────────────
SELECT is(pg_temp.ident('a1', 'María José', 'V12345678',
                        ((interno.agora() AT TIME ZONE 'America/Caracas')::date - interval '17 years')::date, 'passageiro')
          ->> 'motivo', 'menor', 'menor de 18: recusado (C3)');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'cadastro_recusado'
            AND usuario_id = pg_temp.u('a1')), 1, 'evento cadastro_recusado');
SELECT is(pg_temp.ident('a1', 'María José', 'X12', '1990-01-01', 'passageiro') ->> 'campo', 'cedula', 'cédula inválida');
SELECT is(pg_temp.ident('a1', 'M4ría', 'V12345678', '1990-01-01', 'passageiro') ->> 'campo', 'nombres', 'nome com número');
SELECT is(pg_temp.ident('a1', 'María José', 'V12345678', '1990-01-01') ->> 'campo', 'papel', 'conta nova precisa do papel');
SELECT is(pg_temp.ident('a1', '  María   José ', 'v-12.345.678', '1990-01-01', 'passageiro') ->> 'ok', 'true',
  'C3 completa');
SELECT row_eq($$ SELECT papel, nombres, primeiro_nome, cedula_mascara, verificacao FROM public.usuarios WHERE id = pg_temp.u('a1') $$,
  ROW('passageiro'::text, 'María José'::text, 'María'::text, 'V-••••5678'::text, 'sem_enviar'::text),
  'papel, nome normalizado, primeiro nome e máscara da cédula');
SELECT is((SELECT cedula_digitada FROM public.verificacoes WHERE id = pg_temp.v('a1')), 'V12345678',
  'cédula em claro só na verificação aberta (o painel confere)');
SELECT is(pg_temp.ident('b1', 'Ana', 'V12345678', '1990-01-01', 'passageiro') ->> 'erro', 'cedula_em_uso',
  'mesma cédula em outra conta: cedula_em_uso');

-- ── V1 · iniciar e enviar sem as fotos ─────────────────────────────────────
SELECT is(pg_temp.ch('a1', $$ SELECT public.iniciar_verificacao('conta') $$) #> '{verificacao,pecas_faltando}',
  '["cedula","selfie","perfil"]'::jsonb, 'passageira: cédula, selfie e perfil');
SELECT ok((SELECT gesto FROM public.verificacoes WHERE id = pg_temp.v('a1')) IN ('uno', 'dos', 'tres', 'pulgar'),
  'gesto sorteado para a selfie');
SELECT is(pg_temp.ch('a1', format('SELECT public.enviar_verificacao(%L)', pg_temp.v('a1'))) -> 'faltam',
  '["cedula","selfie","perfil"]'::jsonb, 'enviar sem fotos: diz o que falta');

-- ── Storage: quem sobe e quem vê ───────────────────────────────────────────
SELECT lives_ok(format('SELECT pg_temp.subir_como(%L, %L)', 'a1', pg_temp.caminho('a1', 'cedula')),
  'a dona sobe a cédula na pasta da verificação em rascunho');
SELECT throws_ok(format('SELECT pg_temp.subir_como(%L, %L)', 'b1', pg_temp.u('a1') || '/' || pg_temp.v('a1') || '/selfie.jpg'),
  '42501', NULL, 'outra conta não sobe na pasta dela');
SELECT throws_ok(format('SELECT pg_temp.subir_como(%L, %L)', 'a1', pg_temp.u('a1') || '/' || pg_temp.v('a1') || '/outra.jpg'),
  '42501', NULL, 'só os nomes de peça');
SELECT is(pg_temp.ver_como('b1', 'a1'), 0, 'outra conta não vê as fotos dela');
SELECT pg_temp.foto('a1', 'selfie'), pg_temp.foto('a1', 'perfil');
SELECT is(pg_temp.ch('a1', format('SELECT public.enviar_verificacao(%L)', pg_temp.v('a1'))) #>> '{verificacao,estado}',
  'en_revision', 'com as 3 fotos: en_revision');
SELECT is((SELECT verificacao FROM public.usuarios WHERE id = pg_temp.u('a1')), 'en_revision', 'conta en_revision');
SELECT is(pg_temp.ver_como('a1', 'a1'), 0, 'enviada: nem a dona lê mais as fotos');
SELECT throws_ok(format('SELECT pg_temp.subir_como(%L, %L)', 'a1', pg_temp.caminho('a1', 'carro')),
  '42501', NULL, 'enviada: não sobe mais nada');
SELECT is(pg_temp.ident('a1', 'Otra', 'V99999999', '1990-01-01') ->> 'motivo', 'travada',
  'nome e cédula travados depois de enviar (D-082)');

-- ── Trava (D-080) ──────────────────────────────────────────────────────────
SELECT testes.usuario(pg_temp.u('c1'), 'chofer', p_verificacao => 'sem_enviar');
SELECT is(pg_temp.ch('a1', format('SELECT public.apartar(%L, %L, 1)', gen_random_uuid(), pg_temp.u('c1'))) ->> 'erro',
  'estado_mudou', 'parâmetro em 0 (APK antigo): passa direto');
UPDATE public.parametros SET valor = 1 WHERE chave = 'verificacao_obrigatoria';
SELECT is(pg_temp.ch('a1', format('SELECT public.apartar(%L, %L, 1)', gen_random_uuid(), pg_temp.u('c1'))) ->> 'erro',
  'nao_aprovado', 'em revisão não aparta');
SELECT is(pg_temp.ch('c1', $$ SELECT public.sair_a_rodar('Centro', 'Tipuro', 'b', 3, 9.75, -63.18) $$) ->> 'erro',
  'nao_aprovado', 'chofer sem aprovação não sai a rodar');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'verificacao_bloqueio_exibido'), 2,
  'evento verificacao_bloqueio_exibido');
UPDATE public.usuarios SET teste = true WHERE id = pg_temp.u('c1');
SELECT ok(interno.conta_aprovada(pg_temp.u('c1')), 'conta de teste passa');
UPDATE public.usuarios SET teste = false WHERE id = pg_temp.u('c1');

-- ── Painel: rejeitar a selfie ──────────────────────────────────────────────
SELECT throws_ok($$ SELECT pg_temp.ch('a1', 'SELECT public.fila_verificacao()') $$, 'PY002', 'papel_errado',
  'só admin abre a fila');
-- o banco local é compartilhado com as trilhas: procura a conta do teste, não a 1ª da fila
SELECT is((SELECT p #>> '{usuario,cedula}' FROM jsonb_array_elements(
             pg_temp.ch('ad', 'SELECT public.fila_verificacao()') -> 'pendentes') p
            WHERE p #>> '{usuario,id}' = pg_temp.u('a1')::text), 'V12345678',
  'na fila: a cédula digitada para conferir com a foto');
SELECT is(pg_temp.ver_como('ad', 'a1'), 3, 'admin lê as fotos');
SELECT is(pg_temp.decidir(pg_temp.v('a1'), false, '{licencia}') ->> 'campo', 'motivos',
  'licencia não é motivo de passageira');
SELECT is(pg_temp.decidir(pg_temp.v('a1'), false, '{selfie}') ->> 'resultado', 'rechazada', 'rejeitada pela selfie');
SELECT is(pg_temp.fila_apagar('a1'), '{selfie.jpg}', 'só a selfie vai para a fila de apagar');
SELECT is((SELECT envelope #> '{dados,motivos}' FROM public.fila_push WHERE usuario_id = pg_temp.u('a1') AND tipo = 'B13'),
  '["selfie"]'::jsonb, 'B13 com o motivo');
SELECT is(pg_temp.ch('a1', $$ SELECT public.iniciar_verificacao('conta') $$) #> '{verificacao,pecas_faltando}',
  '["selfie"]'::jsonb, 'V7: nova tentativa pede só a selfie');
SELECT is((SELECT tentativa::int FROM public.verificacoes WHERE id = pg_temp.v('a1')), 2, 'tentativa 2');
SELECT pg_temp.foto('a1', 'selfie');
SELECT is(pg_temp.ch('a1', format('SELECT public.enviar_verificacao(%L)', pg_temp.v('a1'))) #>> '{verificacao,estado}',
  'en_revision', 'selfie nova: reenviada');

-- ── Painel: aprovar ────────────────────────────────────────────────────────
SELECT is(pg_temp.decidir(pg_temp.v('a1'), true) ->> 'resultado', 'aprobada', 'aprovada');
SELECT row_eq($$ SELECT verificacao, foto_perfil = id || '/' || (SELECT id FROM public.verificacoes WHERE usuario_id = u.id) || '/perfil.jpg'
                  FROM public.usuarios u WHERE id = pg_temp.u('a1') $$,
  ROW('aprobada'::text, true), 'conta aprobada com a foto de perfil');
SELECT ok((SELECT extensions.pgp_key_id(cedula_cifrada) = extensions.pgp_key_id(extensions.dearmor(interno.segredo('chave_publica_rastro')))
             FROM public.usuarios WHERE id = pg_temp.u('a1')),
  'cédula cifrada com a chave pública do rastro (D-082)');
SELECT is((SELECT cedula_digitada FROM public.verificacoes WHERE usuario_id = pg_temp.u('a1')), NULL,
  'cédula em claro some depois da decisão');
SELECT is(pg_temp.fila_apagar('a1'), '{cedula.jpg,selfie.jpg}', 'cédula e selfie apagadas; o perfil fica');
SELECT ok(EXISTS (SELECT 1 FROM public.fila_push WHERE usuario_id = pg_temp.u('a1') AND tipo = 'B12'), 'B12 avisa');
SELECT is(pg_temp.ch('a1', format('SELECT public.apartar(%L, %L, 1)', gen_random_uuid(), pg_temp.u('c1'))) ->> 'erro',
  'estado_mudou', 'aprovada: a trava não segura mais');
SELECT row_eq($$ SELECT r #>> '{verificacao,estado}', r #>> '{identidade,cedula}', (r #>> '{identidade,tem_foto}')::boolean
                  FROM (SELECT pg_temp.ch('a1', 'SELECT public.estado_atual()') AS r) x $$,
  ROW('aprobada'::text, 'V-••••5678'::text, true), 'estado_atual traz verificação e identidade');

-- ── 3ª rejeição bloqueia (chofer) ──────────────────────────────────────────
SELECT is(pg_temp.ident('c1', 'José', 'E87654321', '1985-05-05') ->> 'ok', 'true', 'conta antiga completa a C3');
CREATE FUNCTION pg_temp.rodada_c1() RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.ch('c1', 'SELECT public.iniciar_verificacao(''conta'')');
  PERFORM pg_temp.foto('c1', p) FROM unnest(ARRAY['cedula', 'selfie', 'licencia', 'carro', 'perfil']) p;
  PERFORM pg_temp.ch('c1', format('SELECT public.enviar_verificacao(%L)', pg_temp.v('c1')));
  RETURN pg_temp.decidir(pg_temp.v('c1'), false, '{licencia}');
END $$;
SELECT is(pg_temp.rodada_c1() ->> 'resultado', 'rechazada', '1ª rejeição');
SELECT is(pg_temp.rodada_c1() ->> 'resultado', 'rechazada', '2ª rejeição');
SELECT is(pg_temp.rodada_c1() ->> 'resultado', 'bloqueada', '3ª rejeição: bloqueada');
SELECT is(pg_temp.fila_apagar('c1'), '{carro.jpg,cedula.jpg,licencia.jpg,perfil.jpg,selfie.jpg}',
  'bloqueada: todas as fotos para apagar');
SELECT is(pg_temp.ch('c1', $$ SELECT public.iniciar_verificacao('conta') $$) ->> 'motivo', 'bloqueada',
  'bloqueada não recomeça sozinha');
SELECT is(pg_temp.ch('ad', format('SELECT public.dar_outro_intento(%L)', pg_temp.u('c1'))) ->> 'ok', 'true',
  '[Dar otro intento]');
SELECT is((SELECT verificacao FROM public.usuarios WHERE id = pg_temp.u('c1')), 'sem_enviar', 'volta para a V1');

-- ── Troca de carro de quem já foi aprovado ─────────────────────────────────
UPDATE public.usuarios SET verificacao = 'aprobada' WHERE id = pg_temp.u('c1');
SELECT is(pg_temp.ch('c1', $$ SELECT public.salvar_carro('Aveo', 'rojo', 'XY987ZW', 4, true) $$) ->> 'em_revisao', 'true',
  'troca de carro vai para revisão');
SELECT is((SELECT placa FROM public.carros WHERE chofer_id = pg_temp.u('c1')), 'AB123CD', 'o carro atual segue valendo');
SELECT is(pg_temp.ch('c1', $$ SELECT public.iniciar_verificacao('carro') $$) #> '{verificacao,pecas_faltando}',
  '["carro"]'::jsonb, 'pede só a foto do carro');
SELECT pg_temp.foto('c1', 'carro', 'carro');
SELECT pg_temp.ch('c1', format('SELECT public.enviar_verificacao(%L)', pg_temp.v('c1', 'carro')));
SELECT pg_temp.decidir(pg_temp.v('c1', 'carro'), true);
SELECT is((SELECT placa FROM public.carros WHERE chofer_id = pg_temp.u('c1')), 'XY987ZW', 'aprovada: o carro novo vale');

-- ── Rejeição sem reenvio em 30 dias expira (cron) ──────────────────────────
SELECT pg_temp.ident('b1', 'Ana', 'V11223344', '1992-02-02', 'passageiro');
SELECT pg_temp.ch('b1', $$ SELECT public.iniciar_verificacao('conta') $$);
SELECT pg_temp.foto('b1', p) FROM unnest(ARRAY['cedula', 'selfie', 'perfil']) p;
SELECT pg_temp.ch('b1', format('SELECT public.enviar_verificacao(%L)', pg_temp.v('b1')));
SELECT pg_temp.decidir(pg_temp.v('b1'), false, '{perfil}');
UPDATE public.verificacoes SET decidido_em = now() - interval '31 days' WHERE usuario_id = pg_temp.u('b1');
SELECT interno.limpar_verificacoes();
SELECT row_eq($$ SELECT v.estado, u.verificacao FROM public.verificacoes v JOIN public.usuarios u ON u.id = v.usuario_id
                  WHERE v.usuario_id = pg_temp.u('b1') $$,
  ROW('expirada'::text, 'sem_enviar'::text), '30 dias sem reenvio: expira e volta para a V1');
SELECT is(pg_temp.fila_apagar('b1'), '{cedula.jpg,perfil.jpg,selfie.jpg}', 'e as fotos que sobraram vão para apagar');

-- ── Edge apagar-fotos ──────────────────────────────────────────────────────
SELECT is(jsonb_array_length(public.fotos_para_apagar(3) -> 'caminhos'), 3, 'a Edge pega um lote');
SELECT public.marcar_fotos_apagadas(array(SELECT caminho FROM interno.fotos_apagar WHERE caminho LIKE pg_temp.u('a1') || '/%'));
SELECT is(pg_temp.fila_apagar('a1'), '{}', 'confirmadas saem da fila');

SELECT * FROM finish();
ROLLBACK;
