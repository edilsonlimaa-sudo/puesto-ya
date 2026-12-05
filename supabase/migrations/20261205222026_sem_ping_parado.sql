-- PY-173 · A11 aos 60 s sem ping + encerrar_sem_ping aos 30 min (arq §4.7, §5; D-058; spec §6)
-- PY-179 (servidor) · A9 "¿Sigues rodando?" por 20 min parado, uma vez por parada (D-040, D-053)
-- Os dois mexem no ping: uma migração só.

-- Passo 7 do cron. Trava a sessão (skip locked), reconfere e avisa uma vez por queda.
create function interno.prazo_sem_ping(p_sessao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  v_agora timestamptz := interno.agora();
  v_ultimo timestamptz;
begin
  select * into s from public.sessoes_rodar where id = p_sessao for update skip locked;
  if not found then return; end if;
  v_ultimo := coalesce(s.ultimo_ping_em, s.iniciou_em);
  if s.estado <> 'rodando' or s.aviso_sem_ping_em is not null
     or v_ultimo >= v_agora - interval '60 seconds' then
    return;
  end if;
  update public.sessoes_rodar set aviso_sem_ping_em = v_agora where id = s.id returning * into s;
  -- vale até o próximo ping ou até a sessão cair (30 min sem ping)
  perform interno.avisar(s.chofer_id, 'A11', s.id, s.seq, v_ultimo + interval '30 minutes', '{}');
  perform interno.registrar_evento('aviso_sem_ping', jsonb_build_object(
    'segundos_sem_ping', extract(epoch from v_agora - v_ultimo)::int, 'voltou', false), s.chofer_id);
end $$;

-- Cron de 1 min: rodando sem ping há 30 min → fora (sem_ping). Apartados → chofer_parou (B7).
create function interno.encerrar_sem_ping() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  s public.sessoes_rodar;
begin
  for r in select id from public.sessoes_rodar
            where estado = 'rodando'
              and coalesce(ultimo_ping_em, iniciou_em) < interno.agora() - interval '30 minutes'
            limit 500 loop
    begin
      select * into s from public.sessoes_rodar where id = r.id for update skip locked;
      if found and s.estado = 'rodando'
         and coalesce(s.ultimo_ping_em, s.iniciou_em) < interno.agora() - interval '30 minutes' then
        perform interno.encerrar_sessao(s.id, 'sem_ping');
      end if;
    exception when others then
      perform interno.cron_erro('encerrar_sem_ping', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;
end $$;

revoke all on function interno.prazo_sem_ping(uuid), interno.encerrar_sem_ping() from public, anon, authenticated;

create or replace function interno.vencer_prazos() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  -- uma execução por vez, mesmo que o pg_cron atrase e sobreponha
  if not pg_try_advisory_xact_lock(hashtext('vencer_prazos')) then return; end if;

  -- 1) pedidos sem recibo no prazo, ou sem resposta em recibo + 23 s
  for r in select id, sessao_id from public.pedidos
            where estado in ('criado', 'entregue') and expira_em < interno.agora()
            order by expira_em limit 200 loop
    begin
      perform interno.prazo_pedido(r.id, r.sessao_id);
    exception when others then
      perform interno.cron_erro('pedido', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;

  -- 2) reapresentar o pedido aos 10 s (P-56)
  for r in select id, sessao_id from public.pedidos
            where estado = 'entregue' and repostado_em is null
              and recibo_em < interno.agora() - interval '10 seconds'
            limit 200 loop
    begin
      perform interno.prazo_repor_pedido(r.id, r.sessao_id);
    exception when others then
      perform interno.cron_erro('repor', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;

  -- 3) chegou e o celular da passageira não confirmou em 30 s: a tolerância começa assim mesmo (D-044)
  for r in select id, sessao_id from public.apartados
            where estado = 'chegando' and chegou_em < interno.agora() - interval '30 seconds'
            limit 200 loop
    begin
      perform interno.prazo_chegando(r.id, r.sessao_id);
    exception when others then
      perform interno.cron_erro('chegando', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;

  -- 4) fim da tolerância: SEMPRE "¿María no aparece?" (A7), mesmo depois do teto (D-056)
  for r in select id, sessao_id from public.apartados
            where estado = 'tolerancia' and tolerancia_fim < interno.agora()
            limit 200 loop
    begin
      perform interno.prazo_fim_tolerancia(r.id, r.sessao_id);
    exception when others then
      perform interno.cron_erro('tolerancia', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;

  -- 5) ninguém tocou em nada 2 min depois do A7 → vencido (D-056; pode passar dos 10 min)
  for r in select id, sessao_id from public.apartados
            where estado = 'tolerancia_vencida'
              and tolerancia_fim < interno.agora()
                                   - make_interval(mins => interno.param('vencer_apos_tolerancia_min')::int)
            limit 200 loop
    begin
      perform interno.prazo_vencer(r.id, r.sessao_id, array['tolerancia_vencida']);
    exception when others then
      perform interno.cron_erro('pos_tolerancia', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;

  -- 6) teto de 10 min (D-048): só enquanto o carro ainda não chegou (ativo/perto)
  for r in select id, sessao_id from public.apartados
            where estado in ('ativo', 'perto') and teto_em < interno.agora()
            limit 200 loop
    begin
      perform interno.prazo_vencer(r.id, r.sessao_id, array['ativo', 'perto']);
    exception when others then
      perform interno.cron_erro('teto', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;

  -- 7) chofer rodando sem ping há 60 s: A11 "dejaste de enviar ubicación", uma vez por queda (D-058)
  for r in select id from public.sessoes_rodar
            where estado = 'rodando' and aviso_sem_ping_em is null
              and coalesce(ultimo_ping_em, iniciou_em) < interno.agora() - interval '60 seconds'
            limit 200 loop
    begin
      perform interno.prazo_sem_ping(r.id);
    exception when others then
      perform interno.cron_erro('sem_ping', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;
end $$;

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

  -- 3. vivo. Se o A11 tinha saído nesta queda, o evento aviso_sem_ping ganha o "voltou"
  if s.aviso_sem_ping_em is not null then
    update public.eventos e
       set dados = e.dados || jsonb_build_object('voltou', true,
                     'voltou_apos_s', extract(epoch from v_agora - s.aviso_sem_ping_em)::int)
     where e.id = (select x.id from public.eventos x
                    where x.tipo = 'aviso_sem_ping' and x.usuario_id = v_uid
                      and (x.dados ->> 'voltou')::boolean is false
                    order by x.id desc limit 1);
  end if;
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

    -- 6b. parado há ≥ 20 min e ainda sem aviso nesta parada → A9 (motivo parado; PY-179)
    if exists (select 1 from public.posicoes_chofer x
                where x.sessao_id = s.id and x.parado_desde <= v_agora - interval '20 minutes')
       and not (select x.sigues_parada_avisado from public.sessoes_rodar x where x.id = s.id) then
      update public.sessoes_rodar set sigues_parada_avisado = true, seq = seq + 1
       where id = s.id returning * into s;
      perform interno.avisar(v_uid, 'A9', s.id, s.seq, v_agora + interval '10 minutes', '{"motivo":"parado"}');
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

select cron.schedule('encerrar-sem-ping', '* * * * *', $cron$select interno.encerrar_sem_ping()$cron$);

-- A9 no máximo 1 vez por parada, seja por silêncios ou por tempo parado (spec §3.1)
create or replace function interno.contar_silencio(p_sessao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  v_parado boolean;
begin
  update public.sessoes_rodar set silencios_seguidos = silencios_seguidos + 1, seq = seq + 1
   where id = p_sessao returning * into s;
  if s.silencios_seguidos >= interno.param('silencios_para_sigues') then
    v_parado := exists (select 1 from public.posicoes_chofer x
                         where x.sessao_id = p_sessao and x.parado_desde is not null);
    update public.sessoes_rodar
       set silencios_seguidos = 0,
           sigues_parada_avisado = sigues_parada_avisado or v_parado
     where id = p_sessao;
    if not (v_parado and s.sigues_parada_avisado) then
      perform interno.avisar(s.chofer_id, 'A9', s.id, s.seq, interno.agora() + interval '10 minutes',
                             '{"motivo":"silencios"}');
    end if;
  end if;
end $$;
