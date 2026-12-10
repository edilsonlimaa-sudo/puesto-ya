-- PY-335 · D-089: chegada pelo [Llegué] do chofer, sem cronômetro e sem faltas.
-- (1) O GPS não inicia mais nada a 150 m: saem o estado `chegando`, a tolerância
--     (`tolerancia`/`tolerancia_vencida`), o B5 "tienes 1 minuto", o A6, o A7, o recibo da
--     chegada, a regra dos 30 s e os passos 3–5 do cron.
-- (2) `llegue(p_apartado)`: o chofer a ≤ `llegue_max_m` do pino → estado `chegou` + B5
--     "José llegó" (com o carro). Sai o [Aquí estoy] (RPC `aqui_estoy`, B11).
-- (3) Depois do Llegué, "No estaba" e "Se montó" valem na hora: quanto esperar é do chofer.
-- (4) Depois do Llegué, se o carro se afasta mais que `saida_apos_llegue_m` do pino sem marcar
--     nada, o apartado fecha como `chofer_saiu`: A10 "¿Se montó María?" ao chofer, sem push a ela.
-- (5) Sem faltas: saem a tabela `faltas`, a view `painel.faltas_chofer` e os dados do toque de
--     D-049. "José no llegó" continua como resultado `nao_chegou`, só para métrica.

-- ── parâmetros ─────────────────────────────────────────────────────────────────
delete from public.parametros_ponta where chave in ('chegada_m', 'tolerancia_s', 'vencer_apos_tolerancia_min');
delete from public.parametros where chave in ('chegada_m', 'tolerancia_s', 'vencer_apos_tolerancia_min');
insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('llegue_max_m',        250, 100,  400, '[Llegué] só a esta distância do pino, ou menos (D-089)'),
  ('saida_apos_llegue_m', 400, 200, 2000, 'Depois do Llegué, afastou mais que isso: fecha como chofer_saiu (D-089)')
on conflict (chave) do nothing;
update public.parametros set descricao = 'Teto do apartado até o Llegué (D-048, D-075, D-089)'
 where chave = 'apartado_max_min';

-- ── faltas: fora (D-089) ─────────────────────────────────────────────────────────
drop view if exists painel.faltas_chofer;
drop table if exists public.faltas;

