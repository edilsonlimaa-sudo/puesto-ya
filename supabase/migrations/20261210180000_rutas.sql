-- D-103 · Rutas cadastradas por choferes e passageiros (fase 1: banco + início do chofer).
-- A ruta é um par de pontas, sem traçado nem caminho. A mesma par de pontas canônicas
-- (em qualquer ordem) é uma ruta só. O letreiro continua sendo ruta + sentido, e
-- `sair_a_rodar` continua recebendo as pontas em texto: apps antigos seguem funcionando
-- e toda saída com pontas novas também cria a ruta (gatilho abaixo).

create table public.rutas (
  id           uuid primary key default gen_random_uuid(),
  ponta_a      text not null check (char_length(ponta_a) between 1 and 30),
  ponta_b      text not null check (char_length(ponta_b) between 1 and 30),
  canon_1      text not null,  -- a menor das duas pontas canônicas
  canon_2      text not null,  -- a maior
  criada_por   uuid references public.usuarios(id) on delete set null,
  criada_em    timestamptz not null default now(),
  local_aprox  extensions.geography(Point, 4326),  -- ~1 km de onde nasceu: para "rutas cerca"
  constraint rutas_par unique (canon_1, canon_2),
  constraint rutas_ordem check (canon_1 < canon_2)
);
create index rutas_local on public.rutas using gist (local_aprox);
create index rutas_criador on public.rutas (criada_por, criada_em);
alter table public.rutas enable row level security;  -- só pelas funções abaixo

-- Ponto arredondado a ~1 km (como o inicio_aprox da sessão).
create function interno.ponto_aprox(p_lat double precision, p_lng double precision)
returns extensions.geography
language sql immutable set search_path = '' as $$
  select case when p_lat is null or p_lng is null then null else
    extensions.st_setsrid(extensions.st_makepoint(round(p_lng::numeric, 2)::float8,
                                                  round(p_lat::numeric, 2)::float8), 4326)::extensions.geography
  end
$$;
revoke all on function interno.ponto_aprox(double precision, double precision) from public, anon, authenticated;

create function interno.ruta_json(r public.rutas, p_rodando int default 0) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'ponta_a', r.ponta_a, 'ponta_b', r.ponta_b, 'rodando', p_rodando)
$$;
revoke all on function interno.ruta_json(public.rutas, int) from public, anon, authenticated;

-- Cria a ruta se a par de pontas ainda não existe; devolve a que vale.
create function interno.garantir_ruta(p_a text, p_b text, p_usuario uuid,
                                      p_local extensions.geography, p_em timestamptz)
returns public.rutas
language plpgsql security definer set search_path = '' as $$
declare
  v_ca text := interno.ponta_canonica(p_a);
  v_cb text := interno.ponta_canonica(p_b);
  v public.rutas;
begin
  if v_ca = v_cb then return null; end if;
  insert into public.rutas (ponta_a, ponta_b, canon_1, canon_2, criada_por, criada_em, local_aprox)
  values (btrim(p_a), btrim(p_b), least(v_ca, v_cb), greatest(v_ca, v_cb), p_usuario, p_em, p_local)
  on conflict (canon_1, canon_2) do nothing
  returning * into v;
  if v.id is null then
    select * into v from public.rutas r
     where r.canon_1 = least(v_ca, v_cb) and r.canon_2 = greatest(v_ca, v_cb);
  end if;
  return v;
end $$;
revoke all on function interno.garantir_ruta(text, text, uuid, extensions.geography, timestamptz)
  from public, anon, authenticated;

-- Toda saída a rodar alimenta as rutas (apps antigos escrevem as pontas à mão).
create function interno.ruta_da_sessao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform interno.garantir_ruta(new.ponta_a, new.ponta_b, new.chofer_id, new.inicio_aprox, new.iniciou_em);
  return new;
end $$;
revoke all on function interno.ruta_da_sessao() from public, anon, authenticated;
create trigger sessoes_rodar_ruta after insert on public.sessoes_rodar
  for each row execute function interno.ruta_da_sessao();

-- Rutas que já existem: uma por par de pontas, com a grafia da saída mais recente.
insert into public.rutas (ponta_a, ponta_b, canon_1, canon_2, criada_por, criada_em, local_aprox)
select distinct on (least(s.ponta_a_norm, s.ponta_b_norm), greatest(s.ponta_a_norm, s.ponta_b_norm))
       s.ponta_a, s.ponta_b, least(s.ponta_a_norm, s.ponta_b_norm), greatest(s.ponta_a_norm, s.ponta_b_norm),
       s.chofer_id, s.iniciou_em, s.inicio_aprox
  from public.sessoes_rodar s
 where s.ponta_a_norm <> s.ponta_b_norm
 order by least(s.ponta_a_norm, s.ponta_b_norm), greatest(s.ponta_a_norm, s.ponta_b_norm), s.iniciou_em desc
