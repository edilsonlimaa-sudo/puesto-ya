-- PY-171 · vencer_prazos passos 3 a 5 (arq §4.3, §4.7; D-044, D-056)
-- chegando sem recibo em 30 s → tolerancia (sem_recibo); fim da tolerância → SEMPRE
-- tolerancia_vencida + A7; + vencer_apos_tolerancia_min → vencido (B9 + A10, no fechar_apartado).
-- O recibo('chegada') já existia (PY-103); agora usa a tolerância da ponta, como o cron.

-- A ponta de destino da sessão, canônica (é a chave das sobrescritas de parâmetro)
create function interno.ponta_destino(s public.sessoes_rodar) returns text
language sql stable security definer set search_path = '' as $$
  select interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end) $$;

-- Passo 3. Trava a sessão (skip locked), trava o apartado, reconfere e começa a tolerância.
create function interno.prazo_chegando(p_ap uuid, p_sessao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  a public.apartados;
  v_agora timestamptz := interno.agora();
begin
  select * into s from public.sessoes_rodar where id = p_sessao for update skip locked;
  if not found then return; end if;
  select * into a from public.apartados where id = p_ap for update;
  if a.estado <> 'chegando' or a.chegou_em >= v_agora - interval '30 seconds' then return; end if;
  update public.apartados
     set estado = 'tolerancia', sem_recibo = true, seq = seq + 1,
         tolerancia_fim = v_agora + make_interval(secs => interno.param('tolerancia_s', interno.ponta_destino(s)))
   where id = p_ap returning * into a;
  perform interno.registrar_evento('tolerancia_inicio', jsonb_build_object(
    'apartado_id', a.id, 'com_recibo', false), null);
end $$;

-- Passo 4. Fim da tolerância: A7 ao chofer, valendo até o vencimento.
create function interno.prazo_fim_tolerancia(p_ap uuid, p_sessao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  a public.apartados;
begin
  select * into s from public.sessoes_rodar where id = p_sessao for update skip locked;
  if not found then return; end if;
  select * into a from public.apartados where id = p_ap for update;
  if a.estado <> 'tolerancia' or a.tolerancia_fim >= interno.agora() then return; end if;
  update public.apartados set estado = 'tolerancia_vencida', seq = seq + 1
   where id = p_ap returning * into a;
  perform interno.avisar(a.chofer_id, 'A7', a.id, a.seq,
    a.tolerancia_fim + make_interval(mins => interno.param('vencer_apos_tolerancia_min')::int),
    jsonb_build_object('nome', (select primeiro_nome from public.usuarios where id = a.passageiro_id),
                       'puestos', a.puestos));
end $$;

-- Passos 5 e 6. Reconfere o prazo de cada estado depois de travar (idempotente).
create or replace function interno.prazo_vencer(p_ap uuid, p_sessao uuid, p_estados text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  a public.apartados;
begin
  select * into s from public.sessoes_rodar where id = p_sessao for update skip locked;
  if not found then return; end if;
  select * into a from public.apartados where id = p_ap for update;
  if not (a.estado = any (p_estados)) then return; end if;
  if a.estado in ('ativo', 'perto') and a.teto_em >= interno.agora() then return; end if;
  if a.estado = 'tolerancia_vencida'
     and a.tolerancia_fim + make_interval(mins => interno.param('vencer_apos_tolerancia_min')::int)
         >= interno.agora() then
    return;
  end if;
  if a.estado not in ('ativo', 'perto', 'tolerancia_vencida') then return; end if;
  perform interno.fechar_apartado(a.id, 'vencido');
end $$;

revoke all on function interno.ponta_destino(public.sessoes_rodar), interno.prazo_chegando(uuid, uuid),
  interno.prazo_fim_tolerancia(uuid, uuid) from public, anon, authenticated;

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

  -- 7) A11 depois de 60 s sem ping: PY-173
end $$;

create or replace function public.recibo(p_tipo text, p_id uuid, p_canal text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_agora timestamptz := interno.agora();
  v_sid uuid;
  p public.pedidos;
  a public.apartados;
  s public.sessoes_rodar;
begin
  if p_canal is null or p_canal not in ('realtime', 'push') then
    return interno.erro('invalido', '{"campo":"canal"}');
  end if;

  if p_tipo = 'pedido' then
    v_uid := interno.exigir('chofer');
    select sessao_id into v_sid from public.pedidos where id = p_id and chofer_id = v_uid;
    if not found then return interno.erro('estado_mudou'); end if;
    select * into s from public.sessoes_rodar where id = v_sid for update;
    select * into p from public.pedidos where id = p_id for update;
    if p.estado = 'entregue' then
      return interno.ok(jsonb_build_object('estado', p.estado, 'expira_em', p.expira_em));
    end if;
    if p.estado <> 'criado' then
      return interno.erro(case when p.estado in ('sem_resposta', 'sem_recibo') then 'vencido' else 'estado_mudou' end);
    end if;
    if v_agora > p.expira_em then
      perform interno.vencer_pedido(s, p);
      return interno.erro('vencido');
    end if;
    update public.pedidos
       set estado = 'entregue', recibo_em = v_agora, recibo_canal = p_canal,
           expira_em = v_agora + make_interval(secs => interno.param('pedido_resposta_s')
                                                    + interno.param('pedido_folga_s'))
     where id = p_id returning * into p;
    perform interno.registrar_evento('pedido_entregue', jsonb_build_object(
      'pedido_id', p.id, 'canal', p_canal,
      'latencia_ms', round(extract(epoch from v_agora - p.criado_em) * 1000)::int), v_uid);
    return interno.ok(jsonb_build_object('estado', p.estado, 'expira_em', p.expira_em));

  elsif p_tipo = 'chegada' then
    v_uid := interno.exigir('passageiro');
    select sessao_id into v_sid from public.apartados where id = p_id and passageiro_id = v_uid;
    if not found then return interno.erro('estado_mudou'); end if;
    select * into s from public.sessoes_rodar where id = v_sid for update;
    select * into a from public.apartados where id = p_id for update;
    if a.estado in ('tolerancia', 'tolerancia_vencida') then
      return interno.ok(jsonb_build_object('estado', a.estado, 'tolerancia_fim', a.tolerancia_fim));
    end if;
    if a.estado <> 'chegando' then return interno.erro('estado_mudou'); end if;
    update public.apartados
       set estado = 'tolerancia', recibo_150_em = v_agora, seq = seq + 1,
           tolerancia_fim = v_agora + make_interval(secs => interno.param('tolerancia_s', interno.ponta_destino(s)))
     where id = p_id returning * into a;
    perform interno.registrar_evento('tolerancia_inicio', jsonb_build_object(
      'apartado_id', a.id, 'com_recibo', true,
      'latencia_recibo_ms', round(extract(epoch from v_agora - a.chegou_em) * 1000)::int), v_uid);
    return interno.ok(jsonb_build_object('estado', a.estado, 'tolerancia_fim', a.tolerancia_fim));
  end if;

  return interno.erro('invalido', '{"campo":"tipo"}');
end $$;
