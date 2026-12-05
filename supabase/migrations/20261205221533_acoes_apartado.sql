-- PY-172 · acao_apartado completa (arq §4.2, §4.3; D-022, D-049, D-051, D-060)
-- "José no llegó" só grava os dados do toque (resultado `nao_chegou`); quem classifica
-- válido/inválido é a view do PY-221 (D-060). "No estaba" gera N faltas da passageira
-- (desconsideradas sem recibo, D-044). "No voy a poder pasar" → B10, sem falta (D-051).
-- A10 respondido: Sí → os puestos viram Ocupado. `sem_aproximacao` é v1.1.

alter table public.apartados
  add column ping_idade_no_toque_s int,   -- D-049: há quanto tempo o chofer não pingava no "José no llegó"
  drop constraint apartados_resultado_check,
  add constraint apartados_resultado_check check (resultado in
    ('subiu_chofer', 'subiu_passageiro', 'nao_estava', 'cancelado', 'nao_chegou',
     'nao_chegou_valido', 'nao_chegou_invalido', 'sem_aproximacao', 'chofer_nao_pode',
     'chofer_parou', 'vencido'));

-- ── fechar_apartado: + faltas de "No estaba" e os dados do toque no evento ─────
create or replace function interno.fechar_apartado(p_ap uuid, p_resultado text) returns void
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

  -- faltas: só registro, o fundador decide (D-022). N puestos = N faltas (D-016).
  if p_resultado = 'nao_estava' then
    insert into public.faltas (usuario_id, apartado_id, tipo, quantidade, desconsiderada)
    values (a.passageiro_id, a.id, 'nao_estava', a.puestos, a.sem_recibo);
  elsif p_resultado = 'nao_chegou_valido' then   -- v1.1 (na v1 a view do PY-221 classifica)
    insert into public.faltas (usuario_id, apartado_id, tipo, quantidade)
    values (a.chofer_id, a.id, 'nao_chegou', 1);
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
    else   -- cancelado, nao_chegou*, sem_aproximacao: o chofer vê só "María canceló" (D-049)
      perform interno.avisar(a.chofer_id, 'A5', a.id, a.seq, v_agora + interval '2 minutes',
                             jsonb_build_object('nome', v_nome_pass, 'puestos', a.puestos));
  end case;

  perform interno.registrar_evento('apartado_fechado', jsonb_build_object(
    'apartado_id', a.id, 'resultado', p_resultado, 'puestos', a.puestos,
    'menor_distancia_m', a.menor_distancia_m, 'dist_no_toque_m', a.dist_no_toque_m,
    'ping_idade_no_toque_s', a.ping_idade_no_toque_s,
    'trocou_sentido', a.trocou_sentido, 'sem_recibo', a.sem_recibo,
    'espera_s', extract(epoch from a.fechado_em - a.aceito_em)::int), null);
end $$;

-- ── acao_apartado (D-058): todas as ações da v1 ───────────────────────────
-- passageira: ja_subi · cancelar + nao_preciso · cancelar + nao_chegou
-- chofer:     subiu · nao_estava (só tolerancia_vencida) · nao_vou_poder_passar ·
--             vencido_si / vencido_no (A10: fechado vencido, sem resposta, ≤ 30 min)
create or replace function public.acao_apartado(p_apartado uuid, p_acao text, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_papel text := case when p_acao in ('ja_subi', 'cancelar') then 'passageiro'
                       when p_acao in ('subiu', 'nao_estava', 'nao_vou_poder_passar',
                                       'vencido_si', 'vencido_no') then 'chofer' end;
  v_agora timestamptz := interno.agora();
  v_uid uuid;
  v_sid uuid;
  v_n int;
  s public.sessoes_rodar;
  a public.apartados;
begin
  if v_papel is null then return interno.erro('invalido', '{"campo":"acao"}'); end if;
  if p_acao = 'cancelar' and (p_motivo is null or p_motivo not in ('nao_preciso', 'nao_chegou')) then
    return interno.erro('invalido', '{"campo":"motivo"}');
  end if;
  v_uid := interno.exigir(v_papel);

  select sessao_id into v_sid from public.apartados
   where id = p_apartado
     and (case v_papel when 'chofer' then chofer_id else passageiro_id end) = v_uid;
  if not found then return interno.erro('estado_mudou'); end if;
  select * into s from public.sessoes_rodar where id = v_sid for update;   -- 1º a sessão
  select * into a from public.apartados where id = p_apartado for update;  -- 2º o apartado

  -- A10 respondido (o apartado já está fechado como vencido)
  if p_acao in ('vencido_si', 'vencido_no') then
    if a.resultado is distinct from 'vencido' or a.resposta_vencido is not null
       or a.fechado_em < v_agora - interval '30 minutes' then
      return interno.erro('estado_mudou');
    end if;
    update public.apartados set resposta_vencido = case p_acao when 'vencido_si' then 'si' else 'no' end,
                                seq = seq + 1
     where id = a.id returning * into a;
    -- Sí: os puestos dela viram Ocupado (no máximo os que estão Libres agora)
    if p_acao = 'vencido_si' and s.estado = 'rodando' then
      v_n := least(a.puestos, s.livres);
      update public.sessoes_rodar set livres = livres - v_n, ocupados = ocupados + v_n, seq = seq + 1
       where id = s.id returning * into s;
    end if;
    perform interno.registrar_evento('vencido_resposta', jsonb_build_object(
      'apartado_id', a.id, 'resposta', a.resposta_vencido, 'puestos', a.puestos), v_uid);
    return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(a),
                                         'sessao', interno.sessao_json(s)));
  end if;

  if a.estado = 'fechado' then return interno.erro('estado_mudou'); end if;
  if p_acao = 'nao_estava' and a.estado <> 'tolerancia_vencida' then return interno.erro('estado_mudou'); end if;

  -- "José no llegó": guarda o que a regra de D-049 precisa, no instante do toque
  if p_acao = 'cancelar' and p_motivo = 'nao_chegou' then
    update public.apartados
       set dist_no_toque_m = distancia_atual_m,
           ping_idade_no_toque_s = extract(epoch from v_agora - coalesce(s.ultimo_ping_em, s.iniciou_em))::int
     where id = a.id;
  end if;

  perform interno.fechar_apartado(a.id, case
    when p_acao = 'ja_subi' then 'subiu_passageiro'
    when p_acao = 'subiu' then 'subiu_chofer'
    when p_acao = 'nao_estava' then 'nao_estava'
    when p_acao = 'nao_vou_poder_passar' then 'chofer_nao_pode'
    when p_motivo = 'nao_chegou' then 'nao_chegou'
    else 'cancelado' end);

  select * into a from public.apartados where id = p_apartado;
  if v_papel = 'chofer' then
    select * into s from public.sessoes_rodar where id = v_sid;
    return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(a),
                                         'sessao', interno.sessao_json(s)));
  end if;
  return interno.ok(jsonb_build_object('apartado', interno.apartado_para_passageiro(a)));
end $$;

-- O apartado visto pelo chofer ganha o resultado e a resposta ao A10 (retorno das ações)
create or replace function interno.apartado_para_chofer(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'nome', u.primeiro_nome, 'esquina_nome', a.esquina_nome, 'referencia', a.referencia,
    'puestos', a.puestos, 'estado', a.estado, 'resultado', a.resultado,
    'resposta_vencido', a.resposta_vencido, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'seq', a.seq)
    from (select 1) _ left join public.usuarios u on u.id = a.passageiro_id $$;
