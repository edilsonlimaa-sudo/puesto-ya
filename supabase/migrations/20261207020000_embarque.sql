-- PY-309 · D-077: modo embarque no servidor (Rodada 9).
-- (1) Pino exato: a busca guarda também a esquina como ela marcou (`esquina_exata`; a
--     `esquina` continua na grade de ~55 m, D-058). O apartado copia o pino e o chofer o
--     recebe desde o Sí. Apagado quando a busca encerra, quando o apartado fecha e, por
--     garantia, 3 h depois de criada a busca.
-- (2) Embarque = apartado em perto/chegando/tolerancia, até 5 min depois de ficar perto ou
--     de chegar (o mais tarde). Nele o chofer pinga a cada 2 s (piso do ping 2 s) e a
--     passageira manda a posição dela só para aquele chofer (`posicao_embarque`), só a
--     ≤ 150 m do pino (não revela a casa). Broadcast, sem tabela: nada de coordenada
--     guardada (o realtime.messages é limpo em 1 min, PY-304).
-- (3) [Aquí estoy]: o chofer a ≤ 150 m avisa a passageira (aviso B11).

alter table public.buscas add column esquina_exata extensions.geography(Point,4326);
alter table public.apartados
  add column esquina_exata      extensions.geography(Point,4326),
  add column embarque_ultimo_em timestamptz,   -- última posição dela repassada (só o horário)
  add column aqui_estoy_em      timestamptz;   -- último [Aquí estoy]

-- ── pino exato: entra pela busca, vai para o apartado, some ao fechar ─────────────────
create function interno.buscas_esquina_exata() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.encerrada_em is not null then new.esquina_exata := null; end if;
  return new;
end $$;
create trigger buscas_esquina_exata before update on public.buscas
  for each row execute function interno.buscas_esquina_exata();

create function interno.apartados_esquina_exata() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.esquina_exata is null then
    select b.esquina_exata into new.esquina_exata from public.buscas b where b.id = new.busca_id;
  end if;
  if new.estado = 'fechado' then new.esquina_exata := null; end if;
  return new;
end $$;
create trigger apartados_esquina_exata before insert or update on public.apartados
  for each row execute function interno.apartados_esquina_exata();

create function interno.limpar_esquinas_exatas()
returns void language sql security definer set search_path = '' as $$
  update public.buscas set esquina_exata = null
   where esquina_exata is not null and criada_em < now() - interval '3 hours' $$;
revoke all on function interno.buscas_esquina_exata(), interno.apartados_esquina_exata(),
                       interno.limpar_esquinas_exatas() from public, anon, authenticated;
select cron.schedule('limpar-esquinas-exatas', '*/5 * * * *', $cron$select interno.limpar_esquinas_exatas()$cron$);

-- ── criar_busca: igual à do PY-091, guardando também o pino exato ─────────────────────
create or replace function public.criar_busca(p_ponta text, p_lat double precision, p_lng double precision,
                                   p_esquina_nome text default null, p_referencia text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  v_ponta text := btrim(coalesce(p_ponta, ''));
  v_ref text := nullif(btrim(coalesce(p_referencia, '')), '');
  v_nome text := left(nullif(btrim(coalesce(p_esquina_nome, '')), ''), 120);
  v_ponto extensions.geometry;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('busca:' || v_uid::text, 0));

  if v_ponta = '' then return interno.erro('invalido', '{"campo":"ponta","motivo":"vazia"}'); end if;
  if char_length(v_ponta) > 30 then
    return interno.erro('invalido', '{"campo":"ponta","motivo":"longa"}');
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  if char_length(v_ref) > 40 then
    return interno.erro('invalido', '{"campo":"referencia","motivo":"longa"}');
  end if;
  if v_ref is not null and interno.texto_bloqueado(v_ref) then
    return interno.erro('texto_bloqueado', '{"campo":"referencia"}');
  end if;

  -- a busca só termina com "subiu" ou substituída; com pedido/apartado em andamento, não
  if exists (select 1 from public.pedidos x where x.passageiro_id = v_uid and x.estado in ('criado', 'entregue'))
     or exists (select 1 from public.apartados x where x.passageiro_id = v_uid and x.estado <> 'fechado') then
    return interno.erro('estado_mudou');
  end if;

  if (select count(*) from public.buscas b
       where b.passageiro_id = v_uid and b.criada_em > v_agora - interval '10 minutes') >= 6 then
    perform interno.registrar_evento('limite_atingido', '{"tipo":"busca"}', v_uid);
    return interno.erro('limite');
  end if;

  update public.buscas
     set encerrada_em = v_agora, encerrada_motivo = 'substituida'
   where passageiro_id = v_uid and encerrada_em is null;

  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);
  insert into public.buscas (passageiro_id, ponta, ponta_norm, esquina, esquina_exata, esquina_nome,
                             referencia, criada_em)
  values (v_uid, v_ponta, interno.ponta_canonica(v_ponta),
          extensions.st_snaptogrid(v_ponto, 0.0005)::extensions.geography,
          v_ponto::extensions.geography, v_nome, v_ref, v_agora)
  returning id into v_id;

  return interno.ok(jsonb_build_object('busca_id', v_id));
