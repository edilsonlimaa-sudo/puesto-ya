-- PY-360 · evento mapa_gesto (D-097): só tela e estado; nunca coordenadas nem ids
BEGIN;
SELECT plan(4);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0360-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.lote(uid uuid, itens jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(uid, format('SELECT public.registrar_eventos(%L)',
    (SELECT jsonb_agg(i || jsonb_build_object('ts_cliente', now())) FROM jsonb_array_elements(itens) i))) $$;
SELECT testes.usuario(pg_temp.u('a1'), 'passageiro');

SELECT is(pg_temp.lote(pg_temp.u('a1'), $$[
  {"tipo": "mapa_gesto", "dados": {"tela": "p5", "estado": "chegando", "lat": 9.75, "lng": -63.18}},
  {"tipo": "mapa_gesto", "dados": {"tela": "ch3", "estado": "rodando"}},
  {"tipo": "mapa_gesto", "dados": {"tela": "p3", "estado": "9.75,-63.18"}},
  {"tipo": "mapa_gesto", "dados": {"tela": "p3"}}
]$$) -> 'aceitos', '1'::jsonb, 'só o gesto com tela de passageira e estado curto entra');

SELECT is((SELECT e.dados FROM public.eventos e
            WHERE e.tipo = 'mapa_gesto' AND e.usuario_id = pg_temp.u('a1') ORDER BY e.id DESC LIMIT 1),
  '{"tela": "p5", "estado": "chegando"}'::jsonb, 'as coordenadas são descartadas');

SELECT ok('mapa_gesto' = ANY (interno.tipos_evento_cliente()), 'mapa_gesto está na lista do app');

SELECT is(interno.dados_evento_cliente('estrelas_pedidas', '{"apartado_id": "x"}'),
  '{"apartado_id": "x"}'::jsonb, 'os outros tipos seguem iguais');

SELECT * FROM finish();
ROLLBACK;
