-- D-101 · P1 por letreiro, só o que roda perto.
--   1. parâmetro grade_raio_m (2 km);
--   2. buscas ganham a origem do letreiro escolhido;
--   3. letreiros_rodando: a lista da P1 (origem → destino no sentido atual);
--   4. criar_busca aceita p_origem (opcional: apps antigos mandam só a ponta);
--   5. candidatos: com origem na busca, só carros com esse letreiro nesse sentido;
--   6. estado_atual devolve a origem da busca (P2/P3 mostram o letreiro inteiro).
-- O rodando_ahora fica para os apps de antes da D-101.

-- ── 1. parâmetro ─────────────────────────────────────────────────────────────
insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('grade_raio_m', 2000, 500, 5000, 'P1: raio dos letreiros rodando perto da passageira (D-101)')
on conflict (chave) do nothing;

-- ── 2. origem na busca ──────────────────────────────────────────────────────
alter table public.buscas
  add column origem text,
  add column origem_norm text;

-- ── 3. letreiros_rodando ────────────────────────────────────────────────────
-- Sessões rodando com puesto livre (D-069), ping < ping_vivo_s, movidas nos últimos
-- 10 min, a ≤ grade_raio_m. Agrupa por origem + destino canônicos NO SENTIDO ATUAL;
-- até 20, primeiro o letreiro com o carro mais perto. Só contagens, sem posição.
create function public.letreiros_rodando(p_lat double precision, p_lng double precision) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_agora timestamptz := interno.agora();
  v_ponto extensions.geography;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  return interno.ok(jsonb_build_object('letreiros', coalesce((
    select jsonb_agg(jsonb_build_object('origem', x.origem, 'destino', x.destino, 'carros', x.n)
                     order by x.perto, x.n desc, x.destino, x.origem)
      from (select interno.nome_ponta(l.canon_o, array_agg(l.grafia_o)) as origem,
                   interno.nome_ponta(l.canon_d, array_agg(l.grafia_d)) as destino,
                   count(*)::int as n, min(l.dist) as perto
              from (select case s.sentido when 'a' then s.ponta_b else s.ponta_a end as grafia_o,
                           case s.sentido when 'a' then s.ponta_a else s.ponta_b end as grafia_d,
                           interno.ponta_canonica(case s.sentido when 'a' then s.ponta_b_norm
                                                                     else s.ponta_a_norm end) as canon_o,
                           interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm
                                                                     else s.ponta_b_norm end) as canon_d,
                           extensions.st_distance(p.geo, v_ponto) as dist
                      from public.sessoes_rodar s
                      join public.posicoes_chofer p on p.sessao_id = s.id
                      join public.usuarios u on u.id = s.chofer_id
                     where s.estado = 'rodando'
                       and s.livres > 0
                       and not s.sem_sinal_forcado
                       and not u.suspenso
                       and s.chofer_id is distinct from v_uid
                       and s.ultimo_ping_em > v_agora - make_interval(secs => interno.param('ping_vivo_s'))
                       and p.ultimo_movimento_em > v_agora - interval '10 minutes'
                       and extensions.st_dwithin(p.geo, v_ponto, interno.param('grade_raio_m'))) l
             group by l.canon_o, l.canon_d
             order by min(l.dist), count(*) desc
             limit 20) x), '[]'::jsonb)));
end $$;
revoke all on function public.letreiros_rodando(double precision, double precision) from public, anon;
grant execute on function public.letreiros_rodando(double precision, double precision) to authenticated;

