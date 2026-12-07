-- PY-107 · fechos do apartado: assentos, avisos, busca, chofer_parou e teto (arq §4.3, §4.7; D-024, D-048)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(19);
UPDATE public.parametros SET valor = 10 WHERE chave = 'lista_max_carros';   -- 6 carros na lista

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0107-0000000000%s', x)::uuid $$;
-- chofer_vindo: 4 puestos, 3 livres, 1 ocupado
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.75, -63.18, 400 + 80 * n) FROM generate_series(1, 6) n;
CREATE TEMP TABLE bs AS SELECT n, testes.busca(pg_temp.u('a' || n), 9.75, -63.18) AS b FROM generate_series(1, 6) n;
-- apartar + Sí: devolve o apartado
CREATE FUNCTION pg_temp.apartado(n int, cuantos int default 1) RETURNS uuid LANGUAGE sql AS $$
  SELECT (testes.chamar(pg_temp.u('c' || n), format('SELECT public.responder_pedido(%L, ''si'')',
           (testes.chamar(pg_temp.u('a' || n), format('SELECT public.apartar(%L, %L, %s)',
              (SELECT b FROM bs WHERE bs.n = apartado.n), pg_temp.u('c' || n), cuantos)) #>> '{pedido,id}')))
         #>> '{apartado,id}')::uuid $$;
CREATE FUNCTION pg_temp.acao(quem text, ap uuid, acao text, motivo text default null) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(quem), format('SELECT public.acao_apartado(%L, %L, %L)', ap, acao, motivo)) $$;
CREATE FUNCTION pg_temp.assentos(n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_array(livres, ocupados, apartados_n) FROM public.sessoes_rodar
   WHERE chofer_id = pg_temp.u('c' || n) ORDER BY iniciou_em DESC LIMIT 1 $$;
CREATE FUNCTION pg_temp.tem(quem text, tipo text) RETURNS boolean LANGUAGE sql AS $$
  SELECT exists (SELECT 1 FROM public.fila_push WHERE usuario_id = pg_temp.u(quem) AND fila_push.tipo = tem.tipo) $$;
CREATE FUNCTION pg_temp.resultado(ap uuid) RETURNS text LANGUAGE sql AS $$
  SELECT resultado FROM public.apartados WHERE id = ap $$;

CREATE TEMP TABLE ap AS SELECT n, pg_temp.apartado(n, CASE n WHEN 1 THEN 2 ELSE 1 END) AS id FROM generate_series(1, 6) n;
SELECT is(pg_temp.assentos(1), '[1, 1, 2]'::jsonb, 'Sí com 2: livres 1, ocupados 1, apartados 2');

-- ── ja_subi (passageira) ───────────────────────────────────────────────────
SELECT is(pg_temp.acao('a1', (SELECT id FROM ap WHERE n = 1), 'ja_subi') #>> '{apartado,resultado}', 'subiu_passageiro',
  '"Ya me subí": subiu_passageiro');
SELECT is(pg_temp.assentos(1), '[1, 3, 0]'::jsonb, 'subiu: apartados − N, ocupados + N');
SELECT ok(pg_temp.tem('c1', 'A8'), 'A8 ao chofer');
SELECT is((SELECT encerrada_motivo FROM public.buscas WHERE id = (SELECT b FROM bs WHERE n = 1)), 'subiu',
  'a busca termina com "subiu"');
SELECT is((SELECT dados ->> 'resultado' FROM public.eventos WHERE ts >= now() AND tipo = 'apartado_fechado'
            AND dados ->> 'apartado_id' = (SELECT id FROM ap WHERE n = 1)::text), 'subiu_passageiro', 'evento apartado_fechado');

-- ── subiu (chofer, pelo assento) ───────────────────────────────────────────
SELECT is(pg_temp.acao('c2', (SELECT id FROM ap WHERE n = 2), 'subiu') #>> '{sessao,ocupados}', '2',
  'chofer marca que subiu: ocupados + N');
SELECT ok(pg_temp.tem('a2', 'B8'), 'B8 à passageira');

-- ── cancelar + nao_preciso ─────────────────────────────────────────────────
SELECT is(pg_temp.resultado((pg_temp.acao('a3', (SELECT id FROM ap WHERE n = 3), 'cancelar', 'nao_preciso')
            #>> '{apartado,id}')::uuid), 'cancelado', '"Ya no lo necesito": cancelado');
SELECT is(pg_temp.assentos(3), '[3, 1, 0]'::jsonb, 'cancelado: o puesto volta a Libre');
SELECT ok(pg_temp.tem('c3', 'A5') AND (SELECT encerrada_em IS NULL FROM public.buscas WHERE id = (SELECT b FROM bs WHERE n = 3)),
  'A5 ao chofer; a busca continua');

-- ── travas ─────────────────────────────────────────────────────────────────
SELECT is(pg_temp.acao('a3', (SELECT id FROM ap WHERE n = 3), 'ja_subi') ->> 'erro', 'estado_mudou', 'já fechado: estado_mudou');
SELECT is(pg_temp.acao('a2', (SELECT id FROM ap WHERE n = 4), 'ja_subi') ->> 'erro', 'estado_mudou', 'apartado de outra pessoa');
SELECT throws_ok(format('SELECT pg_temp.acao(''c4'', %L, ''ja_subi'')', (SELECT id FROM ap WHERE n = 4)),
  'PY002', 'papel_errado', 'ação da passageira feita pelo chofer: papel_errado');
SELECT is(pg_temp.acao('a4', (SELECT id FROM ap WHERE n = 4), 'cancelar') ->> 'erro', 'invalido', 'cancelar sem motivo: invalido');

-- ── chofer deixa de rodar com apartado ─────────────────────────────────────
SELECT testes.chamar(pg_temp.u('c4'), $$ SELECT public.deixar_de_rodar(true) $$);
SELECT is(jsonb_build_array(pg_temp.resultado((SELECT id FROM ap WHERE n = 4)), pg_temp.tem('a4', 'B7')),
  '["chofer_parou", true]'::jsonb, 'deixou de rodar: chofer_parou + B7');

-- ── teto de 30 min (D-075): só em ativo/perto ──────────────────────────────────────
UPDATE public.apartados SET estado = 'tolerancia', tolerancia_fim = interno.agora() + interval '40 minutes'
 WHERE id = (SELECT id FROM ap WHERE n = 6);
SELECT testes.avancar(1801);
SELECT interno.vencer_prazos();
SELECT is(jsonb_build_array(pg_temp.resultado((SELECT id FROM ap WHERE n = 5)), pg_temp.tem('a5', 'B9'), pg_temp.tem('c5', 'A10')),
  '["vencido", true, true]'::jsonb, 'teto: vencido + B9 + A10');
SELECT is(pg_temp.assentos(5), '[3, 1, 0]'::jsonb, 'vencido: Libre, nunca Ocupado sozinho');
SELECT is((SELECT estado FROM public.apartados WHERE id = (SELECT id FROM ap WHERE n = 6)), 'tolerancia',
  'em tolerância o teto não vale (D-056)');

SELECT * FROM finish();
ROLLBACK;
