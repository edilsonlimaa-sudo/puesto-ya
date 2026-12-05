-- PY-102 · apartar (arq §4.2, §4.3, §4.6; D-023, D-055, D-058)
-- + candidatos sem chofer com pedido aberto e sem quem disse No/ficou em silêncio
--   NESTA busca; + motivo `outro_pedido` ("Está atendiendo otro pedido");
-- + criar_busca recusa com pedido aberto ou apartado ativo.

-- ── Núcleo de D-036, agora com as exclusões do pedido ─────────────────────
create or replace function interno.candidatos(p_busca uuid, p_cuantos int, p_incluir_perto boolean default false)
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
     and not exists (select 1 from public.pedidos p                                    -- D-023: sem pedido aberto
                      where p.chofer_id = s.chofer_id and p.estado in ('criado', 'entregue'))
     and not exists (select 1 from public.pedidos p                                    -- D-055: No/silêncio NESTA busca
                      where p.busca_id = b.id and p.chofer_id = s.chofer_id
                        and p.estado in ('recusado', 'sem_resposta'))
     and (p_incluir_perto or d.d0 >= prm.rmin)                                         -- ≥ 150 m
     and d.tem_m2                                                                      -- 2+ pings em movimento recentes
     and d.d3 - d.d1 >= prm.aprox                                                      -- caiu ≥ 50 m nos últimos ~3 pings
     and d.d0 <= d.d1 + greatest(20, 2 * coalesce(pc.precisao_m, 10))                 -- não está se afastando (ruído)
     and (pc.parado_desde is null
          or pc.parado_desde > interno.agora() - make_interval(secs => prm.parado_s))  -- parado depois de vir: 60 s
   order by d.d0
   limit (select maxc from prm) $$;

-- ── Motivo de saída com `outro_pedido` (D-055) ────────────────────────────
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

-- ── Pedido visto pelo passageiro (P4; também no estado_atual, PY-108) ─────
create function interno.pedido_json(p public.pedidos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'busca_id', p.busca_id, 'estado', p.estado, 'cuantos', p.cuantos,
    'distancia_m', p.distancia_m, 'origem', p.origem, 'criado_em', p.criado_em, 'seq', p.seq,
    'chofer', jsonb_build_object(
      'id', p.chofer_id, 'nome', u.primeiro_nome, 'modelo', c.modelo, 'cor', c.cor,
      'ponta_origem', case s.sentido when 'a' then s.ponta_b else s.ponta_a end,
      'ponta_destino', case s.sentido when 'a' then s.ponta_a else s.ponta_b end))
    from public.sessoes_rodar s
    left join public.usuarios u on u.id = p.chofer_id
    left join public.carros c on c.chofer_id = p.chofer_id
   where s.id = p.sessao_id $$;
revoke all on function interno.pedido_json(public.pedidos) from public, anon, authenticated;

