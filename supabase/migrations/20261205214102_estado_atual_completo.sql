-- PY-108 · estado_atual completo (arq §4.2; spec §1.4): pedido, apartado(s), com_viagens,
-- e a sessão com o último ping há > 30 min é encerrada (`sem_ping`) antes de responder.
-- Deixa de ser `stable`: pode encerrar a sessão.

-- O pedido visto pelo chofer (CH2): o mesmo do A2, sem o nome da passageira (D-019)
create function interno.pedido_para_chofer(p public.pedidos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select interno.dados_a2(p) || jsonb_build_object(
    'id', p.id, 'estado', p.estado, 'expira_em', p.expira_em, 'recibo_em', p.recibo_em,
    'repostado', p.repostado_em is not null, 'seq', p.seq) $$;
revoke all on function interno.pedido_para_chofer(public.pedidos) from public, anon, authenticated;

create or replace function public.estado_atual(p_com_viagens boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null, true);
  u public.usuarios;
  c public.carros;
  s public.sessoes_rodar;
  b public.buscas;
  p public.pedidos;
  a public.apartados;
  v_apartados jsonb := '[]';
  v_estado jsonb;
begin
  select * into u from public.usuarios where id = v_uid;
  select * into c from public.carros where chofer_id = v_uid;

  if u.papel = 'chofer' then
    select * into s from public.sessoes_rodar x where x.chofer_id = v_uid
     order by (x.estado = 'rodando') desc, x.iniciou_em desc limit 1;
    -- spec §1.4 item 6: último ping há > 30 min → já está fora (CH1 com a faixa)
    if s.estado = 'rodando'
       and coalesce(s.ultimo_ping_em, s.iniciou_em) < interno.agora() - interval '30 minutes' then
      perform interno.encerrar_sessao(s.id, 'sem_ping');
      select * into s from public.sessoes_rodar where id = s.id;
    end if;
    if s.estado = 'rodando' then
      select * into p from public.pedidos x
       where x.sessao_id = s.id and x.estado in ('criado', 'entregue');
      select coalesce(jsonb_agg(interno.apartado_para_chofer(x) order by x.aceito_em), '[]') into v_apartados
        from public.apartados x where x.sessao_id = s.id and x.estado <> 'fechado';
    end if;
  else
    select * into b from public.buscas x where x.passageiro_id = v_uid and x.encerrada_em is null;
    select * into p from public.pedidos x where x.passageiro_id = v_uid and x.estado in ('criado', 'entregue');
    select * into a from public.apartados x where x.passageiro_id = v_uid and x.estado <> 'fechado';
  end if;

  v_estado := jsonb_build_object(
    'usuario', jsonb_build_object(
      'id', u.id, 'telefone', u.telefone, 'nome', u.primeiro_nome,
      'papel', u.papel, 'suspenso', u.suspenso),
    'cadastro', case
      when u.papel is null or u.primeiro_nome is null or u.termos_aceitos_em is null then 'C3'
      when u.papel = 'chofer' and c.chofer_id is null then 'C4'
      else 'completo' end,
    'carro', case when c.chofer_id is null then null else jsonb_build_object(
      'modelo', c.modelo, 'cor', c.cor, 'placa', c.placa, 'puestos', c.puestos_total) end,
    'sessao', case when s.id is null then null else interno.sessao_json(s) end,
    -- pedido aberto: passageira → P4; chofer → CH2
    'pedido', case when p.id is null then null
                   when u.papel = 'chofer' then interno.pedido_para_chofer(p)
                   else interno.pedido_json(p) end,
    -- passageira: o apartado ativo (P5)
    'apartado', case when a.id is null then null else interno.apartado_para_passageiro(a) end,
    'busca', case when b.id is null then null else jsonb_build_object(
      'id', b.id, 'ponta', b.ponta, 'esquina_nome', b.esquina_nome, 'referencia', b.referencia) end,
    -- chofer: apartados ativos da sessão (cartões "Te espera María" da CH3)
    'apartados', v_apartados);

  if p_com_viagens then   -- C6 › Reportar un viaje de hoy: apartados das últimas 24 h
    v_estado := v_estado || jsonb_build_object('viagens', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'apartado_id', x.id, 'aceito_em', x.aceito_em, 'fechado_em', x.fechado_em,
               'resultado', x.resultado, 'esquina_nome', x.esquina_nome,
               'nome', o.primeiro_nome) order by x.aceito_em desc), '[]')
        from public.apartados x
        left join public.usuarios o
          on o.id = case when u.papel = 'chofer' then x.passageiro_id else x.chofer_id end
       where (x.chofer_id = v_uid or x.passageiro_id = v_uid)
         and x.aceito_em > interno.agora() - interval '24 hours'));
  end if;

  return interno.ok(v_estado);
end $$;

-- interno.erro junta o estado_atual, que agora pode encerrar a sessão: deixa de ser stable
alter function interno.erro(text, jsonb) volatile;
