-- PY-305 · D-075: a P3 mostra todos os carros do letreiro dela num raio de 5 km.
-- Sai o filtro "estar se aproximando" de D-036: a aproximação vira o rótulo `direcao`
-- ('vem' | 'outra' | 'parado'), que só troca na tela se a nova direção durar ~30 s.
-- Carro a < 150 m continua na lista com `perto` (o app mostra sem botão: "Está llegando");
-- o `apartar` segue dando `muito_perto` (a distância arredondada a 100 m não cruza os 150 m).
-- Distância na tela: passos de 100 m abaixo de 1 km, de 500 m acima.
-- Único limite novo do chofer: depois de um No, a mesma passageira não lhe pede de novo
-- por 30 min (em qualquer busca).

-- ── parâmetros (o seed.sql recebe os mesmos valores para bancos novos) ─────────
update public.parametros set valor = 5000,
       descricao = 'Raio da lista e do apartar (D-075; antes 1 km, D-036). Aceita sobrescrita por ponta'
 where chave = 'lista_raio_max_m';
update public.parametros set valor = 8, descricao = 'Cartões na lista (D-075)' where chave = 'lista_max_carros';
insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('direcao_histerese_s', 30, 0, 120, 'A direção na tela só troca se a nova durar isso (D-075)'),
  ('nao_repetir_min',     30, 0, 120, 'Depois de um No, a mesma passageira não pede ao mesmo chofer (D-075)')
on conflict (chave) do nothing;

-- ── direção mostrada por busca e carro (histerese) ───────────────────────────
create table public.direcao_exibida (
  busca_id    uuid not null references public.buscas (id) on delete cascade,
  sessao_id   uuid not null references public.sessoes_rodar (id) on delete cascade,
  direcao     text not null check (direcao in ('vem', 'outra', 'parado')),
  bruta       text not null check (bruta in ('vem', 'outra', 'parado')),
  bruta_desde timestamptz not null,
  primary key (busca_id, sessao_id)
);
alter table public.direcao_exibida enable row level security;
revoke all on public.direcao_exibida from anon, authenticated;

-- ── núcleo ───────────────────────────────────────────────────────────────────
drop function interno.candidatos(uuid, int, boolean);
create function interno.candidatos(p_busca uuid, p_cuantos int, p_incluir_perto boolean default false)
returns table (chofer_id uuid, sessao_id uuid, nome text, modelo text, cor text,
               ponta_origem text, ponta_destino text, livres int, distancia_m int,
               lat double precision, lng double precision, direcao text, perto boolean)
language sql stable security definer set search_path = '' as $$
  with b as (select x.*, interno.ponta_canonica(x.ponta_norm) as alvo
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
           d.d0 < prm.rmin as perto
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
         c.lat, c.lng, c.direcao, c.perto
    from c
   order by (c.direcao = 'vem') desc, c.d0
   limit (select maxc from prm) $$;
revoke all on function interno.candidatos(uuid, int, boolean) from public, anon, authenticated;

-- ── motivos de saída: sem `chegando` (fica na lista com `perto`) e sem `ja_passou`
--    (vira direção 'outra') ─────────────────────────────────────────────────────
create or replace function interno.motivo_saida(p_busca uuid, p_cuantos int, p_choferes uuid[])
returns table (chofer_id uuid, motivo text)
language sql stable security definer set search_path = '' as $$
  with b as (select x.*, interno.ponta_canonica(x.ponta_norm) as alvo from public.buscas x where x.id = p_busca),
  prm as (select interno.param('ping_vivo_s') as vivo,
                 interno.param('lista_raio_min_m', b.alvo) as rmin from b)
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
           when interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end)
                <> b.alvo then 'trocou_sentido'
         end
    from b cross join prm
   cross join unnest(p_choferes) as q(id)
    left join public.usuarios u on u.id = q.id
    left join lateral (select * from public.sessoes_rodar x where x.chofer_id = q.id
                        order by (x.estado = 'rodando') desc, x.iniciou_em desc limit 1) s on true
    left join public.posicoes_chofer pc on pc.sessao_id = s.id and s.estado = 'rodando'
    left join lateral interno.distancias_esquina(pc, b.esquina) d on pc.sessao_id is not null $$;


