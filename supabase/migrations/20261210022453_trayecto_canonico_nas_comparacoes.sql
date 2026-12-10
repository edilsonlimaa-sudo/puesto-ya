-- PY-340 · Trayecto canônico nas comparações (D-090, D-036; arq §2.2, §2.5, §4.2, §4.4, §4.6, §4.8)
--
-- O par (trayecto canônico, sentido) em texto, '<uuid>_<a|b>', substitui a ponta canônica nas
-- 4 comparações (candidatos, motivo_saida, proximo_intervalo, rodando_ahora). A busca passa a
-- guardar esse par em buscas.alvos, por isso a troca da busca vem junto: sem ela não há com o
-- que comparar (criar_busca com alvos; o resto do PY-341 vem na migração seguinte).
-- Saem apelidos_ponta, parametros_ponta, interno.ponta_canonica/nome_ponta/ponta_destino;
-- a sobrescrita (L) passa a ser por trayecto (parametros_trayecto).

-- ── trayecto_canonico ──────────────────────────────────────────────────────────────────
create function interno.trayecto_canonico(p_id uuid, p_sentido text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(t.unido_a, t.id)::text || '_' ||
         case when t.unido_a is not null and t.invertido
              then case p_sentido when 'a' then 'b' else 'a' end
              else p_sentido end
    from public.trayectos t where t.id = p_id $$;

-- ── parâmetros por trayecto (era por ponta) ───────────────────────────────────────────
-- Os valores de parametros_ponta não têm como virar trayecto (eram texto de ponta) e só
-- existem nos testes do fundador: saem com a tabela.
create table public.parametros_trayecto (
  trayecto_id uuid not null references public.trayectos(id) on delete cascade,
  chave       text not null references public.parametros(chave),
  valor       numeric not null,
  primary key (trayecto_id, chave)
);
alter table public.parametros_trayecto enable row level security;   -- sem política: só painel
revoke all on public.parametros_trayecto from anon, authenticated;

drop function interno.param(text, text);
create function interno.param(p_chave text, p_trayecto uuid default null) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  v numeric;
begin
  select coalesce(
           (select pt.valor from public.parametros_trayecto pt
             where pt.chave = p_chave and p_trayecto is not null
               and pt.trayecto_id = interno.trayecto_raiz(p_trayecto)),
           (select p.valor from public.parametros p where p.chave = p_chave))
    into v;
  if v is null then
    raise exception 'parâmetro inexistente: %', p_chave;
  end if;
  return v;
end $$;

-- ── buscas: alvos no lugar da ponta ────────────────────────────────────────────────────
-- As abertas (só testes) encerram; as antigas ficam com alvos = null.
update public.buscas
   set encerrada_em = now(), encerrada_motivo = 'substituida'
 where encerrada_em is null;
alter table public.buscas
  drop column ponta,
  drop column ponta_norm,
  add column alvos text[],
  add constraint buscas_alvos_check check (
    (alvos is null and encerrada_em is not null)
    or (cardinality(alvos) between 1 and 3
        and array_to_string(alvos, ' ') ~ '^[0-9a-f-]{36}_[ab]( [0-9a-f-]{36}_[ab]){0,2}$'));

-- ── criar_busca(alvos, lat, lng, esquina_nome, referencia) ────────────────────────────
drop function public.criar_busca(text, double precision, double precision, text, text);
create function public.criar_busca(p_alvos jsonb, p_lat double precision, p_lng double precision,
                                   p_esquina_nome text default null, p_referencia text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  v_ref text := nullif(btrim(coalesce(p_referencia, '')), '');
  v_nome text := left(nullif(btrim(coalesce(p_esquina_nome, '')), ''), 120);
  v_ponto extensions.geometry;
  v_alvos text[] := '{}';
  v_item jsonb;
  v_id text;
  v_sentido text;
  t public.trayectos;
  v_canon text;
  v_id_busca uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('busca:' || v_uid::text, 0));

  if p_alvos is null or jsonb_typeof(p_alvos) <> 'array' or jsonb_array_length(p_alvos) not between 1 and 3 then
    return interno.erro('invalido', '{"campo":"alvos"}');
  end if;
  for v_item in select x from jsonb_array_elements(p_alvos) x loop
    v_id := lower(v_item ->> 'trayecto_id');
    v_sentido := v_item ->> 'sentido';
    if jsonb_typeof(v_item) <> 'object' or v_id is null
       or v_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or v_sentido is null or v_sentido not in ('a', 'b') then
      return interno.erro('invalido', '{"campo":"alvos"}');
    end if;
  end loop;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  if char_length(v_ref) > 40 then
    return interno.erro('invalido', '{"campo":"referencia","motivo":"longa"}');
  end if;
  if v_ref is not null and interno.texto_bloqueado(v_ref) then
    return interno.erro('texto_bloqueado', '{"campo":"referencia"}');
  end if;
  if v_nome is not null and interno.texto_bloqueado(v_nome) then                -- D-088
    return interno.erro('texto_bloqueado', '{"campo":"esquina"}');
  end if;

  -- cada alvo vira o par canônico; repetidos (ou unidos no mesmo) caem; oculto → indisponivel
  for v_item in select x from jsonb_array_elements(p_alvos) x loop
    select * into t from public.trayectos x
     where x.id = interno.trayecto_raiz((v_item ->> 'trayecto_id')::uuid);
    if t.id is null or t.oculto then return interno.erro('indisponivel'); end if;
    v_canon := interno.trayecto_canonico((v_item ->> 'trayecto_id')::uuid, v_item ->> 'sentido');
    if not v_canon = any(v_alvos) then
      v_alvos := v_alvos || v_canon;
    end if;
  end loop;

  -- a busca só termina com "subiu" ou substituída; com pedido/apartado em andamento, não
  if exists (select 1 from public.pedidos x where x.passageiro_id = v_uid and x.estado in ('criado', 'entregue'))
     or exists (select 1 from public.apartados x where x.passageiro_id = v_uid and x.estado <> 'fechado') then
    return interno.erro('estado_mudou');
  end if;

  if (select count(*) from public.buscas b
       where b.passageiro_id = v_uid and b.criada_em > v_agora - interval '10 minutes') >= 6 then
    perform interno.registrar_evento('limite_atingido', '{"tipo":"busca"}', v_uid);
    return interno.erro('limite');
  end if;

  update public.buscas
     set encerrada_em = v_agora, encerrada_motivo = 'substituida'
   where passageiro_id = v_uid and encerrada_em is null;

  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);
  insert into public.buscas (passageiro_id, alvos, esquina, esquina_exata, esquina_nome, referencia, criada_em)
  values (v_uid, v_alvos,
          extensions.st_snaptogrid(v_ponto, 0.0005)::extensions.geography,
          v_ponto::extensions.geography, v_nome, v_ref, v_agora)
  returning id into v_id_busca;

  return interno.ok(jsonb_build_object('busca_id', v_id_busca));
