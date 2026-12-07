-- PY-318 · Revisão de identidade pelo Studio (D-084, K-16): fila e decisões pelo `painel`.
BEGIN;
SELECT plan(14);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0318-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.ch(x text, q text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(x), q) $$;
CREATE FUNCTION pg_temp.v(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.verificacoes
   WHERE usuario_id = pg_temp.u(x) AND tipo = 'conta' AND estado IN ('rascunho', 'en_revision', 'rechazada') $$;
-- Conta que completou a C3 e mandou as fotos (fotos com 1 h; a decisão recua 1 min, ver PY-313)
CREATE FUNCTION pg_temp.enviar(x text, papel text, cedula text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM testes.usuario(pg_temp.u(x), papel, p_verificacao => 'sem_enviar');
  PERFORM pg_temp.ch(x, format('SELECT public.salvar_identidade(%L, %L, %L, %L)', 'Luis Alberto', 'Gómez', cedula, '1980-03-03'));
  PERFORM pg_temp.ch(x, 'SELECT public.iniciar_verificacao(''conta'')');
  INSERT INTO storage.objects (bucket_id, name, created_at, updated_at)
  SELECT 'verificacao', pg_temp.u(x) || '/' || pg_temp.v(x) || '/' || p || '.jpg', now() - interval '1 hour', now() - interval '1 hour'
    FROM unnest(interno.pecas_verificacao('conta', papel)) p;
  PERFORM pg_temp.ch(x, format('SELECT public.enviar_verificacao(%L)', pg_temp.v(x)));
END $$;

SELECT pg_temp.enviar('a1', 'passageiro', 'V20111222');
SELECT pg_temp.enviar('c1', 'chofer', 'V20333444');

-- ── A fila ─────────────────────────────────────────────────────────────────
SELECT row_eq($$ SELECT tipo, tentativa::int, cedula, edad >= 18, fotos, carro FROM painel.verificacoes_pendentes
                  WHERE usuario_id = pg_temp.u('c1') $$,
  ROW('Cuenta nueva · Chofer'::text, 1, 'V20333444'::text, true, 'carro.jpg, cedula.jpg, licencia.jpg, perfil.jpg, selfie.jpg'::text,
      'Corsa · gris · AB123CD · 4 puestos'::text),
  'chofer na fila: dados digitados, fotos e carro declarado');
SELECT ok((SELECT gesto_pedido IN ('1 dedo', '2 dedos', '3 dedos', 'pulgar arriba') FROM painel.verificacoes_pendentes
            WHERE usuario_id = pg_temp.u('a1')), 'o gesto pedido em texto');
SELECT is((SELECT atrasada FROM painel.verificacoes_pendentes WHERE usuario_id = pg_temp.u('a1')), false, 'recém-enviada não está atrasada');
SELECT is((SELECT atrasada FROM painel.verificacoes_pendentes WHERE usuario_id = pg_temp.u('a1')
            AND (SELECT testes.avancar(19 * 3600)) IS NOT NULL), true, 'passou de 18 h: atrasada');
SELECT set_config('teste.agora', '', true);

-- ── Rechazar e aprobar ─────────────────────────────────────────────────────
SELECT is(painel.rechazar(pg_temp.v('a1'), 'selfie', 'perfil') ->> 'resultado', 'rechazada', 'painel.rechazar com dois motivos');
UPDATE public.verificacoes SET decidido_em = decidido_em - interval '1 minute' WHERE usuario_id = pg_temp.u('a1');
SELECT is((SELECT verificacao FROM public.usuarios WHERE id = pg_temp.u('a1')), 'rechazada', 'conta rechazada');
SELECT is((SELECT count(*)::int FROM interno.fotos_apagar WHERE caminho LIKE pg_temp.u('a1') || '/%'), 2,
  'selfie e perfil vão para apagar');
SELECT ok(NOT EXISTS (SELECT 1 FROM painel.verificacoes_pendentes WHERE usuario_id = pg_temp.u('a1')), 'decidida sai da fila');
SELECT is(painel.rechazar(pg_temp.v('c1'), 'otro') ->> 'campo', 'motivos', 'motivo fora da lista é recusado');
SELECT is(painel.aprobar(pg_temp.v('c1')) ->> 'resultado', 'aprobada', 'painel.aprobar');
SELECT row_eq($$ SELECT u.verificacao, v.decidido_por, f.tipo FROM public.usuarios u
                  JOIN public.verificacoes v ON v.usuario_id = u.id
                  JOIN public.fila_push f ON f.usuario_id = u.id AND f.tipo = 'A12'
                 WHERE u.id = pg_temp.u('c1') $$,
  ROW('aprobada'::text, NULL::uuid, 'A12'::text), 'aprovada pelo Studio: A12 e decidido_por vazio');

-- ── Bloqueada e conta de teste ─────────────────────────────────────────────
UPDATE public.usuarios SET verificacao = 'bloqueada' WHERE id = pg_temp.u('a1');
SELECT is(painel.dar_otro_intento(pg_temp.u('a1')) ->> 'ok', 'true', 'painel.dar_otro_intento');
SELECT is(painel.aprobar_prueba(pg_temp.u('a1')) ->> 'campo', 'usuario', 'aprobar_prueba só em conta teste');

-- ── O app não alcança nada disso ───────────────────────────────────────────
SELECT ok(NOT has_function_privilege('authenticated', 'painel.aprobar(uuid)', 'EXECUTE')
          AND NOT has_function_privilege('authenticated', 'painel.rechazar(uuid, text[])', 'EXECUTE')
          AND NOT has_table_privilege('authenticated', 'painel.verificacoes_pendentes', 'SELECT')
          AND NOT has_function_privilege('anon', 'painel.aprobar(uuid)', 'EXECUTE'),
  'anon e authenticated não leem a fila nem decidem');

SELECT * FROM finish();
ROLLBACK;
