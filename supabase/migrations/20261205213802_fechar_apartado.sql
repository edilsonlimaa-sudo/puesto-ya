-- PY-107 · fechar_apartado, acao_apartado mínimo, chofer_parou e teto (arq §4.2, §4.3, §4.7; D-024, D-048)
-- Faltas (nao_estava, nao_chegou_valido) entram com a tabela no PY-170/172.

-- ── O apartado visto pela passageira (P5; também no estado_atual) ─────────
create function interno.apartado_para_passageiro(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'pedido_id', a.pedido_id, 'busca_id', a.busca_id, 'estado', a.estado,
    'resultado', a.resultado, 'puestos', a.puestos, 'esquina_nome', a.esquina_nome,
    'referencia', a.referencia, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'ultima_queda_em', a.ultima_queda_em,
    'ultimo_ping_em', s.ultimo_ping_em, 'aceito_em', a.aceito_em, 'fechado_em', a.fechado_em,
    'seq', a.seq, 'carro', interno.dados_do_carro(a.chofer_id, a.sessao_id))
    from public.sessoes_rodar s where s.id = a.sessao_id $$;

-- ── Todas as saídas do apartado (tabela da arq §4.3) ──────────────────────
-- Chamar com a sessão e o apartado travados (nessa ordem).
create function interno.fechar_apartado(p_ap uuid, p_resultado text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.apartados;
  v_agora timestamptz := interno.agora();
  v_subiu boolean := p_resultado in ('subiu_chofer', 'subiu_passageiro');
  v_nome_chofer text;
  v_nome_pass text;
begin
  select * into a from public.apartados where id = p_ap;
  if a.estado = 'fechado' then return; end if;   -- idempotente

  update public.apartados
     set estado = 'fechado', resultado = p_resultado, fechado_em = v_agora, seq = seq + 1
   where id = p_ap returning * into a;

  -- assentos: subiu → Ocupado; o resto → Libre (vencido nunca vira Ocupado sozinho)
  update public.sessoes_rodar
     set apartados_n = apartados_n - a.puestos,
         ocupados = ocupados + case when v_subiu then a.puestos else 0 end,
         livres   = livres   + case when v_subiu then 0 else a.puestos end,
         seq = seq + 1
   where id = a.sessao_id;

  if v_subiu then
    update public.buscas set encerrada_em = v_agora, encerrada_motivo = 'subiu'
     where id = a.busca_id and encerrada_em is null;
  end if;

  select primeiro_nome into v_nome_chofer from public.usuarios where id = a.chofer_id;
  select primeiro_nome into v_nome_pass from public.usuarios where id = a.passageiro_id;

  -- avisos (o texto é do app; aqui só o tipo e os dados)
  case p_resultado
    when 'subiu_chofer' then
      perform interno.avisar(a.passageiro_id, 'B8', a.id, a.seq, v_agora + interval '10 minutes',
                             jsonb_build_object('nome_chofer', v_nome_chofer));
    when 'subiu_passageiro' then
      perform interno.avisar(a.chofer_id, 'A8', a.id, a.seq, v_agora + interval '2 minutes',
                             jsonb_build_object('nome', v_nome_pass, 'puestos', a.puestos));
    when 'nao_estava' then
      perform interno.avisar(a.passageiro_id, 'B6', a.id, a.seq, v_agora + interval '10 minutes',
                             jsonb_build_object('nome_chofer', v_nome_chofer));
    when 'chofer_nao_pode' then
      perform interno.avisar(a.passageiro_id, 'B10', a.id, a.seq, v_agora + interval '10 minutes',
                             jsonb_build_object('nome_chofer', v_nome_chofer));
    when 'chofer_parou' then
      perform interno.avisar(a.passageiro_id, 'B7', a.id, a.seq, v_agora + interval '10 minutes',
                             jsonb_build_object('nome_chofer', v_nome_chofer));
    when 'vencido' then
      perform interno.avisar(a.passageiro_id, 'B9', a.id, a.seq, v_agora + interval '10 minutes',
                             jsonb_build_object('nome_chofer', v_nome_chofer));
      perform interno.avisar(a.chofer_id, 'A10', a.id, a.seq, v_agora + interval '30 minutes',
                             jsonb_build_object('nome', v_nome_pass, 'puestos', a.puestos));
    else   -- cancelado, nao_chegou_valido, nao_chegou_invalido, sem_aproximacao
      perform interno.avisar(a.chofer_id, 'A5', a.id, a.seq, v_agora + interval '2 minutes',
                             jsonb_build_object('nome', v_nome_pass, 'puestos', a.puestos));
  end case;

  perform interno.registrar_evento('apartado_fechado', jsonb_build_object(
    'apartado_id', a.id, 'resultado', p_resultado, 'puestos', a.puestos,
    'menor_distancia_m', a.menor_distancia_m, 'dist_no_toque_m', a.dist_no_toque_m,
    'trocou_sentido', a.trocou_sentido, 'sem_recibo', a.sem_recibo,
    'espera_s', extract(epoch from a.fechado_em - a.aceito_em)::int), null);
end $$;

-- ── acao_apartado (D-058): uma RPC para as ações dos dois papéis ──────────
-- Neste marco: ja_subi, cancelar + nao_preciso (passageira) e subiu (chofer).
-- nao_chegou, sem_aproximacao, nao_estava, nao_vou_poder_passar e vencido_si/no: PY-172.
create function public.acao_apartado(p_apartado uuid, p_acao text, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_papel text := case p_acao when 'ja_subi' then 'passageiro' when 'cancelar' then 'passageiro'
                              when 'subiu' then 'chofer' end;
  v_uid uuid;
  v_sid uuid;
  s public.sessoes_rodar;
  a public.apartados;
  v_resultado text;
begin
  if v_papel is null then return interno.erro('invalido', '{"campo":"acao"}'); end if;
  if p_acao = 'cancelar' and p_motivo is distinct from 'nao_preciso' then
    return interno.erro('invalido', '{"campo":"motivo"}');
  end if;
  v_uid := interno.exigir(v_papel);

  select sessao_id into v_sid from public.apartados
   where id = p_apartado
     and (case v_papel when 'chofer' then chofer_id else passageiro_id end) = v_uid;
  if not found then return interno.erro('estado_mudou'); end if;
  select * into s from public.sessoes_rodar where id = v_sid for update;   -- 1º a sessão
  select * into a from public.apartados where id = p_apartado for update;  -- 2º o apartado
  if a.estado = 'fechado' then return interno.erro('estado_mudou'); end if;

  v_resultado := case p_acao when 'ja_subi' then 'subiu_passageiro'
                             when 'subiu' then 'subiu_chofer'
                             else 'cancelado' end;
  perform interno.fechar_apartado(a.id, v_resultado);

  select * into a from public.apartados where id = p_apartado;
  if v_papel = 'chofer' then
    select * into s from public.sessoes_rodar where id = v_sid;
    return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(a),
                                         'sessao', interno.sessao_json(s)));
  end if;
  return interno.ok(jsonb_build_object('apartado', interno.apartado_para_passageiro(a)));
