-- PY-306 · D-075: apartado de longe.
-- (1) "José no se ha acercado" volta da v1.1 (D-048): a passageira pode sair sem falta
--     (cancelar com motivo `sem_aproximacao`) quando o carro não cai 50 m há 4 min ou
--     está sem ping há 2 min. O servidor confere; o app mostra o botão (PY-307).
-- (2) Teto do apartado (até a tolerância) 10 → 30 min.
-- (3) Falta do chofer em "José no llegó" (D-049): se afastou mais que o maior entre
--     100 m e 10% da menor distância (de longe, o carro dá volta de quadra).

update public.parametros set valor = 30, maximo = 30,
       descricao = 'Teto do apartado até a tolerância começar (D-048, D-056; 30 min pela D-075)'
 where chave = 'apartado_max_min';
insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('sem_aproximacao_min',    4, 1, 15, '"José no se ha acercado": minutos sem cair 50 m (D-048, D-075)'),
  ('sem_sinal_apartado_min', 2, 1, 10, '"José no se ha acercado": minutos sem ping do carro (D-048)')
on conflict (chave) do nothing;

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

  -- "José no se ha acercado" (D-048/D-075): o servidor confere que o carro não se aproxima
  -- há 4 min (ou está sem sinal há 2 min) antes de soltar a passageira sem falta
  if p_acao = 'cancelar' and p_motivo = 'sem_aproximacao' then
    if a.estado not in ('ativo', 'perto')
       or not (coalesce(a.ultima_queda_em, a.aceito_em)
                 <= v_agora - make_interval(mins => interno.param('sem_aproximacao_min')::int)
               or coalesce(s.ultimo_ping_em, s.iniciou_em)
                 <= v_agora - make_interval(mins => interno.param('sem_sinal_apartado_min')::int)) then
      return interno.erro('estado_mudou');
    end if;
  end if;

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


create or replace view painel.faltas_chofer as
select a.fechado_em, a.id as apartado_id, a.chofer_id,
       ch.primeiro_nome as chofer_nome, ch.telefone as chofer_telefone, ca.placa,
       a.dist_no_toque_m, a.menor_distancia_m, a.trocou_sentido, a.ping_idade_no_toque_s,
       coalesce(a.dist_no_toque_m >= a.menor_distancia_m + greatest(100, 0.1 * a.menor_distancia_m), false)
         or a.trocou_sentido
         or coalesce(a.ping_idade_no_toque_s > 120, false) as conta_falta,
       coalesce(a.menor_distancia_m <= 150, false) as sinal_fraco,
       s.gps_simulado,
       coalesce(ch.testador, false) or coalesce(pa.testador, false) as testador
  from public.apartados a
  left join public.usuarios ch on ch.id = a.chofer_id
  left join public.usuarios pa on pa.id = a.passageiro_id
  left join public.carros ca on ca.chofer_id = a.chofer_id
  left join public.sessoes_rodar s on s.id = a.sessao_id
 where a.resultado = 'nao_chegou'
   and not coalesce(ch.teste, false) and not coalesce(pa.teste, false);