-- ── código de erro novo: `longe` ([Llegué] longe demais do pino) ───────────────────
create or replace function interno.erro(p_codigo text, p_dados jsonb default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if p_codigo not in ('vencido', 'estado_mudou', 'indisponivel', 'muito_perto', 'sem_puestos',
                      'tem_apartados', 'em_movimento', 'rodando', 'texto_bloqueado', 'limite',
                      'invalido', 'suspenso', 'ja_reportado',
                      'nao_aprovado', 'cedula_em_uso',
                      'longe') then                                       -- PY-335
    raise exception 'código de erro desconhecido: %', p_codigo;   -- lista da arq §4.1
  end if;
  v := jsonb_build_object('ok', false, 'erro', p_codigo, 'agora', interno.agora())
       || coalesce(p_dados, '{}');
  if exists (select 1 from public.usuarios u where u.id = auth.uid()) then
    v := v || jsonb_build_object('estado', public.estado_atual(false));
  end if;
  return v;
end $$;

-- ── RPCs e funções que saem ─────────────────────────────────────────────────────
drop function if exists public.aqui_estoy(uuid);
drop function if exists interno.prazo_chegando(uuid, uuid);
drop function if exists interno.prazo_fim_tolerancia(uuid, uuid);

-- ── apartados: estados novos ──────────────────────────────────────────────────────
-- Os abertos em chegando/tolerância viram `chegou` (o carro já estava na esquina).
alter table public.apartados drop constraint apartados_estado_check;
update public.apartados set estado = 'chegou', seq = seq + 1
 where estado in ('chegando', 'tolerancia', 'tolerancia_vencida');
alter table public.apartados
  add constraint apartados_estado_check check (estado in ('ativo', 'perto', 'chegou', 'fechado')),
  drop constraint apartados_resultado_check,
  add constraint apartados_resultado_check check (resultado in
    ('subiu_chofer', 'subiu_passageiro', 'nao_estava', 'cancelado', 'nao_chegou',
     'nao_chegou_valido', 'nao_chegou_invalido', 'sem_aproximacao', 'chofer_nao_pode',
     'chofer_parou', 'vencido', 'chofer_saiu'));
drop index if exists public.apartados_chegando;
alter table public.apartados
  drop column tolerancia_fim,          -- leva o check e o índice apartados_tol junto
  drop column recibo_150_em,
  drop column sem_recibo,
  drop column aqui_estoy_em,
  drop column dist_no_toque_m,
  drop column ping_idade_no_toque_s;
comment on column public.apartados.chegou_em is 'Quando o chofer apertou [Llegué] (D-089)';
comment on column public.apartados.teto_em is 'aceito + apartado_max_min: vale só até o Llegué (D-048, D-089)';

-- ── embarque: perto ou chegou, até 5 min depois do mais tardio dos dois ───────────
create or replace function interno.embarque_ate(a public.apartados) returns timestamptz
language sql stable set search_path = '' as $$
  select case when a.estado in ('perto', 'chegou')
              then greatest(a.perto_em, a.chegou_em) + interval '5 minutes' end $$;

create or replace function interno.sessao_em_embarque(p_sessao uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.apartados a
                  where a.sessao_id = p_sessao and a.estado in ('perto', 'chegou')
                    and interno.embarque_ate(a) > interno.agora()) $$;

-- ── o apartado visto pelos dois: sem tolerância; o chofer recebe `pode_llegar` ────
create or replace function interno.apartado_para_chofer(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'nome', u.primeiro_nome, 'esquina_nome', a.esquina_nome, 'referencia', a.referencia,
    'puestos', a.puestos, 'estado', a.estado, 'resultado', a.resultado,
    'resposta_vencido', a.resposta_vencido, 'distancia_m', a.distancia_atual_m,
    'chegou_em', a.chegou_em, 'seq', a.seq,
    'pode_llegar', a.estado in ('ativo', 'perto') and a.distancia_atual_m is not null
                   and a.distancia_atual_m <= interno.param('llegue_max_m'),
    'lat', round(extensions.st_y(coalesce(a.esquina_exata, a.esquina)::extensions.geometry)::numeric, 6),
    'lng', round(extensions.st_x(coalesce(a.esquina_exata, a.esquina)::extensions.geometry)::numeric, 6),
    'embarque_ate', interno.embarque_ate(a),
    'foto', interno.foto_no_apartado(a, a.passageiro_id))
    from (select 1) _ left join public.usuarios u on u.id = a.passageiro_id $$;

create or replace function interno.apartado_para_passageiro(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'pedido_id', a.pedido_id, 'busca_id', a.busca_id, 'estado', a.estado,
    'resultado', a.resultado, 'puestos', a.puestos, 'esquina_nome', a.esquina_nome,
    'referencia', a.referencia, 'distancia_m', a.distancia_atual_m,
    'chegou_em', a.chegou_em, 'ultima_queda_em', a.ultima_queda_em,
    'ultimo_ping_em', s.ultimo_ping_em, 'aceito_em', a.aceito_em, 'fechado_em', a.fechado_em,
    'seq', a.seq, 'carro', interno.dados_do_carro(a.chofer_id, a.sessao_id),
    'embarque_ate', interno.embarque_ate(a),
    'codigo', interno.codigo_viagem(a.id),
    'foto_chofer', interno.foto_no_apartado(a, a.chofer_id))
    from public.sessoes_rodar s where s.id = a.sessao_id $$;

-- ── avisar: sem A6, A7 e B11 ──────────────────────────────────────────────────────
create or replace function interno.avisar(p_usuario uuid, p_tipo text, p_entidade uuid, p_seq bigint,
                                          p_vence_em timestamptz, p_dados jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_env jsonb;
  v_dados jsonb := coalesce(p_dados, '{}');
begin
  if p_usuario is null then return; end if;                 -- conta apagada
  if p_tipo is null or p_tipo not in ('A2','A3','A4','A5','A8','A9','A10','A11','A12','A13','A14',
                                      'B1','B3a','B3b','B4','B5','B6','B7','B8','B9','B10',
                                      'B12','B13') then
    raise exception 'tipo de aviso desconhecido: %', p_tipo;
  end if;
  if p_tipo = 'A2' then
    v_dados := v_dados || coalesce((select interno.sinais_passageira(p.passageiro_id)
                                      from public.pedidos p where p.id = p_entidade), '{}');
  end if;
  v_env := jsonb_build_object('aviso_id', gen_random_uuid(), 'tipo', p_tipo, 'entidade_id', p_entidade,
           'seq', p_seq, 'vence_em', p_vence_em, 'enviado_em', interno.agora(),
           'dados', v_dados);
  perform realtime.send(v_env, 'aviso', 'usuario:' || p_usuario, true);
  insert into public.fila_push (aviso_id, usuario_id, tipo, envelope, vence_em, criado_em)
  values ((v_env ->> 'aviso_id')::uuid, p_usuario, p_tipo, v_env, p_vence_em, interno.agora());
end $$;

-- ── [Llegué] ───────────────────────────────────────────────────────────────────
create function public.llegue(p_apartado uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_agora timestamptz := interno.agora();
  v_sid uuid;
  s public.sessoes_rodar;
  a public.apartados;
begin
  select sessao_id into v_sid from public.apartados where id = p_apartado and chofer_id = v_uid;
  if not found then return interno.erro('estado_mudou'); end if;
  select * into s from public.sessoes_rodar where id = v_sid for update;   -- 1º a sessão
  select * into a from public.apartados where id = p_apartado for update;  -- 2º o apartado
  if a.estado = 'chegou' then                                               -- idempotente
    return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(a)));
  end if;
  if a.estado not in ('ativo', 'perto') then return interno.erro('estado_mudou'); end if;
  if a.distancia_atual_m is null or a.distancia_atual_m > interno.param('llegue_max_m') then
    -- H-20: medir se os 250 m estão certos (o GPS ruim recusa quem já chegou?)
    perform interno.registrar_evento('llegue_recusado', jsonb_build_object(
      'apartado_id', a.id, 'motivo', 'longe', 'distancia_m', a.distancia_atual_m), v_uid);
    return interno.erro('longe');
  end if;

  update public.apartados
     set estado = 'chegou', chegou_em = v_agora, perto_em = coalesce(perto_em, v_agora), seq = seq + 1
   where id = a.id returning * into a;
  -- sem prazo do app: vale até o apartado fechar (o envelope some com o seq novo)
  perform interno.avisar(a.passageiro_id, 'B5', a.id, a.seq, v_agora + interval '30 minutes',
                         interno.dados_do_carro(a.chofer_id, a.sessao_id));
  perform interno.registrar_evento('apartado_llegue', jsonb_build_object(
    'apartado_id', a.id, 'distancia_m', a.distancia_atual_m,
    'espera_ate_llegue_s', extract(epoch from v_agora - a.aceito_em)::int), v_uid);
  return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(a)));
