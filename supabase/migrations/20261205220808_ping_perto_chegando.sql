-- PY-170 · faltas + ping passo 7 completo (arq §2.6, §4.4; D-037, D-048, D-049)
-- ativo → perto a ≤ 400 m (B4, menos se nasceu perto); ativo/perto → chegando a ≤ chegada_m
-- (B5 à passageira, A6 ao chofer); marco de queda de 50 m (D-048). A tolerância começa
-- pelo recibo('chegada') ou, sem recibo, pelo cron em 30 s (PY-171).

-- ── Faltas: só registro; quem decide é o fundador (D-022). Preenchida no PY-172. ──
create table public.faltas (
  id             bigint generated always as identity primary key,
  usuario_id     uuid references public.usuarios(id) on delete cascade,
  apartado_id    uuid references public.apartados(id) on delete cascade,
  tipo           text not null check (tipo in ('nao_estava', 'nao_chegou')),
  quantidade     smallint not null check (quantidade between 1 and 3),   -- N puestos = N faltas (D-016)
  desconsiderada boolean not null default false,                          -- sem_recibo (D-044)
  criado_em      timestamptz not null default now()
);
create index faltas_usuario on public.faltas(usuario_id, criado_em);
alter table public.faltas enable row level security;   -- sem policy: só via RPC

