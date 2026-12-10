-- PY-339 · D-090: rodar com trayecto (arq §2.4, §4.2, §16.1).
-- (1) Dados de teste que já existem (nuvem do fundador): um trayecto por par de pontas das
--     sessões, sessoes_rodar.trayecto_id preenchido (sentido e cópia ajustados quando o par
--     ficou na ordem inversa) e trayecto_choferes com os 3 mais recentes de cada chofer.
--     Assim o contador de viagens, as estrelas e o retrato (D-082) dos testes não se perdem.
-- (2) sessoes_rodar.trayecto_id passa a ser obrigatório; sai inicio_aprox (só servia ao
--     autocompletar do sugerir_pontas: menos posição guardada, D-019).
-- (3) sair_a_rodar(trayecto_id, sentido, livres, lat, lng) no lugar das duas pontas. A sessão
--     guarda o trayecto CANÔNICO e uma CÓPIA das pontas: P3, CH2, voz, retrato e eventos não
--     mudam. Atualiza trayectos.ultimo_uso e trayecto_choferes.ultima_vez.
-- (4) atualizar_rodar('trayecto', {trayecto_id, sentido}) no lugar do 'letreiro': só parado,
--     da lista do chofer, sem apartado (tem_apartados); pedido aberto → chofer_saiu + B3a.
--     Evento trayecto_trocado (sai letreiro_editado).

-- ── (1) dados existentes ────────────────────────────────────────────────────────
create temp table _pares on commit drop as
select gen_random_uuid() as id, x.*
  from (select least(s.ponta_a_norm, s.ponta_b_norm) as menor,
               greatest(s.ponta_a_norm, s.ponta_b_norm) as maior,
               (array_agg(s.id order by s.iniciou_em desc))[1] as ultima,
               (array_agg(s.chofer_id order by s.iniciou_em) filter (where s.chofer_id is not null))[1] as criador,
               min(s.iniciou_em) as criado_em,
               max(s.iniciou_em) as ultimo_uso
          from public.sessoes_rodar s
         where s.trayecto_id is null
         group by 1, 2) x;

insert into public.trayectos (id, ponta_a, ponta_b, zona_aprox, criado_por, criado_em, ultimo_uso)
select p.id, s.ponta_a, s.ponta_b,
       coalesce(extensions.st_snaptogrid(s.inicio_aprox::extensions.geometry, 0.01),
                extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326))::extensions.geography,
       p.criador, p.criado_em, p.ultimo_uso
  from _pares p join public.sessoes_rodar s on s.id = p.ultima;

-- a cópia segue o trayecto: na ordem inversa, troca as pontas e inverte o sentido (mesmo destino)
update public.sessoes_rodar s
   set trayecto_id = p.id,
       ponta_a = case when s.ponta_a_norm <> u.ponta_a_norm then s.ponta_b else s.ponta_a end,
       ponta_b = case when s.ponta_a_norm <> u.ponta_a_norm then s.ponta_a else s.ponta_b end,
       ponta_a_norm = interno.normalizar(case when s.ponta_a_norm <> u.ponta_a_norm then s.ponta_b else s.ponta_a end),
       ponta_b_norm = interno.normalizar(case when s.ponta_a_norm <> u.ponta_a_norm then s.ponta_a else s.ponta_b end),
       sentido = case when s.ponta_a_norm <> u.ponta_a_norm
                      then (case s.sentido when 'a' then 'b' else 'a' end) else s.sentido end
  from _pares p
  join public.sessoes_rodar u on u.id = p.ultima
 where s.trayecto_id is null
   and least(s.ponta_a_norm, s.ponta_b_norm) = p.menor
   and greatest(s.ponta_a_norm, s.ponta_b_norm) = p.maior;

insert into public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
select x.chofer_id, x.trayecto_id, x.ultima
  from (select s.chofer_id, s.trayecto_id, max(s.iniciou_em) as ultima,
               row_number() over (partition by s.chofer_id order by max(s.iniciou_em) desc) as n
          from public.sessoes_rodar s
         where s.chofer_id is not null
         group by 1, 2) x
 where x.n <= 3
on conflict do nothing;

