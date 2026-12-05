-- PY-062 · ping sem apartados (arq §4.4, passos 1–6, 8 e 9; §12.1)
-- O passo 7 (apartados) entra no M5/M6; a A9 "¿Sigues rodando?" no PY-179.

create function public.ping(p_lat double precision, p_lng double precision,
                            p_vel_kmh double precision, p_precisao_m double precision,
                            p_ts_cliente timestamptz, p_simulado boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer', true);
  v_agora timestamptz := interno.agora();
  s public.sessoes_rodar;
  p public.posicoes_chofer;
  v_geo extensions.geography;
  v_vel double precision;
  v_limiar double precision;
  v_andou boolean;
  v_parado_kmh numeric;
  v_ponta text;
  v_ping_vivo numeric;
  v_fora_s int;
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
      'seq', s.seq, 'livres', s.livres, 'distancias', '[]'::jsonb));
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
  end if;

  -- 8 e 9.
  return interno.ok(jsonb_build_object(
    'sessao_estado', 'rodando',
    'proximo_intervalo', interno.proximo_intervalo(s.id),
    'seq', s.seq, 'livres', s.livres, 'distancias', '[]'::jsonb));
end $$;
grant execute on function public.ping(double precision, double precision, double precision,
                                      double precision, timestamptz, boolean) to authenticated;
