-- PY-100 · pedidos e apartados, completos (arq §2.5; D-022, D-023, D-055, D-056)
-- `avisar` e `fila_push` vieram do PY-024. Faltas entram no PY-170.

create table public.pedidos (
  id                 uuid primary key default gen_random_uuid(),
  busca_id           uuid not null references public.buscas(id) on delete cascade,
  passageiro_id      uuid references public.usuarios(id) on delete set null,
  chofer_id          uuid references public.usuarios(id) on delete set null,
  sessao_id          uuid not null references public.sessoes_rodar(id) on delete cascade,
  cuantos            smallint not null check (cuantos between 1 and 3),
  distancia_m        int not null,
  origem             text not null check (origem in ('lista', 'proximo')),
  pedido_anterior_id uuid references public.pedidos(id) on delete set null,
  estado             text not null default 'criado' check (estado in
                     ('criado','entregue','aceito','recusado','sem_resposta','sem_recibo',
                      'sem_puestos','chofer_saiu','cancelado')),
  criado_em          timestamptz not null default now(),
  recibo_em          timestamptz,
  recibo_canal       text check (recibo_canal in ('realtime', 'push', 'resposta')),
  expira_em          timestamptz not null,   -- criado + recibo_pedido_s; depois recibo + 20 + 3 s
  repostado_em       timestamptz,            -- A2 reapresentado pelo cron aos 10 s (P-56)
  respondido_em      timestamptz,
  apartado_id        uuid,
  seq                int not null default 0,
  check ((estado = 'entregue') <= (recibo_em is not null)),
  check (apartado_id is null or estado = 'aceito')
);
create unique index pedidos_aberto_passageiro on public.pedidos(passageiro_id) where estado in ('criado','entregue');
create unique index pedidos_aberto_chofer     on public.pedidos(chofer_id)     where estado in ('criado','entregue');  -- D-023
create index pedidos_prazo  on public.pedidos(expira_em) where estado in ('criado','entregue');
create index pedidos_repor  on public.pedidos(recibo_em) where estado = 'entregue' and repostado_em is null;
create index pedidos_busca_chofer on public.pedidos(busca_id, chofer_id) where estado in ('recusado','sem_resposta');  -- D-055
create index pedidos_passageiro_criado on public.pedidos(passageiro_id, criado_em);   -- limite 5/10 min
create index pedidos_sessao on public.pedidos(sessao_id);

create table public.apartados (
  id                uuid primary key default gen_random_uuid(),
  pedido_id         uuid not null unique references public.pedidos(id) on delete cascade,
  busca_id          uuid not null references public.buscas(id) on delete cascade,
  passageiro_id     uuid references public.usuarios(id) on delete set null,
  chofer_id         uuid references public.usuarios(id) on delete set null,
  sessao_id         uuid not null references public.sessoes_rodar(id) on delete cascade,
  puestos           smallint not null check (puestos between 1 and 3),
  esquina           extensions.geography(Point,4326) not null,
  esquina_nome      text,
  referencia        text,
  estado            text not null default 'ativo' check (estado in
                    ('ativo','perto','chegando','tolerancia','tolerancia_vencida','fechado')),
  resultado         text check (resultado in
                    ('subiu_chofer','subiu_passageiro','nao_estava','cancelado','nao_chegou_valido',
                     'nao_chegou_invalido','sem_aproximacao','chofer_nao_pode','chofer_parou','vencido')),
  aceito_em         timestamptz not null,
  teto_em           timestamptz not null,       -- aceito + apartado_max_min: vale só ATÉ a tolerância começar (D-056)
  nasceu_perto      boolean not null default false,  -- nasceu a ≤ 400 m: sem B4
  perto_em          timestamptz,
  chegou_em         timestamptz,                -- primeira vez a ≤ chegada_m
  recibo_150_em     timestamptz,
  sem_recibo        boolean not null default false,
  tolerancia_fim    timestamptz,                -- depois dele: A7 e vencimento +2 min (D-056)
  distancia_atual_m int,
  menor_distancia_m int,                        -- D-049
  marco_queda_m     int,                        -- distância da última queda ≥ 50 m
  ultima_queda_em   timestamptz,                -- D-048 "no se ha acercado"
  trocou_sentido    boolean not null default false,  -- D-049
  dist_no_toque_m   int,
  fechado_em        timestamptz,
  resposta_vencido  text check (resposta_vencido in ('si', 'no')),  -- A10
  subida_contestada boolean not null default false, -- "No me he subido": sem estrelas
  seq               int not null default 0,
  check ((estado = 'fechado') = (resultado is not null)),
  check ((estado = 'fechado') = (fechado_em is not null)),
  check ((estado in ('tolerancia', 'tolerancia_vencida')) <= (tolerancia_fim is not null))
);
alter table public.pedidos add constraint pedidos_apartado_fk
  foreign key (apartado_id) references public.apartados(id) on delete set null deferrable initially deferred;