end $$;
grant execute on function public.acao_apartado(uuid, text, text) to authenticated;

-- ── encerrar_sessao: apartados ativos → chofer_parou (B7) ─────────────────
create or replace function interno.encerrar_sessao(p_sessao uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  r record;
begin
  update public.sessoes_rodar
     set estado = 'fora', terminou_em = interno.agora(), motivo_fim = p_motivo, seq = seq + 1
   where id = p_sessao and estado = 'rodando'
  returning * into s;
  if not found then return; end if;
  perform interno.pedido_chofer_saiu(p_sessao, 'deixou_de_rodar');
  for r in select id from public.apartados
            where sessao_id = p_sessao and estado <> 'fechado' order by id for update loop
    perform interno.fechar_apartado(r.id, 'chofer_parou');
  end loop;
  delete from public.posicoes_chofer where sessao_id = p_sessao;
  perform interno.registrar_evento('rodar_fim', jsonb_build_object(
    'motivo', p_motivo,
    'duracao_s', extract(epoch from s.terminou_em - s.iniciou_em)::int,
    'pedidos_recebidos', s.pedidos_recebidos,
    'turno_sem_pedidos', s.pedidos_recebidos = 0), s.chofer_id);
end $$;

-- ── Passo 6 do cron: teto de 10 min, só enquanto o carro não chegou (D-048) ──
create function interno.prazo_vencer(p_ap uuid, p_sessao uuid, p_estados text[]) returns void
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
  perform interno.fechar_apartado(a.id, 'vencido');
end $$;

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

  -- 3 a 5) chegada e tolerância: PY-171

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

revoke all on function interno.apartado_para_passageiro(public.apartados), interno.fechar_apartado(uuid, text),
  interno.prazo_vencer(uuid, uuid, text[]) from public, anon, authenticated;
