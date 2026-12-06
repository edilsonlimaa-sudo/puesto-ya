-- PY-138 · retenção diária: 31 dias arredonda, 91 dias apaga (arq §2.8; D-019; spec §7.2)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(14);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0138-0000000000%s', x)::uuid $$;

-- um apartado completo (busca, pedido, apartado, falta) que vai ficar com 91 dias
SELECT testes.chofer_vindo(pg_temp.u('c1'), 9.75, -63.18, 300);
CREATE TEMP TABLE b91 AS SELECT testes.busca(pg_temp.u('a1'), 9.75, -63.18) AS id;
SELECT testes.chamar(pg_temp.u('c1'), format('SELECT public.responder_pedido(%L, ''si'')',
  testes.chamar(pg_temp.u('a1'), format('SELECT public.apartar(%L, %L, 1)', (SELECT id FROM b91), pg_temp.u('c1')))
    #>> '{pedido,id}'));
INSERT INTO public.faltas (usuario_id, apartado_id, tipo, quantidade)
SELECT passageiro_id, id, 'nao_estava', 1 FROM public.apartados WHERE busca_id = (SELECT id FROM b91);
UPDATE public.buscas SET criada_em = interno.agora() - interval '91 days' WHERE id = (SELECT id FROM b91);

-- um apartado de 31 dias (outra busca, outro chofer)
SELECT testes.chofer_vindo(pg_temp.u('c2'), 9.76, -63.18, 300);
CREATE TEMP TABLE b31 AS SELECT testes.busca(pg_temp.u('a2'), 9.761234, -63.181234) AS id;
SELECT testes.chamar(pg_temp.u('c2'), format('SELECT public.responder_pedido(%L, ''si'')',
  testes.chamar(pg_temp.u('a2'), format('SELECT public.apartar(%L, %L, 1)', (SELECT id FROM b31), pg_temp.u('c2')))
    #>> '{pedido,id}'));
UPDATE public.buscas SET criada_em = interno.agora() - interval '31 days' WHERE id = (SELECT id FROM b31);
UPDATE public.apartados SET aceito_em = interno.agora() - interval '31 days' WHERE busca_id = (SELECT id FROM b31);

-- uma busca de 29 dias
CREATE TEMP TABLE b29 AS SELECT testes.busca(pg_temp.u('a3'), 9.771234, -63.181234) AS id;
UPDATE public.buscas SET criada_em = interno.agora() - interval '29 days' WHERE id = (SELECT id FROM b29);

-- sessão fora há 91 dias (um terceiro chofer) e o chofer 2 que segue rodando
SELECT testes.chofer_vindo(pg_temp.u('c3'), 9.78, -63.18, 300);
SELECT testes.chamar(pg_temp.u('c3'), 'SELECT public.deixar_de_rodar(true)');
UPDATE public.sessoes_rodar SET terminou_em = interno.agora() - interval '91 days', iniciou_em = interno.agora() - interval '92 days'
 WHERE chofer_id = pg_temp.u('c3');

-- eventos (sem usuário: as consultas abaixo filtram por isso, porque o banco local tem eventos reais das trilhas)
INSERT INTO public.eventos (tipo, ts, dados) VALUES
  ('esquina_marcada', interno.agora() - interval '31 days', '{"lat": 9.761234, "lng": -63.181234, "nome": "Av. Orinoco con Av. Juncal", "origem": "gps"}'),
  ('esquina_marcada', interno.agora() - interval '29 days', '{"lat": 9.771234, "lng": -63.181234, "nome": "Calle 1"}'),
  ('reconexao', interno.agora() - interval '91 days', '{"segundos_offline": 5}');

-- filas
SELECT interno.avisar(pg_temp.u('a2'), 'B9', gen_random_uuid(), 1, interno.agora() + interval '10 minutes', '{}') FROM generate_series(1, 2);
UPDATE public.fila_push SET criado_em = interno.agora() - interval '3 days'
 WHERE id = (SELECT min(id) FROM public.fila_push WHERE usuario_id = pg_temp.u('a2') AND tipo = 'B9');
INSERT INTO public.otp_envios (telefone, instalacao_id, canal, estado, criado_em) VALUES
  ('+584160000138', 'inst-138', 'sms', 'enviado', interno.agora() - interval '3 days'),
  ('+584160000138', 'inst-138', 'sms', 'enviado', interno.agora() - interval '1 day');

SELECT interno.reter_dados();
SELECT lives_ok($$ SELECT interno.reter_dados() $$, 'rodar duas vezes no mesmo dia não quebra');

-- 91 dias: apagado, em cascata
SELECT is((SELECT count(*) FROM public.buscas WHERE id = (SELECT id FROM b91)), 0::bigint, 'busca de 91 dias apagada');
SELECT is((SELECT count(*) FROM public.pedidos WHERE passageiro_id = pg_temp.u('a1'))
        + (SELECT count(*) FROM public.apartados WHERE passageiro_id = pg_temp.u('a1'))
        + (SELECT count(*) FROM public.faltas WHERE usuario_id = pg_temp.u('a1')), 0::bigint,
  'pedido, apartado e falta dela vão junto');
SELECT is((SELECT array_agg(estado ORDER BY estado) FROM public.sessoes_rodar
            WHERE chofer_id IN (pg_temp.u('c1'), pg_temp.u('c2'), pg_temp.u('c3'))),
  ARRAY['rodando', 'rodando'], 'sessão fora há 91 dias apagada; as que rodam ficam');
SELECT is((SELECT count(*) FROM public.eventos WHERE usuario_id IS NULL AND tipo = 'reconexao' AND ts < interno.agora() - interval '90 days'), 0::bigint,
  'evento de 91 dias apagado');

-- 31 dias: arredondado
SELECT is((SELECT ARRAY[esquina_nome, referencia, arredondada::text] FROM public.buscas WHERE id = (SELECT id FROM b31)),
  ARRAY[NULL, NULL, 'true'], 'busca de 31 dias: sem nome nem referência, arredondada');
SELECT ok((SELECT abs(extensions.st_y(g) / 0.002 - round(extensions.st_y(g) / 0.002)) < 1e-6
               AND abs(extensions.st_x(g) / 0.002 - round(extensions.st_x(g) / 0.002)) < 1e-6
             FROM (SELECT esquina::extensions.geometry AS g FROM public.buscas WHERE id = (SELECT id FROM b31)) x),
  'esquina de 31 dias na grade de 0,002° (~220 m)');
SELECT is((SELECT ARRAY[esquina_nome, referencia] FROM public.apartados WHERE busca_id = (SELECT id FROM b31)),
  ARRAY[NULL, NULL]::text[], 'apartado de 31 dias: sem nome nem referência');
SELECT ok((SELECT extensions.st_equals(a.esquina::extensions.geometry, b.esquina::extensions.geometry)
             FROM public.apartados a JOIN public.buscas b ON b.id = a.busca_id WHERE b.id = (SELECT id FROM b31)),
  'a esquina do apartado também vai para a grade');
SELECT is((SELECT dados FROM public.eventos WHERE usuario_id IS NULL AND tipo = 'esquina_marcada' AND ts < interno.agora() - interval '30 days'),
  '{"lat": 9.761, "lng": -63.181, "origem": "gps", "arredondado": true}'::jsonb, 'esquina_marcada de 31 dias: 3 casas, sem nome');

-- 29 dias: intacto
SELECT is((SELECT ARRAY[esquina_nome, referencia, arredondada::text] FROM public.buscas WHERE id = (SELECT id FROM b29)),
  ARRAY['Av. Orinoco con Av. Juncal', 'frente a la panadería', 'false'], 'busca de 29 dias intacta');
SELECT ok((SELECT dados ? 'nome' FROM public.eventos WHERE usuario_id IS NULL AND tipo = 'esquina_marcada' AND ts > interno.agora() - interval '30 days'),
  'esquina_marcada de 29 dias intacta');

-- 2 dias: filas
SELECT is(ARRAY[(SELECT count(*) FROM public.fila_push WHERE usuario_id = pg_temp.u('a2') AND tipo = 'B9'),
                (SELECT count(*) FROM public.otp_envios WHERE instalacao_id = 'inst-138')],
  ARRAY[1, 1]::bigint[], 'fila_push e otp_envios: só o de 3 dias sai');
SELECT ok(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'retencao' AND schedule = '0 7 * * *'),
  'cron retencao às 07:00 UTC (03:00 em Caracas)');

SELECT * FROM finish();
ROLLBACK;
