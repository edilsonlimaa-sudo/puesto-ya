-- PY-047/048: limites do código por SMS/WhatsApp (arq §8.2, D-055).
-- Só as Edges `pedir-codigo` e `hook-sms` chamam estas funções, com a service role.
-- O app nunca as vê (seguranca_test: fora da lista de anon/authenticated).

create table public.otp_envios (              -- limites do código (§8)
  id            bigint generated always as identity primary key,
  telefone      text not null,                -- E.164 com "+"
  instalacao_id text not null,                -- Android ID (expo-application)
  canal         text not null check (canal in ('whatsapp', 'sms')),
  estado        text not null check (estado in ('liberado', 'enviado', 'recusado')),
  criado_em     timestamptz not null default now()
);
create index otp_tel  on public.otp_envios(telefone, criado_em);
create index otp_inst on public.otp_envios(instalacao_id, criado_em);
create index otp_hora on public.otp_envios(criado_em) where estado = 'enviado';   -- teto global
alter table public.otp_envios enable row level security;

-- "584141234567", "+58 414-123 4567" → "+584141234567"; o resto → null
create function interno.telefone_e164(p text) returns text
language sql immutable set search_path = '' as $$
  select case when d ~ '^58(412|414|416|422|424|426)[0-9]{7}$' then '+' || d end
    from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

-- Edge pedir-codigo, antes de signInWithOtp.
-- Devolve {ok:true, canal, alertar[, contato_alerta, enviados, teto]} ou {ok:false, erro}.
-- erro: 'numero_invalido' | 'limite' (3/h por número, 5/24 h por aparelho) | 'teto' (D-055)
create function public.otp_liberar(p_telefone text, p_instalacao_id text, p_canal text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tel     text := interno.telefone_e164(p_telefone);
  v_agora   timestamptz := interno.agora();
  v_canal   text;
  v_teto    int;
  v_total   int;
  v_do_tel  int;
  v_alertar boolean := false;
  v_res     jsonb;
begin
  if v_tel is null or coalesce(trim(p_instalacao_id), '') = '' then
    return jsonb_build_object('ok', false, 'erro', 'numero_invalido');
  end if;
  v_canal := coalesce(p_canal, (select c.valor from public.config c where c.chave = 'otp_canal'), 'sms');
  if v_canal not in ('whatsapp', 'sms') then
    return jsonb_build_object('ok', false, 'erro', 'numero_invalido');
  end if;

  -- Dois pedidos ao mesmo tempo do mesmo número não passam juntos do limite.
  perform pg_advisory_xact_lock(hashtext('otp:' || v_tel));

  select count(*) into v_do_tel from public.otp_envios o
   where o.telefone = v_tel and o.estado = 'enviado' and o.criado_em > v_agora - interval '1 hour';
  if v_do_tel >= 3
     or (select count(*) from public.otp_envios o
          where o.instalacao_id = p_instalacao_id and o.estado = 'enviado'
            and o.criado_em > v_agora - interval '24 hours') >= 5 then
    return jsonb_build_object('ok', false, 'erro', 'limite');
  end if;

  v_teto := coalesce((select c.valor::int from public.config c where c.chave = 'sms_teto_hora'), 150);
  select count(*) into v_total from public.otp_envios o
   where o.estado = 'enviado' and o.criado_em > v_agora - interval '1 hour';

  -- Alerta ao fundador a partir de 80% do teto, no máximo 1 por hora.
  if v_total >= ceil(v_teto * 0.8)
     and not exists (select 1 from public.eventos e
                      where e.tipo = 'sms_teto' and e.ts > v_agora - interval '1 hour') then
    v_alertar := true;
    perform interno.registrar_evento('sms_teto', jsonb_build_object('enviados', v_total, 'teto', v_teto));
  end if;

  if v_total >= v_teto then
    v_res := jsonb_build_object('ok', false, 'erro', 'teto', 'alertar', v_alertar);
  else
    insert into public.otp_envios (telefone, instalacao_id, canal, estado, criado_em)
    values (v_tel, p_instalacao_id, v_canal, 'liberado', v_agora);
    perform interno.registrar_evento('otp_pedido',
      jsonb_build_object('canal', v_canal, 'tentativa', v_do_tel + 1));
    v_res := jsonb_build_object('ok', true, 'canal', v_canal, 'alertar', v_alertar);
  end if;

  if v_alertar then
    v_res := v_res || jsonb_build_object(
      'contato_alerta', (select c.valor from public.config c where c.chave = 'contato_alerta'),
      'enviados', v_total, 'teto', v_teto);
  end if;
  return v_res;
end $$;

-- Edge hook-sms (Send SMS Hook): só manda o código se a pedir-codigo liberou há < 60 s.
-- Uma chamada direta à Auth (sem passar pelos limites) vira 'recusado' e não sai SMS.
create function public.otp_consumir(p_telefone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tel   text := interno.telefone_e164(p_telefone);
  v_id    bigint;
  v_canal text;
begin
  if v_tel is null then
    return jsonb_build_object('ok', false);
  end if;
  perform pg_advisory_xact_lock(hashtext('otp:' || v_tel));

  select o.id, o.canal into v_id, v_canal from public.otp_envios o
   where o.telefone = v_tel and o.estado = 'liberado'
     and o.criado_em > interno.agora() - interval '60 seconds'
   order by o.criado_em desc limit 1;

  if v_id is null then
    insert into public.otp_envios (telefone, instalacao_id, canal, estado, criado_em)
    values (v_tel, 'hook', coalesce((select c.valor from public.config c where c.chave = 'otp_canal'), 'sms'),
            'recusado', interno.agora());
    return jsonb_build_object('ok', false);
  end if;

  update public.otp_envios set estado = 'enviado' where id = v_id;
  return jsonb_build_object('ok', true, 'canal', v_canal);
end $$;

grant execute on function public.otp_liberar(text, text, text) to service_role;
grant execute on function public.otp_consumir(text) to service_role;