-- ── vienen_hacia_ti: inclui os de < 150 m, aplica a histerese e a grade (D-074) ──
create or replace function public.vienen_hacia_ti(p_busca uuid, p_cuantos int, p_exibidos uuid[] default '{}',
                                                  p_modo text default 'lista', p_pedido_anterior uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  v_hist numeric := interno.param('direcao_histerese_s');
  v_carros jsonb;
  v_saidas jsonb := '[]';
  v_celula text;
begin
  if p_modo is null or p_modo not in ('abertura', 'lista', 'proximo') then
    return interno.erro('invalido', '{"campo":"modo"}');
  end if;
  if p_cuantos is null or p_cuantos not between 1 and 3 then
    return interno.erro('invalido', '{"campo":"cuantos"}');
  end if;

  update public.buscas set ultima_consulta_em = v_agora
   where id = p_busca and passageiro_id = v_uid and encerrada_em is null
  returning extensions.st_geohash(esquina::extensions.geometry, 6) into v_celula;
  if not found then return interno.erro('estado_mudou'); end if;   -- busca substituída ou de outra pessoa

  with c as (select * from interno.candidatos(p_busca, p_cuantos, p_modo <> 'proximo')),
  d as (
    insert into public.direcao_exibida as de (busca_id, sessao_id, direcao, bruta, bruta_desde)
    select p_busca, c.sessao_id, c.direcao, c.direcao, v_agora from c
    on conflict (busca_id, sessao_id) do update set
      direcao = case when excluded.bruta = de.direcao then de.direcao
                     when excluded.bruta = de.bruta
                          and de.bruta_desde <= v_agora - make_interval(secs => v_hist::int) then excluded.bruta
                     else de.direcao end,
      bruta = excluded.bruta,
      bruta_desde = case when excluded.bruta = de.bruta then de.bruta_desde else v_agora end
    returning de.sessao_id, de.direcao),
  l as (
    select (to_jsonb(c) - 'direcao') || interno.posicao_grade(c.lat, c.lng)
             || jsonb_build_object('direcao', d.direcao) as j,
           d.direcao = 'vem' as vem, c.distancia_m
      from c join d on d.sessao_id = c.sessao_id
     order by (d.direcao = 'vem') desc, c.distancia_m
     limit case when p_modo = 'proximo' then 1 end)                    -- limit null = todos
  select coalesce(jsonb_agg(l.j order by l.vem desc, l.distancia_m), '[]') into v_carros from l;

  if p_modo = 'proximo' then
    perform interno.registrar_evento('proximo_oferecido', jsonb_build_object(
      'pedido_anterior_id', p_pedido_anterior, 'chofer_id', v_carros -> 0 -> 'chofer_id',
      'distancia_m', v_carros -> 0 -> 'distancia_m'), v_uid);
  else
    select coalesce(jsonb_agg(jsonb_build_object('chofer_id', m.chofer_id, 'motivo', m.motivo)), '[]')
      into v_saidas
      from interno.motivo_saida(p_busca, p_cuantos,
             array(select unnest(coalesce(p_exibidos, '{}'))
                   except select (e ->> 'chofer_id')::uuid from jsonb_array_elements(v_carros) e)) m
     where m.motivo is not null;
  end if;

  if p_modo = 'abertura' then
    perform interno.registrar_evento('lista_exibida', jsonb_build_object(
      'busca_id', p_busca, 'cuantos', p_cuantos, 'n_carros', jsonb_array_length(v_carros),
      'distancias', coalesce((select jsonb_agg(e -> 'distancia_m') from jsonb_array_elements(v_carros) e), '[]'),
      'vazia', jsonb_array_length(v_carros) = 0, 'celula', v_celula), v_uid);
  end if;

  return interno.ok(jsonb_build_object('carros', v_carros, 'saidas', v_saidas));
end $$;