-- ── Passo 7 do ping para um apartado. Chamar com a sessão travada. ─────────
create function interno.ping_apartado(p_ap uuid, p_geo extensions.geography, p_lat double precision,
                                      p_lng double precision, p_agora timestamptz, p_ponta text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.apartados;
  v_d int;
  v_queda boolean;
  v_chegada numeric := interno.param('chegada_m', p_ponta);
  v_vale_chegada timestamptz;
  v_nome_chofer text;
  v_nome_pass text;
begin
  select * into a from public.apartados where id = p_ap for update;
  if a.estado = 'fechado' then return; end if;

  v_d := round(extensions.st_distance(p_geo, a.esquina))::int;
  -- D-048: nova queda quando chega 50 m mais perto que o último marco
  v_queda := a.marco_queda_m is null or v_d <= a.marco_queda_m - 50;
  update public.apartados
     set distancia_atual_m = v_d,
         menor_distancia_m = least(coalesce(menor_distancia_m, v_d), v_d),
         marco_queda_m   = case when v_queda then v_d else marco_queda_m end,
         ultima_queda_em = case when v_queda then p_agora else ultima_queda_em end
   where id = p_ap returning * into a;

  select primeiro_nome into v_nome_chofer from public.usuarios where id = a.chofer_id;
  select primeiro_nome into v_nome_pass from public.usuarios where id = a.passageiro_id;

  if a.estado in ('ativo', 'perto') and v_d <= v_chegada then
    -- chegou: o B5 é o aviso mais importante (canal llegando); a tolerância vem pelo recibo
    -- dele ou pelo cron em 30 s, então vale até o fim mais tardio possível dela
    if a.estado = 'ativo' then
      perform interno.registrar_evento('apartado_perto_400', jsonb_build_object('apartado_id', a.id), null);
    end if;
    update public.apartados
       set estado = 'chegando', chegou_em = p_agora, perto_em = coalesce(perto_em, p_agora), seq = seq + 1
     where id = p_ap returning * into a;
    v_vale_chegada := p_agora + interval '30 seconds'
                      + make_interval(secs => interno.param('tolerancia_s', p_ponta));
    perform interno.avisar(a.passageiro_id, 'B5', a.id, a.seq, v_vale_chegada,
                           jsonb_build_object('nome_chofer', v_nome_chofer, 'distancia_m', v_d));
    perform interno.avisar(a.chofer_id, 'A6', a.id, a.seq, v_vale_chegada,
                           jsonb_build_object('nome', v_nome_pass, 'puestos', a.puestos));
    perform interno.registrar_evento('apartado_chegou_150', jsonb_build_object('apartado_id', a.id), null);

  elsif a.estado = 'ativo' and v_d <= 400 then
    update public.apartados set estado = 'perto', perto_em = p_agora, seq = seq + 1
     where id = p_ap returning * into a;
    if not a.nasceu_perto then   -- vale até o B5 (que o substitui) ou o teto
      perform interno.avisar(a.passageiro_id, 'B4', a.id, a.seq, a.teto_em,
                             jsonb_build_object('nome_chofer', v_nome_chofer, 'distancia_m', v_d));
    end if;
    perform interno.registrar_evento('apartado_perto_400', jsonb_build_object('apartado_id', a.id), null);
  end if;

  -- só tem efeito com o app dela na frente (D-057); sem replay, sem fila
  perform realtime.send(jsonb_build_object(
      'apartado_id', a.id, 'lat', p_lat, 'lng', p_lng, 'distancia_m', v_d,
      'estado', a.estado, 'seq', a.seq, 'ultimo_ping_em', p_agora),
    'posicao', 'usuario:' || a.passageiro_id, true);
end $$;
revoke all on function interno.ping_apartado(uuid, extensions.geography, double precision, double precision,
                                             timestamptz, text) from public, anon, authenticated;

-- ── ping: igual ao PY-109, com o passo 7 em interno.ping_apartado ────────────
create or replace function public.ping(p_lat double precision, p_lng double precision, p_vel_kmh double precision,
                                       p_precisao_m double precision, p_ts_cliente timestamptz,
                                       p_simulado boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer', true);
  v_agora timestamptz := interno.agora();
  s public.sessoes_rodar;
  p public.posicoes_chofer;
  r record;
  v_geo extensions.geography;
  v_vel double precision;
  v_limiar double precision;
  v_andou boolean;
  v_parado_kmh numeric;
  v_ponta text;
  v_ping_vivo numeric;
  v_fora_s int;
  v_distancias jsonb;
begin
  -- 1. suspenso: encerra e o app vai à C8; sem sessão rodando: o app para o serviço
  select * into s from public.sessoes_rodar x
   where x.chofer_id = v_uid and x.estado = 'rodando' for update;
  if (select u.suspenso from public.usuarios u where u.id = v_uid) then
    if s.id is not null then perform interno.encerrar_sessao(s.id, 'suspenso'); end if;
    return interno.erro('suspenso');
  end if;
  if s.id is null then
    return interno.ok(jsonb_build_object('sessao_estado', 'fora', 'proximo_intervalo', 0,
                                         'seq', 0, 'livres', 0, 'distancias', '[]'::jsonb));
  end if;

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or p_ts_cliente is null then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;

  select * into p from public.posicoes_chofer x where x.sessao_id = s.id for update;

  -- 2. recusa sem efeito: leitura fora de ordem, ou a < 3 s do ping anterior
  if (p.ultimo_ts_cliente is not null and p_ts_cliente <= p.ultimo_ts_cliente)
     or (s.ultimo_ping_em is not null and v_agora < s.ultimo_ping_em + interval '3 seconds') then
    return interno.ok(jsonb_build_object(
      'sessao_estado', 'rodando', 'ignorado', true,
      'proximo_intervalo', interno.proximo_intervalo(s.id),
      'seq', s.seq, 'livres', s.livres, 'distancias', interno.distancias_apartados(s.id)));
  end if;

  -- 3. vivo
  v_ponta := case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end;
  v_ping_vivo := interno.param('ping_vivo_s', v_ponta);
  if s.ultimo_ping_em is not null and v_agora - s.ultimo_ping_em > make_interval(secs => v_ping_vivo) then
    v_fora_s := extract(epoch from v_agora - s.ultimo_ping_em)::int;
    perform interno.registrar_evento('sinal_perdido', jsonb_build_object('duracao_s', v_fora_s), v_uid);
    perform interno.registrar_evento('sinal_recuperado', jsonb_build_object('duracao_s', v_fora_s), v_uid);
  end if;
  update public.sessoes_rodar
     set ultimo_ping_em = v_agora, aviso_sem_ping_em = null, sem_sinal_forcado = false,
         gps_simulado = gps_simulado or coalesce(p_simulado, false)
   where id = s.id;

  -- 4. precisão ruim (> 50 m): só mantém o chofer vivo
  if p_precisao_m is null or p_precisao_m <= 50 then
    v_geo := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

    -- 5. velocidade do GPS; nula ou negativa → distância/tempo até a posição anterior
    v_vel := case when p_vel_kmh is not null and p_vel_kmh >= 0 then p_vel_kmh end;
    if v_vel is null and p.sessao_id is not null and v_agora > p.atualizado_em then
      v_vel := extensions.st_distance(v_geo, p.geo)
               / extract(epoch from v_agora - p.atualizado_em) * 3.6;
    end if;

    -- 6. posição; "andou" só acima do ruído do GPS: max(15 m, 2 × precisão)
    v_parado_kmh := interno.param('velocidade_parado_kmh', v_ponta);
    if p.sessao_id is null then
      -- primeira leitura: vira a referência m1, sem contar como movimento
      insert into public.posicoes_chofer (sessao_id, chofer_id, geo, velocidade_kmh, precisao_m,
                                          atualizado_em, ultimo_ts_cliente, parado_desde,
                                          m1_geo, m1_em)
      values (s.id, v_uid, v_geo, v_vel, p_precisao_m, v_agora, p_ts_cliente,
              case when v_vel is not null and v_vel < v_parado_kmh then v_agora end,
              v_geo, v_agora);
    else
      v_limiar := greatest(15, 2 * coalesce(p_precisao_m, 0));
      v_andou := p.m1_geo is null or extensions.st_distance(v_geo, p.m1_geo) >= v_limiar;
      update public.posicoes_chofer
         set geo = v_geo, velocidade_kmh = v_vel, precisao_m = p_precisao_m,
             anterior_em = atualizado_em,
             atualizado_em = v_agora, ultimo_ts_cliente = p_ts_cliente,
             parado_desde = case
               when v_vel is null then parado_desde
               when v_vel < v_parado_kmh then coalesce(parado_desde, v_agora)
               else null end,
             m3_geo = case when v_andou then m2_geo else m3_geo end,
             m3_em  = case when v_andou then m2_em  else m3_em  end,
             m2_geo = case when v_andou then m1_geo else m2_geo end,
             m2_em  = case when v_andou then m1_em  else m2_em  end,
             m1_geo = case when v_andou then v_geo  else m1_geo end,
             m1_em  = case when v_andou then v_agora else m1_em end,
             ultimo_movimento_em = case when v_andou then v_agora else ultimo_movimento_em end
       where sessao_id = s.id;
      if v_vel is not null and v_vel >= v_parado_kmh then
        update public.sessoes_rodar set sigues_parada_avisado = false where id = s.id;
      end if;
    end if;

    -- 7. apartados ativos, um por um (cada um travado): distância, queda, perto/chegando, posição
    for r in select id from public.apartados
              where sessao_id = s.id and estado <> 'fechado' order by id loop
      perform interno.ping_apartado(r.id, v_geo, p_lat, p_lng, v_agora, v_ponta);
    end loop;
  end if;

  -- 8 e 9.
  select * into s from public.sessoes_rodar where id = s.id;
  v_distancias := interno.distancias_apartados(s.id);
  return interno.ok(jsonb_build_object(
    'sessao_estado', 'rodando',
    'proximo_intervalo', interno.proximo_intervalo(s.id),
    'seq', s.seq, 'livres', s.livres, 'distancias', v_distancias));
end $$;