end $$;

-- Os alvos da busca para o estado_atual (a P2/P3 reabrem): par, pontas e "Pasa por" do canônico.
create function interno.alvos_json(p_alvos text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'trayecto_id', t.id, 'sentido', x.sentido,
           'ponta_origem', case x.sentido when 'a' then t.ponta_b else t.ponta_a end,
           'ponta_destino', case x.sentido when 'a' then t.ponta_a else t.ponta_b end,
           'pasa_por', t.pasa_por) order by x.n), '[]'::jsonb)
    from unnest(p_alvos) with ordinality as a(alvo, n)
   cross join lateral (select split_part(a.alvo, '_', 1)::uuid as id, split_part(a.alvo, '_', 2) as sentido, a.n) x
    join public.trayectos t on t.id = x.id $$;

-- ── interno.candidatos: o carro entra se roda em qualquer alvo, no sentido certo ─────────
create or replace function interno.candidatos(p_busca uuid, p_cuantos integer, p_incluir_perto boolean default false)
returns table(chofer_id uuid, sessao_id uuid, nome text, modelo text, cor text, ponta_origem text,
              ponta_destino text, livres integer, distancia_m integer, lat double precision,
              lng double precision, direcao text, perto boolean, viagens integer, calificacao numeric)
language sql stable security definer set search_path = '' as $$
  with b as (select x.* from public.buscas x where x.id = p_busca and x.encerrada_em is null),
  prm as (select interno.param('ping_vivo_s')               as vivo,
                 interno.param('lista_max_carros')          as maxc,
                 interno.param('nao_repetir_min')           as nao_rep,
                 -- pré-filtro GiST: o maior raio entre os trayectos dos alvos (L por trayecto)
                 (select max(interno.param('lista_raio_max_m', split_part(a, '_', 1)::uuid))
                    from unnest(b.alvos) a)                 as rmax_pre
            from b),
  c as (
    select s.chofer_id, s.id as sessao_id, u.primeiro_nome as nome, c.modelo, c.cor,
           case s.sentido when 'a' then s.ponta_b else s.ponta_a end as ponta_origem,
           case s.sentido when 'a' then s.ponta_a else s.ponta_b end as ponta_destino,
           s.livres::int as livres, d.d0,
           extensions.st_y(pc.geo::extensions.geometry) as lat, extensions.st_x(pc.geo::extensions.geometry) as lng,
           case
             when d.tem_m2 and d.d3 - d.d1 >= ps.aprox                                    -- caiu ≥ 50 m
                  and d.d0 <= d.d1 + greatest(20, 2 * coalesce(pc.precisao_m, 10))       -- não se afasta (ruído)
                  and (pc.parado_desde is null
                       or pc.parado_desde > interno.agora() - make_interval(secs => ps.parado_s))
               then 'vem'
             when not d.tem_m2 or pc.parado_desde is not null then 'parado'
             else 'outra'
           end as direcao,
           d.d0 < ps.rmin as perto,
           u.viagens
      from b cross join prm
      join public.posicoes_chofer pc on extensions.st_dwithin(pc.geo, b.esquina, prm.rmax_pre) -- GiST, 5 km
      join public.sessoes_rodar s    on s.id = pc.sessao_id and s.estado = 'rodando'
      join public.usuarios u         on u.id = s.chofer_id
      join public.carros c           on c.chofer_id = s.chofer_id
     -- parâmetros (L) do trayecto DESTE carro
     cross join lateral (select interno.param('lista_raio_max_m',  s.trayecto_id) as rmax,
                                interno.param('lista_raio_min_m',  s.trayecto_id) as rmin,
                                interno.param('aproximacao_m',     s.trayecto_id) as aprox,
                                interno.param('parado_na_lista_s', s.trayecto_id) as parado_s) ps
     cross join lateral interno.distancias_esquina(pc, b.esquina) d
     where pc.atualizado_em > interno.agora() - make_interval(secs => prm.vivo)         -- ping < 40 s
       and not s.sem_sinal_forcado
       and not u.suspenso
       and interno.trayecto_canonico(s.trayecto_id, s.sentido) = any(b.alvos)          -- trayecto e sentido (D-090)
       and d.d0 <= ps.rmax                                                             -- raio do trayecto do carro
       and s.livres >= p_cuantos                                                       -- ¿Cuántos?
       and s.chofer_id is distinct from b.passageiro_id
       and not exists (select 1 from public.pedidos p                                  -- D-023: sem pedido aberto
                        where p.chofer_id = s.chofer_id and p.estado in ('criado', 'entregue'))
       and not exists (select 1 from public.pedidos p                                  -- D-055: No/silêncio NESTA busca
                        where p.busca_id = b.id and p.chofer_id = s.chofer_id
                          and p.estado in ('recusado', 'sem_resposta'))
       and not exists (select 1 from public.pedidos p                                  -- D-075: No há < 30 min
                        where p.passageiro_id = b.passageiro_id and p.chofer_id = s.chofer_id
                          and p.estado = 'recusado'
                          and p.respondido_em > interno.agora() - make_interval(mins => prm.nao_rep::int))
       and (p_incluir_perto or d.d0 >= ps.rmin))
  select c.chofer_id, c.sessao_id, c.nome, c.modelo, c.cor, c.ponta_origem, c.ponta_destino, c.livres,
         (case when c.d0 < 1000 then greatest(100, round(c.d0 / 100) * 100)
               else round(c.d0 / 500) * 500 end)::int,
         c.lat, c.lng, c.direcao, c.perto,
         c.viagens, interno.calificacao_publica(c.chofer_id)
    from c
   order by (c.direcao = 'vem') desc, c.d0
   limit (select maxc from prm) $$;

