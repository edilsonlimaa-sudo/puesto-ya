-- PY-024 parte FCM · envio a seco marcado (D-064): no modo local sem conta de serviço a Edge
-- não fala com o FCM, escreve no log e marca `simulado`. Com a chave, simulado fica false.
-- Erro temporário (FCM 5xx, 429, OAuth) espera 30 s antes de voltar: a volta seguinte da mesma
-- chamada da Edge não gasta as 3 tentativas no mesmo segundo; o repescar-push manda de novo.

alter table public.fila_push add column simulado boolean not null default false;

drop function public.marcar_push(bigint, boolean, text);
create function public.marcar_push(p_id bigint, p_ok boolean, p_erro text default null,
                                   p_simulado boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  f public.fila_push;
begin
  if p_ok then
    update public.fila_push set enviado_em = interno.agora(), erro = null,
                                simulado = coalesce(p_simulado, false)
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
           reivindicado_em = interno.agora()   -- volta em 30 s (regra do reivindicar_push)
     where id = p_id;
  end if;
  return interno.ok();
end $$;
revoke all on function public.marcar_push(bigint, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.marcar_push(bigint, boolean, text, boolean) to service_role;
