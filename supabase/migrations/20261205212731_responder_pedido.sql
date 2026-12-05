-- PY-103 · recibo e responder_pedido (arq §4.2, §4.3, §4.5; D-019, D-028, D-055)
-- Ordem das travas, sempre: sessão do chofer → pedido → apartado.

-- avisar: os códigos são os da spec §3 (B3 tem a e b; B2 saiu com D-052; A0/A1 são locais)
create or replace function interno.avisar(p_usuario uuid, p_tipo text, p_entidade uuid, p_seq bigint,
                                          p_vence_em timestamptz, p_dados jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_env jsonb;
begin
  if p_usuario is null then return; end if;                 -- conta apagada
  if p_tipo is null or p_tipo not in ('A2','A3','A4','A5','A6','A7','A8','A9','A10','A11',
                                      'B1','B3a','B3b','B4','B5','B6','B7','B8','B9','B10') then
    raise exception 'tipo de aviso desconhecido: %', p_tipo;
  end if;
  v_env := jsonb_build_object('aviso_id', gen_random_uuid(), 'tipo', p_tipo, 'entidade_id', p_entidade,
           'seq', p_seq, 'vence_em', p_vence_em, 'enviado_em', interno.agora(),
           'dados', coalesce(p_dados, '{}'));
  perform realtime.send(v_env, 'aviso', 'usuario:' || p_usuario, true);
  insert into public.fila_push (aviso_id, usuario_id, tipo, envelope, vence_em, criado_em)
  values ((v_env ->> 'aviso_id')::uuid, p_usuario, p_tipo, v_env, p_vence_em, interno.agora());
end $$;

-- ── Ajudantes ─────────────────────────────────────────────────────────────
create function interno.segundos_desde(p_ts timestamptz) returns numeric
language sql stable set search_path = '' as $$
  select round(extract(epoch from interno.agora() - p_ts)::numeric, 1) $$;

-- Há outro carro para esta busca agora? (B3a/B3b: "Hay otro carro cerca"; D-029)
create function interno.tem_proximo(p public.pedidos) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from interno.candidatos(p.busca_id, p.cuantos) x
                  where x.chofer_id is distinct from p.chofer_id) $$;

-- O carro, para o passageiro depois do Sí (B1, P5). Sem estrelas (v1.1, D-047).
create function interno.dados_do_carro(p_chofer uuid, p_sessao uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'chofer_id', p_chofer, 'nome_chofer', u.primeiro_nome,
    'modelo', c.modelo, 'cor', c.cor, 'placa', c.placa,
    'ponta_origem', case s.sentido when 'a' then s.ponta_b else s.ponta_a end,
    'ponta_destino', case s.sentido when 'a' then s.ponta_a else s.ponta_b end)
    from public.sessoes_rodar s
    left join public.usuarios u on u.id = p_chofer
    left join public.carros c on c.chofer_id = p_chofer
   where s.id = p_sessao $$;

-- O apartado visto pelo chofer: só aqui aparece o primeiro nome da passageira (D-019)
create function interno.apartado_para_chofer(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'nome', u.primeiro_nome, 'esquina_nome', a.esquina_nome, 'referencia', a.referencia,
    'puestos', a.puestos, 'estado', a.estado, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'seq', a.seq)
    from (select 1) _ left join public.usuarios u on u.id = a.passageiro_id $$;

