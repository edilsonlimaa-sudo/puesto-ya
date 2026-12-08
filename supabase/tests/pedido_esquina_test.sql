-- PY-332 · D-087: o pedido visto pelo chofer (CH2) leva a esquina da busca; o A2 não.
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(4);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0332-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 2000);
CREATE TEMP TABLE pe AS
WITH b AS (SELECT testes.busca(pg_temp.u('a1'), 9.75, -63.18) AS id)
SELECT (testes.chamar(pg_temp.u('a1'), format('SELECT public.apartar(%L, %L, 1)', b.id, pg_temp.u('c1')))
          #>> '{pedido,id}')::uuid AS id
  FROM b;
CREATE TEMP TABLE pc AS
SELECT interno.pedido_para_chofer(p) AS j, interno.dados_a2(p) AS a2
  FROM public.pedidos p WHERE p.id = (SELECT id FROM pe);

SELECT is((SELECT round((j ->> 'lat')::numeric, 3) FROM pc), 9.75::numeric,
  'lat da esquina do pedido (na grade da busca)');
SELECT is((SELECT round((j ->> 'lng')::numeric, 3) FROM pc), -63.18::numeric,
  'lng da esquina do pedido');
SELECT ok((SELECT j ? 'esquina_nome' AND j ? 'distancia_m' FROM pc), 'continua com o texto do pedido');
SELECT ok((SELECT NOT (a2 ? 'lat') FROM pc), 'o A2 (push) continua sem coordenada');

SELECT * FROM finish();
ROLLBACK;