-- ── 4. criar_busca com p_origem ─────────────────────────────────────────────
-- Igual ao de 20261208140000_sempre_nome_da_rua, com a origem no fim (default null:
-- o app de antes da D-101 continua chamando com 5 argumentos).
drop function public.criar_busca(text, double precision, double precision, text, text);
create function public.criar_busca(p_ponta text, p_lat double precision, p_lng double precision,
                                   p_esquina_nome text default null, p_referencia text default null,
                                   p_origem text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  v_ponta text := btrim(coalesce(p_ponta, ''));
  v_origem text := nullif(btrim(coalesce(p_origem, '')), '');
  v_ref text := nullif(btrim(coalesce(p_referencia, '')), '');
  v_nome text := left(nullif(btrim(coalesce(p_esquina_nome, '')), ''), 120);
  v_ponto extensions.geometry;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('busca:' || v_uid::text, 0));

  if v_ponta = '' then return interno.erro('invalido', '{"campo":"ponta","motivo":"vazia"}'); end if;
  if char_length(v_ponta) > 30 then
    return interno.erro('invalido', '{"campo":"ponta","motivo":"longa"}');
  end if;
  if char_length(v_origem) > 30 then                                              -- D-101
    return interno.erro('invalido', '{"campo":"origem","motivo":"longa"}');
  end if;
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
  insert into public.buscas (passageiro_id, ponta, ponta_norm, origem, origem_norm, esquina, esquina_exata,
                             esquina_nome, referencia, criada_em)
  values (v_uid, v_ponta, interno.ponta_canonica(v_ponta),
          v_origem, case when v_origem is null then null else interno.ponta_canonica(v_origem) end,
          extensions.st_snaptogrid(v_ponto, 0.0005)::extensions.geography,
          v_ponto::extensions.geography, v_nome, v_ref, v_agora)
  returning id into v_id;

  return interno.ok(jsonb_build_object('busca_id', v_id));
end $$;
revoke all on function public.criar_busca(text, double precision, double precision, text, text, text)
  from public, anon;
grant execute on function public.criar_busca(text, double precision, double precision, text, text, text)
  to authenticated;

-- ── 5. candidatos: o letreiro inteiro ───────────────────────────────────────
-- Igual ao de 20261207180000_sinais_confianca, com uma linha a mais: busca com origem
-- só traz carros que vêm dessa origem (o destino já era conferido).
create or replace function interno.candidatos(p_busca uuid, p_cuantos int, p_incluir_perto boolean default false)
returns table (chofer_id uuid, sessao_id uuid, nome text, modelo text, cor text,
               ponta_origem text, ponta_destino text, livres int, distancia_m int,
               lat double precision, lng double precision, direcao text, perto boolean,
               viagens int, calificacao numeric)
language sql stable security definer set search_path = '' as $$
  with b as (select x.*, interno.ponta_canonica(x.ponta_norm) as alvo,
                    case when x.origem_norm is null then null
                         else interno.ponta_canonica(x.origem_norm) end as de
               from public.buscas x where x.id = p_busca and x.encerrada_em is null),
  prm as (select interno.param('ping_vivo_s')               as vivo,
                 interno.param('lista_raio_max_m',  b.alvo)   as rmax,
                 interno.param('lista_raio_min_m',  b.alvo)   as rmin,
                 interno.param('aproximacao_m',     b.alvo)   as aprox,
                 interno.param('parado_na_lista_s', b.alvo)   as parado_s,
                 interno.param('lista_max_carros')          as maxc,
                 interno.param('nao_repetir_min')           as nao_rep
            from b),
  c as (
    select s.chofer_id, s.id as sessao_id, u.primeiro_nome as nome, c.modelo, c.cor,
           case s.sentido when 'a' then s.ponta_b else s.ponta_a end as ponta_origem,
           case s.sentido when 'a' then s.ponta_a else s.ponta_b end as ponta_destino,
           s.livres::int as livres, d.d0,
           extensions.st_y(pc.geo::extensions.geometry) as lat, extensions.st_x(pc.geo::extensions.geometry) as lng,
           case
             when d.tem_m2 and d.d3 - d.d1 >= prm.aprox                                  -- caiu ≥ 50 m
                  and d.d0 <= d.d1 + greatest(20, 2 * coalesce(pc.precisao_m, 10))       -- não se afasta (ruído)
                  and (pc.parado_desde is null
                       or pc.parado_desde > interno.agora() - make_interval(secs => prm.parado_s))
               then 'vem'
             when not d.tem_m2 or pc.parado_desde is not null then 'parado'
             else 'outra'
           end as direcao,
           d.d0 < prm.rmin as perto,
           u.viagens
      from b cross join prm
      join public.posicoes_chofer pc on extensions.st_dwithin(pc.geo, b.esquina, prm.rmax)   -- GiST, 5 km
      join public.sessoes_rodar s    on s.id = pc.sessao_id and s.estado = 'rodando'
      join public.usuarios u         on u.id = s.chofer_id
      join public.carros c           on c.chofer_id = s.chofer_id
     cross join lateral interno.distancias_esquina(pc, b.esquina) d
     where pc.atualizado_em > interno.agora() - make_interval(secs => prm.vivo)         -- ping < 40 s
       and not s.sem_sinal_forcado
       and not u.suspenso
       and interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end) = b.alvo
       and (b.de is null                                                               -- D-101: o letreiro
            or interno.ponta_canonica(case s.sentido when 'a' then s.ponta_b_norm else s.ponta_a_norm end) = b.de)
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
       and (p_incluir_perto or d.d0 >= prm.rmin))
  select c.chofer_id, c.sessao_id, c.nome, c.modelo, c.cor, c.ponta_origem, c.ponta_destino, c.livres,
         (case when c.d0 < 1000 then greatest(100, round(c.d0 / 100) * 100)
               else round(c.d0 / 500) * 500 end)::int,
         c.lat, c.lng, c.direcao, c.perto,
         c.viagens, interno.calificacao_publica(c.chofer_id)
    from c
   order by (c.direcao = 'vem') desc, c.d0
   limit (select maxc from prm) $$;
