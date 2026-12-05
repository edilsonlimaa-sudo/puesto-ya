-- PY-063 · atualizar_rodar (sentido, letreiro, assentos, sigues) e deixar_de_rodar
-- (arq §4.2 "Chofer"; spec CH3; D-028, D-049, D-051, D-058)
-- Ainda sem apartados nem pedidos: `tem_apartados` olha só `apartados_n`. Marcar
-- `trocou_sentido` nos apartados, o pedido aberto → `chofer_saiu` e fechar os
-- apartados com `chofer_parou` entram com essas tabelas (M5/M6, PY-108).

-- "Sem movimento nos 2 últimos pings" (trava do letreiro) precisa da hora do ping
-- anterior ao último.
alter table public.posicoes_chofer add column anterior_em timestamptz;

-- ── ping: só guarda anterior_em (resto igual ao PY-062) ──────────────────────
create or replace function public.ping(p_lat double precision, p_lng double precision,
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
  end if;

  -- 8 e 9.
  return interno.ok(jsonb_build_object(
    'sessao_estado', 'rodando',
    'proximo_intervalo', interno.proximo_intervalo(s.id),
    'seq', s.seq, 'livres', s.livres, 'distancias', '[]'::jsonb));
end $$;

-- ── atualizar_rodar ───────────────────────────────────────────────────────
-- Sem sessão rodando → estado_mudou (com o estado real). Devolve a sessão nova.
create function public.atualizar_rodar(p_op text, p_dados jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_dados jsonb := coalesce(p_dados, '{}');
  s public.sessoes_rodar;
  p public.posicoes_chofer;
  v_erro jsonb;
  v_a text;
  v_b text;
  v_mov text;
  v_origem text;
  v_parado_kmh numeric;
  v_livres int;
  v_ocupados int;
begin
  if p_op is null or p_op not in ('sentido', 'letreiro', 'assentos', 'sigues') then
    return interno.erro('invalido', '{"campo":"op"}');
  end if;

  select * into s from public.sessoes_rodar x
   where x.chofer_id = v_uid and x.estado = 'rodando' for update;
  if not found then return interno.erro('estado_mudou'); end if;

  if p_op = 'sentido' then
    if s.apartados_n > 0 and coalesce((v_dados ->> 'confirmado')::boolean, false) is not true then
      return interno.erro('tem_apartados');
    end if;
    update public.sessoes_rodar
       set sentido = case sentido when 'a' then 'b' else 'a' end, seq = seq + 1
     where id = s.id returning * into s;
    perform interno.registrar_evento('sentido_trocado', jsonb_build_object(
      'novo_sentido', s.sentido, 'com_apartados', s.apartados_n > 0), v_uid);

  elsif p_op = 'letreiro' then
    -- só parado: último ping < velocidade_parado_kmh e sem "andou" nos 2 últimos pings
    select * into p from public.posicoes_chofer x where x.sessao_id = s.id;
    if p.sessao_id is not null then
      v_parado_kmh := interno.param('velocidade_parado_kmh',
                                    case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end);
      if coalesce(p.velocidade_kmh, 0) >= v_parado_kmh
         or (p.ultimo_movimento_em is not null
             and p.ultimo_movimento_em >= coalesce(p.anterior_em, p.atualizado_em)) then
        return interno.erro('em_movimento');
      end if;
    end if;
    v_a := btrim(coalesce(v_dados ->> 'ponta_a', ''));
    v_b := btrim(coalesce(v_dados ->> 'ponta_b', ''));
    v_erro := interno.validar_pontas(v_a, v_b);
    if v_erro is not null then return v_erro; end if;
    perform interno.registrar_evento('letreiro_editado', jsonb_build_object(
      'antes', jsonb_build_object('ponta_a', s.ponta_a, 'ponta_b', s.ponta_b),
      'depois', jsonb_build_object('ponta_a', v_a, 'ponta_b', v_b)), v_uid);
    update public.sessoes_rodar
       set ponta_a = v_a, ponta_b = v_b,
           ponta_a_norm = interno.ponta_canonica(v_a), ponta_b_norm = interno.ponta_canonica(v_b),
           seq = seq + 1
     where id = s.id returning * into s;

  elsif p_op = 'assentos' then
    v_mov := v_dados ->> 'mov';
    v_origem := v_dados ->> 'origem';
    if v_mov is null or v_mov not in ('montou', 'baixou', 'lleno') then
      return interno.erro('invalido', '{"campo":"mov"}');
    end if;
    if v_origem is null or v_origem not in ('tela', 'notificacao', 'lleno', 'deshacer') then
      return interno.erro('invalido', '{"campo":"origem"}');
    end if;
    -- apartados não mudam; tela velha (nada a mover) → estado_mudou com o estado real
    v_livres := s.livres;
    v_ocupados := s.ocupados;
    if v_mov = 'montou' then
      if v_livres = 0 then return interno.erro('estado_mudou'); end if;
      v_livres := v_livres - 1; v_ocupados := v_ocupados + 1;
    elsif v_mov = 'baixou' then
      if v_ocupados = 0 then return interno.erro('estado_mudou'); end if;
      v_livres := v_livres + 1; v_ocupados := v_ocupados - 1;
    else
      v_ocupados := v_ocupados + v_livres; v_livres := 0;
    end if;
    perform interno.registrar_evento('assentos_alterados', jsonb_build_object(
      'de', s.livres, 'para', v_livres, 'origem', v_origem,
      'livres', v_livres, 'ocupados', v_ocupados, 'apartados', s.apartados_n), v_uid);
    update public.sessoes_rodar
       set livres = v_livres, ocupados = v_ocupados, seq = seq + 1
     where id = s.id returning * into s;

  else  -- sigues
    update public.sessoes_rodar set silencios_seguidos = 0 where id = s.id returning * into s;
    perform interno.registrar_evento('sigues_rodando', jsonb_build_object(
      'motivo', v_dados ->> 'motivo', 'resposta', 'si'), v_uid);
  end if;

  return interno.ok(jsonb_build_object('sessao', interno.sessao_json(s)));
end $$;
grant execute on function public.atualizar_rodar(text, jsonb) to authenticated;

-- ── deixar_de_rodar ───────────────────────────────────────────────────────
-- Também é o [Dejar de rodar] do A9: aí o app manda o motivo do aviso
-- (silencios/parado) para o evento sigues_rodando. Já fora → ok (toque duplo).
create function public.deixar_de_rodar(p_confirmado boolean default false,
                                       p_motivo_sigues text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer', true);
  s public.sessoes_rodar;
begin
  perform pg_advisory_xact_lock(hashtextextended('rodar:' || v_uid::text, 0));
  select * into s from public.sessoes_rodar x
   where x.chofer_id = v_uid and x.estado = 'rodando' for update;
  if found then
    if s.apartados_n > 0 and coalesce(p_confirmado, false) is not true then
      return interno.erro('tem_apartados');
    end if;
    if p_motivo_sigues in ('silencios', 'parado') then
      perform interno.registrar_evento('sigues_rodando', jsonb_build_object(
        'motivo', p_motivo_sigues, 'resposta', 'dejar'), v_uid);
    end if;
    perform interno.encerrar_sessao(s.id,
      case when s.apartados_n > 0 then 'com_apartados' else 'dejar_de_rodar' end);
  end if;

  select * into s from public.sessoes_rodar x where x.chofer_id = v_uid
   order by x.iniciou_em desc limit 1;
  return interno.ok(jsonb_build_object(
    'sessao', case when s.id is null then null else interno.sessao_json(s) end));
end $$;
grant execute on function public.deixar_de_rodar(boolean, text) to authenticated;
