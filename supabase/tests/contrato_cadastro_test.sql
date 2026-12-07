-- PY-316a · a dona lê a própria foto de perfil aprovada; estado_atual traz o caminho (D-081).
BEGIN;
SELECT plan(4);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0316-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.ch(x text, q text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(x), q) $$;
CREATE FUNCTION pg_temp.ver_como(x text, de text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r text; v_pref text := pg_temp.u(de) || '/%';
BEGIN
  PERFORM testes.como(pg_temp.u(x));
  SELECT coalesce(string_agg(split_part(name, '/', 3), ',' ORDER BY name), '') INTO r
    FROM storage.objects WHERE bucket_id = 'verificacao' AND name LIKE v_pref;
  RESET ROLE;
  RETURN r;
END $$;

SELECT testes.usuario(pg_temp.u('a1'), 'passageiro', p_verificacao => 'sem_enviar'), testes.usuario(pg_temp.u('b1'), 'passageiro');
SELECT pg_temp.ch('a1', $$ SELECT public.salvar_identidade('Rosa', 'Mata', 'V30111222', '1990-01-01') $$);
SELECT pg_temp.ch('a1', $$ SELECT public.iniciar_verificacao('conta') $$);
INSERT INTO storage.objects (bucket_id, name)
SELECT 'verificacao', pg_temp.u('a1') || '/' || v.id || '/' || p || '.jpg'
  FROM public.verificacoes v, unnest(ARRAY['cedula', 'selfie', 'perfil']) p WHERE v.usuario_id = pg_temp.u('a1');
SELECT pg_temp.ch('a1', format('SELECT public.enviar_verificacao(%L)',
                               (SELECT id FROM public.verificacoes WHERE usuario_id = pg_temp.u('a1'))));
SELECT painel.aprobar((SELECT id FROM public.verificacoes WHERE usuario_id = pg_temp.u('a1')));

SELECT is(pg_temp.ver_como('a1', 'a1'), 'perfil.jpg', 'aprovada: a dona lê só a própria foto de perfil');
SELECT is(pg_temp.ver_como('b1', 'a1'), '', 'outra conta não lê');
SELECT is(pg_temp.ch('a1', 'SELECT public.estado_atual()') #>> '{identidade,foto}',
  (SELECT foto_perfil FROM public.usuarios WHERE id = pg_temp.u('a1')), 'estado_atual traz o caminho da foto');
SELECT is(pg_temp.ch('b1', 'SELECT public.estado_atual()') #>> '{identidade,foto}', NULL, 'sem foto: null');

SELECT * FROM finish();
ROLLBACK;
