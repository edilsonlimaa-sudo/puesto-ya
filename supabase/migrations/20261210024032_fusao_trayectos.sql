-- PY-342 · Fusão e moderação de trayectos pelo fundador (D-090, D-094 itens 1 e 3; arq §4.9, §11.2)
-- painel.unir_trayectos e painel.ocultar_trayecto (snippets K-6 e K-7) e as views K-5 e K-6.
-- Esquema painel: o app (anon/authenticated) não alcança.

-- ── unir_trayectos(origem, destino, invertido) ─────────────────────────────────────────
create function painel.unir_trayectos(p_origem uuid, p_destino uuid, p_invertido boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.trayectos;
  d public.trayectos;
  v_choferes int;
  v_sessoes int;
  v_buscas int;
begin
  -- 1. canônico com canônico, diferentes, existentes
  if p_origem is null or p_destino is null or p_invertido is null then
    raise exception 'unir_trayectos: origem, destino e invertido são obrigatórios';
  end if;
  if p_origem = p_destino then raise exception 'unir_trayectos: origem = destino'; end if;

  -- 2. trava os dois trayectos na ordem do menor id, depois as sessões rodando da origem
  perform 1 from public.trayectos t where t.id in (p_origem, p_destino) order by t.id for update;
  select * into o from public.trayectos where id = p_origem;
  select * into d from public.trayectos where id = p_destino;
  if o.id is null or d.id is null then raise exception 'unir_trayectos: trayecto inexistente'; end if;
  if o.unido_a is not null or d.unido_a is not null then
    raise exception 'unir_trayectos: só se juntam trayectos canônicos (unido_a vazio)';
  end if;
  perform 1 from public.sessoes_rodar s where s.trayecto_id = p_origem and s.estado = 'rodando'
   order by s.id for update;

  -- 3. a origem aponta para o destino
  update public.trayectos set unido_a = p_destino, invertido = p_invertido where id = p_origem;

  -- 4. profundidade 1: quem estava unido à origem passa ao destino (duas inversões se desfazem)
  update public.trayectos set unido_a = p_destino, invertido = (invertido <> p_invertido)
   where unido_a = p_origem;

  -- 5. listas dos choferes, sem duplicar e sem passar de 3 (cada um troca uma linha por uma)
  update public.trayecto_choferes x
     set ultima_vez = greatest(x.ultima_vez, y.ultima_vez)
    from public.trayecto_choferes y
   where x.trayecto_id = p_destino and y.trayecto_id = p_origem and y.chofer_id = x.chofer_id;
  delete from public.trayecto_choferes y
   where y.trayecto_id = p_origem
     and exists (select 1 from public.trayecto_choferes x where x.chofer_id = y.chofer_id and x.trayecto_id = p_destino);
  update public.trayecto_choferes set trayecto_id = p_destino where trayecto_id = p_origem;
  get diagnostics v_choferes = row_count;

  -- 6. sessões da origem (abertas e fechadas); com invertido, sentido e pontas trocados para a
  --    cópia do letreiro continuar dizendo o mesmo destino. As abertas ganham seq + 1.
  update public.sessoes_rodar s
     set trayecto_id = p_destino,
         sentido = case when p_invertido then case s.sentido when 'a' then 'b' else 'a' end else s.sentido end,
         ponta_a = case when p_invertido then s.ponta_b else s.ponta_a end,
         ponta_b = case when p_invertido then s.ponta_a else s.ponta_b end,
         ponta_a_norm = case when p_invertido then s.ponta_b_norm else s.ponta_a_norm end,
         ponta_b_norm = case when p_invertido then s.ponta_a_norm else s.ponta_b_norm end,
         seq = case when s.estado = 'rodando' then s.seq + 1 else s.seq end
   where s.trayecto_id = p_origem;
  get diagnostics v_sessoes = row_count;

  -- 7. buscas abertas com alvo da origem: viram o destino; repetidos caem (ordem mantida)
  update public.buscas b
     set alvos = (select array_agg(q.v order by q.n)
                    from (select v, min(n) as n
                            from (select case when split_part(u.a, '_', 1) = p_origem::text
                                              then p_destino::text || '_' ||
                                                   case when p_invertido
                                                        then case split_part(u.a, '_', 2) when 'a' then 'b' else 'a' end
                                                        else split_part(u.a, '_', 2) end
                                              else u.a end as v, u.n
                                    from unnest(b.alvos) with ordinality as u(a, n)) w
                           group by v) q)
   where b.encerrada_em is null
     and exists (select 1 from unnest(b.alvos) a where split_part(a, '_', 1) = p_origem::text);
  get diagnostics v_buscas = row_count;

  -- 8. parâmetros (L): os da origem passam sem sobrescrever os do destino; ultimo_uso
  insert into public.parametros_trayecto (trayecto_id, chave, valor)
  select p_destino, pt.chave, pt.valor from public.parametros_trayecto pt where pt.trayecto_id = p_origem
  on conflict do nothing;
  delete from public.parametros_trayecto where trayecto_id = p_origem;
  update public.trayectos set ultimo_uso = greatest(ultimo_uso, o.ultimo_uso) where id = p_destino;

  -- 9. sem aviso a ninguém; o evento alimenta a K-5
  perform interno.registrar_evento('trayecto_unido', jsonb_build_object(
    'origem', p_origem, 'destino', p_destino, 'invertido', p_invertido), null);

  return jsonb_build_object('origem', p_origem, 'destino', p_destino, 'invertido', p_invertido,
                            'choferes_movidos', v_choferes, 'sessoes_movidas', v_sessoes,
                            'buscas_ajustadas', v_buscas);
end $$;

-- ── ocultar_trayecto(id) ───────────────────────────────────────────────────────────────
-- Oculta o canônico (quem está unido a ele cai junto pela raiz) e devolve a vaga aos choferes.
-- Sessões rodando continuam até acabar; buscas abertas continuam vendo os carros até fechar.
-- Reverter: update public.trayectos set oculto = false where id = '…';
create function painel.ocultar_trayecto(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_raiz uuid := interno.trayecto_raiz(p_id);
  v_choferes int;
begin
  if v_raiz is null then raise exception 'ocultar_trayecto: trayecto inexistente'; end if;
  update public.trayectos set oculto = true where id = v_raiz;
  delete from public.trayecto_choferes x
   where x.trayecto_id = v_raiz
      or x.trayecto_id in (select t.id from public.trayectos t where t.unido_a = v_raiz);
  get diagnostics v_choferes = row_count;
  return jsonb_build_object('id', v_raiz, 'oculto', true, 'choferes_removidos', v_choferes);
end $$;

revoke all on function painel.unir_trayectos(uuid, uuid, boolean), painel.ocultar_trayecto(uuid)
  from public, anon, authenticated;

-- ── K-5 trayectos ──────────────────────────────────────────────────────────────────────
-- Por trayecto canônico. Só contagens: nem aqui aparece quem está em qual trayecto (D-094
-- item 2). Sessões e buscas de contas `teste` não contam.
create view painel.k5_trayectos as
with grupo as (   -- o canônico e os unidos a ele (as sessões antigas podem estar em qualquer um)
  select t.id as canon, t.id from public.trayectos t where t.unido_a is null
  union all
  select t.unido_a, t.id from public.trayectos t where t.unido_a is not null
),
ses as (
  select g.canon,
         count(*) filter (where s.iniciou_em > interno.agora() - interval '14 days') as sessoes_14d,
         count(distinct s.chofer_id) filter (where s.iniciou_em > interno.agora() - interval '14 days') as choferes_14d,
         count(*) filter (where s.iniciou_em > interno.agora() - interval '30 days') as sessoes_30d,
         count(distinct s.chofer_id) filter (where s.iniciou_em > interno.agora() - interval '30 days') as choferes_30d
    from grupo g
    join public.sessoes_rodar s on s.trayecto_id = g.id
    left join public.usuarios u on u.id = s.chofer_id
   where not coalesce(u.teste, false)
   group by g.canon
),
bus as (
  select split_part(a, '_', 1)::uuid as canon, count(distinct b.id) as buscas_14d
    from public.buscas b
   cross join unnest(b.alvos) a
    left join public.usuarios u on u.id = b.passageiro_id
   where b.criada_em > interno.agora() - interval '14 days' and not coalesce(u.teste, false)
   group by 1
),
fus as (
  select (e.dados ->> 'destino')::uuid as canon, count(*) as fusoes_recebidas
    from public.eventos e where e.tipo = 'trayecto_unido' group by 1
)
select t.id as trayecto_id, t.ponta_a, t.ponta_b, t.pasa_por,
       to_char(t.criado_em at time zone 'America/Caracas', 'DD/MM/YYYY') as creado,
       to_char(t.ultimo_uso at time zone 'America/Caracas', 'DD/MM/YYYY HH24:MI') as ultimo_uso,
       t.oculto,
       (select count(*) from public.trayecto_choferes x where x.trayecto_id = t.id) as choferes_en_lista,
       coalesce(ses.sessoes_14d, 0) as sesiones_14d, coalesce(ses.choferes_14d, 0) as choferes_14d,
       coalesce(ses.sessoes_30d, 0) as sesiones_30d, coalesce(ses.choferes_30d, 0) as choferes_30d,
       coalesce(bus.buscas_14d, 0) as busquedas_14d,
       coalesce(fus.fusoes_recebidas, 0) as fusiones_recibidas
  from public.trayectos t
  left join ses on ses.canon = t.id
  left join bus on bus.canon = t.id
  left join fus on fus.canon = t.id
 where t.unido_a is null
 order by coalesce(ses.choferes_30d, 0) desc, t.ultimo_uso desc;

-- ── K-6 juntar grafía ──────────────────────────────────────────────────────────────────
-- Pares de canônicos parecidos (similarity das pontas ≥ 0,5 nas duas pontas, numa das ordens)
-- a ≤ 20 km. Sugere como destino o de mais choferes em 30 dias (empate: o mais antigo) e o
-- `invertido` da ordem que deu a nota maior. Quem decide é o fundador (snippet K-6).
create view painel.k6_trayectos_parecidos as
with c as (
  select t.*, (select count(distinct s.chofer_id) from public.sessoes_rodar s
                where s.trayecto_id = t.id and s.iniciou_em > interno.agora() - interval '30 days') as n30
    from public.trayectos t where t.unido_a is null and not t.oculto
),
par as (
  select x.id as id1, y.id as id2, x.ponta_a as a1, x.ponta_b as b1, x.pasa_por as p1, x.n30 as n1, x.criado_em as c1,
         y.ponta_a as a2, y.ponta_b as b2, y.pasa_por as p2, y.n30 as n2, y.criado_em as c2,
         least(extensions.similarity(x.ponta_a_norm, y.ponta_a_norm), extensions.similarity(x.ponta_b_norm, y.ponta_b_norm)) as direta,
         least(extensions.similarity(x.ponta_a_norm, y.ponta_b_norm), extensions.similarity(x.ponta_b_norm, y.ponta_a_norm)) as inversa
    from c x join c y on x.id < y.id
   where extensions.st_dwithin(x.zona_aprox, y.zona_aprox, 20000)
)
select o.texto as origem, dst.texto as destino,
       round(greatest(par.direta, par.inversa)::numeric, 2) as nota,
       par.inversa > par.direta as invertido_sugerido,
       o.n as choferes_30d_origem, dst.n as choferes_30d_destino,
       format('select painel.unir_trayectos(%L, %L, %s);', o.id, dst.id, par.inversa > par.direta) as sql_k6
  from par
 cross join lateral (select (par.n2 > par.n1 or (par.n2 = par.n1 and par.c2 <= par.c1)) as d2) e
 cross join lateral (select case when e.d2 then par.id1 else par.id2 end as id,
                            case when e.d2 then par.a1 || ' ⇄ ' || par.b1 || coalesce(' · ' || par.p1, '')
                                 else par.a2 || ' ⇄ ' || par.b2 || coalesce(' · ' || par.p2, '') end as texto,
                            case when e.d2 then par.n1 else par.n2 end as n) o
 cross join lateral (select case when e.d2 then par.id2 else par.id1 end as id,
                            case when e.d2 then par.a2 || ' ⇄ ' || par.b2 || coalesce(' · ' || par.p2, '')
                                 else par.a1 || ' ⇄ ' || par.b1 || coalesce(' · ' || par.p1, '') end as texto,
                            case when e.d2 then par.n2 else par.n1 end as n) dst
 where greatest(par.direta, par.inversa) >= 0.5
 order by greatest(par.direta, par.inversa) desc;

revoke all on painel.k5_trayectos, painel.k6_trayectos_parecidos from public, anon, authenticated;
