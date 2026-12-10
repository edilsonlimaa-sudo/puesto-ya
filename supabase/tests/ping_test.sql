-- PY-062 · ping sem apartados: o que alimenta D-036 e D-049 (arq §12.1)
-- ts_cliente velho, precisão > 50 m, ruído de 30 m com precisão 20, simulado,
-- proximo_intervalo; e mais: < 3 s, movimento real, velocidade calculada, sinal,
-- sem sessão e suspenso.
BEGIN;
SELECT plan(16);
-- A trava de D-080 tem teste próprio (identidade_verificacao); aqui ela fica desligada,
-- qualquer que seja o parâmetro no banco local.
UPDATE public.parametros SET valor = 0 WHERE chave = 'verificacao_obrigatoria';

INSERT INTO auth.users (id, phone, aud, role) VALUES
  ('00000000-0000-0000-0000-0000000062c1', '584149962001', 'authenticated', 'authenticated');
SELECT testes.chamar('00000000-0000-0000-0000-0000000062c1', $$ SELECT public.salvar_perfil('Juan', 'chofer', true) $$);
SELECT testes.chamar('00000000-0000-0000-0000-0000000062c1',
  $$ SELECT public.salvar_carro('Aveo', 'blanco', 'AB123CD', 4, true) $$);

-- Sem sessão: o app para o serviço
SELECT is(testes.chamar('00000000-0000-0000-0000-0000000062c1',
            $$ SELECT public.ping(9.75, -63.18, 0, 10, now(), false) $$) ->> 'sessao_estado', 'fora',
  'sem sessão rodando → sessao_estado fora');

SELECT testes.chamar('00000000-0000-0000-0000-0000000062c1',
  $$ SELECT public.sair_a_rodar('Centro', 'Tipuro', 'b', 2, 9.75, -63.18) $$);

-- Ajudante local: ping como o chofer, com o relógio do teste
CREATE FUNCTION pg_temp.ping(lat float8, lng float8, vel float8, prec float8, ts timestamptz,
                             sim boolean default false) RETURNS jsonb LANGUAGE sql AS $$
  SELECT testes.chamar('00000000-0000-0000-0000-0000000062c1',
    format('SELECT public.ping(%s, %s, %s, %s, %L, %s)', lat, lng, coalesce(vel::text, 'null'),
           coalesce(prec::text, 'null'), ts, sim::text)) $$;
CREATE TEMP VIEW pos AS SELECT * FROM public.posicoes_chofer
  WHERE chofer_id = '00000000-0000-0000-0000-0000000062c1';
CREATE TEMP VIEW ses AS SELECT * FROM public.sessoes_rodar
  WHERE chofer_id = '00000000-0000-0000-0000-0000000062c1' AND estado = 'rodando';

-- 1º ping: referência, sem contar movimento
SELECT is((pg_temp.ping(9.7500, -63.1800, 0, 10, interno.agora())) ->> 'proximo_intervalo', '20',
  'proximo_intervalo 20 s sem apartado nem busca');
SELECT ok((SELECT m1_geo IS NOT NULL AND ultimo_movimento_em IS NULL FROM pos),
  '1º ping vira a referência m1 sem contar como movimento');

-- < 3 s: ignorado
SELECT testes.avancar(2);
SELECT is((pg_temp.ping(9.7600, -63.1800, 30, 10, interno.agora())) ->> 'ignorado', 'true',
  'ping a < 3 s do anterior é ignorado');

-- ts_cliente velho: recusado sem efeito (07-revisao §1.4)
SELECT testes.avancar(10);
SELECT is((pg_temp.ping(9.7600, -63.1800, 30, 10, interno.agora() - interval '1 hour')) ->> 'ignorado', 'true',
  'leitura com ts_cliente mais velho que o último é recusada');
SELECT is((SELECT round(extensions.st_y(geo::extensions.geometry)::numeric, 4) FROM pos), 9.7500::numeric,
  'a leitura velha não mexeu na posição');

-- Precisão > 50 m: mantém vivo, não mexe na posição
CREATE TEMP TABLE antes AS SELECT ultimo_ping_em FROM ses;
SELECT pg_temp.ping(9.7600, -63.1800, 30, 80, interno.agora());
SELECT ok((SELECT round(extensions.st_y(geo::extensions.geometry)::numeric, 4) = 9.7500 FROM pos)
          AND (SELECT ultimo_ping_em FROM ses) > (SELECT ultimo_ping_em FROM antes),
  'precisão > 50 m: chofer vivo, posição parada');

-- Ruído: 30 m com precisão 20 (limiar max(15, 40) = 40 m) não é movimento (§1.5)
SELECT testes.avancar(10);
SELECT pg_temp.ping(9.75027, -63.1800, null, 20, interno.agora());
SELECT ok((SELECT ultimo_movimento_em IS NULL AND m2_geo IS NULL FROM pos),
  'ruído de 30 m com precisão 20 não desloca m1→m2');
SELECT ok((SELECT velocidade_kmh BETWEEN 4.5 AND 5.3 FROM pos),
  'velocidade nula do GPS é calculada pela distância/tempo (30 m em 22 s ≈ 4,9 km/h)');

-- Movimento real: 200 m
SELECT testes.avancar(20);
SELECT pg_temp.ping(9.7520, -63.1800, 36, 10, interno.agora());
SELECT ok((SELECT ultimo_movimento_em = interno.agora() AND m2_geo IS NOT NULL
                  AND round(extensions.st_y(m1_geo::extensions.geometry)::numeric, 4) = 9.7520 FROM pos),
  '200 m andados: m1→m2 e ultimo_movimento_em');
SELECT ok((SELECT parado_desde IS NULL FROM pos), 'em movimento: parado_desde nulo');

-- Parado
SELECT testes.avancar(20);
SELECT pg_temp.ping(9.7520, -63.1800, 0, 10, interno.agora());
SELECT ok((SELECT parado_desde = interno.agora() FROM pos), 'velocidade < 5 km/h marca parado_desde');

-- Simulado (07-revisao): só registro
SELECT testes.avancar(10);
SELECT pg_temp.ping(9.7520, -63.1800, 0, 10, interno.agora(), true);
SELECT ok((SELECT gps_simulado FROM ses), 'ping simulado marca gps_simulado na sessão');

-- Sinal perdido e recuperado (> ping_vivo_s)
SELECT testes.avancar(120);
SELECT pg_temp.ping(9.7520, -63.1800, 0, 10, interno.agora());
SELECT is((SELECT dados ->> 'duracao_s' FROM public.eventos WHERE ts >= now() AND tipo = 'sinal_recuperado'
             AND usuario_id = '00000000-0000-0000-0000-0000000062c1'), '120',
  'ping depois de 120 s grava sinal_recuperado com a duração');

-- Intervalo nunca maior que ping_vivo_s / 2
UPDATE public.parametros SET valor = 30 WHERE chave = 'ping_vivo_s';
SELECT testes.avancar(10);
SELECT is((pg_temp.ping(9.7520, -63.1800, 0, 10, interno.agora())) ->> 'proximo_intervalo', '15',
  'com ping_vivo_s = 30, o intervalo cai para 15 s');

-- Suspenso: encerra a sessão
UPDATE public.usuarios SET suspenso = true WHERE id = '00000000-0000-0000-0000-0000000062c1';
SELECT testes.avancar(10);
SELECT is((pg_temp.ping(9.7520, -63.1800, 0, 10, interno.agora())) ->> 'erro', 'suspenso',
  'suspenso → erro suspenso e a sessão é encerrada');

SELECT * FROM finish();
ROLLBACK;
