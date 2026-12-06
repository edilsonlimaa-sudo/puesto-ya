-- PY-224/PY-115 (achado da trilha Passageiro) · cancelar_pedido grava o evento pedido_cancelado
-- (spec P4; arq §11.1: grava o servidor). Campos: pedido_id, chofer_id, entregue, segundos.

create or replace function public.cancelar_pedido(p_pedido uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_sid uuid;
  s public.sessoes_rodar;
  p public.pedidos;
begin
  select sessao_id into v_sid from public.pedidos where id = p_pedido and passageiro_id = v_uid;
  if not found then return interno.erro('estado_mudou'); end if;
  select * into s from public.sessoes_rodar where id = v_sid for update;
  select * into p from public.pedidos where id = p_pedido for update;
  if p.estado not in ('criado', 'entregue') then return interno.erro('estado_mudou'); end if;
  -- spec P4 / arq §11.1: o servidor grava (antes de mudar o estado, para saber se já tinha chegado)
  perform interno.registrar_evento('pedido_cancelado', jsonb_build_object(
    'pedido_id', p.id, 'chofer_id', p.chofer_id, 'entregue', p.estado = 'entregue',
    'segundos', round(extract(epoch from interno.agora() - p.criado_em))::int), v_uid);
  update public.pedidos set estado = 'cancelado', respondido_em = interno.agora(), seq = seq + 1
   where id = p.id returning * into p;
  update public.sessoes_rodar set seq = seq + 1 where id = v_sid;
  perform interno.avisar(p.chofer_id, 'A4', p.id, p.seq, interno.agora() + interval '10 seconds', '{}');
  return interno.ok(jsonb_build_object('pedido', interno.pedido_json(p)));
end $$;
