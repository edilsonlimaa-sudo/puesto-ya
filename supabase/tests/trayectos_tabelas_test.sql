-- PY-337 · tabelas dos trayectos e o filtro de nomes do D-094 item 3 (arq §2.2a, §4.8)
BEGIN;
SELECT plan(26);

CREATE FUNCTION pg_temp.u(n text) RETURNS uuid LANGUAGE sql AS $$
  SELECT ('00000000-0000-0000-0000-000000337' || lpad(n, 3, '0'))::uuid $$;
SELECT testes.usuario(pg_temp.u('1'), 'chofer');
SELECT testes.usuario(pg_temp.u('2'), 'chofer');

-- ── tabelas ──────────────────────────────────────────────────────────────────
CREATE TEMP TABLE t1 AS
WITH x AS (INSERT INTO public.trayectos (ponta_a, ponta_b, pasa_por, zona_aprox, criado_por)
           VALUES ('Zona  Industrial ', 'Céntro', 'Av. Bolívar',
                   extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)::extensions.geography,
                   pg_temp.u('1'))
           RETURNING *)
SELECT * FROM x;
SELECT row_eq($$ SELECT ponta_a_norm, ponta_b_norm, pasa_por_norm, unido_a, invertido, oculto FROM t1 $$,
  ROW('zona industrial'::text, 'centro'::text, 'av. bolivar'::text, NULL::uuid, false, false),
  'nomes normalizados gerados; nasce canônico, visível e sem inversão');
SELECT throws_ok($$ INSERT INTO public.trayectos (ponta_a, ponta_b, zona_aprox)
                    VALUES ('Centro', ' CENTRÓ ', extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)) $$,
  '23514', NULL, 'pontas iguais depois de normalizar são recusadas');
SELECT throws_ok($$ INSERT INTO public.trayectos (ponta_a, ponta_b, zona_aprox)
                    VALUES (repeat('a', 31), 'Centro', extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)) $$,
  '23514', NULL, 'ponta com 31 é recusada');
SELECT throws_ok($$ INSERT INTO public.trayectos (ponta_a, ponta_b, pasa_por, zona_aprox)
                    VALUES ('Tipuro', 'Centro', repeat('a', 61), extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)) $$,
  '23514', NULL, '"Pasa por" com 61 é recusado');
SELECT throws_ok($$ UPDATE public.trayectos SET invertido = true WHERE id = (SELECT id FROM t1) $$,
  '23514', NULL, 'invertido só com unido_a');

INSERT INTO public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
SELECT pg_temp.u('1'), id, now() FROM t1;

-- ── segurança (D-094 item 2): ninguém lê as tabelas direto ───────────────────
SELECT ok(NOT has_table_privilege('authenticated', 'public.trayecto_choferes', 'SELECT')
          AND NOT has_table_privilege('anon', 'public.trayecto_choferes', 'SELECT'),
  'trayecto_choferes fechada para anon e authenticated');
SELECT ok(NOT has_table_privilege('authenticated', 'public.trayectos', 'SELECT')
          AND NOT has_table_privilege('anon', 'public.trayectos', 'SELECT'),
  'trayectos fechada para anon e authenticated');
SELECT throws_ok(format($$ SELECT testes.chamar(%L, 'SELECT to_jsonb(x) FROM public.trayecto_choferes x LIMIT 1') $$,
                        pg_temp.u('2')),
  '42501', NULL, 'o chofer B não lê a linha do A em trayecto_choferes');

-- ── filtro de nomes no trayecto (D-094 item 3) ──────────────────────────────
SELECT is(interno.motivo_bloqueio('Línea 5', 'trayecto'), 'palavra', '"Línea 5" bloqueado (palavra)');
SELECT is(interno.motivo_bloqueio('LINEA', 'trayecto'), 'palavra', '"LINEA" bloqueado');
SELECT is(interno.motivo_bloqueio('Rutas del sur', 'trayecto'), 'palavra', '"Rutas" bloqueado (plural)');
SELECT is(interno.motivo_bloqueio('0414-123 4567', 'trayecto'), 'telefone', '"0414-123 4567" bloqueado (telefone)');
SELECT is(interno.motivo_bloqueio('0414-123.45.67', 'trayecto'), 'telefone', '"0414-123.45.67" bloqueado');
SELECT is(interno.motivo_bloqueio('@puestoya', 'trayecto'), 'arroba', '"@puestoya" bloqueado (arroba)');
SELECT is(interno.motivo_bloqueio('www.x.com', 'trayecto'), 'link', '"www.x.com" bloqueado (link)');
SELECT is(interno.motivo_bloqueio('puestoya.com', 'trayecto'), 'link', '"puestoya.com" bloqueado');
SELECT is(interno.motivo_bloqueio('5$', 'trayecto'), 'preco', '"5$" bloqueado (preço)');
SELECT is(interno.motivo_bloqueio('Bs. 20', 'trayecto'), 'preco', '"Bs. 20" bloqueado');
SELECT is(interno.motivo_bloqueio('10bs', 'trayecto'), 'preco', '"10bs" bloqueado');
SELECT is(
  (SELECT array_agg(t ORDER BY t) FROM unnest(ARRAY['Centro', 'Calle 5 con 12', 'Carrera 7', 'Av. Bolívar',
                                                    'Urb.Venezuela', 'Hospital', 'Sector 2 Casa 45']) t
    WHERE interno.texto_bloqueado(t, 'trayecto')),
  NULL, '"Centro", "Calle 5 con 12", "Carrera 7", "Av. Bolívar", "Urb.Venezuela", "Hospital" passam');
SELECT ok(interno.texto_bloqueado('puta', 'trayecto'), 'palavrão de sempre também vale no trayecto');

-- ── contexto geral (nome, carro, referência, esquina): só as palavras de antes ──
SELECT ok(NOT interno.texto_bloqueado('frente a la cooperativa'), '"cooperativa" passa na referência');
SELECT ok(NOT interno.texto_bloqueado('0414-123 4567'), 'telefone não é regra fora do trayecto');
SELECT ok(interno.texto_bloqueado('La Verga'), 'palavrão continua bloqueado no contexto geral');

-- ── retenção: criado_por some aos 90 dias ─────────────────────────────────────
UPDATE public.trayectos SET criado_em = interno.agora() - interval '91 days' WHERE id = (SELECT id FROM t1);
SELECT interno.reter_dados();
SELECT is((SELECT criado_por FROM public.trayectos WHERE id = (SELECT id FROM t1)), NULL::uuid,
  'criado_por vira null aos 90 dias');
SELECT is((SELECT count(*)::int FROM public.trayectos WHERE id = (SELECT id FROM t1)), 1,
  'o trayecto não se apaga');

SELECT * FROM finish();
ROLLBACK;
