-- PY-205 · apagar conta (arq §4.2; spec C6, §7.3; exigido pela Play)
-- "Qué borramos: tu nombre, tu teléfono y tu carro. Los registros de uso quedan sin tus datos
-- y se borran solos a los 90 días." Apagar auth.users leva usuarios → carros, push_tokens,
-- faltas em cascata; o resto (buscas, pedidos, apartados, sessões, reports) fica com o id nulo.

-- Algo pendente impede apagar (C6: "Primero termina lo que tienes pendiente.")
create function interno.tem_pendencia(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sessoes_rodar where chofer_id = p_uid and estado = 'rodando')
      or exists (select 1 from public.pedidos where (passageiro_id = p_uid or chofer_id = p_uid)
                                               and estado in ('criado', 'entregue'))
      or exists (select 1 from public.apartados where (passageiro_id = p_uid or chofer_id = p_uid)
                                                 and estado <> 'fechado') $$;

-- Apaga sem conferir pendência: quem chama confere.
create function interno.apagar_conta_por_id(p_uid uuid, p_origem text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_tel text;
  v_papel text;
begin
  select telefone, papel into v_tel, v_papel from public.usuarios where id = p_uid;
  update public.eventos set usuario_id = null where usuario_id = p_uid;
  delete from public.otp_envios where telefone = v_tel;
  delete from auth.users where id = p_uid;   -- cascata: usuarios, carros, push_tokens, faltas
  -- direto, sem registrar_evento (que usaria o auth.uid() de quem acabou de ser apagado)
  insert into public.eventos (tipo, ts, usuario_id, papel, dados)
  values ('conta_apagada', interno.agora(), null, v_papel, jsonb_build_object('origem', p_origem));
end $$;

-- C6 › Borrar mi cuenta. Suspenso também pode apagar.
create function public.apagar_conta() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null, true);
begin
  if interno.tem_pendencia(v_uid) then return interno.erro('rodando'); end if;
  perform interno.apagar_conta_por_id(v_uid, 'app');
  return interno.ok();
end $$;
grant execute on function public.apagar_conta() to authenticated;

-- K-9 (Studio): pedido por WhatsApp do próprio número (spec §7.3)
create function interno.apagar_conta_por_telefone(p_telefone text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
begin
  select id into v_uid from public.usuarios where telefone = p_telefone;
  if v_uid is null then return 'Nenhuma conta com esse telefone (use +58…).'; end if;
  if interno.tem_pendencia(v_uid) then
    return 'A conta está rodando ou com pedido/apartado aberto. Tente de novo mais tarde.';
  end if;
  perform interno.apagar_conta_por_id(v_uid, 'whatsapp');
  return 'Conta apagada.';
end $$;

revoke all on function interno.tem_pendencia(uuid), interno.apagar_conta_por_id(uuid, text),
  interno.apagar_conta_por_telefone(text) from public, anon, authenticated;