on conflict (canon_1, canon_2) do nothing;

-- ── rutas_cerca ───────────────────────────────────────────────────────────
-- Início do chofer (D-103): rutas a ≤ 20 km (onde nasceram ou onde rodaram nos últimos
-- 14 dias), primeiro as com mais choferes rodando agora, depois as mais usadas.
-- Sem posição: todas, pela mesma ordem. Até 50; a busca filtra no aparelho.
create function public.rutas_cerca(p_lat double precision default null,
                                   p_lng double precision default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_agora timestamptz := interno.agora();
  v_ponto extensions.geography;
begin
  if p_lat is not null and p_lng is not null then
    if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
      return interno.erro('invalido', '{"campo":"posicao"}');
    end if;
    v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  end if;

  return interno.ok(jsonb_build_object('rutas', coalesce((
    select jsonb_agg(interno.ruta_json(x.r, x.rodando) order by x.rodando desc, x.usos desc, (x.r).ponta_a)
      from (
        select r as r,
               (select count(*)::int
                  from public.sessoes_rodar s
                  join public.posicoes_chofer p on p.sessao_id = s.id
                 where s.estado = 'rodando'
                   and s.chofer_id is distinct from v_uid
                   and least(s.ponta_a_norm, s.ponta_b_norm) = r.canon_1
                   and greatest(s.ponta_a_norm, s.ponta_b_norm) = r.canon_2
                   and s.ultimo_ping_em > v_agora - make_interval(secs => interno.param('ping_vivo_s'))
                   and (v_ponto is null or extensions.st_dwithin(p.geo, v_ponto, 20000))) as rodando,
               (select count(*)::int
                  from public.sessoes_rodar s
                 where least(s.ponta_a_norm, s.ponta_b_norm) = r.canon_1
                   and greatest(s.ponta_a_norm, s.ponta_b_norm) = r.canon_2
                   and s.iniciou_em >= v_agora - interval '14 days'
                   and (v_ponto is null or extensions.st_dwithin(s.inicio_aprox, v_ponto, 20000))) as usos
          from public.rutas r
         where v_ponto is null
            or extensions.st_dwithin(r.local_aprox, v_ponto, 20000)
            or exists (select 1 from public.sessoes_rodar s
                        where least(s.ponta_a_norm, s.ponta_b_norm) = r.canon_1
                          and greatest(s.ponta_a_norm, s.ponta_b_norm) = r.canon_2
                          and s.iniciou_em >= v_agora - interval '14 days'
                          and extensions.st_dwithin(s.inicio_aprox, v_ponto, 20000))
         order by 2 desc, 3 desc, r.ponta_a
         limit 50) x), '[]'::jsonb)));
end $$;
grant execute on function public.rutas_cerca(double precision, double precision) to authenticated;

-- ── criar_ruta ────────────────────────────────────────────────────────────
-- "¿No está tu ruta? Agrégala" (D-103). Chofer ou passageiro. Mesmas regras das pontas
-- da saída (vazia, longa, bloqueada, iguais). Se a par já existe, devolve a existente
-- (nova = false). No máximo 10 rutas novas por pessoa em 24 h.
create function public.criar_ruta(p_ponta_a text, p_ponta_b text,
                                  p_lat double precision default null,
                                  p_lng double precision default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_a text := btrim(coalesce(p_ponta_a, ''));
  v_b text := btrim(coalesce(p_ponta_b, ''));
  v_erro jsonb;
  v_ca text;
  v_cb text;
  v public.rutas;
begin
  v_erro := interno.validar_pontas(v_a, v_b);
  if v_erro is not null then return v_erro; end if;
  if p_lat is not null and p_lng is not null
     and (p_lat not between -90 and 90 or p_lng not between -180 and 180) then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;

  v_ca := interno.ponta_canonica(v_a);
  v_cb := interno.ponta_canonica(v_b);
  select * into v from public.rutas r
   where r.canon_1 = least(v_ca, v_cb) and r.canon_2 = greatest(v_ca, v_cb);
  if v.id is not null then
    return interno.ok(jsonb_build_object('ruta', interno.ruta_json(v), 'nova', false));
  end if;

  if (select count(*) from public.rutas r
       where r.criada_por = v_uid and r.criada_em > interno.agora() - interval '24 hours') >= 10 then
    return interno.erro('limite', '{"campo":"ruta"}');
  end if;

  v := interno.garantir_ruta(v_a, v_b, v_uid, interno.ponto_aprox(p_lat, p_lng), interno.agora());
  perform interno.registrar_evento('ruta_criada', jsonb_build_object('ponta_a', v_a, 'ponta_b', v_b), v_uid);
  return interno.ok(jsonb_build_object('ruta', interno.ruta_json(v), 'nova', true));
end $$;
grant execute on function public.criar_ruta(text, text, double precision, double precision) to authenticated;
