-- PY-061 · sair_a_rodar (arq §4.2 "Chofer"; spec CH1; D-026)
-- + interno.sessao_json (forma única da sessão no app)
-- + interno.encerrar_sessao (o PY-063 usa no deixar_de_rodar; aqui fecha a sessão
--   rodando sem ping há mais de 30 min antes de abrir outra)
-- + interno.proximo_intervalo (o ping do PY-062 completa a regra dos 10 s)
-- + estado_atual ganha o bloco `sessao`.

-- ── Sessão como o app recebe (SessaoEstado em src/api/tipos.ts) ────────────
-- `motivo_fim` só vai na sessão que acabou há pouco (12 h): a CH1 mostra a faixa
-- "perdimos tu señal" por ele; o letreiro e o sentido servem para o estado "Volta".
create function interno.sessao_json(s public.sessoes_rodar) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'estado', s.estado,
    'motivo_fim', case when s.estado = 'fora' and s.terminou_em > interno.agora() - interval '12 hours'
                       then s.motivo_fim end,
    'ponta_a', s.ponta_a, 'ponta_b', s.ponta_b, 'sentido', s.sentido,
    'puestos_total', s.puestos_total, 'livres', s.livres, 'ocupados', s.ocupados,
    'apartados_n', s.apartados_n, 'ultimo_ping_em', s.ultimo_ping_em,
    'iniciou_em', s.iniciou_em, 'pedidos_recebidos', s.pedidos_recebidos, 'seq', s.seq) $$;
revoke all on function interno.sessao_json(public.sessoes_rodar) from public, anon, authenticated;

