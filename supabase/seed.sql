-- Seed do ambiente local/dev (arq §10). Em prod, estes dados entram por migração de dados (PY-133).
-- Contas de teste, carros e esquinas de Maturín entram com o PY-301.

-- ── Spec §5.1 (D-021, D-028, D-036, D-048, D-056) ───────────────────────────
-- Sem os dois parâmetros [v1.1] da saída antecipada (D-060).
insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('chegada_m',                  150, null, null, 'B5, A6 e início da tolerância (D-021). Aceita sobrescrita por ponta'),
  ('tolerancia_s',                60, null, null, 'Tolerância depois da chegada (D-021). Aceita sobrescrita por ponta'),
  ('pedido_resposta_s',           20, null, null, 'Prazo do chofer para responder (D-028). Aceita sobrescrita por ponta'),
  ('pedido_folga_s',               3, null, null, 'Folga da resposta (D-028)'),
  ('recibo_pedido_s',              5, null, null, 'Sem recibo do celular do chofer nesse prazo, o pedido cai (D-028; 8–10 se o spike 3 medir p95 > 4 s)'),
  ('silencios_para_sigues',        3, null, null, 'Silêncios seguidos até o "¿Sigues rodando?" (D-028)'),
  ('velocidade_parado_kmh',        5, null, null, 'Abaixo disso o carro está parado; trava a edição do letreiro (D-028)'),
  ('lista_raio_min_m',           150, null, null, 'Não se pede a carro mais perto que isso (D-028, D-036). Aceita sobrescrita por ponta'),
  ('ping_vivo_s',                 40, null, null, 'Sem ping há mais que isso, o carro sai da lista (D-036)'),
  ('lista_raio_max_m',          1000, null, null, 'Raio da lista "Vienen hacia ti" (D-036). Aceita sobrescrita por ponta'),
  ('aproximacao_m',               50, null, null, 'Queda mínima de distância para "se aproximando" (D-036). Aceita sobrescrita por ponta'),
  ('aproximacao_pings',            3, null, null, 'Janela de pings da aproximação (D-036)'),
  ('parado_na_lista_s',           60, null, null, 'Parado depois de se aproximar continua na lista (D-036). Aceita sobrescrita por ponta'),
  ('lista_max_carros',             5, null, null, 'Cartões na lista (D-036)'),
  ('arredondar_m',                50, null, null, 'Arredondamento da distância na tela (D-036)'),
  ('apartado_max_min',            10,    5,   10, 'Teto do apartado até a tolerância começar (D-048, D-056)'),
  ('vencer_apos_tolerancia_min',   2, null, null, 'Vencimento depois do fim da tolerância (D-056)');

-- ── Spec §5.3 (D-054, D-059) ─────────────────────────────────────────────────
-- contato_suporte e contato_alerta: valores de mentira no local; os reais entram em prod (PY-133).
insert into public.config (chave, valor, descricao) values
  ('versao_minima',   '1.0.0', 'Abaixo disso o app mostra a C8 "actualizar" (D-054)'),
  ('otp_canal',       'sms',   'sms | whatsapp — whatsapp quando a Meta aprovar (D-017, D-055)'),
  ('contato_suporte', '+580000000000', 'WhatsApp de suporte mostrado na C6, C8 e web (LOCAL: número de mentira)'),
  ('sms_teto_hora',   '150',   'Teto global de SMS por hora, com alerta a 80% (D-055)'),
  ('contato_alerta',  '+580000000001', 'Para onde vão os alertas ao fundador; não sai no config_app (LOCAL: número de mentira)'),
  ('esquina_raio_m',  '60',    'Raio do nome da esquina na P2 (spec P2, §5.3)');

-- ── Lista inicial de bloqueados (a completa é o PY-225) ─────────────────────
insert into public.textos_bloqueados (texto) values
  ('mamaguevo'), ('mamahuevo'), ('marico'), ('maricon'), ('coño de tu madre'),
  ('hijo de puta'), ('puta'), ('verga'), ('guevon'), ('huevon'), ('pendejo');
