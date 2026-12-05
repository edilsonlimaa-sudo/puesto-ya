-- PY-083/084/085 · "Vienen hacia ti" (arq §4.6; D-036, D-052, D-055; 07-revisao §1.5)
-- Ainda sem pedidos (PY-106): "sem pedido aberto", "No/silêncio nesta busca" e o
-- motivo `outro_pedido` entram com a tabela. Sem estrelas (v1.1, D-047).
-- NUNCA entra aqui histórico de "No" de outras buscas ou por esquina (D-036):
-- seria catálogo de rotas.

-- ── Distâncias de um chofer até a esquina ─────────────────────────────────
-- d0: posição atual; d1: último ponto em movimento (m1); d3: o ponto em movimento
-- mais antigo ainda fresco (m3, senão m2), só se tiver < 90 s (07-revisao).
create function interno.distancias_esquina(pc public.posicoes_chofer, p_esquina extensions.geography)
returns table (d0 double precision, d1 double precision, d2 double precision, d3 double precision,
               tem_m2 boolean)
language sql stable set search_path = '' as $$
  with j as (
    select case when pc.m2_em > interno.agora() - interval '90 seconds' then pc.m2_geo end as m2_ok,
           case when pc.m3_em > interno.agora() - interval '90 seconds' then pc.m3_geo end as m3_ok)
  select extensions.st_distance(pc.geo, p_esquina),
         extensions.st_distance(pc.m1_geo, p_esquina),
         extensions.st_distance(j.m2_ok, p_esquina),
         extensions.st_distance(coalesce(j.m3_ok, j.m2_ok), p_esquina),
         j.m2_ok is not null
    from j $$;
revoke all on function interno.distancias_esquina(public.posicoes_chofer, extensions.geography)
  from public, anon, authenticated;

-- ── Núcleo: quem aparece na lista (D-036) ─────────────────────────────────
-- Reutilizado por vienen_hacia_ti (lista e próximo) e, depois, por apartar/tem_proximo.
create function interno.candidatos(p_busca uuid, p_cuantos int, p_incluir_perto boolean default false)
returns table (chofer_id uuid, sessao_id uuid, nome text, modelo text, cor text,
               ponta_origem text, ponta_destino text, livres int, distancia_m int,
               lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  with b as (select x.*, interno.ponta_canonica(x.ponta_norm) as alvo
               from public.buscas x where x.id = p_busca and x.encerrada_em is null),
  prm as (select interno.param('ping_vivo_s')               as vivo,
                 interno.param('lista_raio_max_m',  b.alvo)   as rmax,
                 interno.param('lista_raio_min_m',  b.alvo)   as rmin,
                 interno.param('aproximacao_m',     b.alvo)   as aprox,
                 interno.param('parado_na_lista_s', b.alvo)   as parado_s,
                 interno.param('lista_max_carros')          as maxc,
                 interno.param('arredondar_m')              as arred
            from b)
  select s.chofer_id, s.id, u.primeiro_nome, c.modelo, c.cor,
         case s.sentido when 'a' then s.ponta_b else s.ponta_a end,     -- de onde vem
         case s.sentido when 'a' then s.ponta_a else s.ponta_b end,     -- para onde vai
         s.livres::int,
         (round(d.d0 / prm.arred) * prm.arred)::int,
         extensions.st_y(pc.geo::extensions.geometry), extensions.st_x(pc.geo::extensions.geometry)
    from b cross join prm
    join public.posicoes_chofer pc on extensions.st_dwithin(pc.geo, b.esquina, prm.rmax)   -- GiST, 1 km
    join public.sessoes_rodar s    on s.id = pc.sessao_id and s.estado = 'rodando'
    join public.usuarios u         on u.id = s.chofer_id
    join public.carros c           on c.chofer_id = s.chofer_id
   cross join lateral interno.distancias_esquina(pc, b.esquina) d
   where pc.atualizado_em > interno.agora() - make_interval(secs => prm.vivo)           -- ping < 40 s
     and not s.sem_sinal_forcado
     and not u.suspenso
     and interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end) = b.alvo
     and s.livres >= p_cuantos                                                         -- ¿Cuántos?
     and s.chofer_id is distinct from b.passageiro_id
     -- PY-106: sem pedido aberto (D-023) e sem No/silêncio nesta busca (D-055)
     and (p_incluir_perto or d.d0 >= prm.rmin)                                         -- ≥ 150 m
     and d.tem_m2                                                                      -- 2+ pings em movimento recentes
     and d.d3 - d.d1 >= prm.aprox                                                      -- caiu ≥ 50 m nos últimos ~3 pings
     and d.d0 <= d.d1 + greatest(20, 2 * coalesce(pc.precisao_m, 10))                 -- não está se afastando (ruído)
     and (pc.parado_desde is null
          or pc.parado_desde > interno.agora() - make_interval(secs => prm.parado_s))  -- parado depois de vir: 60 s
   order by d.d0
   limit (select maxc from prm) $$;
revoke all on function interno.candidatos(uuid, int, boolean) from public, anon, authenticated;

-- ── Por que um carro exibido saiu (D-055) ─────────────────────────────────
-- Testa nesta ordem; null = some sem cartão cinza (suspenso, deixou de se
-- aproximar, fora de 1 km, excluído desta busca).
create function interno.motivo_saida(p_busca uuid, p_cuantos int, p_choferes uuid[])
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
           -- PY-106: pedido aberto com outro passageiro → 'outro_pedido'
           when s.livres < p_cuantos then 'lotou'
           when interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end)
                <> b.alvo then 'trocou_sentido'
           when d.d0 < prm.rmin then 'chegando'
           when d.d2 is not null and d.d1 > d.d2 then 'ja_passou'                        -- distância subindo
         end
    from b cross join prm
   cross join unnest(p_choferes) as q(id)
    left join public.usuarios u on u.id = q.id
    left join lateral (select * from public.sessoes_rodar x where x.chofer_id = q.id
                        order by (x.estado = 'rodando') desc, x.iniciou_em desc limit 1) s on true
    left join public.posicoes_chofer pc on pc.sessao_id = s.id and s.estado = 'rodando'
    left join lateral interno.distancias_esquina(pc, b.esquina) d on pc.sessao_id is not null $$;
revoke all on function interno.motivo_saida(uuid, int, uuid[]) from public, anon, authenticated;

-- ── vienen_hacia_ti ───────────────────────────────────────────────────────
-- modo `abertura`: grava lista_exibida (D-052, só ao abrir a P3); `lista`: a cada
-- 10 s com a tela focada; `proximo`: só o 1º carro (D-029) e grava proximo_oferecido.
create function public.vienen_hacia_ti(p_busca uuid, p_cuantos int, p_exibidos uuid[] default '{}',
                                       p_modo text default 'lista', p_pedido_anterior uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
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

  update public.buscas set ultima_consulta_em = interno.agora()
   where id = p_busca and passageiro_id = v_uid and encerrada_em is null
  returning extensions.st_geohash(esquina::extensions.geometry, 6) into v_celula;
  if not found then return interno.erro('estado_mudou'); end if;   -- busca substituída ou de outra pessoa

  select coalesce(jsonb_agg(to_jsonb(c) order by c.distancia_m), '[]')
    into v_carros
    from (select * from interno.candidatos(p_busca, p_cuantos)
           order by distancia_m
           limit case when p_modo = 'proximo' then 1 end) c;   -- limit null = todos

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
grant execute on function public.vienen_hacia_ti(uuid, int, uuid[], text, uuid) to authenticated;
