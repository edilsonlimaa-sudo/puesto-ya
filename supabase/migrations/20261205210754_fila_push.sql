-- PY-024 (parte de banco, sem FCM: N2) · avisos e fila de push (arq §2.7, §6.1, §7.1; D-057, D-060)
-- interno.avisar → realtime.send (app na frente) + fila_push → trigger → pg_net → Edge enviar-push.
-- O servidor nunca manda frase: o envelope leva tipo (A2…B10) e dados; o texto é do app.

create table public.fila_push (
  id              bigint generated always as identity primary key,
  aviso_id        uuid not null unique,
  usuario_id      uuid not null,
  tipo            text not null,               -- 'A2', 'B5'... (spec §3)
  envelope        jsonb not null,              -- o mesmo do Realtime
  vence_em        timestamptz not null,
  criado_em       timestamptz not null default now(),
  reivindicado_em timestamptz,
  enviado_em      timestamptz,
  tentativas      smallint not null default 0,
  erro            text
);
create index fila_push_pendentes on public.fila_push(criado_em) where enviado_em is null;
alter table public.fila_push enable row level security;
revoke all on public.fila_push from anon, authenticated;

-- ── avisar ────────────────────────────────────────────────────────────────
create function interno.avisar(p_usuario uuid, p_tipo text, p_entidade uuid, p_seq bigint,
                               p_vence_em timestamptz, p_dados jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_env jsonb;
begin
  if p_usuario is null then return; end if;                 -- conta apagada
  if p_tipo !~ '^[AB](1[01]|[1-9])$' then
    raise exception 'tipo de aviso desconhecido: %', p_tipo;
  end if;
  v_env := jsonb_build_object('aviso_id', gen_random_uuid(), 'tipo', p_tipo, 'entidade_id', p_entidade,
           'seq', p_seq, 'vence_em', p_vence_em, 'enviado_em', interno.agora(),
           'dados', coalesce(p_dados, '{}'));
  -- só sai depois do commit (realtime.messages); transação desfeita não avisa ninguém
  perform realtime.send(v_env, 'aviso', 'usuario:' || p_usuario, true);
  insert into public.fila_push (aviso_id, usuario_id, tipo, envelope, vence_em, criado_em)
  values ((v_env ->> 'aviso_id')::uuid, p_usuario, p_tipo, v_env, p_vence_em, interno.agora());
end $$;
revoke all on function interno.avisar(uuid, text, uuid, bigint, timestamptz, jsonb)
  from public, anon, authenticated;

-- ── Acionar a Edge (pg_net: assíncrono, só depois do commit) ─────────────
-- URL e segredo no Vault. Sem eles (ex.: logo depois de um `db reset`, antes do
-- `npm run env:local`), não chama nada: a fila espera e o repescar-push manda depois.
create function interno.acionar_enviar_push() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_segredo text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'enviar_push_url';
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'enviar_push_segredo';
  if v_url is null or v_segredo is null then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
                        headers := jsonb_build_object('Content-Type', 'application/json',
                                                      'x-segredo', v_segredo),
                        timeout_milliseconds := 5000);
end $$;
revoke all on function interno.acionar_enviar_push() from public, anon, authenticated;

create function interno.fila_push_inserida() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform interno.acionar_enviar_push();
  return null;
end $$;
revoke all on function interno.fila_push_inserida() from public, anon, authenticated;

create trigger fila_push_enviar after insert on public.fila_push
  for each statement execute function interno.fila_push_inserida();

-- ── Service role: a Edge reivindica e marca ───────────────────────────────
-- Reivindica até p_limite avisos pendentes e não vencidos. Reivindicado há > 30 s
-- sem marca (a Edge morreu) volta para a fila. Leva o token do aparelho (null = sem token).
create function public.reivindicar_push(p_limite int default 50)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v jsonb;
begin
  with escolhidos as (
    select f.id from public.fila_push f
     where f.enviado_em is null and f.tentativas < 3 and f.vence_em > interno.agora()
       and (f.reivindicado_em is null or f.reivindicado_em < interno.agora() - interval '30 seconds')
     order by f.criado_em
     limit least(greatest(coalesce(p_limite, 50), 1), 200)
       for update skip locked),
  marcados as (
    update public.fila_push f set reivindicado_em = interno.agora()
      from escolhidos e where f.id = e.id
    returning f.id, f.usuario_id, f.tipo, f.envelope, f.vence_em)
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id, 'tipo', m.tipo, 'envelope', m.envelope, 'vence_em', m.vence_em,
           'token', t.token) order by m.id), '[]')
    into v
    from marcados m left join public.push_tokens t on t.usuario_id = m.usuario_id;
  return interno.ok(jsonb_build_object('avisos', v));
end $$;

-- p_ok: enviado. Erro `UNREGISTERED` (token morto) ou `sem_token`: final, apaga o token.
-- Outro erro: tentativas + 1 e volta para a fila (até 3).
create function public.marcar_push(p_id bigint, p_ok boolean, p_erro text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  f public.fila_push;
begin
  if p_ok then
    update public.fila_push set enviado_em = interno.agora(), erro = null
     where id = p_id and enviado_em is null returning * into f;
    return interno.ok();
  end if;
  if p_erro in ('UNREGISTERED', 'sem_token') then
    update public.fila_push set tentativas = 3, erro = p_erro, reivindicado_em = null
     where id = p_id returning * into f;
    if p_erro = 'UNREGISTERED' then
      delete from public.push_tokens where usuario_id = f.usuario_id;
    end if;
  else
    update public.fila_push set tentativas = tentativas + 1, erro = left(p_erro, 200),
           reivindicado_em = null
     where id = p_id;
  end if;
  return interno.ok();
end $$;
revoke all on function public.reivindicar_push(int) from public, anon, authenticated;
revoke all on function public.marcar_push(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.reivindicar_push(int) to service_role;
grant execute on function public.marcar_push(bigint, boolean, text) to service_role;

-- ── Repescar (cron 1 min): sobrou pendente há > 5 s e não vencido → chama a Edge de novo ──
create function interno.repescar_push() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.fila_push f
              where f.enviado_em is null and f.tentativas < 3 and f.vence_em > interno.agora()
                and f.criado_em < interno.agora() - interval '5 seconds'
                and (f.reivindicado_em is null or f.reivindicado_em < interno.agora() - interval '30 seconds')) then
    perform interno.acionar_enviar_push();
  end if;
end $$;
revoke all on function interno.repescar_push() from public, anon, authenticated;

select cron.schedule('repescar-push', '* * * * *', $$select interno.repescar_push()$$);
select cron.schedule('limpar-cron', '0 * * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '1 hour'$$);
