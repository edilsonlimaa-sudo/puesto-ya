-- PY-315 · Sinais de confiança: contador, estrelas, código, foto da outra parte, "Manejó mal"
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(36);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0315-0000000000%s', x)::uuid $$;
CREATE FUNCTION pg_temp.ch(x text, q text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar(pg_temp.u(x), q) $$;
-- 7 pares chofer/passageira, cada um na sua esquina
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.70 + n / 100.0, -63.18, 300) FROM generate_series(1, 7) n;
CREATE TEMP TABLE bs AS SELECT n, testes.busca(pg_temp.u('a' || n), 9.70 + n / 100.0, -63.18) AS b FROM generate_series(1, 7) n;
CREATE FUNCTION pg_temp.pedir(n int) RETURNS uuid LANGUAGE sql AS $$
  SELECT (pg_temp.ch('a' || n, format('SELECT public.apartar(%L, %L, 1)', (SELECT b FROM bs WHERE bs.n = pedir.n),
                                      pg_temp.u('c' || n))) #>> '{pedido,id}')::uuid $$;
CREATE FUNCTION pg_temp.si(n int) RETURNS uuid LANGUAGE sql AS $$
  SELECT (pg_temp.ch('c' || n, format('SELECT public.responder_pedido(%L, ''si'')', pg_temp.pedir(n)))
          #>> '{apartado,id}')::uuid $$;
CREATE FUNCTION pg_temp.ap(n int) RETURNS public.apartados LANGUAGE sql AS $$
  SELECT a FROM public.apartados a WHERE passageiro_id = pg_temp.u('a' || n) $$;
CREATE FUNCTION pg_temp.pode_ler(quem text, de text) RETURNS boolean LANGUAGE sql AS $$
  SELECT (pg_temp.ch(quem, format('SELECT to_jsonb(public.foto_permitida(%L, ''ler''))',
          (SELECT foto_perfil FROM public.usuarios WHERE id = pg_temp.u(de)))))::boolean $$;
CREATE FUNCTION pg_temp.avaliar(n int, nota int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.ch('a' || n, format('SELECT public.avaliar(%L, %s)', (pg_temp.ap(n)).id, nota)) $$;
CREATE FUNCTION pg_temp.viagens(x text) RETURNS int LANGUAGE sql AS $$
  SELECT viagens FROM public.usuarios WHERE id = pg_temp.u(x) $$;

UPDATE public.usuarios SET foto_perfil = id || '/' || gen_random_uuid() || '/perfil.jpg'
 WHERE id IN (pg_temp.u('c1'), pg_temp.u('a1'), pg_temp.u('c5'), pg_temp.u('a5'));

-- ── A2 e CH2: contador da passageira ───────────────────────────────────────────
UPDATE public.usuarios SET viagens = 3 WHERE id = pg_temp.u('a5');
CREATE TEMP TABLE p5 AS SELECT pg_temp.pedir(5) AS id;
SELECT is((SELECT envelope -> 'dados' FROM public.fila_push WHERE usuario_id = pg_temp.u('c5') AND tipo = 'A2')
            - 'esquina_nome' - 'referencia' - 'distancia_m',
  '{"cuantos": 1, "viagens": 3, "cuenta_nueva": false}'::jsonb, 'A2: "3 viajes en Puesto Ya"');
SELECT is((pg_temp.ch('c5', 'SELECT public.estado_atual()') #> '{pedido}') - 'id' - 'estado' - 'expira_em' - 'recibo_em'
            - 'repostado' - 'seq' - 'esquina_nome' - 'referencia' - 'distancia_m' - 'cuantos'
            - 'lat' - 'lng',                                                   -- PY-332
  '{"viagens": 3, "cuenta_nueva": false}'::jsonb, 'CH2 (estado_atual do chofer) com o contador');
UPDATE public.usuarios SET viagens = 2 WHERE id = pg_temp.u('a5');
SELECT is(interno.dados_a2((SELECT p FROM public.pedidos p WHERE id = (SELECT id FROM p5))) - 'esquina_nome'
            - 'referencia' - 'distancia_m' - 'cuantos',
  '{"viagens": null, "cuenta_nueva": true}'::jsonb, 'com menos de 3: "Cuenta nueva", sem o número');
SELECT is(pg_temp.pode_ler('a5', 'c5'), false, 'antes do Sí a passageira não lê a foto do chofer');
SELECT is(pg_temp.pode_ler('c5', 'a5'), false, 'antes do Sí o chofer não lê a foto dela');

-- ── P3: contador e nota do chofer na lista ─────────────────────────────────────
UPDATE public.usuarios SET viagens = 32 WHERE id = pg_temp.u('c6');
SELECT is((SELECT e - 'chofer_id' FROM jsonb_array_elements(pg_temp.ch('a6',
             format('SELECT public.vienen_hacia_ti(%L, 1)', (SELECT b FROM bs WHERE n = 6))) -> 'carros') e
            WHERE e ->> 'chofer_id' = pg_temp.u('c6')::text) -> 'viagens',
  '32'::jsonb, 'P3: "32 viajes en Puesto Ya"');
SELECT is((SELECT e FROM jsonb_array_elements(pg_temp.ch('a6',
             format('SELECT public.vienen_hacia_ti(%L, 1)', (SELECT b FROM bs WHERE n = 6))) -> 'carros') e
            WHERE e ->> 'chofer_id' = pg_temp.u('c6')::text) -> 'calificacao',
  'null'::jsonb, 'P3: sem nota, calificacao null');
UPDATE public.usuarios SET viagens = 0 WHERE id IN (pg_temp.u('c6'), pg_temp.u('a5'));

-- ── Sí: código, foto e carro com os sinais ─────────────────────────────────────
CREATE TEMP TABLE aps AS SELECT n, pg_temp.si(n) AS id FROM unnest(ARRAY[1, 2, 3, 4, 7]) n;
SELECT matches(interno.apartado_para_passageiro(pg_temp.ap(1)) ->> 'codigo', '^PY-[0-9]{4}$', 'código "PY-0000"');
SELECT is(interno.apartado_para_passageiro(pg_temp.ap(1)) ->> 'codigo', interno.codigo_viagem((pg_temp.ap(1)).id),
  'o código é sempre o mesmo para o apartado');
SELECT is(interno.apartado_para_passageiro(pg_temp.ap(1)) ->> 'foto_chofer',
  (SELECT foto_perfil FROM public.usuarios WHERE id = pg_temp.u('c1')), 'P5: caminho da foto do chofer');
SELECT is(interno.apartado_para_chofer(pg_temp.ap(1)) ->> 'foto',
  (SELECT foto_perfil FROM public.usuarios WHERE id = pg_temp.u('a1')), 'CH3: caminho da foto dela');
SELECT is(interno.apartado_para_passageiro(pg_temp.ap(2)) -> 'foto_chofer', 'null'::jsonb, 'chofer sem foto: null');
SELECT ok(pg_temp.pode_ler('a1', 'c1') AND pg_temp.pode_ler('c1', 'a1'), 'apartado ativo: os dois leem a foto do outro');
SELECT is(pg_temp.pode_ler('a2', 'c1'), false, 'quem não está no apartado não lê');
SELECT is(interno.apartado_para_passageiro(pg_temp.ap(1)) -> 'carro' -> 'viagens', '0'::jsonb, 'P5: carro com viagens');

-- ── fechar: a foto some e o contador sobe ──────────────────────────────────────
SELECT pg_temp.ch('c1', format('SELECT public.acao_apartado(%L, ''subiu'')', (pg_temp.ap(1)).id));
SELECT pg_temp.ch('a2', format('SELECT public.acao_apartado(%L, ''ja_subi'')', (pg_temp.ap(2)).id));
SELECT pg_temp.ch('a3', format('SELECT public.acao_apartado(%L, ''cancelar'', ''nao_preciso'')', (pg_temp.ap(3)).id));
SELECT is(interno.apartado_para_passageiro(pg_temp.ap(1)) -> 'foto_chofer', 'null'::jsonb, 'fechou: sem foto no apartado');
SELECT ok(NOT pg_temp.pode_ler('a1', 'c1') AND NOT pg_temp.pode_ler('c1', 'a1'), 'fechou: ninguém lê a foto do outro');
SELECT is(ARRAY[pg_temp.viagens('c1'), pg_temp.viagens('a1'), pg_temp.viagens('c2'), pg_temp.viagens('a2'),
                pg_temp.viagens('c3'), pg_temp.viagens('a3')],
  ARRAY[1, 1, 1, 1, 0, 0], 'subiu (pelos dois lados) conta para os dois; cancelado não');
SELECT is(pg_temp.ch('a1', format('SELECT public.reportar(%L, ''marcou_que_subi'')', (pg_temp.ap(1)).id)) ? 'report_id',
  true, '"No me he subido"');
SELECT is(ARRAY[pg_temp.viagens('c1'), pg_temp.viagens('a1')], ARRAY[0, 0], '"No me he subido" desconta a viagem');

-- ── estrelas ───────────────────────────────────────────────────────────────────
SELECT is(pg_temp.avaliar(1, 5) ->> 'erro', 'estado_mudou', 'subida contestada: sem estrelas');
SELECT is(pg_temp.avaliar(3, 5) ->> 'erro', 'estado_mudou', 'cancelado: sem estrelas');
SELECT is(pg_temp.avaliar(2, 6) #>> '{erro}', 'invalido', 'nota fora de 1–5');
SELECT throws_ok(format($$ SELECT pg_temp.ch('c2', 'SELECT public.avaliar(''%s'', 5)') $$, (pg_temp.ap(2)).id),
  'PY002', 'papel_errado', 'o chofer não avalia');
SELECT is(pg_temp.ch('a2', 'SELECT public.estado_atual()') -> 'estrelas_pendente', 'null'::jsonb,
  'E1 não aparece antes de 10 min');
SELECT testes.avancar(11 * 60);
SELECT is(pg_temp.ch('a2', 'SELECT public.estado_atual()') -> 'estrelas_pendente' ->> 'apartado_id',
  (pg_temp.ap(2)).id::text, 'E1 entre 10 min e 24 h');
UPDATE public.apartados SET fechado_em = fechado_em - interval '25 hours' WHERE id = (pg_temp.ap(2)).id;
SELECT is(pg_temp.avaliar(2, 4) ->> 'erro', 'estado_mudou', 'depois de 24 h não avalia');
UPDATE public.apartados SET fechado_em = fechado_em + interval '25 hours' WHERE id = (pg_temp.ap(2)).id;

-- 4 notas antigas do chofer 2 (apartados de outros pares só como chave)
INSERT INTO public.avaliacoes (apartado_id, chofer_id, passageiro_id, nota, criado_em)
SELECT id, pg_temp.u('c2'), NULL, 5, interno.agora() - interval '1 day' FROM aps WHERE n IN (1, 3, 4, 7);
SELECT is(interno.calificacao_publica(pg_temp.u('c2')), NULL, '4 notas: sem "★"');
SELECT is(pg_temp.avaliar(2, 4) -> 'ja_avaliado', 'false'::jsonb, 'avaliou');
SELECT is(pg_temp.avaliar(2, 1) -> 'ja_avaliado', 'true'::jsonb, 'segunda vez não grava');
SELECT is((SELECT dados FROM public.eventos WHERE tipo = 'estrelas_dadas' AND usuario_id = pg_temp.u('a2')),
  jsonb_build_object('apartado_id', (pg_temp.ap(2)).id, 'nota', 4), 'evento estrelas_dadas');
SELECT is(interno.calificacao_publica(pg_temp.u('c2')), 4.8, '5 notas: "★ 4,8"');
SELECT is(pg_temp.ch('c2', 'SELECT public.estado_atual()') -> 'calificacao', '{"media": 4.8, "n": 5}'::jsonb,
  'C6: média e quantidade');
UPDATE public.avaliacoes SET criado_em = interno.agora() - interval '91 days'
 WHERE apartado_id = (SELECT id FROM aps WHERE n = 7);
SELECT is(pg_temp.ch('c2', 'SELECT public.estado_atual()') -> 'calificacao', '{"media": null, "n": 4}'::jsonb,
  'nota de 91 dias não conta; com 4 some a média');

-- ── reportar ───────────────────────────────────────────────────────────────────
SELECT ok(pg_temp.ch('a4', format('SELECT public.reportar(%L, ''manejo_mal'')', (pg_temp.ap(4)).id)) ? 'report_id',
  '"Manejó mal"');
SELECT is(pg_temp.ch('c7', format('SELECT public.reportar(%L, ''nao_era_a_pessoa'')', (pg_temp.ap(7)).id)) ->> 'erro',
  'invalido', 'chofer não tem "No era la persona de la foto"');

SELECT * FROM finish();
ROLLBACK;
