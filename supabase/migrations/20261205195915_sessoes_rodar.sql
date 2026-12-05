-- PY-060 · Chofer rodando e posição (arq §2.4; D-019: sem trajeto)
-- + recusa com `rodando` em salvar_carro (ficou do PY-044).

create table public.sessoes_rodar (
  id                  uuid primary key default gen_random_uuid(),
  chofer_id           uuid references public.usuarios(id) on delete set null,
  ponta_a             text not null check (char_length(ponta_a) between 1 and 30),
  ponta_b             text not null check (char_length(ponta_b) between 1 and 30),
  ponta_a_norm        text not null,
  ponta_b_norm        text not null,
  sentido             char(1) not null check (sentido in ('a', 'b')),  -- vai para ponta_a ou ponta_b
  puestos_total       smallint not null check (puestos_total between 1 and 6),
  livres              smallint not null,
  ocupados            smallint not null,
  apartados_n         smallint not null default 0,
  -- invariante de assentos: nenhuma operação pode quebrar
  constraint sessoes_assentos check (
    livres >= 0 and ocupados >= 0 and apartados_n >= 0
    and livres + ocupados + apartados_n = puestos_total),
  estado              text not null default 'rodando' check (estado in ('rodando', 'fora')),
  inicio_aprox        extensions.geography(Point,4326),  -- ~1 km; só para autocompletar (14 dias, 20 km)
  celula_inicio       text,                              -- geohash 6
  iniciou_em          timestamptz not null default now(),
  terminou_em         timestamptz,
  motivo_fim          text check (motivo_fim in ('dejar_de_rodar', 'com_apartados', 'suspenso', 'sem_ping')),
  check ((estado = 'rodando') = (terminou_em is null)),
  ultimo_ping_em      timestamptz,
  aviso_sem_ping_em   timestamptz,            -- A11 já enviado nesta queda (D-058); limpa no próximo ping
  sem_sinal_forcado   boolean not null default false,  -- pedido sem recibo (spec §4.1); limpa no próximo ping
  gps_simulado        boolean not null default false,  -- algum ping com `mocked` (só registro)
  silencios_seguidos  smallint not null default 0,     -- "¿Sigues rodando?" (A9)
  pedidos_recebidos   int not null default 0,
  ultimo_pedido_em    timestamptz,
  sigues_parada_avisado boolean not null default false, -- A9 por parada: no máximo 1 vez
  seq                 bigint not null default 0
);
create unique index sessoes_uma_rodando on public.sessoes_rodar(chofer_id) where estado = 'rodando';
create index sessoes_inicio_geo on public.sessoes_rodar using gist(inicio_aprox);
create index sessoes_iniciou on public.sessoes_rodar(iniciou_em);
create index sessoes_ping on public.sessoes_rodar(ultimo_ping_em) where estado = 'rodando';
create index sessoes_chofer on public.sessoes_rodar(chofer_id, iniciou_em desc);

-- Só enquanto roda: a linha é apagada ao deixar de rodar.
create table public.posicoes_chofer (
  sessao_id           uuid primary key references public.sessoes_rodar(id) on delete cascade,
  chofer_id           uuid not null,
  geo                 extensions.geography(Point,4326) not null,  -- última posição boa
  velocidade_kmh      real,
  precisao_m          real,
  atualizado_em       timestamptz not null,
  ultimo_ts_cliente   timestamptz,                    -- recusa leitura mais antiga
  parado_desde        timestamptz,                    -- velocidade < velocidade_parado_kmh
  ultimo_movimento_em timestamptz,                    -- grade da P1: "se moveu nos últimos 10 min"
  -- os 3 últimos pings EM MOVIMENTO (m1 = mais recente). Nada além disso (D-019, R8).
  m1_geo extensions.geography(Point,4326), m1_em timestamptz,
  m2_geo extensions.geography(Point,4326), m2_em timestamptz,
  m3_geo extensions.geography(Point,4326), m3_em timestamptz
);
create index posicoes_geo on public.posicoes_chofer using gist(geo);

alter table public.sessoes_rodar   enable row level security;
alter table public.posicoes_chofer enable row level security;
revoke all on public.sessoes_rodar, public.posicoes_chofer from anon, authenticated;

-- ── salvar_carro: rodando não troca o carro (spec C4) ──────────────────────
create or replace function public.salvar_carro(p_modelo text, p_cor text, p_placa text,
                                               p_puestos int, p_declaracao boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_modelo text := btrim(coalesce(p_modelo, ''));
  v_cor    text := btrim(coalesce(p_cor, ''));
  v_placa  text := upper(regexp_replace(coalesce(p_placa, ''), '[\s-]', '', 'g'));
  v_novo   boolean;
begin
  if exists (select 1 from public.sessoes_rodar s
              where s.chofer_id = v_uid and s.estado = 'rodando') then
    return interno.erro('rodando');
  end if;
  if interno.texto_bloqueado(v_modelo) then return interno.erro('texto_bloqueado', '{"campo":"modelo"}'); end if;
  if interno.texto_bloqueado(v_cor)    then return interno.erro('texto_bloqueado', '{"campo":"cor"}');    end if;
  if interno.texto_bloqueado(v_placa)  then return interno.erro('texto_bloqueado', '{"campo":"placa"}');  end if;
  if char_length(v_modelo) not between 1 and 30 then return interno.erro('invalido', '{"campo":"modelo"}'); end if;
  if char_length(v_cor)    not between 1 and 20 then return interno.erro('invalido', '{"campo":"cor"}');    end if;
  if v_placa !~ '^[A-Z0-9]{6,7}$'                then return interno.erro('invalido', '{"campo":"placa"}');  end if;
  if p_puestos is null or p_puestos not between 1 and 6 then
    return interno.erro('invalido', '{"campo":"puestos"}');
  end if;
  if p_declaracao is not true then return interno.erro('invalido', '{"campo":"declaracao"}'); end if;

  v_novo := not exists (select 1 from public.carros c where c.chofer_id = v_uid);
  insert into public.carros (chofer_id, modelo, cor, placa, puestos_total, declaracao_em, atualizado_em)
  values (v_uid, v_modelo, v_cor, v_placa, p_puestos, interno.agora(), interno.agora())
  on conflict (chofer_id) do update
    set modelo = excluded.modelo, cor = excluded.cor, placa = excluded.placa,
        puestos_total = excluded.puestos_total, declaracao_em = excluded.declaracao_em,
        atualizado_em = excluded.atualizado_em;
  perform interno.registrar_evento('carro_editado', jsonb_build_object('primeiro', v_novo), v_uid);

  return interno.ok();
end $$;
