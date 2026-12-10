-- PY-063 · atualizar_rodar e deixar_de_rodar: invariante de assentos depois de
-- cada operação; em_movimento ao trocar de trayecto andando (arq §12.1, PY-339)
BEGIN;
SELECT plan(29);
-- A trava de D-080 tem teste próprio (identidade_verificacao); aqui ela fica desligada,
-- qualquer que seja o parâmetro no banco local.
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000063c1', '584149963001', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000063c1', $$ SELECT public.salvar_perfil('Juan', 'chofer', true) $$);
SELECT testes.chamar('00000000-0000-0000-0000-0000000063c1',
  $$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $$);

CREATE FUNCTION pg_temp.op(op text, dados jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000063c1',
    format('SELECT public.atualizar_rodar(%L, %L::jsonb)', op, dados)) $$;
CREATE FUNCTION pg_temp.ping(lat float8, vel float8) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000063c1',
    format('SELECT public.ping(%s, -63.18, %s, 10, %L, false)', lat, vel, interno.agora())) $$;
CREATE FUNCTION pg_temp.deixar(confirmado boolean, motivo text default null) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000063c1',
    format('SELECT public.deixar_de_rodar(%s, %L)', confirmado::text, motivo)) $$;
CREATE TEMP VIEW ses AS SELECT * FROM public.sessoes_rodar
  WHERE chofer_id = '00000000-0000-0000-0000-0000000063c1' ORDER BY iniciou_em DESC LIMIT 1;
-- invariante de assentos (arq §2.4)
CREATE FUNCTION pg_temp.inv() RETURNS boolean LANGUAGE sql AS $$
  SELECT livres >= 0 AND ocupados >= 0 AND apartados_n >= 0
         AND livres + ocupados + apartados_n = puestos_total FROM ses $$;

SELECT is(pg_temp.op('sigues', '{}') ->> 'erro', 'estado_mudou', 'sem sessão rodando → estado_mudou');

SELECT testes.rodar('00000000-0000-0000-0000-0000000063c1');

