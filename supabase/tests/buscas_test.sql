-- PY-082 · criar_busca: validações, esquina arredondada, substituída, limite 6/10 min
BEGIN;
SELECT plan(13);

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000082a1', '584149982001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000082c1', '584149982002', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000082a1', $$ SELECT public.salvar_perfil('Rosa', 'passageiro', true) $$);
SELECT testes.chamar('00000000-0000-0000-0000-0000000082c1', $$ SELECT public.salvar_perfil('Juan', 'chofer', true) $$);
INSERT INTO public.apelidos_ponta (variante, principal) VALUES ('Zona Ind', 'Zona Industrial');

CREATE FUNCTION pg_temp.busca(ponta text, ref text default null, lat float8 default 9.74583,
                              lng float8 default -63.18342) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000082a1',
    format('SELECT public.criar_busca(%L, %s, %s, %L, %L)', ponta, lat, lng,
           'Av. Orinoco con Av. Juncal', ref)) $$;
CREATE TEMP VIEW minhas AS SELECT * FROM public.buscas
  WHERE passageiro_id = '00000000-0000-0000-0000-0000000082a1';

SELECT throws_ok($$ SELECT testes.chamar('00000000-0000-0000-0000-0000000082c1',
                    'SELECT public.criar_busca(''Centro'', 9.75, -63.18, null, null)') $$,
  'PY002', 'papel_errado', 'chofer não cria busca');

-- ── validações ────────────────────────────────────────────────────────────
SELECT is(pg_temp.busca('  ') ->> 'motivo', 'vazia', 'ponta vazia → invalido/vazia');
SELECT is(pg_temp.busca('Centro', repeat('a', 41)) ->> 'motivo', 'longa', 'referência com 41 → invalido/longa');
SELECT is(pg_temp.busca('Centro', 'frente a la verga') ->> 'erro', 'texto_bloqueado',
  'referência bloqueada → texto_bloqueado');
SELECT is((SELECT count(*)::int FROM minhas), 0, 'nenhuma recusa criou busca');

-- ── cria ──────────────────────────────────────────────────────────────────
CREATE TEMP TABLE b1 AS SELECT pg_temp.busca('Zona Ind', ' frente a la farmacia ') AS r;
SELECT row_eq($$ SELECT abs(extensions.st_y(esquina::extensions.geometry) - 9.746) < 1e-9,
                        abs(extensions.st_x(esquina::extensions.geometry) + 63.1835) < 1e-9,
                        ponta_norm, referencia
                   FROM minhas WHERE id = (SELECT (r ->> 'busca_id')::uuid FROM b1) $$,
  ROW(true, true, 'zona industrial'::text, 'frente a la farmacia'::text),
  'esquina gravada já arredondada a 0,0005°; ponta canônica; referência sem espaços');

CREATE TEMP TABLE b2 AS SELECT pg_temp.busca('Centro') AS r;
SELECT row_eq($$ SELECT encerrada_motivo FROM minhas WHERE id = (SELECT (r ->> 'busca_id')::uuid FROM b1) $$,
  ROW('substituida'::text), 'a busca anterior fica substituida');
SELECT is((SELECT count(*)::int FROM minhas WHERE encerrada_em IS NULL), 1, 'uma busca aberta só');
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000082a1', $$ SELECT public.estado_atual() $$) #>> '{busca,id}',
          (SELECT r ->> 'busca_id' FROM b2), 'estado_atual traz a busca aberta');
SELECT ok((SELECT (e #>> '{busca,lat}')::float8 BETWEEN -90 AND 90 AND (e #>> '{busca,lng}')::float8 BETWEEN -180 AND 180
             FROM (SELECT testes.chamar('00000000-0000-0000-0000-0000000082a1', $$ SELECT public.estado_atual() $$) AS e) x),
  'a busca aberta traz lat/lng da esquina (a P3 centra o mapa)');

-- ── limite: 6 em 10 min (a 7ª é recusada) ─────────────────────────────────
SELECT pg_temp.busca('Centro') FROM generate_series(1, 4);   -- 6 no total
SELECT is(pg_temp.busca('Tipuro') ->> 'erro', 'limite', '7ª busca em 10 min → limite');
SELECT is((SELECT dados ->> 'tipo' FROM public.eventos WHERE ts >= now() AND tipo = 'limite_atingido'
             AND usuario_id = '00000000-0000-0000-0000-0000000082a1'), 'busca',
  'evento limite_atingido {tipo: busca}');
SELECT testes.avancar(10 * 60 + 1);
SELECT ok((pg_temp.busca('Tipuro') ->> 'ok')::boolean, 'passados 10 min, pode de novo');

SELECT * FROM finish();
ROLLBACK;
