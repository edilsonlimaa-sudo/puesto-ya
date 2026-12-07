-- PY-308 · D-076: o chofer recebe o pino de quem apartou (a esquina do apartado).
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(3);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0308-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 2000);
CREATE TEMP TABLE ap AS
WITH b AS (SELECT testes.busca(pg_temp.u('a1'), 9.75, -63.18) AS id)
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.responder_pedido(%L, ''si'')',
         testes.chamar(pg_temp.u('a1'), format('SELECT public.apartar(%L, %L, 1)', b.id, pg_temp.u('c1')))
           #>> '{pedido,id}')) AS r
  FROM b;

SELECT ok((SELECT r ? 'apartado' FROM ap), 'o Sí devolve o apartado do chofer');
SELECT is(
  (SELECT round((r #>> '{apartado,lat}')::numeric, 3) FROM ap), 9.75::numeric,
  'lat da esquina do apartado (na grade da busca)');
SELECT is(
  (SELECT round((r #>> '{apartado,lng}')::numeric, 3) FROM ap), -63.18::numeric,
  'lng da esquina do apartado');

SELECT * FROM finish();
ROLLBACK;
