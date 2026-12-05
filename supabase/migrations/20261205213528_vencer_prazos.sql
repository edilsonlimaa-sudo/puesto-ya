-- PY-105 · vencer_prazos, passos 1 e 2 (arq §4.7, §5; 07-revisao §1.1; D-055; P-56)
-- Cada item num bloco begin…exception: item podre gera `cron_erro` e é pulado.
-- Passos 3 a 7 (apartado, sem ping) entram com o PY-107 e o M6.

-- Evento cron_erro, no máximo 1 por item a cada 5 min
create function interno.cron_erro(p_etapa text, p_id text, p_sqlstate text, p_msg text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.eventos e
              where e.tipo = 'cron_erro' and e.ts > interno.agora() - interval '5 minutes'
                and e.dados ->> 'etapa' = p_etapa and e.dados ->> 'id' = p_id) then
    return;
  end if;
  perform interno.registrar_evento('cron_erro', jsonb_build_object(
    'etapa', p_etapa, 'id', p_id, 'sqlstate', p_sqlstate, 'msg', left(p_msg, 300)), null);
end $$;

-- Os dados do A2 (iguais no pedido e na reapresentação). Sem o nome da passageira (D-019).
create function interno.dados_a2(p public.pedidos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('esquina_nome', b.esquina_nome, 'referencia', b.referencia,
                            'cuantos', p.cuantos, 'distancia_m', p.distancia_m)
    from public.buscas b where b.id = p.busca_id $$;

-- Passo 1: trava a sessão (skip locked: se uma RPC está nela, fica para a próxima volta),
-- trava o pedido, reconfere (idempotente) e vence.
create function interno.prazo_pedido(p_pedido uuid, p_sessao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  p public.pedidos;
begin
  select * into s from public.sessoes_rodar where id = p_sessao for update skip locked;
  if not found then return; end if;
  select * into p from public.pedidos where id = p_pedido for update;
  if p.estado not in ('criado', 'entregue') or p.expira_em >= interno.agora() then return; end if;
  perform interno.vencer_pedido(s, p);
end $$;

-- Passo 2: aos 10 s do recibo, sem resposta, o A2 sai de novo (o app reposta e fala de novo)
create function interno.prazo_repor_pedido(p_pedido uuid, p_sessao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  p public.pedidos;
begin
  select * into s from public.sessoes_rodar where id = p_sessao for update skip locked;
  if not found then return; end if;
  select * into p from public.pedidos where id = p_pedido for update;
  if p.estado <> 'entregue' or p.repostado_em is not null
     or p.recibo_em >= interno.agora() - interval '10 seconds' then
    return;
  end if;
  update public.pedidos set repostado_em = interno.agora() where id = p.id returning * into p;
  perform interno.avisar(p.chofer_id, 'A2', p.id, p.seq, p.expira_em,
                         interno.dados_a2(p) || '{"repost":true}');
end $$;

create function interno.vencer_prazos() returns void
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
end $$;

revoke all on function interno.cron_erro(text, text, text, text), interno.dados_a2(public.pedidos),
  interno.prazo_pedido(uuid, uuid), interno.prazo_repor_pedido(uuid, uuid), interno.vencer_prazos()
  from public, anon, authenticated;

select cron.schedule('vencer-prazos', '2 seconds', $$select interno.vencer_prazos()$$);
