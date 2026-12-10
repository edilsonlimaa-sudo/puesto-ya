-- PY-102 · apartar (arq §4.2; D-023, D-055, D-058): trava, muito_perto, outro_pedido, exclusão, limite
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(17);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0102-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 500);
SELECT testes.chofer_vindo(pg_temp.u('c2'), 9.75, -63.18, 100);                 -- a < 150 m
SELECT testes.chofer_vindo(pg_temp.u('c3'), 9.75, -63.18, 600, p_livres => 1);
CREATE TEMP TABLE bs AS SELECT
  testes.busca(pg_temp.u('a1'), 9.75, -63.18) AS b1,
  testes.busca(pg_temp.u('a2'), 9.75, -63.18) AS b2,
  testes.busca(pg_temp.u('a3'), 9.75, -63.18) AS b3;

CREATE FUNCTION pg_temp.apartar(p text, b uuid, c text, cuantos int default 1) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(p), format('SELECT public.apartar(%L, %L, %s)', b, pg_temp.u(c), cuantos)) $$;

-- ── a1 aparta o c1 ─────────────────────────────────────────────────────────
CREATE TEMP TABLE r1 AS SELECT pg_temp.apartar('a1', (SELECT b1 FROM bs), 'c1') AS r;
SELECT is((SELECT r #>> '{pedido,estado}' FROM r1), 'criado', 'apartar cria o pedido');
SELECT is((SELECT expira_em - criado_em FROM public.pedidos WHERE passageiro_id = pg_temp.u('a1')),
  interval '30 seconds', 'expira_em = criado + recibo_pedido_s (30 s, D-102)');
SELECT is((SELECT envelope -> 'dados' FROM public.fila_push WHERE usuario_id = pg_temp.u('c1') AND tipo = 'A2'),
  '{"esquina_nome":"Av. Orinoco con Av. Juncal","referencia":"frente a la panadería","cuantos":1,"distancia_m":500,"viagens":null,"cuenta_nueva":true}'::jsonb,
  'A2 ao chofer: esquina, referência, cuantos, distância e "Cuenta nueva", sem o nome da passageira (D-019)');
SELECT is((SELECT pedidos_recebidos FROM public.sessoes_rodar WHERE chofer_id = pg_temp.u('c1')), 1,
  'pedidos_recebidos + 1');
SELECT is((SELECT dados ->> 'origem' FROM public.eventos WHERE ts >= now() AND tipo = 'pedido_criado' AND usuario_id = pg_temp.u('a1')),
  'lista', 'evento pedido_criado');
SELECT is((SELECT r #>> '{pedido,chofer,nome}' FROM r1), 'José', 'devolve o pedido com o chofer (P4)');

-- ── outra passageira no mesmo chofer ───────────────────────────────────────
SELECT is(pg_temp.apartar('a2', (SELECT b2 FROM bs), 'c1') ->> 'erro', 'indisponivel',
  'dois passageiros no mesmo chofer: só um vence (D-023)');
SELECT is(testes.chamar(pg_temp.u('a2'), format('SELECT public.vienen_hacia_ti(%L, 1, %L::uuid[])',
            (SELECT b2 FROM bs), ARRAY[pg_temp.u('c1')])) #>> '{saidas,0,motivo}',
  'outro_pedido', 'na lista da outra: "Está atendiendo otro pedido"');
SELECT is(pg_temp.apartar('a2', (SELECT b2 FROM bs), 'c2') ->> 'erro', 'muito_perto', 'a < 150 m: muito_perto');
SELECT is((SELECT count(*)::int FROM public.eventos WHERE ts >= now() AND tipo = 'pedido_recusado_perto'), 1,
  'evento pedido_recusado_perto');
SELECT is(pg_temp.apartar('a2', (SELECT b2 FROM bs), 'c3', 2) ->> 'erro', 'indisponivel',
  '¿Cuántos? 2 num carro com 1 libre: indisponivel');

-- ── a1 com pedido aberto ───────────────────────────────────────────────────
SELECT is(pg_temp.apartar('a1', (SELECT b1 FROM bs), 'c3') ->> 'erro', 'estado_mudou', 'com pedido aberto não aparta outro');
SELECT is(testes.chamar(pg_temp.u('a1'), $$ SELECT public.criar_busca('Tipuro', 9.75, -63.18) $$) ->> 'erro',
  'estado_mudou', 'com pedido aberto não troca a busca');
SELECT is(pg_temp.apartar('a2', (SELECT b1 FROM bs), 'c3') ->> 'erro', 'estado_mudou', 'busca de outra pessoa');

-- ── No nesta busca (D-055): c1 some só da lista da a1 ──────────────────────
UPDATE public.pedidos SET estado = 'recusado' WHERE passageiro_id = pg_temp.u('a1');
SELECT ok(NOT EXISTS (SELECT 1 FROM interno.candidatos((SELECT b1 FROM bs), 1) WHERE chofer_id = pg_temp.u('c1'))
          AND EXISTS (SELECT 1 FROM interno.candidatos((SELECT b2 FROM bs), 1) WHERE chofer_id = pg_temp.u('c1')),
  'quem disse No sai desta busca e continua nas outras');
SELECT is(jsonb_array_length(testes.chamar(pg_temp.u('a1'), format('SELECT public.vienen_hacia_ti(%L, 1, %L::uuid[])',
            (SELECT b1 FROM bs), ARRAY[pg_temp.u('c1')])) -> 'saidas'), 0,
  'excluído desta busca some sem cartão cinza');

-- ── limite: 5 pedidos em 10 min, cancelados contam (D-058) ─────────────────
DO $$ BEGIN
  FOR i IN 1..5 LOOP
    PERFORM pg_temp.apartar('a3', (SELECT b3 FROM bs), 'c1');
    UPDATE public.pedidos SET estado = 'cancelado' WHERE passageiro_id = pg_temp.u('a3') AND estado = 'criado';
  END LOOP;
END $$;
SELECT is(pg_temp.apartar('a3', (SELECT b3 FROM bs), 'c1') ->> 'erro', 'limite', '6º pedido em 10 min: limite');

SELECT * FROM finish();
ROLLBACK;