end $$;

-- ── embarque ───────────────────────────────────────────────────────────────────────────
-- Até quando vale o embarque deste apartado (null = não está em embarque).
create function interno.embarque_ate(a public.apartados) returns timestamptz
language sql stable set search_path = '' as $$
  select case when a.estado in ('perto', 'chegando', 'tolerancia')
              then greatest(a.perto_em, a.chegou_em) + interval '5 minutes' end $$;

create function interno.sessao_em_embarque(p_sessao uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.apartados a
                  where a.sessao_id = p_sessao and a.estado in ('perto', 'chegando', 'tolerancia')
                    and interno.embarque_ate(a) > interno.agora()) $$;
revoke all on function interno.embarque_ate(public.apartados), interno.sessao_em_embarque(uuid)
  from public, anon, authenticated;

-- proximo_intervalo: igual ao de 20261205214341_ping_apartados, com 2 s no embarque
create or replace function interno.proximo_intervalo(p_sessao uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  v_destino text;
  v_geo extensions.geography;
  v_teto int;
begin
  select * into s from public.sessoes_rodar where id = p_sessao;
  v_destino := interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end);
  v_teto := floor(interno.param('ping_vivo_s', v_destino) / 2)::int;
  if interno.sessao_em_embarque(p_sessao) then
    return least(2, v_teto);
  end if;
  if exists (select 1 from public.apartados a where a.sessao_id = p_sessao and a.estado <> 'fechado') then
    return least(10, v_teto);
  end if;
  select pc.geo into v_geo from public.posicoes_chofer pc where pc.sessao_id = p_sessao;
  if v_geo is not null and exists (
       select 1 from public.buscas b
        where b.encerrada_em is null
          and extensions.st_dwithin(b.esquina, v_geo, 2000)
          and interno.ponta_canonica(b.ponta_norm) = v_destino
          and (b.ultima_consulta_em > interno.agora() - interval '60 seconds'
               or exists (select 1 from public.pedidos p
                           where p.busca_id = b.id and p.estado in ('criado', 'entregue')))) then
    return least(10, v_teto);
  end if;
  return least(20, v_teto);
end $$;

-- ── o apartado visto pelos dois: pino exato (chofer) e fim do embarque (os dois) ──────────
create or replace function interno.apartado_para_chofer(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'nome', u.primeiro_nome, 'esquina_nome', a.esquina_nome, 'referencia', a.referencia,
    'puestos', a.puestos, 'estado', a.estado, 'resultado', a.resultado,
    'resposta_vencido', a.resposta_vencido, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'seq', a.seq,
    'lat', round(extensions.st_y(coalesce(a.esquina_exata, a.esquina)::extensions.geometry)::numeric, 6),
    'lng', round(extensions.st_x(coalesce(a.esquina_exata, a.esquina)::extensions.geometry)::numeric, 6),
    'embarque_ate', interno.embarque_ate(a), 'aqui_estoy_em', a.aqui_estoy_em)
    from (select 1) _ left join public.usuarios u on u.id = a.passageiro_id $$;

create or replace function interno.apartado_para_passageiro(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'pedido_id', a.pedido_id, 'busca_id', a.busca_id, 'estado', a.estado,
    'resultado', a.resultado, 'puestos', a.puestos, 'esquina_nome', a.esquina_nome,
    'referencia', a.referencia, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'ultima_queda_em', a.ultima_queda_em,
    'ultimo_ping_em', s.ultimo_ping_em, 'aceito_em', a.aceito_em, 'fechado_em', a.fechado_em,
    'seq', a.seq, 'carro', interno.dados_do_carro(a.chofer_id, a.sessao_id),
    'embarque_ate', interno.embarque_ate(a))
    from public.sessoes_rodar s where s.id = a.sessao_id $$;