create unique index apartados_ativo_passageiro on public.apartados(passageiro_id) where estado <> 'fechado';  -- D-022
create index apartados_ativos_sessao on public.apartados(sessao_id) where estado <> 'fechado';
create index apartados_chegando on public.apartados(chegou_em)      where estado = 'chegando';
create index apartados_tol      on public.apartados(tolerancia_fim) where estado in ('tolerancia','tolerancia_vencida');
create index apartados_teto     on public.apartados(teto_em)        where estado in ('ativo','perto');
create index apartados_chofer_fechado on public.apartados(chofer_id, fechado_em);

alter table public.pedidos   enable row level security;
alter table public.apartados enable row level security;
revoke all on public.pedidos, public.apartados from anon, authenticated;

-- ── Ajudantes dos testes do pedido (PY-100 a PY-109; esquema testes, fechado) ──
-- Telefones 58416…: não colidem com o seed (58414…).
create function testes.usuario(p_uid uuid, p_papel text, p_nome text default null) returns uuid
language plpgsql set search_path = '' as $$
begin
  insert into auth.users (id, phone, aud, role)
  values (p_uid, '58416' || lpad((abs(hashtextextended(p_uid::text, 0)) % 10000000)::text, 7, '0'),
          'authenticated', 'authenticated');
  perform testes.chamar(p_uid, format('select public.salvar_perfil(%L, %L, true)',
                        coalesce(p_nome, case p_papel when 'chofer' then 'José' else 'María' end), p_papel));
  if p_papel = 'chofer' then
    perform testes.chamar(p_uid, $q$ select public.salvar_carro('Corsa', 'gris', 'AB123CD', 4, true) $q$);
  end if;
  return p_uid;
end $$;

-- Chofer rodando Centro ↔ Tipuro com `livres`, vindo do sul na direção da esquina
-- (lat, lng): está a `d0` m, e os 3 últimos pontos em movimento a d0, d0+100, d0+200
-- (entra em interno.candidatos). Devolve a sessão.
create function testes.chofer_vindo(p_uid uuid, p_lat float8, p_lng float8, p_d0 float8,
                                    p_destino text default 'Tipuro', p_livres int default 3)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_ses uuid;
  ag timestamptz := interno.agora();
  sul constant float8 := 110600.0;   -- m por grau de latitude, aqui
begin
  perform testes.usuario(p_uid, 'chofer');
  perform testes.chamar(p_uid, format('select public.sair_a_rodar(''Centro'', ''Tipuro'', %L, %s, %s, %s)',
                        case p_destino when 'Tipuro' then 'b' else 'a' end, p_livres, p_lat - 0.02, p_lng));
  select id into v_ses from public.sessoes_rodar where chofer_id = p_uid and estado = 'rodando';
  insert into public.posicoes_chofer (sessao_id, chofer_id, geo, precisao_m, atualizado_em,
                                      m1_geo, m1_em, m2_geo, m2_em, m3_geo, m3_em)
  values (v_ses, p_uid,
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - p_d0 / sul), 4326)::extensions.geography,
          10, ag - interval '5 seconds',
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - p_d0 / sul), 4326)::extensions.geography,
          ag - interval '5 seconds',
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - (p_d0 + 100) / sul), 4326)::extensions.geography,
          ag - interval '25 seconds',
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - (p_d0 + 200) / sul), 4326)::extensions.geography,
          ag - interval '45 seconds')
  on conflict (sessao_id) do update set geo = excluded.geo, atualizado_em = excluded.atualizado_em,
     m1_geo = excluded.m1_geo, m1_em = excluded.m1_em, m2_geo = excluded.m2_geo, m2_em = excluded.m2_em,
     m3_geo = excluded.m3_geo, m3_em = excluded.m3_em;
  update public.sessoes_rodar set ultimo_ping_em = ag - interval '5 seconds' where id = v_ses;
  return v_ses;
end $$;

-- Passageiro com uma busca aberta para `ponta` na esquina (lat, lng). Devolve a busca.
create function testes.busca(p_uid uuid, p_lat float8, p_lng float8, p_ponta text default 'Tipuro')
returns uuid language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.usuarios where id = p_uid) then
    perform testes.usuario(p_uid, 'passageiro');
  end if;
  return (testes.chamar(p_uid, format('select public.criar_busca(%L, %s, %s, ''Av. Orinoco con Av. Juncal'', ''frente a la panadería'')',
                                      p_ponta, p_lat, p_lng)) ->> 'busca_id')::uuid;
end $$;

revoke all on all functions in schema testes from public, anon, authenticated;