-- ── interno.motivo_saida: par do carro fora dos alvos → trocou_sentido ─────────────────
create or replace function interno.motivo_saida(p_busca uuid, p_cuantos integer, p_choferes uuid[])
returns table(chofer_id uuid, motivo text)
language sql stable security definer set search_path = '' as $$
  with b as (select x.* from public.buscas x where x.id = p_busca),
  prm as (select interno.param('ping_vivo_s') as vivo)
  select q.id,
         case
           when s.id is null or s.estado = 'fora' then
             case when s.motivo_fim = 'suspenso' or u.suspenso then null else 'deixou_de_rodar' end
           when u.suspenso then null
           when pc.sessao_id is null or s.sem_sinal_forcado
                or pc.atualizado_em <= interno.agora() - make_interval(secs => prm.vivo) then 'sem_sinal'
           when exists (select 1 from public.pedidos p
                         where p.chofer_id = q.id and p.estado in ('criado', 'entregue')) then 'outro_pedido'
           -- excluído desta busca (disse No / silêncio): some sem cartão cinza
           when exists (select 1 from public.pedidos p
                         where p.busca_id = b.id and p.chofer_id = q.id
                           and p.estado in ('recusado', 'sem_resposta')) then null
           when s.livres < p_cuantos then 'lotou'
           -- trocou o sentido ou, parado, trocou de trayecto (D-090)
           when not interno.trayecto_canonico(s.trayecto_id, s.sentido) = any(b.alvos) then 'trocou_sentido'
         end
    from b cross join prm
   cross join unnest(p_choferes) as q(id)
    left join public.usuarios u on u.id = q.id
    left join lateral (select * from public.sessoes_rodar x where x.chofer_id = q.id
                        order by (x.estado = 'rodando') desc, x.iniciou_em desc limit 1) s on true
    left join public.posicoes_chofer pc on pc.sessao_id = s.id and s.estado = 'rodando' $$;

