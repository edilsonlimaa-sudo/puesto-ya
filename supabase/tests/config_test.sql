-- PY-040: extensões, esquemas, utilitários e configuração.
BEGIN;
SELECT plan(14);

SELECT has_extension('postgis');
SELECT has_extension('unaccent');
SELECT has_extension('pg_net');
SELECT has_extension('pg_cron');
SELECT has_schema('interno');
SELECT has_schema('painel');

-- interno.normalizar: sem acento, minúsculo, espaços juntados
SELECT is(interno.normalizar('  Zona   Industrial '), 'zona industrial', 'normalizar junta espaços');
SELECT is(interno.normalizar('Maturín CENTRO'), 'maturin centro', 'normalizar tira acento e caixa');

-- interno.agora: substituível nos testes
SET LOCAL teste.agora = '2026-12-05 12:00:00+00';
SELECT is(interno.agora(), '2026-12-05 12:00:00+00'::timestamptz, 'agora obedece teste.agora');

-- Parâmetros da spec §5.1 carregados pelo seed
SELECT is((SELECT valor FROM public.parametros WHERE chave = 'apartado_max_min'), 30::numeric, 'teto padrão 30 min (D-075)');
SELECT is((SELECT count(*) FROM public.parametros), 24::bigint, '24 parâmetros (17 da v1 + 4 da D-075 + verificacao_obrigatoria da D-080 + estrelas_min_notas da D-083 − 3 da tolerância + 2 do Llegué da D-089 + grade_raio_m da D-101 + demanda_janela_s da D-103)');

-- O check recusa teto fora de 5–30 (D-048, D-075)
SELECT throws_ok(
  $$UPDATE public.parametros SET valor = 31 WHERE chave = 'apartado_max_min'$$,
  '23514', NULL, 'apartado_max_min = 31 é recusado'
);

-- Bloqueados comparam pela forma normalizada
SELECT is((SELECT texto_norm FROM public.textos_bloqueados WHERE texto = 'coño de tu madre'),
          'cono de tu madre', 'texto_norm normalizado');

-- RLS ligado em todas as tabelas de public
SELECT is(
  (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity),
  0::bigint, 'nenhuma tabela de public sem RLS'
);

SELECT * FROM finish();
ROLLBACK;
