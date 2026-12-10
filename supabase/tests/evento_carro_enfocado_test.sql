-- D-100 · evento carro_enfocado: só a posição do cartão e a direção; nunca coordenadas nem ids
BEGIN;
SELECT plan(4);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0100-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.lote(uid uuid, itens jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(uid, format('SELECT public.registrar_eventos(%L)',
    (SELECT jsonb_agg(i || jsonb_build_object('ts_cliente', now())) FROM jsonb_array_elements(itens) i))) $$;
SELECT testes.usuario(pg_temp.u('a1'), 'passageiro');

SELECT is(pg_temp.lote(pg_temp.u('a1'), $$[
  {"tipo": "carro_enfocado", "dados": {"posicao": 3, "direcao": "outra", "chofer_id": "x", "lat": 9.75}},
  {"tipo": "carro_enfocado", "dados": {"posicao": 9, "direcao": "vem"}},
  {"tipo": "carro_enfocado", "dados": {"posicao": "2", "direcao": "vem"}},
  {"tipo": "carro_enfocado", "dados": {"posicao": 1, "direcao": "longe"}}
]$$) -> 'aceitos', '1'::jsonb, 'só o foco com posição 0–7 e direção conhecida entra');

SELECT is((SELECT e.dados FROM public.eventos e
            WHERE e.tipo = 'carro_enfocado' AND e.usuario_id = pg_temp.u('a1') ORDER BY e.id DESC LIMIT 1),
  '{"posicao": 3, "direcao": "outra"}'::jsonb, 'id e coordenadas são descartados');

SELECT ok('carro_enfocado' = ANY (interno.tipos_evento_cliente()), 'carro_enfocado está na lista do app');

SELECT is(interno.dados_evento_cliente('mapa_gesto', '{"tela": "p3", "estado": "com_carros"}'),
  '{"tela": "p3", "estado": "com_carros"}'::jsonb, 'o mapa_gesto segue igual');

SELECT * FROM finish();
ROLLBACK;