-- ── (2) colunas ───────────────────────────────────────────────────────────────────
alter table public.sessoes_rodar alter column trayecto_id set not null;
alter table public.sessoes_rodar drop column inicio_aprox;

-- ── sessão para fora: com o trayecto ─────────────────────────────────────────────
create or replace function interno.sessao_json(s public.sessoes_rodar) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'estado', s.estado,
    'motivo_fim', case when s.estado = 'fora' and s.terminou_em > interno.agora() - interval '12 hours'
                       then s.motivo_fim end,
    'trayecto_id', s.trayecto_id,
    'ponta_a', s.ponta_a, 'ponta_b', s.ponta_b, 'sentido', s.sentido,
    'puestos_total', s.puestos_total, 'livres', s.livres, 'ocupados', s.ocupados,
    'apartados_n', s.apartados_n, 'ultimo_ping_em', s.ultimo_ping_em,
    'iniciou_em', s.iniciou_em, 'pedidos_recebidos', s.pedidos_recebidos, 'seq', s.seq) $$;

-- ── trayecto escolhido pelo chofer: canônico, da lista dele, visível ────────────────
-- Devolve o canônico em `t` e o sentido já desfeito da inversão (um app com id velho
-- continua funcionando depois de uma fusão); ou o erro pronto em `erro`.
create function interno.trayecto_do_chofer(p_uid uuid, p_trayecto uuid, p_sentido text,
                                           out t public.trayectos, out sentido text, out erro jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  o public.trayectos;
begin
  if p_sentido is null or p_sentido not in ('a', 'b') then
    erro := interno.erro('invalido', '{"campo":"sentido"}');
    return;
  end if;
  select x.* into o from public.trayectos x where x.id = p_trayecto;
  if o.id is null then
    erro := interno.erro('invalido', '{"campo":"trayecto"}');
    return;
  end if;
  select x.* into t from public.trayectos x where x.id = coalesce(o.unido_a, o.id);
  if t.oculto or o.oculto then
    erro := interno.erro('indisponivel');
    return;
  end if;
  if not exists (select 1 from public.trayecto_choferes tc where tc.chofer_id = p_uid and tc.trayecto_id = t.id) then
    erro := interno.erro('invalido', '{"campo":"trayecto"}');
    return;
  end if;
  sentido := case when o.unido_a is not null and o.invertido
                  then case p_sentido when 'a' then 'b' else 'a' end
                  else p_sentido end;
end $$;

-- ultimo_uso do trayecto (60 dias do "¿Es uno de estos?") e ultima_vez do chofer
create function interno.usar_trayecto(p_uid uuid, p_trayecto uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.trayectos set ultimo_uso = greatest(ultimo_uso, interno.agora()) where id = p_trayecto;
  update public.trayecto_choferes set ultima_vez = interno.agora()
   where chofer_id = p_uid and trayecto_id = p_trayecto;
end $$;

revoke all on function interno.trayecto_do_chofer(uuid, uuid, text), interno.usar_trayecto(uuid, uuid)
  from public, anon, authenticated;

-- ── (3) sair_a_rodar ──────────────────────────────────────────────────────────────
drop function public.sair_a_rodar(text, text, text, integer, double precision, double precision);
drop function interno.sair_a_rodar_base(text, text, text, integer, double precision, double precision);

create function interno.sair_a_rodar_base(p_trayecto_id uuid, p_sentido text, p_livres integer,
                                          p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_carro public.carros;
  v_atual public.sessoes_rodar;
  v_nova public.sessoes_rodar;
  v_esc record;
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

  select * into v_esc from interno.trayecto_do_chofer(v_uid, p_trayecto_id, p_sentido);
  if v_esc.erro is not null then return v_esc.erro; end if;
  if p_livres is null or p_livres not between 0 and v_carro.puestos_total then
    return interno.erro('invalido', '{"campo":"livres"}');
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;

  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);
  v_celula := extensions.st_geohash(v_ponto, 6);

  insert into public.sessoes_rodar (chofer_id, trayecto_id, ponta_a, ponta_b, ponta_a_norm, ponta_b_norm,
                                    sentido, puestos_total, livres, ocupados, celula_inicio, iniciou_em, seq)
  values (v_uid, (v_esc.t).id, (v_esc.t).ponta_a, (v_esc.t).ponta_b, (v_esc.t).ponta_a_norm,
          (v_esc.t).ponta_b_norm, v_esc.sentido, v_carro.puestos_total, p_livres,
          v_carro.puestos_total - p_livres, v_celula, interno.agora(), 1)
  returning * into v_nova;
  perform interno.usar_trayecto(v_uid, v_nova.trayecto_id);

  perform interno.registrar_evento('rodar_inicio', jsonb_build_object(
    'trayecto_id', v_nova.trayecto_id, 'sentido', v_nova.sentido,
    'ponta_a', v_nova.ponta_a, 'ponta_b', v_nova.ponta_b,
    'livres', p_livres, 'celula', v_celula), v_uid);

  return interno.ok(jsonb_build_object(
    'sessao', interno.sessao_json(v_nova),
    'proximo_intervalo', interno.proximo_intervalo(v_nova.id)));
end $$;

create function public.sair_a_rodar(p_trayecto_id uuid, p_sentido text, p_livres integer,
                                    p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
begin
  if not interno.conta_aprovada(v_uid) then
    perform interno.registrar_evento('verificacao_bloqueio_exibido', '{"acao":"rodar"}', v_uid);
    return interno.erro('nao_aprovado');
  end if;
  return interno.sair_a_rodar_base(p_trayecto_id, p_sentido, p_livres, p_lat, p_lng);
end $$;

revoke all on function interno.sair_a_rodar_base(uuid, text, integer, double precision, double precision)
  from public, anon, authenticated;
revoke all on function public.sair_a_rodar(uuid, text, integer, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.sair_a_rodar(uuid, text, integer, double precision, double precision)
  to authenticated;

-- ── (4) atualizar_rodar: 'trayecto' no lugar de 'letreiro' ───────────────────────────
create or replace function public.atualizar_rodar(p_op text, p_dados jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_dados jsonb := coalesce(p_dados, '{}');
  s public.sessoes_rodar;
  v_esc record;
  v_trayecto uuid;
  v_antes jsonb;
  v_mov text;
  v_origem text;
  v_livres int;
  v_ocupados int;
begin
  if p_op is null or p_op not in ('sentido', 'trayecto', 'assentos', 'sigues') then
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

  elsif p_op = 'trayecto' then
    -- só parado: último ping < velocidade_parado_kmh e sem "andou" nos 2 últimos pings
    if interno.sessao_em_movimento(s.id) then return interno.erro('em_movimento'); end if;
    begin
      v_trayecto := (v_dados ->> 'trayecto_id')::uuid;
    exception when invalid_text_representation then
      return interno.erro('invalido', '{"campo":"trayecto"}');
    end;
    select * into v_esc from interno.trayecto_do_chofer(v_uid, v_trayecto, v_dados ->> 'sentido');
    if v_esc.erro is not null then return v_esc.erro; end if;
    -- o carro prometido continua com o letreiro do Sí
    if s.apartados_n > 0 or exists (select 1 from public.apartados a
                                     where a.sessao_id = s.id and a.estado <> 'fechado') then
      return interno.erro('tem_apartados');
    end if;
    perform interno.pedido_chofer_saiu(s.id, 'trocou_trayecto');
    v_antes := jsonb_build_object('trayecto_id', s.trayecto_id, 'sentido', s.sentido);
    update public.sessoes_rodar
       set trayecto_id = (v_esc.t).id, sentido = v_esc.sentido,
           ponta_a = (v_esc.t).ponta_a, ponta_b = (v_esc.t).ponta_b,
           ponta_a_norm = (v_esc.t).ponta_a_norm, ponta_b_norm = (v_esc.t).ponta_b_norm,
           seq = seq + 1
     where id = s.id returning * into s;
    perform interno.usar_trayecto(v_uid, s.trayecto_id);
    perform interno.registrar_evento('trayecto_trocado', jsonb_build_object(
      'antes', v_antes,
      'depois', jsonb_build_object('trayecto_id', s.trayecto_id, 'sentido', s.sentido)), v_uid);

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

-- validar_pontas só servia ao sair_a_rodar e ao 'letreiro' (o texto agora é validado no criar_trayecto)
drop function interno.validar_pontas(text, text);

-- ── ajudantes de teste (arq §12.1): os ~30 arquivos que usam chofer_vindo/busca não mudam ──
-- Trayecto de teste por insert direto, sem limites: o canônico visível com essas pontas, nessa ordem.
create function testes.trayecto(p_a text default 'Centro', p_b text default 'Tipuro', p_pasa_por text default null)
returns uuid language plpgsql set search_path = '' as $$
declare
  v uuid;
begin
  select t.id into v from public.trayectos t
   where t.ponta_a_norm = interno.normalizar(p_a) and t.ponta_b_norm = interno.normalizar(p_b)
     and t.unido_a is null and not t.oculto
   order by t.criado_em limit 1;
  if v is null then
    insert into public.trayectos (ponta_a, ponta_b, pasa_por, zona_aprox, criado_em, ultimo_uso)
    values (btrim(p_a), btrim(p_b), p_pasa_por,
            extensions.st_setsrid(extensions.st_makepoint(-63.18, 9.75), 4326)::extensions.geography,
            interno.agora(), interno.agora())
    returning id into v;
  end if;
  return v;
end $$;

-- Sai a rodar pelo RPC de verdade, num trayecto de teste (o chofer entra nele sem limites).
create function testes.rodar(p_uid uuid, p_a text default 'Centro', p_b text default 'Tipuro',
                             p_sentido text default 'b', p_livres int default 2,
                             p_lat double precision default 9.75, p_lng double precision default -63.18)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_t uuid := testes.trayecto(p_a, p_b);
begin
  insert into public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
  values (p_uid, v_t, interno.agora()) on conflict do nothing;
  return testes.chamar(p_uid, format('select public.sair_a_rodar(%L, %L, %s, %s, %s)',
                                     v_t, p_sentido, p_livres, p_lat, p_lng));
end $$;

create or replace function testes.chofer_vindo(p_uid uuid, p_lat double precision, p_lng double precision,
                                               p_d0 double precision, p_destino text default 'Tipuro',
                                               p_livres integer default 3)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_ses uuid;
  ag timestamptz := interno.agora();
  sul constant float8 := 110600.0;   -- m por grau de latitude, aqui
begin
  perform testes.usuario(p_uid, 'chofer');
  -- trayecto de teste Centro ⇄ Tipuro; o destino vira o sentido
  perform testes.rodar(p_uid, 'Centro', 'Tipuro', case p_destino when 'Tipuro' then 'b' else 'a' end,
                       p_livres, p_lat - 0.02, p_lng);
  select id into v_ses from public.sessoes_rodar where chofer_id = p_uid and estado = 'rodando';
  insert into public.posicoes_chofer (sessao_id, chofer_id, geo, precisao_m, atualizado_em,
                                      m1_geo, m1_em, m2_geo, m2_em, m3_geo, m3_em)
  values (v_ses, p_uid,
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - p_d0 / sul), 4326)::extensions.geography,
          10, ag - interval '5 seconds',
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - p_d0 / sul), 4326)::extensions.geography,
          ag - interval '5 seconds',
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - (p_d0 + 100) / sul), 4326)::extensions.geography,
          ag - interval '25 seconds',
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat - (p_d0 + 200) / sul), 4326)::extensions.geography,
          ag - interval '45 seconds')
  on conflict (sessao_id) do update set geo = excluded.geo, atualizado_em = excluded.atualizado_em,
     m1_geo = excluded.m1_geo, m1_em = excluded.m1_em, m2_geo = excluded.m2_geo, m2_em = excluded.m2_em,
     m3_geo = excluded.m3_geo, m3_em = excluded.m3_em;
  update public.sessoes_rodar set ultimo_ping_em = ag - interval '5 seconds' where id = v_ses;
  return v_ses;
end $$;

revoke all on function testes.trayecto(text, text, text),
  testes.rodar(uuid, text, text, text, int, double precision, double precision)
  from public, anon, authenticated;