revoke all on function interno.candidatos(uuid, int, boolean) from public, anon, authenticated;

-- ── 6. estado_atual: a origem da busca ──────────────────────────────────────
-- Igual ao de 20261207180000_sinais_confianca, com `busca.origem` (null nas buscas
-- de antes da D-101).
create or replace function public.estado_atual(p_com_viagens boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_base jsonb := interno.estado_atual_base(p_com_viagens);
  u public.usuarios;
  cal record;
begin
  select * into u from public.usuarios where id = auth.uid();
  if u.id is null then return v_base; end if;
  if jsonb_typeof(v_base -> 'busca') = 'object' then
    v_base := jsonb_set(v_base, '{busca,origem}', coalesce(to_jsonb(
      (select b.origem from public.buscas b where b.id = (v_base #>> '{busca,id}')::uuid)), 'null'::jsonb));
  end if;
  select * into cal from interno.calificacao(u.id);
  return v_base || jsonb_build_object(
    'identidade', jsonb_build_object(
      'nombres', u.nombres, 'apellidos', u.apellidos, 'cedula', u.cedula_mascara,
      'tem_foto', u.foto_perfil is not null,
      'foto', u.foto_perfil),
    'verificacao', jsonb_build_object(
      'estado', u.verificacao,
      'obrigatoria', interno.param('verificacao_obrigatoria') >= 1,
      'conta',  interno.verificacao_json((select v from public.verificacoes v
                  where v.usuario_id = u.id and v.tipo = 'conta'
                  order by v.criado_em desc limit 1)),
      'carro',  interno.verificacao_json((select v from public.verificacoes v
                  where v.usuario_id = u.id and v.tipo = 'carro'
                    and v.estado in ('rascunho', 'en_revision', 'rechazada') limit 1)),
      'perfil', interno.verificacao_json((select v from public.verificacoes v
                  where v.usuario_id = u.id and v.tipo = 'perfil'
                    and v.estado in ('rascunho', 'en_revision', 'rechazada') limit 1)),
      'carro_pendente', (select jsonb_build_object('modelo', p.modelo, 'cor', p.cor, 'placa', p.placa,
                                                   'puestos_total', p.puestos_total)
                           from public.carros_pendentes p where p.chofer_id = u.id)),
    -- PY-315
    'estrelas_pendente', case when u.papel = 'passageiro' then interno.estrelas_pendente(u.id) end,
    'calificacao', case when u.papel = 'chofer' then jsonb_build_object(
                     'media', case when cal.n >= interno.param('estrelas_min_notas') then cal.media end,
                     'n', cal.n) end);
end $$;