-- ── apartar ───────────────────────────────────────────────────────────────
create function public.apartar(p_busca uuid, p_chofer uuid, p_cuantos int,
                               p_origem text default 'lista', p_pedido_anterior uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  b public.buscas;
  s public.sessoes_rodar;
  c record;
  p public.pedidos;
begin
  if p_origem is null or p_origem not in ('lista', 'proximo') then
    return interno.erro('invalido', '{"campo":"origem"}');
  end if;
  if p_cuantos is null or p_cuantos not between 1 and 3 then
    return interno.erro('invalido', '{"campo":"cuantos"}');
  end if;

  -- mesma trava do criar_busca: um pedido/busca do passageiro por vez
  perform pg_advisory_xact_lock(hashtextextended('busca:' || v_uid::text, 0));

  select * into b from public.buscas where id = p_busca and passageiro_id = v_uid and encerrada_em is null;
  if not found then return interno.erro('estado_mudou'); end if;
  if exists (select 1 from public.pedidos x where x.passageiro_id = v_uid and x.estado in ('criado', 'entregue'))
     or exists (select 1 from public.apartados x where x.passageiro_id = v_uid and x.estado <> 'fechado') then
    return interno.erro('estado_mudou');
  end if;

  -- D-058: 5 pedidos em 10 min, cancelados contam
  if (select count(*) from public.pedidos x
       where x.passageiro_id = v_uid and x.criado_em > v_agora - interval '10 minutes') >= 5 then
    perform interno.registrar_evento('limite_atingido', '{"tipo":"pedido"}', v_uid);
    return interno.erro('limite');
  end if;

  -- 1º a sessão do chofer: dois passageiros no mesmo carro, só um passa daqui por vez
  select * into s from public.sessoes_rodar
   where chofer_id = p_chofer and estado = 'rodando' for update;
  if not found then return interno.erro('indisponivel'); end if;

  -- ainda cumpre D-036 agora? (com os de < 150 m, para dar `muito_perto`)
  select * into c from interno.candidatos(p_busca, p_cuantos, true) x where x.chofer_id = p_chofer;
  if not found then return interno.erro('indisponivel'); end if;
  if c.distancia_m < interno.param('lista_raio_min_m', interno.ponta_canonica(b.ponta_norm)) then
    perform interno.registrar_evento('pedido_recusado_perto', jsonb_build_object(
      'chofer_id', p_chofer, 'distancia_m', c.distancia_m), v_uid);
    return interno.erro('muito_perto');
  end if;

  insert into public.pedidos (busca_id, passageiro_id, chofer_id, sessao_id, cuantos, distancia_m, origem,
                              pedido_anterior_id, criado_em, expira_em)
  values (b.id, v_uid, p_chofer, s.id, p_cuantos, c.distancia_m, p_origem,
          (select x.id from public.pedidos x where x.id = p_pedido_anterior and x.passageiro_id = v_uid),
          v_agora, v_agora + make_interval(secs => interno.param('recibo_pedido_s')))
  returning * into p;

  update public.sessoes_rodar
     set pedidos_recebidos = pedidos_recebidos + 1, ultimo_pedido_em = v_agora, seq = seq + 1
   where id = s.id;

  -- A2: sem o nome do passageiro (D-019); o texto é do app
  perform interno.avisar(p_chofer, 'A2', p.id, p.seq, p.expira_em, jsonb_build_object(
    'esquina_nome', b.esquina_nome, 'referencia', b.referencia,
    'cuantos', p.cuantos, 'distancia_m', p.distancia_m));
  perform interno.registrar_evento('pedido_criado', jsonb_build_object(
    'pedido_id', p.id, 'busca_id', b.id, 'chofer_id', p_chofer, 'cuantos', p.cuantos,
    'distancia_m', p.distancia_m, 'origem', p.origem, 'tem_referencia', b.referencia is not null), v_uid);

  return interno.ok(jsonb_build_object('pedido', interno.pedido_json(p)));
end $$;
grant execute on function public.apartar(uuid, uuid, int, text, uuid) to authenticated;

-- ── criar_busca: com pedido aberto ou apartado ativo, recusa (arq §4.2) ───
create or replace function public.criar_busca(p_ponta text, p_lat double precision, p_lng double precision,
                                   p_esquina_nome text default null, p_referencia text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  v_ponta text := btrim(coalesce(p_ponta, ''));
  v_ref text := nullif(btrim(coalesce(p_referencia, '')), '');
  v_nome text := left(nullif(btrim(coalesce(p_esquina_nome, '')), ''), 120);
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('busca:' || v_uid::text, 0));

  if v_ponta = '' then return interno.erro('invalido', '{"campo":"ponta","motivo":"vazia"}'); end if;
  if char_length(v_ponta) > 30 then
    return interno.erro('invalido', '{"campo":"ponta","motivo":"longa"}');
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

  insert into public.buscas (passageiro_id, ponta, ponta_norm, esquina, esquina_nome, referencia, criada_em)
  values (v_uid, v_ponta, interno.ponta_canonica(v_ponta),
          extensions.st_snaptogrid(
            extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326), 0.0005)::extensions.geography,
          v_nome, v_ref, v_agora)
  returning id into v_id;

  return interno.ok(jsonb_build_object('busca_id', v_id));
end $$;
