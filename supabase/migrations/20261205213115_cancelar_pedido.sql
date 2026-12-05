-- PY-104 · cancelar_pedido + chofer_saiu (arq §4.2, §4.3; B3a)

-- Pedido aberto da sessão → chofer_saiu (igual a recusado, sem exclusão da busca) + B3a.
-- Chamar com a sessão travada.
create function interno.pedido_chofer_saiu(p_sessao uuid, p_por text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.pedidos;
begin
  select * into p from public.pedidos
   where sessao_id = p_sessao and estado in ('criado', 'entregue') for update;
  if not found then return; end if;
  update public.pedidos set estado = 'chofer_saiu', respondido_em = interno.agora(), seq = seq + 1
   where id = p.id returning * into p;
  perform interno.avisar(p.passageiro_id, 'B3a', p.id, p.seq, interno.agora() + interval '2 minutes',
          jsonb_build_object('motivo', 'chofer_saiu', 'por', p_por, 'tem_proximo', interno.tem_proximo(p),
                             'nome_chofer', (select primeiro_nome from public.usuarios where id = p.chofer_id)));
  perform interno.registrar_evento('pedido_resposta', jsonb_build_object(
    'pedido_id', p.id, 'resultado', 'chofer_saiu', 'por', p_por,
    'segundos', interno.segundos_desde(coalesce(p.recibo_em, p.criado_em)),
    'repostado', p.repostado_em is not null), p.chofer_id);
end $$;
revoke all on function interno.pedido_chofer_saiu(uuid, text) from public, anon, authenticated;

-- encerrar_sessao: + pedido aberto → chofer_saiu. Apartados → chofer_parou (B7) no PY-107.
create or replace function interno.encerrar_sessao(p_sessao uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
begin
  update public.sessoes_rodar
     set estado = 'fora', terminou_em = interno.agora(), motivo_fim = p_motivo, seq = seq + 1
   where id = p_sessao and estado = 'rodando'
  returning * into s;
  if not found then return; end if;
  perform interno.pedido_chofer_saiu(p_sessao, 'deixou_de_rodar');
  delete from public.posicoes_chofer where sessao_id = p_sessao;
  perform interno.registrar_evento('rodar_fim', jsonb_build_object(
    'motivo', p_motivo,
    'duracao_s', extract(epoch from s.terminou_em - s.iniciou_em)::int,
    'pedidos_recebidos', s.pedidos_recebidos,
    'turno_sem_pedidos', s.pedidos_recebidos = 0), s.chofer_id);
end $$;

-- atualizar_rodar: igual ao PY-063, com a troca de sentido mexendo no pedido e nos apartados
create or replace function public.atualizar_rodar(p_op text, p_dados jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_dados jsonb := coalesce(p_dados, '{}');
  s public.sessoes_rodar;
  p public.posicoes_chofer;
  v_erro jsonb;
  v_a text;
  v_b text;
  v_mov text;
  v_origem text;
  v_parado_kmh numeric;
  v_livres int;
  v_ocupados int;
begin
  if p_op is null or p_op not in ('sentido', 'letreiro', 'assentos', 'sigues') then
    return interno.erro('invalido', '{"campo":"op"}');
  end if;

  select * into s from public.sessoes_rodar x
   where x.chofer_id = v_uid and x.estado = 'rodando' for update;
  if not found then return interno.erro('estado_mudou'); end if;

  if p_op = 'sentido' then
    if s.apartados_n > 0 and coalesce((v_dados ->> 'confirmado')::boolean, false) is not true then
      return interno.erro('tem_apartados');
    end if;
    update public.sessoes_rodar
       set sentido = case sentido when 'a' then 'b' else 'a' end, seq = seq + 1
     where id = s.id returning * into s;
    -- D-049: apartados ativos marcam a troca; pedido aberto → chofer_saiu + B3a (PY-104)
    update public.apartados set trocou_sentido = true, seq = seq + 1
     where sessao_id = s.id and estado <> 'fechado';
    perform interno.pedido_chofer_saiu(s.id, 'trocou_sentido');
    perform interno.registrar_evento('sentido_trocado', jsonb_build_object(
      'novo_sentido', s.sentido, 'com_apartados', s.apartados_n > 0), v_uid);

  elsif p_op = 'letreiro' then
    -- só parado: último ping < velocidade_parado_kmh e sem "andou" nos 2 últimos pings
    select * into p from public.posicoes_chofer x where x.sessao_id = s.id;
    if p.sessao_id is not null then
      v_parado_kmh := interno.param('velocidade_parado_kmh',
                                    case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end);
      if coalesce(p.velocidade_kmh, 0) >= v_parado_kmh
         or (p.ultimo_movimento_em is not null
             and p.ultimo_movimento_em >= coalesce(p.anterior_em, p.atualizado_em)) then
        return interno.erro('em_movimento');
      end if;
    end if;
    v_a := btrim(coalesce(v_dados ->> 'ponta_a', ''));
    v_b := btrim(coalesce(v_dados ->> 'ponta_b', ''));
    v_erro := interno.validar_pontas(v_a, v_b);
    if v_erro is not null then return v_erro; end if;
    perform interno.registrar_evento('letreiro_editado', jsonb_build_object(
      'antes', jsonb_build_object('ponta_a', s.ponta_a, 'ponta_b', s.ponta_b),
      'depois', jsonb_build_object('ponta_a', v_a, 'ponta_b', v_b)), v_uid);
    update public.sessoes_rodar
       set ponta_a = v_a, ponta_b = v_b,
           ponta_a_norm = interno.ponta_canonica(v_a), ponta_b_norm = interno.ponta_canonica(v_b),
           seq = seq + 1
     where id = s.id returning * into s;

  elsif p_op = 'assentos' then
    v_mov := v_dados ->> 'mov';
    v_origem := v_dados ->> 'origem';
    if v_mov is null or v_mov not in ('montou', 'baixou', 'lleno') then
      return interno.erro('invalido', '{"campo":"mov"}');
    end if;
    if v_origem is null or v_origem not in ('tela', 'notificacao', 'lleno', 'deshacer') then
      return interno.erro('invalido', '{"campo":"origem"}');
    end if;
    -- apartados não mudam; tela velha (nada a mover) → estado_mudou com o estado real
    v_livres := s.livres;
    v_ocupados := s.ocupados;
    if v_mov = 'montou' then
      if v_livres = 0 then return interno.erro('estado_mudou'); end if;
      v_livres := v_livres - 1; v_ocupados := v_ocupados + 1;
    elsif v_mov = 'baixou' then
      if v_ocupados = 0 then return interno.erro('estado_mudou'); end if;
      v_livres := v_livres + 1; v_ocupados := v_ocupados - 1;
    else
      v_ocupados := v_ocupados + v_livres; v_livres := 0;
    end if;
    perform interno.registrar_evento('assentos_alterados', jsonb_build_object(
      'de', s.livres, 'para', v_livres, 'origem', v_origem,
      'livres', v_livres, 'ocupados', v_ocupados, 'apartados', s.apartados_n), v_uid);
    update public.sessoes_rodar
       set livres = v_livres, ocupados = v_ocupados, seq = seq + 1
     where id = s.id returning * into s;

  else  -- sigues
    update public.sessoes_rodar set silencios_seguidos = 0 where id = s.id returning * into s;
    perform interno.registrar_evento('sigues_rodando', jsonb_build_object(
      'motivo', v_dados ->> 'motivo', 'resposta', 'si'), v_uid);
  end if;

  return interno.ok(jsonb_build_object('sessao', interno.sessao_json(s)));
end $$;

-- ── cancelar_pedido (passageiro, P4) ──────────────────────────────────────
-- criado/entregue → cancelado + A4 (sem o nome: ainda não houve Sí, D-019).
-- Já aceito → estado_mudou (o estado real vai junto: o app abre a P5).
create function public.cancelar_pedido(p_pedido uuid) returns jsonb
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
  update public.pedidos set estado = 'cancelado', respondido_em = interno.agora(), seq = seq + 1
   where id = p.id returning * into p;
  update public.sessoes_rodar set seq = seq + 1 where id = v_sid;
  perform interno.avisar(p.chofer_id, 'A4', p.id, p.seq, interno.agora() + interval '10 seconds', '{}');
  return interno.ok(jsonb_build_object('pedido', interno.pedido_json(p)));
end $$;
grant execute on function public.cancelar_pedido(uuid) to authenticated;