-- Mais um silêncio (sem_resposta/sem_recibo). No 3º: A9 "¿Sigues rodando?" e zera.
-- Chamar com a sessão travada.
create function interno.contar_silencio(p_sessao uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
begin
  update public.sessoes_rodar set silencios_seguidos = silencios_seguidos + 1, seq = seq + 1
   where id = p_sessao returning * into s;
  if s.silencios_seguidos >= interno.param('silencios_para_sigues') then
    update public.sessoes_rodar set silencios_seguidos = 0 where id = p_sessao;
    perform interno.avisar(s.chofer_id, 'A9', s.id, s.seq, interno.agora() + interval '10 minutes',
                           '{"motivo":"silencios"}');
  end if;
end $$;

-- Pedido vencido (cron, ou a RPC que chegou depois do prazo). Chamar com sessão e pedido travados.
--   criado   → sem_recibo + chofer sem sinal até o próximo ping (não sai da busca, D-055)
--   entregue → sem_resposta (sai desta busca, D-055)
create function interno.vencer_pedido(p_ses public.sessoes_rodar, p_ped public.pedidos) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.pedidos;
  v_resultado text := case p_ped.estado when 'criado' then 'sem_recibo' else 'sem_resposta' end;
begin
  if p_ped.estado not in ('criado', 'entregue') then return; end if;
  update public.pedidos set estado = v_resultado, seq = seq + 1 where id = p_ped.id returning * into p;
  if v_resultado = 'sem_recibo' then
    update public.sessoes_rodar set sem_sinal_forcado = true where id = p_ses.id;
  end if;
  perform interno.contar_silencio(p_ses.id);
  perform interno.avisar(p.chofer_id, 'A3', p.id, p.seq, interno.agora() + interval '10 seconds', '{}');
  perform interno.avisar(p.passageiro_id, 'B3b', p.id, p.seq, interno.agora() + interval '2 minutes',
          jsonb_build_object('motivo', v_resultado, 'tem_proximo', interno.tem_proximo(p),
                             'nome_chofer', (select primeiro_nome from public.usuarios where id = p.chofer_id)));
  perform interno.registrar_evento('pedido_resposta', jsonb_build_object(
    'pedido_id', p.id, 'resultado', v_resultado,
    'segundos', interno.segundos_desde(coalesce(p.recibo_em, p.criado_em)),
    'livres_no_momento', p_ses.livres, 'repostado', p.repostado_em is not null), p.chofer_id);
end $$;

-- ── recibo: um só, por tipo (D-058) ───────────────────────────────────────
-- `pedido` (chofer, A2): criado e no prazo → entregue; o prazo da resposta passa a
--   recibo + pedido_resposta_s + pedido_folga_s. Segundo recibo só devolve o prazo.
-- `chegada` (passageiro, B5): chegando → tolerancia (D-037, D-044).
create function public.recibo(p_tipo text, p_id uuid, p_canal text)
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
           tolerancia_fim = v_agora + make_interval(secs => interno.param('tolerancia_s'))
     where id = p_id returning * into a;
    perform interno.registrar_evento('tolerancia_inicio', jsonb_build_object(
      'apartado_id', a.id, 'com_recibo', true,
      'latencia_recibo_ms', round(extract(epoch from v_agora - a.chegou_em) * 1000)::int), v_uid);
    return interno.ok(jsonb_build_object('estado', a.estado, 'tolerancia_fim', a.tolerancia_fim));
  end if;

  return interno.erro('invalido', '{"campo":"tipo"}');
end $$;
grant execute on function public.recibo(text, uuid, text) to authenticated;

-- ── responder_pedido (pseudocódigo da arq §4.5) ───────────────────────────
create function public.responder_pedido(p_pedido uuid, p_resposta text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_agora timestamptz := interno.agora();
  v_sid uuid;
  v_ses public.sessoes_rodar;
  v_ped public.pedidos;
  v_b public.buscas;
  v_ap public.apartados;
  v_d int;
  v_resultado text;
begin
  if p_resposta is null or p_resposta not in ('si', 'no') then
    return interno.erro('invalido', '{"campo":"resposta"}');
  end if;
  select sessao_id into v_sid from public.pedidos where id = p_pedido and chofer_id = v_uid;
  if not found then return interno.erro('estado_mudou'); end if;

  select * into v_ses from public.sessoes_rodar where id = v_sid for update;   -- 1º a sessão
  select * into v_ped from public.pedidos where id = p_pedido for update;      -- 2º o pedido

  if v_ped.estado not in ('criado', 'entregue') then
    return interno.erro(case when v_ped.estado in ('sem_resposta', 'sem_recibo') then 'vencido' else 'estado_mudou' end);
  end if;
  -- venceu e o cron ainda não passou: fecha aqui (o servidor é dono do prazo)
  if v_agora > v_ped.expira_em then
    perform interno.vencer_pedido(v_ses, v_ped);
    return interno.erro('vencido');   -- "Se te pasó este pedido."
  end if;
  -- responder antes do recibo vale como recibo (o toque prova que chegou)
  if v_ped.recibo_em is null then
    update public.pedidos set recibo_em = v_agora, recibo_canal = 'resposta' where id = p_pedido
    returning * into v_ped;
  end if;

  if p_resposta = 'no' then
    v_resultado := 'recusado';
  elsif v_ses.estado <> 'rodando' then
    return interno.erro('estado_mudou');
  elsif v_ses.livres < v_ped.cuantos then
    v_resultado := 'sem_puestos';
  end if;

  if v_resultado is not null then   -- No, ou Sí sem puestos livres
    update public.pedidos set estado = v_resultado, respondido_em = v_agora, seq = seq + 1
     where id = p_pedido returning * into v_ped;
    update public.sessoes_rodar set silencios_seguidos = 0, seq = seq + 1 where id = v_sid;
    perform interno.avisar(v_ped.passageiro_id, 'B3a', v_ped.id, v_ped.seq, v_agora + interval '2 minutes',
            jsonb_build_object('motivo', v_resultado, 'tem_proximo', interno.tem_proximo(v_ped),
                               'nome_chofer', (select primeiro_nome from public.usuarios where id = v_uid)));
    perform interno.registrar_evento('pedido_resposta', jsonb_build_object(
      'pedido_id', v_ped.id, 'resultado', v_resultado, 'segundos', interno.segundos_desde(v_ped.recibo_em),
      'livres_no_momento', v_ses.livres, 'repostado', v_ped.repostado_em is not null), v_uid);
    return case v_resultado when 'recusado' then interno.ok() else interno.erro('sem_puestos') end;
  end if;

  -- Sí
  select * into v_b from public.buscas where id = v_ped.busca_id;
  select round(extensions.st_distance(pc.geo, v_b.esquina))::int into v_d
    from public.posicoes_chofer pc where pc.sessao_id = v_sid;
  v_d := coalesce(v_d, v_ped.distancia_m);

  insert into public.apartados (pedido_id, busca_id, passageiro_id, chofer_id, sessao_id, puestos,
         esquina, esquina_nome, referencia, estado, aceito_em, teto_em, nasceu_perto, perto_em,
         distancia_atual_m, menor_distancia_m, marco_queda_m, ultima_queda_em)
  values (v_ped.id, v_b.id, v_ped.passageiro_id, v_uid, v_sid, v_ped.cuantos,
          v_b.esquina, v_b.esquina_nome, v_b.referencia,
          case when v_d <= 400 then 'perto' else 'ativo' end,
          v_agora, v_agora + make_interval(mins => interno.param('apartado_max_min')::int),
          v_d <= 400, case when v_d <= 400 then v_agora end, v_d, v_d, v_d, v_agora)
  returning * into v_ap;

  update public.pedidos set estado = 'aceito', respondido_em = v_agora, apartado_id = v_ap.id, seq = seq + 1
   where id = p_pedido returning * into v_ped;
  update public.sessoes_rodar
     set livres = livres - v_ped.cuantos, apartados_n = apartados_n + v_ped.cuantos,
         silencios_seguidos = 0, seq = seq + 1
   where id = v_sid;

  perform interno.avisar(v_ped.passageiro_id, 'B1', v_ap.id, v_ap.seq, v_agora + interval '5 minutes',
          interno.dados_do_carro(v_uid, v_sid) || jsonb_build_object('pedido_id', v_ped.id));
  perform interno.registrar_evento('pedido_resposta', jsonb_build_object(
    'pedido_id', v_ped.id, 'resultado', 'aceito', 'segundos', interno.segundos_desde(v_ped.recibo_em),
    'livres_no_momento', v_ses.livres, 'repostado', v_ped.repostado_em is not null), v_uid);
  return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(v_ap)));
end $$;
grant execute on function public.responder_pedido(uuid, text) to authenticated;

revoke all on function interno.segundos_desde(timestamptz), interno.tem_proximo(public.pedidos),
  interno.dados_do_carro(uuid, uuid), interno.apartado_para_chofer(public.apartados),
  interno.contar_silencio(uuid), interno.vencer_pedido(public.sessoes_rodar, public.pedidos)
  from public, anon, authenticated;
