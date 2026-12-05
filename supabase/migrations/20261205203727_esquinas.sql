-- PY-081 · Nomes das esquinas (arq §2.7, §4.8; spec P2; D-058, P-52)
-- Os dados vêm do OSM pelo script de ferramentas/osm (PY-031; no local, só Maturín).

create table public.cruzamentos (
  id    bigint primary key,                          -- id do nó no OSM
  geo   extensions.geography(Point,4326) not null,
  rua_1 text not null,
  rua_2 text not null
);
create table public.ruas (
  id    bigint primary key,                          -- id da via no OSM
  geo   extensions.geography(LineString,4326) not null,
  nome  text not null
);
create index cruzamentos_geo on public.cruzamentos using gist(geo);
create index ruas_geo on public.ruas using gist(geo);

alter table public.cruzamentos enable row level security;
alter table public.ruas        enable row level security;
revoke all on public.cruzamentos, public.ruas from anon, authenticated;

-- ── esquina_mais_proxima ──────────────────────────────────────────────────
-- Cruzamento a ≤ 60 m → {tipo:'cruzamento', nome:'Av. Orinoco con Av. Juncal'}
-- (o nome do lugar, que vai para buscas.esquina_nome); senão rua a ≤ 60 m →
-- {tipo:'rua', nome:'Av. Orinoco'} e o app monta "Cerca de …"; senão sem_nome.
create function public.esquina_mais_proxima(p_lat double precision, p_lng double precision)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_p extensions.geography;
  v_nome text;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  v_p := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  select c.rua_1 || ' con ' || c.rua_2 into v_nome
    from public.cruzamentos c
   where extensions.st_dwithin(c.geo, v_p, 60)
   order by c.geo operator(extensions.<->) v_p
   limit 1;
  if v_nome is not null then
    return interno.ok(jsonb_build_object('tipo', 'cruzamento', 'nome', v_nome));
  end if;

  select r.nome into v_nome
    from public.ruas r
   where extensions.st_dwithin(r.geo, v_p, 60)
   order by r.geo operator(extensions.<->) v_p
   limit 1;
  if v_nome is not null then
    return interno.ok(jsonb_build_object('tipo', 'rua', 'nome', v_nome));
  end if;

  return interno.ok(jsonb_build_object('tipo', 'sem_nome', 'nome', null));
end $$;
grant execute on function public.esquina_mais_proxima(double precision, double precision) to authenticated;