-- ── proximo_intervalo (arq §4.4 passo 8) ───────────────────────────────────────────────
create or replace function interno.proximo_intervalo(p_sessao uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.sessoes_rodar;
  v_par text;
  v_geo extensions.geography;
  v_teto int;
begin
  select * into s from public.sessoes_rodar where id = p_sessao;
  v_par := interno.trayecto_canonico(s.trayecto_id, s.sentido);
  v_teto := floor(interno.param('ping_vivo_s', s.trayecto_id) / 2)::int;
  if interno.sessao_em_embarque(p_sessao) then
    return least(2, v_teto);
  end if;
  if exists (select 1 from public.apartados a where a.sessao_id = p_sessao and a.estado <> 'fechado') then
    return least(10, v_teto);
  end if;
  select pc.geo into v_geo from public.posicoes_chofer pc where pc.sessao_id = p_sessao;
  if v_geo is not null and exists (
       select 1 from public.buscas b
        where b.encerrada_em is null
          and extensions.st_dwithin(b.esquina, v_geo, 2000)
          and v_par = any(b.alvos)
          and (b.ultima_consulta_em > interno.agora() - interval '60 seconds'
               or exists (select 1 from public.pedidos p
                           where p.busca_id = b.id and p.estado in ('criado', 'entregue')))) then
    return least(10, v_teto);
  end if;
  return least(20, v_teto);
end $$;

-- ── rodando_ahora(lat, lng): grupos (trayecto canônico, sentido), até 40, + célula ─────
create or replace function public.rodando_ahora(p_lat double precision, p_lng double precision)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_agora timestamptz := interno.agora();
  v_ponto extensions.geography;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  return interno.ok(jsonb_build_object(
    'celula', extensions.st_geohash(v_ponto::extensions.geometry, 6),
    'trayectos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'trayecto_id', g.id, 'sentido', g.sentido,
               'ponta_origem', g.origem, 'ponta_destino', g.destino,
               'pasa_por', g.pasa_por, 'carros', g.n) order by g.ordem)
        from (select t.id, x.sentido, x.n,
                     case x.sentido when 'a' then t.ponta_b else t.ponta_a end as origem,
                     case x.sentido when 'a' then t.ponta_a else t.ponta_b end as destino,
                     t.pasa_por,
                     row_number() over (order by x.n desc,
                       case x.sentido when 'a' then t.ponta_a_norm else t.ponta_b_norm end, t.id, x.sentido) as ordem
                from (select split_part(y.par, '_', 1)::uuid as id, split_part(y.par, '_', 2) as sentido,
                             count(*)::int as n
                        from (select interno.trayecto_canonico(s.trayecto_id, s.sentido) as par
                                from public.sessoes_rodar s
                                join public.posicoes_chofer p on p.sessao_id = s.id
                               where s.estado = 'rodando'
                                 and s.livres > 0
                                 and s.chofer_id is distinct from v_uid
                                 and s.ultimo_ping_em > v_agora
                                       - make_interval(secs => interno.param('ping_vivo_s', s.trayecto_id))
                                 and p.ultimo_movimento_em > v_agora - interval '10 minutes'
                                 and extensions.st_dwithin(p.geo, v_ponto, 5000)) y
                       group by y.par) x
                join public.trayectos t on t.id = x.id and not t.oculto      -- oculto fica fora (D-094)
               order by 7
               limit 40) g), '[]'::jsonb)));