-- ── posição dela no embarque: só para o chofer do apartado, sem guardar ────────────────
-- p_lat e p_lng nulos = [Dejar de compartir] (o chofer passa a ver "Última ubicación").
-- Fora das condições responde ok com enviado=false e o motivo (fim, precisao, longe_do_pino,
-- rapido): a P5 chama a cada 3 s e não precisa do estado inteiro que o erro traz.
create function public.posicao_embarque(p_apartado uuid, p_lat double precision, p_lng double precision,
                                        p_precisao_m double precision default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  a public.apartados;
  v_ate timestamptz;
  v_geo extensions.geography;
begin
  select * into a from public.apartados where id = p_apartado and passageiro_id = v_uid for update;
  v_ate := case when a.id is not null then interno.embarque_ate(a) end;
  if v_ate is null or v_agora >= v_ate then
    return interno.ok(jsonb_build_object('enviado', false, 'motivo', 'fim', 'embarque_ate', v_ate));
  end if;

  if p_lat is null and p_lng is null then
    if a.embarque_ultimo_em is not null then
      perform realtime.send(jsonb_build_object('apartado_id', a.id, 'parou', true, 'em', v_agora),
                            'embarque', 'usuario:' || a.chofer_id, true);
      perform interno.registrar_evento('embarque_parou', jsonb_build_object('apartado_id', a.id), v_uid);
    end if;
    update public.apartados set embarque_ultimo_em = null where id = a.id;
    return interno.ok(jsonb_build_object('enviado', false, 'motivo', 'parou', 'embarque_ate', v_ate));
  end if;

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  if p_precisao_m is not null and p_precisao_m > 100 then
    return interno.ok(jsonb_build_object('enviado', false, 'motivo', 'precisao', 'embarque_ate', v_ate));
  end if;
  if a.embarque_ultimo_em is not null and v_agora < a.embarque_ultimo_em + interval '2 seconds' then
    return interno.ok(jsonb_build_object('enviado', false, 'motivo', 'rapido', 'embarque_ate', v_ate));
  end if;
  v_geo := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  if extensions.st_distance(v_geo, coalesce(a.esquina_exata, a.esquina)) > 150 then
    return interno.ok(jsonb_build_object('enviado', false, 'motivo', 'longe_do_pino', 'embarque_ate', v_ate));
  end if;

  if a.embarque_ultimo_em is null then   -- uma vez por compartilhamento, sem coordenada
    perform interno.registrar_evento('embarque_compartiu', jsonb_build_object('apartado_id', a.id), v_uid);
  end if;
  update public.apartados set embarque_ultimo_em = v_agora where id = a.id;
  perform realtime.send(jsonb_build_object(
      'apartado_id', a.id, 'lat', round(p_lat::numeric, 6), 'lng', round(p_lng::numeric, 6),
      'precisao_m', round(p_precisao_m::numeric), 'em', v_agora),
    'embarque', 'usuario:' || a.chofer_id, true);
  return interno.ok(jsonb_build_object('enviado', true, 'embarque_ate', v_ate));
end $$;
revoke all on function public.posicao_embarque(uuid, double precision, double precision, double precision)
  from public, anon;
grant execute on function public.posicao_embarque(uuid, double precision, double precision, double precision)
  to authenticated;

-- ── [Aquí estoy]: o chofer a ≤ 150 m avisa a passageira (B11) ──────────────────────────
create function public.aqui_estoy(p_apartado uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_agora timestamptz := interno.agora();
  a public.apartados;
begin
  select * into a from public.apartados where id = p_apartado and chofer_id = v_uid for update;
  if a.id is null or a.estado not in ('perto', 'chegando', 'tolerancia')
     or a.distancia_atual_m is null or a.distancia_atual_m > 150 then
    return interno.erro('estado_mudou');
  end if;
  if a.aqui_estoy_em is not null and v_agora < a.aqui_estoy_em + interval '30 seconds' then
    return interno.erro('limite');
  end if;
  update public.apartados set aqui_estoy_em = v_agora where id = a.id;
  perform interno.avisar(a.passageiro_id, 'B11', a.id, a.seq, v_agora + interval '2 minutes',
                         interno.dados_do_carro(a.chofer_id, a.sessao_id));
  perform interno.registrar_evento('aqui_estoy', jsonb_build_object('apartado_id', a.id), v_uid);
  return interno.ok(jsonb_build_object('enviado', true));
end $$;
revoke all on function public.aqui_estoy(uuid) from public, anon;
grant execute on function public.aqui_estoy(uuid) to authenticated;

-- avisar: igual à de 20261205212731_responder_pedido, com o B11 ("José está aquí")
create or replace function interno.avisar(p_usuario uuid, p_tipo text, p_entidade uuid, p_seq bigint,
                                          p_vence_em timestamptz, p_dados jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_env jsonb;
begin
  if p_usuario is null then return; end if;                 -- conta apagada
  if p_tipo is null or p_tipo not in ('A2','A3','A4','A5','A6','A7','A8','A9','A10','A11',
                                      'B1','B3a','B3b','B4','B5','B6','B7','B8','B9','B10','B11') then
    raise exception 'tipo de aviso desconhecido: %', p_tipo;
  end if;
  v_env := jsonb_build_object('aviso_id', gen_random_uuid(), 'tipo', p_tipo, 'entidade_id', p_entidade,
           'seq', p_seq, 'vence_em', p_vence_em, 'enviado_em', interno.agora(),
           'dados', coalesce(p_dados, '{}'));
  perform realtime.send(v_env, 'aviso', 'usuario:' || p_usuario, true);
  insert into public.fila_push (aviso_id, usuario_id, tipo, envelope, vence_em, criado_em)
  values ((v_env ->> 'aviso_id')::uuid, p_usuario, p_tipo, v_env, p_vence_em, interno.agora());
end $$;

-- ── ping: igual ao de 20261205222026_sem_ping_parado, com o piso de 2 s no embarque (3 s fora dele) ────────────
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

  -- 2. recusa sem efeito: leitura fora de ordem, ou a < 3 s do ping anterior (2 s no embarque)
  if (p.ultimo_ts_cliente is not null and p_ts_cliente <= p.ultimo_ts_cliente)
     or (s.ultimo_ping_em is not null and v_agora < s.ultimo_ping_em + case when interno.sessao_em_embarque(s.id)
                                                          then interval '2 seconds' else interval '3 seconds' end) then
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
