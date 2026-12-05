-- PY-100 · pedidos e apartados: travas de unicidade e coerência (arq §2.5; D-022, D-023)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(8);

SELECT testes.chofer_vindo('00000000-0000-0000-0100-0000000000c1', 9.75, -63.18, 500);
SELECT testes.chofer_vindo('00000000-0000-0000-0100-0000000000c2', 9.75, -63.18, 600);
SELECT testes.busca('00000000-0000-0000-0100-0000000000a1', 9.75, -63.18);
SELECT testes.busca('00000000-0000-0000-0100-0000000000a2', 9.75, -63.18);

CREATE FUNCTION pg_temp.pedido(p int, c int, p_estado text default 'criado') RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.pedidos (busca_id, passageiro_id, chofer_id, sessao_id, cuantos, distancia_m, origem,
                              estado, expira_em, recibo_em)
  SELECT b.id, b.passageiro_id, s.chofer_id, s.id, 1, 500, 'lista', p_estado, now() + interval '5 seconds',
         CASE WHEN p_estado = 'entregue' THEN now() END
    FROM public.buscas b, public.sessoes_rodar s
   WHERE b.passageiro_id = format('00000000-0000-0000-0100-0000000000a%s', p)::uuid AND b.encerrada_em IS NULL
     AND s.chofer_id = format('00000000-0000-0000-0100-0000000000c%s', c)::uuid AND s.estado = 'rodando'
  RETURNING id $$;

SELECT lives_ok($$ SELECT pg_temp.pedido(1, 1) $$, 'pedido criado');
SELECT throws_ok($$ SELECT pg_temp.pedido(1, 2) $$, '23505', NULL, 'passageiro: um pedido aberto por vez');
SELECT throws_ok($$ SELECT pg_temp.pedido(2, 1) $$, '23505', NULL, 'chofer: um pedido aberto por vez (D-023)');
UPDATE public.pedidos SET estado = 'recusado';
SELECT lives_ok($$ SELECT pg_temp.pedido(2, 1, 'entregue') $$, 'pedido fechado libera o chofer');
SELECT throws_ok($$ UPDATE public.pedidos SET recibo_em = null WHERE estado = 'entregue' $$, '23514', NULL,
  'entregue exige recibo_em');

-- apartado: um ativo por passageiro (D-022); fechado exige resultado e fechado_em
CREATE FUNCTION pg_temp.apartado(ped uuid) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.apartados (pedido_id, busca_id, passageiro_id, chofer_id, sessao_id, puestos, esquina,
                                aceito_em, teto_em)
  SELECT p.id, p.busca_id, p.passageiro_id, p.chofer_id, p.sessao_id, p.cuantos, b.esquina, now(),
         now() + interval '10 minutes'
    FROM public.pedidos p JOIN public.buscas b ON b.id = p.busca_id WHERE p.id = ped
  RETURNING id $$;
CREATE TEMP TABLE ap AS SELECT pg_temp.apartado((SELECT id FROM public.pedidos WHERE estado = 'recusado')) AS id;
SELECT throws_ok($$ SELECT pg_temp.apartado(pg_temp.pedido(1, 2, 'recusado')) $$,
  '23505', NULL, 'passageiro: um apartado ativo por vez (D-022)');
SELECT throws_ok($$ UPDATE public.apartados SET estado = 'fechado' $$, '23514', NULL,
  'fechado exige resultado e fechado_em');
SELECT lives_ok($$ UPDATE public.apartados SET estado = 'fechado', resultado = 'cancelado', fechado_em = now() $$,
  'fecho coerente passa');

SELECT * FROM finish();
ROLLBACK;