-- ── Encerrar (deixar_de_rodar, suspenso, cron sem_ping) ───────────────────
-- Apaga a posição (D-019) e grava rodar_fim. Quem chama já travou a sessão.
create function interno.encerrar_sessao(p_sessao uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
begin
  update public.sessoes_rodar
     set estado = 'fora', terminou_em = interno.agora(), motivo_fim = p_motivo, seq = seq + 1
   where id = p_sessao and estado = 'rodando'
  returning * into s;
  if not found then return; end if;
  delete from public.posicoes_chofer where sessao_id = p_sessao;
  perform interno.registrar_evento('rodar_fim', jsonb_build_object(
    'motivo', p_motivo,
    'duracao_s', extract(epoch from s.terminou_em - s.iniciou_em)::int,
    'pedidos_recebidos', s.pedidos_recebidos,
    'turno_sem_pedidos', s.pedidos_recebidos = 0), s.chofer_id);
end $$;
revoke all on function interno.encerrar_sessao(uuid, text) from public, anon, authenticated;

-- ── Intervalo do próximo ping (arq §4.4 passo 8) ─────────────────────────
-- 10 s quando há apartado ativo ou busca aberta perto (PY-082/PY-108 completam);
-- senão 20 s; nunca mais que ping_vivo_s / 2.
create function interno.proximo_intervalo(p_sessao uuid) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ponta text;
begin
  select case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end
    into v_ponta from public.sessoes_rodar s where s.id = p_sessao;
  return least(20, floor(interno.param('ping_vivo_s', v_ponta) / 2))::int;
end $$;
revoke all on function interno.proximo_intervalo(uuid) from public, anon, authenticated;

-- ── Validação das pontas (sair_a_rodar e o letreiro do atualizar_rodar) ─────
-- null = válidas; senão o {ok:false} pronto. O app monta a frase pelo motivo.
create function interno.validar_pontas(p_a text, p_b text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_a text := btrim(coalesce(p_a, ''));
  v_b text := btrim(coalesce(p_b, ''));
begin
  if v_a = '' then return interno.erro('invalido', '{"campo":"ponta_a","motivo":"vazia"}'); end if;
  if v_b = '' then return interno.erro('invalido', '{"campo":"ponta_b","motivo":"vazia"}'); end if;
  if char_length(v_a) > 30 then return interno.erro('invalido', '{"campo":"ponta_a","motivo":"longa"}'); end if;
  if char_length(v_b) > 30 then return interno.erro('invalido', '{"campo":"ponta_b","motivo":"longa"}'); end if;
  if interno.texto_bloqueado(v_a) then
    perform interno.registrar_evento('letreiro_bloqueado', jsonb_build_object('texto', v_a));
    return interno.erro('texto_bloqueado', '{"campo":"ponta_a"}');
  end if;
  if interno.texto_bloqueado(v_b) then
    perform interno.registrar_evento('letreiro_bloqueado', jsonb_build_object('texto', v_b));
    return interno.erro('texto_bloqueado', '{"campo":"ponta_b"}');
  end if;
  if interno.ponta_canonica(v_a) = interno.ponta_canonica(v_b) then
    return interno.erro('invalido', '{"campo":"ponta_b","motivo":"iguais"}');
  end if;
  return null;
end $$;
revoke all on function interno.validar_pontas(text, text) from public, anon, authenticated;

-- ── sair_a_rodar ──────────────────────────────────────────────────────────
-- Já rodando com ping há ≤ 30 min: devolve a mesma sessão (reabertura, spec §1.4
-- item 6). Rodando sem ping há mais tempo: fecha como sem_ping e abre outra.
create function public.sair_a_rodar(p_ponta_a text, p_ponta_b text, p_sentido text,
                                    p_livres int, p_lat double precision, p_lng double precision)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_carro public.carros;
  v_atual public.sessoes_rodar;
  v_nova public.sessoes_rodar;
  v_erro jsonb;
  v_a text := btrim(coalesce(p_ponta_a, ''));
  v_b text := btrim(coalesce(p_ponta_b, ''));
  v_ponto extensions.geometry;
  v_celula text;
begin
  -- serializa duas chamadas do mesmo chofer (toque duplo, reabertura)
  perform pg_advisory_xact_lock(hashtextextended('rodar:' || v_uid::text, 0));

  select * into v_atual from public.sessoes_rodar s
   where s.chofer_id = v_uid and s.estado = 'rodando' for update;
  if found then
    if coalesce(v_atual.ultimo_ping_em, v_atual.iniciou_em) >= interno.agora() - interval '30 minutes' then
      return interno.ok(jsonb_build_object(
        'sessao', interno.sessao_json(v_atual),
        'proximo_intervalo', interno.proximo_intervalo(v_atual.id)));
    end if;
    perform interno.encerrar_sessao(v_atual.id, 'sem_ping');
  end if;

  select * into v_carro from public.carros c where c.chofer_id = v_uid;
  if not found then return interno.erro('invalido', '{"campo":"carro"}'); end if;

  v_erro := interno.validar_pontas(v_a, v_b);
  if v_erro is not null then return v_erro; end if;
  if p_sentido is null or p_sentido not in ('a', 'b') then
    return interno.erro('invalido', '{"campo":"sentido"}');
  end if;
  if p_livres is null or p_livres not between 0 and v_carro.puestos_total then
    return interno.erro('invalido', '{"campo":"livres"}');
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;

  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);
  v_celula := extensions.st_geohash(v_ponto, 6);

  insert into public.sessoes_rodar (chofer_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm, sentido,
                                    puestos_total, livres, ocupados, inicio_aprox, celula_inicio,
                                    iniciou_em, seq)
  values (v_uid, v_a, v_b, interno.ponta_canonica(v_a), interno.ponta_canonica(v_b), p_sentido,
          v_carro.puestos_total, p_livres, v_carro.puestos_total - p_livres,
          -- ~1 km: só para o autocompletar (14 dias, 20 km)
          extensions.st_setsrid(extensions.st_makepoint(round(p_lng::numeric, 2)::float8,
                                                        round(p_lat::numeric, 2)::float8), 4326)::extensions.geography,
          v_celula, interno.agora(), 1)
  returning * into v_nova;

  perform interno.registrar_evento('rodar_inicio', jsonb_build_object(
    'ponta_a', v_a, 'ponta_b', v_b, 'sentido', p_sentido, 'livres', p_livres, 'celula', v_celula), v_uid);

  return interno.ok(jsonb_build_object(
    'sessao', interno.sessao_json(v_nova),
    'proximo_intervalo', interno.proximo_intervalo(v_nova.id)));
end $$;
grant execute on function public.sair_a_rodar(text, text, text, int, double precision, double precision)
  to authenticated;

-- ── estado_atual: bloco `sessao` do chofer ───────────────────────────────
-- A rodando; senão a mais recente (letreiro e sentido para a CH1 "Volta").
-- Encerrar no ato a rodando sem ping há > 30 min fica com o cron/PY-063.
create or replace function public.estado_atual(p_com_viagens boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null, true);
  u public.usuarios;
  c public.carros;
  s public.sessoes_rodar;
  v_estado jsonb;
begin
  select * into u from public.usuarios where id = v_uid;
  select * into c from public.carros where chofer_id = v_uid;
  if u.papel = 'chofer' then
    select * into s from public.sessoes_rodar x where x.chofer_id = v_uid
     order by (x.estado = 'rodando') desc, x.iniciou_em desc limit 1;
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
    -- chofer e passageiro (PY-108)
    'pedido', null,
    -- passageiro (PY-108): o apartado ativo e a busca aberta
    'apartado', null,
    'busca', null,
    -- chofer (PY-108): apartados ativos da sessão
    'apartados', '[]'::jsonb);

  if p_com_viagens then
    v_estado := v_estado || jsonb_build_object('viagens', '[]'::jsonb);   -- C6 › Reportar (PY-108)
  end if;

  return interno.ok(v_estado);
end $$;