end $$;

-- ── liquidez por trayecto ──────────────────────────────────────────────────────────────
alter table public.liquidez rename column carros_por_ponta to carros_por_trayecto;
create or replace function interno.foto_liquidez() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_agora timestamptz := interno.agora();
  v_foto timestamptz := date_trunc('hour', v_agora)
                        + floor(extract(minute from v_agora) / 5) * interval '5 minutes';
begin
  insert into public.liquidez (foto_em, celula, carros_rodando, carros_por_trayecto)
  select v_foto, x.celula, sum(x.n)::int, jsonb_object_agg(x.par, x.n)
    from (select extensions.st_geohash(pc.geo::extensions.geometry, 6) as celula,
                 interno.trayecto_canonico(s.trayecto_id, s.sentido) as par, count(*) as n
            from public.sessoes_rodar s
            join public.posicoes_chofer pc on pc.sessao_id = s.id
            join public.usuarios u on u.id = s.chofer_id
           where s.estado = 'rodando' and not u.teste and not s.gps_simulado
             and s.ultimo_ping_em > v_agora - make_interval(secs => interno.param('ping_vivo_s'))
           group by 1, 2) x
   group by x.celula
  on conflict (foto_em, celula) do nothing;
end $$;

-- ── config_app: sem a sobrescrita (o app nunca a usou, arq §2.2) ───────────────────────
create or replace function public.config_app() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return interno.ok(jsonb_build_object(
    'parametros',
      (select coalesce(jsonb_object_agg(p.chave, p.valor), '{}') from public.parametros p),
    'config',
      (select coalesce(jsonb_object_agg(c.chave, c.valor), '{}') from public.config c
        where c.chave in ('versao_minima', 'otp_canal', 'contato_suporte'))));
end $$;

-- ── estado_atual: a busca aberta traz os alvos ─────────────────────────────────────────
do $$
declare
  v text := pg_get_functiondef('interno.estado_atual_base(boolean)'::regprocedure);
  v_antes text := $q$'id', b.id, 'ponta', b.ponta, 'esquina_nome'$q$;
begin
  if position(v_antes in v) = 0 then raise exception 'estado_atual_base: trecho da busca não encontrado'; end if;
  execute replace(v, v_antes, $q$'id', b.id, 'alvos', interno.alvos_json(b.alvos), 'esquina_nome'$q$);
end $$;

-- ── parâmetros (L) pelo trayecto da sessão: apartar, recibo, ping, troca de trayecto ────
do $$
declare
  v text;
begin
  -- apartar: raio mínimo do trayecto do carro (antes: da ponta da busca)
  v := pg_get_functiondef('interno.apartar_base(uuid, uuid, integer, text, uuid)'::regprocedure);
  if position($q$interno.param('lista_raio_min_m', interno.ponta_canonica(b.ponta_norm))$q$ in v) = 0 then
    raise exception 'apartar_base: trecho não encontrado';
  end if;
  execute replace(v, $q$interno.param('lista_raio_min_m', interno.ponta_canonica(b.ponta_norm))$q$,
                     $q$interno.param('lista_raio_min_m', s.trayecto_id)$q$);

  -- recibo: prazo de resposta do trayecto do chofer
  v := pg_get_functiondef('public.recibo(text, uuid, text)'::regprocedure);
  if position($q$interno.param('pedido_resposta_s')$q$ in v) = 0 then
    raise exception 'recibo: trecho não encontrado';
  end if;
  execute replace(v, $q$interno.param('pedido_resposta_s')$q$, $q$interno.param('pedido_resposta_s', s.trayecto_id)$q$);
