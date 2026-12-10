-- Seed do ambiente local/dev (arq §10). Em prod, estes dados entram por migração de dados (PY-133).
-- Contas de teste, carros e esquinas de Maturín entram com o PY-301.

-- ── Spec §5.1 (D-028, D-036, D-048) ─────────────────────────────────────────
-- llegue_max_m e saida_apos_llegue_m entram pela migração da D-089.
-- Sem os dois parâmetros [v1.1] da saída antecipada (D-060).
insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('pedido_resposta_s',           60, null, null, 'Prazo do chofer para responder (D-028; 60 s pela D-096). Aceita sobrescrita por trayecto'),
  ('pedido_folga_s',               5, null, null, 'Folga da resposta (D-028; 5 s pela D-096)'),
  ('recibo_pedido_s',              5, null, null, 'Sem recibo do celular do chofer nesse prazo, o pedido cai (D-028; 8–10 se o spike 3 medir p95 > 4 s)'),
  ('silencios_para_sigues',        3, null, null, 'Silêncios seguidos até o "¿Sigues rodando?" (D-028)'),
  ('velocidade_parado_kmh',        5, null, null, 'Abaixo disso o carro está parado; trava a troca de trayecto (D-028, D-090)'),
  ('lista_raio_min_m',           150, null, null, 'Não se pede a carro mais perto que isso (D-028, D-036). Aceita sobrescrita por trayecto'),
  ('ping_vivo_s',                 40, null, null, 'Sem ping há mais que isso, o carro sai da lista (D-036)'),
  ('lista_raio_max_m',          5000, null, null, 'Raio da lista "Vienen hacia ti" (D-036). Aceita sobrescrita por trayecto'),
  ('aproximacao_m',               50, null, null, 'Queda mínima de distância para "se aproximando" (D-036). Aceita sobrescrita por trayecto'),
  ('aproximacao_pings',            3, null, null, 'Janela de pings da aproximação (D-036)'),
  ('parado_na_lista_s',           60, null, null, 'Parado depois de se aproximar continua na lista (D-036). Aceita sobrescrita por trayecto'),
  ('lista_max_carros',             8, null, null, 'Cartões na lista (D-036)'),
  ('arredondar_m',                50, null, null, 'Arredondamento da distância na tela (D-036)'),
  ('apartado_max_min',            30,    5,   30, 'Teto do apartado até o Llegué (D-048, D-075, D-089)');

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

-- ── PY-301 · Contas de teste do modo local (supabase/LOCAL.md) ──────────────
-- Login pelo código fixo de auth.sms.test_otp (config.jsonc). O trigger cria a linha em usuarios.
-- As colunas de token vão como '' (não NULL): o GoTrue falha ao ler NULL nelas.
insert into auth.users (instance_id, id, aud, role, phone, phone_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change,
                        email_change_token_current, phone_change, phone_change_token, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', c.id::uuid, 'authenticated', 'authenticated', c.tel, now(),
       '{"provider":"phone","providers":["phone"]}', '{}', now(), now(),
       '', '', '', '', '', '', '', ''
from (values
  ('10000000-0000-0000-0000-000000000011', '584140000011'),
  ('10000000-0000-0000-0000-000000000012', '584140000012'),
  ('10000000-0000-0000-0000-000000000013', '584140000013'),
  ('20000000-0000-0000-0000-000000000021', '584140000021'),
  ('20000000-0000-0000-0000-000000000022', '584140000022'),
  ('20000000-0000-0000-0000-000000000023', '584140000023')
) as c(id, tel);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), u.id, u.id::text, 'phone',
       jsonb_build_object('sub', u.id::text, 'phone', u.phone, 'phone_verified', true), now(), now(), now()
from auth.users u where u.phone like '5841400000%';

update public.usuarios u
set primeiro_nome = d.nome, papel = d.papel, termos_aceitos_em = now(), teste = true
from (values
  ('10000000-0000-0000-0000-000000000011', 'José',   'chofer'),
  ('10000000-0000-0000-0000-000000000012', 'Luis',   'chofer'),
  ('10000000-0000-0000-0000-000000000013', 'Carlos', 'chofer'),
  ('20000000-0000-0000-0000-000000000021', 'María',  'passageiro'),
  ('20000000-0000-0000-0000-000000000022', 'Ana',    'passageiro'),
  ('20000000-0000-0000-0000-000000000023', 'Pedro',  'passageiro')
) as d(id, nome, papel)
where u.id = d.id::uuid;

insert into public.carros (chofer_id, modelo, cor, placa, puestos_total, declaracao_em) values
  ('10000000-0000-0000-0000-000000000011', 'Corsa', 'gris',   'AB123CD', 4, now()),
  ('10000000-0000-0000-0000-000000000012', 'Aveo',  'blanco', 'AC456DE', 4, now()),
  ('10000000-0000-0000-0000-000000000013', 'Fiesta','azul',   'AD789EF', 4, now());

-- ── PY-343 · Trayectos dos choferes de teste (D-090) ─────────────────────────
-- José tem dois (um com "Pasa por"), Luis um e Carlos nenhum (primeira vez da CH1).
-- Criados há 2 dias: hoje cada um ainda pode criar 1 (limite do D-094).
insert into public.trayectos (id, ponta_a, ponta_b, pasa_por, zona_aprox, criado_por, criado_em, ultimo_uso)
values
  ('30000000-0000-0000-0000-000000000001', 'Zona Industrial', 'Centro', 'Av. Bolívar',
   extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)::extensions.geography,
   '10000000-0000-0000-0000-000000000011', now() - interval '2 days', now() - interval '2 days'),
  ('30000000-0000-0000-0000-000000000002', 'Centro', 'Tipuro', null,
   extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)::extensions.geography,
   '10000000-0000-0000-0000-000000000012', now() - interval '2 days', now() - interval '2 days');
insert into public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez) values
  ('10000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000001', now() - interval '1 day'),
  ('10000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000002', now() - interval '2 days'),
  ('10000000-0000-0000-0000-000000000012', '30000000-0000-0000-0000-000000000002', now() - interval '2 days');

-- ── PY-313 · Verificação no modo local ──────────────────────────────────────
-- Contas de teste já aprovadas (o painel e as travas as tratam como verificadas).
update public.usuarios set verificacao = 'aprobada' where teste;
-- Chave pública de TESTE da cifra (a privada fica em supabase/.rastro-local-privada.asc,
-- fora do git). Nunca use esta chave na nuvem: lá o fundador grava a dele.
insert into interno.segredos (chave, valor) values ('chave_publica_rastro', $chave$-----BEGIN PGP PUBLIC KEY BLOCK-----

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
dtt8NHo=
=gH0s
-----END PGP PUBLIC KEY BLOCK-----$chave$)
on conflict (chave) do update set valor = excluded.valor;