end $$;
revoke all on function public.llegue(uuid) from public, anon;
grant execute on function public.llegue(uuid) to authenticated;

-- ── recibo: só o do pedido (o da chegada saiu com a tolerância) ─────────────────────
create or replace function public.recibo(p_tipo text, p_id uuid, p_canal text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_agora timestamptz := interno.agora();
  v_sid uuid;
  p public.pedidos;
  s public.sessoes_rodar;
begin
  if p_canal is null or p_canal not in ('realtime', 'push') then
    return interno.erro('invalido', '{"campo":"canal"}');
  end if;
  if p_tipo is distinct from 'pedido' then
    return interno.erro('invalido', '{"campo":"tipo"}');
  end if;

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
end $$;

-- ── ping, passo 7: perto a 400 m; depois do Llegué, afastou demais → chofer_saiu ─────
create or replace function interno.ping_apartado(p_ap uuid, p_geo extensions.geography, p_lat double precision,
                                                 p_lng double precision, p_agora timestamptz, p_ponta text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.apartados;
  v_d int;
  v_queda boolean;
  v_nome_chofer text;
begin
  select * into a from public.apartados where id = p_ap for update;
  if a.estado = 'fechado' then return; end if;

  v_d := round(extensions.st_distance(p_geo, a.esquina))::int;
  -- D-048: nova queda quando chega 50 m mais perto que o último marco
  v_queda := a.marco_queda_m is null or v_d <= a.marco_queda_m - 50;
  update public.apartados
     set distancia_atual_m = v_d,
         menor_distancia_m = least(coalesce(menor_distancia_m, v_d), v_d),
         marco_queda_m   = case when v_queda then v_d else marco_queda_m end,
         ultima_queda_em = case when v_queda then p_agora else ultima_queda_em end
   where id = p_ap returning * into a;

  if a.estado = 'chegou' and v_d > interno.param('saida_apos_llegue_m') then
    -- foi embora sem marcar nada: o chofer responde "¿Se montó María?" (A10)
    perform interno.fechar_apartado(a.id, 'chofer_saiu');
    return;
  end if;

  if a.estado = 'ativo' and v_d <= 400 then
    update public.apartados set estado = 'perto', perto_em = p_agora, seq = seq + 1
     where id = p_ap returning * into a;
    if not a.nasceu_perto then   -- vale até o teto (o B5 do Llegué o substitui)
      select primeiro_nome into v_nome_chofer from public.usuarios where id = a.chofer_id;
      perform interno.avisar(a.passageiro_id, 'B4', a.id, a.seq, a.teto_em,
                             jsonb_build_object('nome_chofer', v_nome_chofer, 'distancia_m', v_d));
    end if;
    perform interno.registrar_evento('apartado_perto_400', jsonb_build_object('apartado_id', a.id), null);
  end if;

  -- só tem efeito com o app dela na frente (D-057); sem replay, sem fila
  perform realtime.send(jsonb_build_object(
      'apartado_id', a.id, 'lat', p_lat, 'lng', p_lng, 'distancia_m', v_d,
      'estado', a.estado, 'seq', a.seq, 'ultimo_ping_em', p_agora),
    'posicao', 'usuario:' || a.passageiro_id, true);
end $$;

-- ── fechar_apartado: sem faltas; chofer_saiu → A10 ao chofer, nada a ela ──────────────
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

  -- assentos: subiu → Ocupado; o resto → Libre (vencido/chofer_saiu nunca viram Ocupado sozinhos)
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
    when 'chofer_saiu' then   -- ela ou subiu ou viu o carro ir embora: sem push (D-089)
      perform interno.avisar(a.chofer_id, 'A10', a.id, a.seq, v_agora + interval '30 minutes',
                             jsonb_build_object('nome', v_nome_pass, 'puestos', a.puestos));
    else   -- cancelado, nao_chegou, sem_aproximacao: o chofer vê só "María canceló"
      perform interno.avisar(a.chofer_id, 'A5', a.id, a.seq, v_agora + interval '2 minutes',
                             jsonb_build_object('nome', v_nome_pass, 'puestos', a.puestos));
  end case;

  perform interno.registrar_evento('apartado_fechado', jsonb_build_object(
    'apartado_id', a.id, 'resultado', p_resultado, 'puestos', a.puestos,
    'menor_distancia_m', a.menor_distancia_m, 'distancia_m', a.distancia_atual_m,
    'trocou_sentido', a.trocou_sentido, 'com_llegue', a.chegou_em is not null,
    'espera_s', extract(epoch from a.fechado_em - a.aceito_em)::int,
    'espera_apos_llegue_s', case when a.chegou_em is not null
                                 then extract(epoch from a.fechado_em - a.chegou_em)::int end), null);
end $$;

-- ── acao_apartado: "No estaba" só depois do Llegué; A10 também no chofer_saiu ─────────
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
  if p_acao = 'cancelar' and (p_motivo is null or p_motivo not in ('nao_preciso', 'nao_chegou', 'sem_aproximacao')) then
    return interno.erro('invalido', '{"campo":"motivo"}');
  end if;
  v_uid := interno.exigir(v_papel);

  select sessao_id into v_sid from public.apartados
   where id = p_apartado
     and (case v_papel when 'chofer' then chofer_id else passageiro_id end) = v_uid;
  if not found then return interno.erro('estado_mudou'); end if;
  select * into s from public.sessoes_rodar where id = v_sid for update;   -- 1º a sessão
  select * into a from public.apartados where id = p_apartado for update;  -- 2º o apartado

  -- A10 respondido (o apartado já está fechado como vencido ou chofer_saiu)
  if p_acao in ('vencido_si', 'vencido_no') then
    if a.resultado is null or a.resultado not in ('vencido', 'chofer_saiu') or a.resposta_vencido is not null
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
      'apartado_id', a.id, 'resultado', a.resultado, 'resposta', a.resposta_vencido,
      'puestos', a.puestos), v_uid);
    return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(a),
                                         'sessao', interno.sessao_json(s)));
  end if;

  if a.estado = 'fechado' then return interno.erro('estado_mudou'); end if;
  if p_acao = 'nao_estava' and a.estado <> 'chegou' then return interno.erro('estado_mudou'); end if;

  -- "José no se ha acercado" (D-048/D-075): o servidor confere que o carro não se aproxima
  -- há 4 min (ou está sem sinal há 2 min) antes de soltar a passageira
  if p_acao = 'cancelar' and p_motivo = 'sem_aproximacao' then
    if a.estado not in ('ativo', 'perto')
       or not (coalesce(a.ultima_queda_em, a.aceito_em)
                 <= v_agora - make_interval(mins => interno.param('sem_aproximacao_min')::int)
               or coalesce(s.ultimo_ping_em, s.iniciou_em)
                 <= v_agora - make_interval(mins => interno.param('sem_sinal_apartado_min')::int)) then
      return interno.erro('estado_mudou');
    end if;
  end if;

  perform interno.fechar_apartado(a.id, case
    when p_acao = 'ja_subi' then 'subiu_passageiro'
    when p_acao = 'subiu' then 'subiu_chofer'
    when p_acao = 'nao_estava' then 'nao_estava'
    when p_acao = 'nao_vou_poder_passar' then 'chofer_nao_pode'
    when p_motivo = 'nao_chegou' then 'nao_chegou'
    when p_motivo = 'sem_aproximacao' then 'sem_aproximacao'
    else 'cancelado' end);

  select * into a from public.apartados where id = p_apartado;
  if v_papel = 'chofer' then
    select * into s from public.sessoes_rodar where id = v_sid;
    return interno.ok(jsonb_build_object('apartado', interno.apartado_para_chofer(a),
                                         'sessao', interno.sessao_json(s)));
  end if;
  return interno.ok(jsonb_build_object('apartado', interno.apartado_para_passageiro(a)));