end $$;

drop function interno.ping_apartado(uuid, extensions.geography, double precision, double precision,
                                    timestamp with time zone, text);
create function interno.ping_apartado(p_ap uuid, p_geo extensions.geography, p_lat double precision,
                                      p_lng double precision, p_agora timestamp with time zone)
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

do $$
declare
  v text := pg_get_functiondef('public.ping(double precision, double precision, double precision, double precision, timestamp with time zone, boolean)'::regprocedure);
  r record;
begin
  for r in select * from (values
      ($q$  v_ponta text;
$q$, ''),
      ($q$  v_ponta := case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end;
$q$, ''),
      ($q$interno.param('ping_vivo_s', v_ponta)$q$, $q$interno.param('ping_vivo_s', s.trayecto_id)$q$),
      ($q$interno.param('velocidade_parado_kmh', v_ponta)$q$, $q$interno.param('velocidade_parado_kmh', s.trayecto_id)$q$),
      ($q$interno.ping_apartado(r.id, v_geo, p_lat, p_lng, v_agora, v_ponta)$q$,
       $q$interno.ping_apartado(r.id, v_geo, p_lat, p_lng, v_agora)$q$)) x(antes, depois) loop
    if position(r.antes in v) = 0 then raise exception 'ping: trecho não encontrado: %', r.antes; end if;
    v := replace(v, r.antes, r.depois);
  end loop;
  execute v;
end $$;

create or replace function interno.sessao_em_movimento(p_sessao uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.posicoes_chofer;
begin
  select * into p from public.posicoes_chofer x where x.sessao_id = p_sessao;
  if p.sessao_id is null then return false; end if;
  return coalesce(p.velocidade_kmh, 0) >= interno.param('velocidade_parado_kmh',
                                            (select s.trayecto_id from public.sessoes_rodar s where s.id = p_sessao))
      or (p.ultimo_movimento_em is not null
          and p.ultimo_movimento_em >= coalesce(p.anterior_em, p.atualizado_em));
end $$;

-- ── saem as pontas canônicas ───────────────────────────────────────────────────────────
drop function interno.ponta_destino(public.sessoes_rodar);
drop function interno.nome_ponta(text, text[]);
drop function interno.ponta_canonica(text);
drop table public.apelidos_ponta;
drop table public.parametros_ponta;

-- ── ajudante de teste: mantém a assinatura (ponta → trayecto Centro ⇄ Tipuro + sentido) ─
-- [{trayecto_id: Centro ⇄ Tipuro, sentido}] indo para a ponta (Centro → 'a', outra → 'b')
create function testes.alvos(p_ponta text default 'Tipuro') returns jsonb
language sql set search_path = '' as $$
  select jsonb_build_array(jsonb_build_object(
    'trayecto_id', testes.trayecto('Centro', 'Tipuro'),
    'sentido', case interno.normalizar(p_ponta) when 'centro' then 'a' else 'b' end)) $$;

create or replace function testes.busca(p_uid uuid, p_lat double precision, p_lng double precision,
                                        p_ponta text default 'Tipuro')
returns uuid language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.usuarios where id = p_uid) then
    perform testes.usuario(p_uid, 'passageiro');
  end if;
  return (testes.chamar(p_uid, format(
    'select public.criar_busca(%L, %s, %s, ''Av. Orinoco con Av. Juncal'', ''frente a la panadería'')',
    testes.alvos(p_ponta), p_lat, p_lng)) ->> 'busca_id')::uuid;
end $$;

revoke all on function interno.trayecto_canonico(uuid, text), interno.param(text, uuid),
  interno.alvos_json(text[]),
  interno.ping_apartado(uuid, extensions.geography, double precision, double precision, timestamp with time zone)
  from public, anon, authenticated;
revoke all on function public.criar_busca(jsonb, double precision, double precision, text, text)
  from public, anon, authenticated;
grant execute on function public.criar_busca(jsonb, double precision, double precision, text, text) to authenticated;
