-- PY-221 · views do Studio (K-1, K-8, K-11, faltas_chofer de D-049) · PY-223 · saúde (arq §11.2, §11.3)
BEGIN;
DELETE FROM public.sessoes_rodar;
SELECT plan(14);

CREATE FUNCTION pg_temp.u(x text) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('00000000-0000-0000-0221-0000000000%s', x)::uuid $$;
SELECT testes.chofer_vindo(pg_temp.u('c' || n), 9.74 + n / 100.0, -63.18, 300) FROM generate_series(1, 5) n;
CREATE FUNCTION pg_temp.apartar(n int) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE b uuid := testes.busca(pg_temp.u('a' || n), 9.74 + n / 100.0, -63.18);
BEGIN
  PERFORM testes.chamar(pg_temp.u('c' || n), format('SELECT public.responder_pedido(%L, ''si'')',
    testes.chamar(pg_temp.u('a' || n), format('SELECT public.apartar(%L, %L, 1)', b, pg_temp.u('c' || n)))
      #>> '{pedido,id}'));
  RETURN (SELECT id FROM public.apartados WHERE passageiro_id = pg_temp.u('a' || n));
END $$;
CREATE TEMP TABLE ap AS SELECT n, pg_temp.apartar(n) AS id FROM generate_series(1, 5) n;
CREATE FUNCTION pg_temp.id(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM ap WHERE ap.n = $1 $$;

-- ── faltas_chofer (D-049): 4 "José no llegó" ───────────────────────────────
-- 1 se afastando (≥ menor + 100), 2 se aproximando, 3 trocou de sentido, 4 sem ping há 121 s
UPDATE public.apartados x SET estado = 'fechado', resultado = 'nao_chegou', fechado_em = interno.agora(),
       menor_distancia_m = v.menor, dist_no_toque_m = v.dist, trocou_sentido = v.trocou, ping_idade_no_toque_s = v.idade
  FROM (VALUES (1, 200, 300, false, 10), (2, 200, 250, false, 10), (3, 400, 400, true, 10), (4, 120, 150, false, 121))
       AS v(n, menor, dist, trocou, idade)
 WHERE x.id = pg_temp.id(v.n);
SELECT is((SELECT array_agg(conta_falta ORDER BY chofer_telefone IS NULL, apartado_id = pg_temp.id(1) DESC,
                            apartado_id = pg_temp.id(2) DESC, apartado_id = pg_temp.id(3) DESC)
             FROM painel.faltas_chofer WHERE apartado_id IN (pg_temp.id(1), pg_temp.id(2), pg_temp.id(3), pg_temp.id(4))),
  ARRAY[true, false, true, true], 'D-049: afastando, trocou de sentido ou sem ping > 2 min contam; se aproximando, não');
SELECT is((SELECT sinal_fraco FROM painel.faltas_chofer WHERE apartado_id = pg_temp.id(4)), true,
  'a ≤ 150 m da esquina: sinal fraco');
UPDATE public.usuarios SET teste = true WHERE id = pg_temp.u('c2');
SELECT is((SELECT count(*) FROM painel.faltas_chofer WHERE apartado_id = pg_temp.id(2)), 0::bigint, 'conta de teste fica fora');
UPDATE public.usuarios SET testador = true WHERE id = pg_temp.u('a3');
SELECT ok((SELECT testador FROM painel.faltas_chofer WHERE apartado_id = pg_temp.id(3)), 'coluna testador para filtrar');

-- ── K-1 ────────────────────────────────────────────────────────────────────
SELECT testes.chamar(pg_temp.u('c5'), format('SELECT public.acao_apartado(%L, ''subiu'')', pg_temp.id(5)));
SELECT testes.chamar(pg_temp.u('a5'), format('SELECT public.reportar(%L, ''marcou_que_subi'', ''No me monté'')', pg_temp.id(5)));
SELECT testes.chamar(pg_temp.u('c5'), format('SELECT public.reportar(%L, ''me_tratou_mal'')', pg_temp.id(5)));
SELECT is((SELECT ARRAY[motivo, texto, autor_nome, contra_nome, contra_placa] FROM painel.k1_reports_pendientes
            WHERE autor_nome = 'María' AND apartado_id = pg_temp.id(5)),
  ARRAY['marcou_que_subi', 'No me monté', 'María', 'José', 'AB123CD'], 'K-1: report com quem reportou e contra quem (placa)');
UPDATE public.reports SET revisado = true WHERE autor_id = pg_temp.u('c5');
SELECT is((SELECT count(*) FROM painel.k1_reports_pendientes WHERE apartado_id = pg_temp.id(5)), 1::bigint,
  'K-1: revisado sai da lista');

-- ── K-8 ────────────────────────────────────────────────────────────────────
SELECT interno.foto_liquidez();
SELECT is((SELECT ARRAY[buscas, pedidos, apartados, subidas]::int[] FROM painel.k8_liquidez
            WHERE celula = (SELECT extensions.st_geohash(esquina::extensions.geometry, 6) FROM public.buscas
                             WHERE passageiro_id = pg_temp.u('a5'))
              AND hora_caracas = date_trunc('hour', interno.agora() AT TIME ZONE 'America/Caracas')),
  ARRAY[1, 1, 1, 1], 'K-8: busca, pedido, apartado e subida na célula e na hora');
SELECT ok((SELECT sum(carros_rodando_max) FROM painel.k8_liquidez
            WHERE hora_caracas = date_trunc('hour', interno.agora() AT TIME ZONE 'America/Caracas')) >= 4,
  'K-8: carros rodando da foto de liquidez (sem a conta de teste)');

-- ── K-11 ───────────────────────────────────────────────────────────────────
SELECT is((SELECT sum(pedidos)::int FROM painel.k11_viajes
            WHERE semana = date_trunc('week', interno.agora() AT TIME ZONE 'America/Caracas')::date), 4,
  'K-11: 4 pedidos na semana (sem a conta de teste)');
SELECT is((SELECT ARRAY[pct_si, pct_subida]::int[] FROM painel.k11_viajes
            WHERE semana = date_trunc('week', interno.agora() AT TIME ZONE 'America/Caracas')::date AND NOT testador),
  ARRAY[100, 33], 'K-11, sem testadores: % de Sí e % de subida (1 subiu em 3 fechados)');

-- ── saúde ──────────────────────────────────────────────────────────────────
SELECT interno.cron_erro('teste', 'x', 'P0001', 'erro forçado');
SELECT is((SELECT cron_erro_1h FROM painel.saude), 1::bigint, 'saúde: o erro forçado do cron aparece');
SELECT testes.avancar(11);
SELECT ok((SELECT push_parados FROM painel.saude) > 0, 'saúde: push pendente há mais de 10 s aparece');
SELECT is((SELECT ARRAY[rodando_agora, sms_teto_hora] FROM painel.saude), ARRAY[4, 150]::bigint[],
  'saúde: choferes rodando (sem teste) e teto de SMS');

-- ── fechado para o app ─────────────────────────────────────────────────────
SELECT ok(NOT has_table_privilege('authenticated', 'painel.k1_reports_pendientes', 'SELECT')
          AND NOT has_table_privilege('authenticated', 'painel.saude', 'SELECT'),
  'views do painel fechadas para authenticated');

SELECT * FROM finish();
ROLLBACK;