end $$;

-- ── vencer_prazos: sem os passos da tolerância ──────────────────────────────────────
create or replace function interno.prazo_vencer(p_ap uuid, p_sessao uuid, p_estados text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  a public.apartados;
begin
  select * into s from public.sessoes_rodar where id = p_sessao for update skip locked;
  if not found then return; end if;
  select * into a from public.apartados where id = p_ap for update;
  if a.estado not in ('ativo', 'perto') or a.teto_em >= interno.agora() then return; end if;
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

  -- 3) teto do apartado (D-048/D-075): só enquanto o chofer não apertou [Llegué] (D-089)
  for r in select id, sessao_id from public.apartados
            where estado in ('ativo', 'perto') and teto_em < interno.agora()
            limit 200 loop
    begin
      perform interno.prazo_vencer(r.id, r.sessao_id, array['ativo', 'perto']);
    exception when others then
      perform interno.cron_erro('teto', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;

  -- 4) chofer rodando sem ping há 60 s: A11 "dejaste de enviar ubicación", uma vez por queda (D-058)
  for r in select id from public.sessoes_rodar
            where estado = 'rodando' and aviso_sem_ping_em is null
              and coalesce(ultimo_ping_em, iniciou_em) < interno.agora() - interval '60 seconds'
            limit 200 loop
    begin
      perform interno.prazo_sem_ping(r.id);
    exception when others then
      perform interno.cron_erro('sem_ping', r.id::text, sqlstate, sqlerrm);
    end;
  end loop;
end $$;