-- ── assentos ──────────────────────────────────────────────────────────────
SELECT is((pg_temp.op('assentos', '{"mov":"montou","origem":"tela"}') #>> '{sessao,livres}')::int, 1,
  'montou: 2 → 1 libre');
SELECT ok(pg_temp.inv(), 'invariante depois de montou');
SELECT is((pg_temp.op('assentos', '{"mov":"baixou","origem":"notificacao"}') #>> '{sessao,ocupados}')::int, 2,
  'baixou: 3 → 2 ocupados');
SELECT ok(pg_temp.inv(), 'invariante depois de baixou');
SELECT row_eq($$ SELECT (r #>> '{sessao,livres}')::int, (r #>> '{sessao,ocupados}')::int
                   FROM (SELECT pg_temp.op('assentos', '{"mov":"lleno","origem":"lleno"}') r) x $$,
  ROW(0, 4), 'lleno: todos os libres viram ocupados');
SELECT ok(pg_temp.inv(), 'invariante depois de lleno');
SELECT is(pg_temp.op('assentos', '{"mov":"montou","origem":"tela"}') ->> 'erro', 'estado_mudou',
  'montou sem libre → estado_mudou');
SELECT ok(pg_temp.inv() AND (SELECT livres = 0 FROM ses), 'a recusa não mexeu nos assentos');
SELECT is(pg_temp.op('assentos', '{"mov":"subiu","origem":"tela"}') ->> 'campo', 'mov',
  'mov desconhecido → invalido/mov');
SELECT row_eq($$ SELECT (dados ->> 'de')::int, (dados ->> 'para')::int, dados ->> 'origem'
                   FROM public.eventos WHERE ts >= now() AND tipo = 'assentos_alterados'
                    AND usuario_id = '00000000-0000-0000-0000-0000000063c1' AND dados ->> 'origem' = 'lleno' $$,
  ROW(2, 0, 'lleno'::text), 'evento assentos_alterados com de, para e origem');

-- ── trayecto: só parado, da lista dele, sem apartado (D-090) ──────────────
CREATE TEMP TABLE tr AS SELECT 'gua'::text AS nome, testes.trayecto('Centro', 'Los Guaritos') AS id;
INSERT INTO tr VALUES ('oc', testes.trayecto('Juanico', 'Centro')), ('fora', testes.trayecto('La Pica', 'Centro'));
INSERT INTO public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
SELECT '00000000-0000-0000-0000-0000000063c1', id, interno.agora() FROM tr WHERE nome IN ('gua', 'oc');
UPDATE public.trayectos SET oculto = true WHERE id = (SELECT id FROM tr WHERE nome = 'oc');
CREATE FUNCTION pg_temp.trocar(n text, sentido text default 'b') RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.op('trayecto', jsonb_build_object('trayecto_id', (SELECT id FROM tr WHERE nome = n), 'sentido', sentido)) $$;
SELECT pg_temp.ping(9.7500, 0);
SELECT testes.avancar(20);
SELECT pg_temp.ping(9.7520, 36);   -- andou 200 m
SELECT is(pg_temp.trocar('gua') ->> 'erro', 'em_movimento', 'andando → em_movimento');
SELECT testes.avancar(20);
SELECT pg_temp.ping(9.7520, 0);    -- parou, mas o ping anterior andou
SELECT is(pg_temp.trocar('gua') ->> 'erro', 'em_movimento', 'parado há 1 ping só: ainda em_movimento');
SELECT testes.avancar(20);
SELECT pg_temp.ping(9.7520, 0);
SELECT is(pg_temp.trocar('fora') ->> 'campo', 'trayecto', 'trayecto que não é dele → invalido/trayecto');
SELECT is(pg_temp.trocar('oc') ->> 'erro', 'indisponivel', 'trayecto oculto → indisponivel');
SELECT is(pg_temp.op('letreiro', '{"ponta_a":"Centro","ponta_b":"Los Guaritos"}') ->> 'campo', 'op',
  'o op letreiro saiu → invalido/op');
SELECT row_eq($$ SELECT r #>> '{sessao,ponta_b}', r #>> '{sessao,trayecto_id}', r #>> '{sessao,sentido}'
                   FROM (SELECT pg_temp.trocar('gua') r) x $$,
  ROW('Los Guaritos'::text, (SELECT id FROM tr WHERE nome = 'gua')::text, 'b'::text),
  '2 pings parado: trayecto trocado, com a cópia das pontas do novo');
SELECT row_eq($$ SELECT dados #>> '{antes,trayecto_id}', dados #>> '{depois,trayecto_id}'
                   FROM public.eventos WHERE ts >= now() AND tipo = 'trayecto_trocado'
                    AND usuario_id = '00000000-0000-0000-0000-0000000063c1' $$,
  ROW(testes.trayecto()::text, (SELECT id FROM tr WHERE nome = 'gua')::text),
  'evento trayecto_trocado com o antes e o depois');

-- ── sentido ───────────────────────────────────────────────────────────────
SELECT is(pg_temp.op('sentido', '{"confirmado":false}') #>> '{sessao,sentido}', 'a',
  'sem apartados troca sem confirmar');
UPDATE public.sessoes_rodar SET ocupados = ocupados - 1, apartados_n = 1
 WHERE chofer_id = '00000000-0000-0000-0000-0000000063c1' AND estado = 'rodando';
SELECT is(pg_temp.op('sentido', '{"confirmado":false}') ->> 'erro', 'tem_apartados',
  'com apartado e sem confirmação → tem_apartados');
SELECT is(pg_temp.trocar('gua', 'a') ->> 'erro', 'tem_apartados',
  'trocar de trayecto com apartado → tem_apartados (o carro prometido fica com o letreiro do Sí)');
SELECT pg_temp.op('sentido', '{"confirmado":true}');
SELECT ok((SELECT sentido = 'b' FROM ses)
          AND EXISTS (SELECT 1 FROM public.eventos WHERE ts >= now() AND tipo = 'sentido_trocado'
                       AND usuario_id = '00000000-0000-0000-0000-0000000063c1'
                       AND dados ->> 'com_apartados' = 'true'),
  'confirmado: troca e o evento diz com_apartados');

-- ── sigues ────────────────────────────────────────────────────────────────
UPDATE public.sessoes_rodar SET silencios_seguidos = 2
 WHERE chofer_id = '00000000-0000-0000-0000-0000000063c1' AND estado = 'rodando';
SELECT pg_temp.op('sigues', '{"motivo":"silencios"}');
SELECT is((SELECT silencios_seguidos::int FROM ses), 0, 'sigues zera silencios_seguidos');

-- ── deixar_de_rodar ───────────────────────────────────────────────────────
SELECT is(pg_temp.deixar(false) ->> 'erro', 'tem_apartados', 'com apartado e sem confirmação → tem_apartados');
SELECT is(pg_temp.deixar(true, 'silencios') #>> '{sessao,motivo_fim}', 'com_apartados',
  'confirmado com apartado: fecha como com_apartados');
SELECT ok((SELECT count(*) = 0 FROM public.posicoes_chofer
            WHERE chofer_id = '00000000-0000-0000-0000-0000000063c1')
          AND EXISTS (SELECT 1 FROM public.eventos WHERE ts >= now() AND tipo = 'sigues_rodando'
                       AND usuario_id = '00000000-0000-0000-0000-0000000063c1' AND dados ->> 'resposta' = 'dejar'),
  'posição apagada e sigues_rodando(dejar) gravado');
SELECT is(pg_temp.deixar(false) #>> '{sessao,estado}', 'fora', 'já fora: ok de novo (toque duplo)');

-- ── trocar de trayecto com pedido aberto → chofer_saiu + B3a ───────────────
SELECT testes.chofer_vindo('00000000-0000-0000-0000-0000000063c2', 9.75, -63.18, 600);
SELECT testes.busca('00000000-0000-0000-0000-0000000063a1', 9.75, -63.18);
SELECT testes.chamar('00000000-0000-0000-0000-0000000063a1', format('SELECT public.apartar(%L, %L, 1)',
  (SELECT id FROM public.buscas WHERE passageiro_id = '00000000-0000-0000-0000-0000000063a1' AND encerrada_em IS NULL),
  '00000000-0000-0000-0000-0000000063c2'));
INSERT INTO public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
SELECT '00000000-0000-0000-0000-0000000063c2', id, interno.agora() FROM tr WHERE nome = 'gua';
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000063c2', format('SELECT public.atualizar_rodar(''trayecto'', %L)',
            jsonb_build_object('trayecto_id', (SELECT id FROM tr WHERE nome = 'gua'), 'sentido', 'a'))) #>> '{sessao,ponta_a}',
  'Centro', 'parado, com pedido aberto: troca');
SELECT row_eq($$ SELECT p.estado, (SELECT count(*)::int FROM public.fila_push f
                                    WHERE f.usuario_id = p.passageiro_id AND f.tipo = 'B3a')
                   FROM public.pedidos p WHERE p.chofer_id = '00000000-0000-0000-0000-0000000063c2' $$,
  ROW('chofer_saiu'::text, 1), 'o pedido aberto vira chofer_saiu, com B3a à passageira');

SELECT * FROM finish();
ROLLBACK;
