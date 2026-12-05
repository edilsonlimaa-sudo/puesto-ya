-- PY-220 · liquidez: foto a cada 5 min por célula, sem chofer_id (arq §2.7, §5; D-033; spec §6 liquidez_celula)
-- Contas de teste (revisor, fundador, simulador) e GPS simulado ficam fora: não dá para filtrar depois.

create table public.liquidez (
  foto_em          timestamptz not null,       -- truncado a 5 min
  celula           text not null,              -- geohash 6 (~1,2 × 0,6 km)
  carros_rodando   int not null,
  carros_por_ponta jsonb not null,             -- {"centro": 3, "zona industrial": 2}
  primary key (foto_em, celula)
);
alter table public.liquidez enable row level security;   -- sem policy: só o Studio

create function interno.foto_liquidez() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_agora timestamptz := interno.agora();
  v_foto timestamptz := date_trunc('hour', v_agora)
                        + floor(extract(minute from v_agora) / 5) * interval '5 minutes';
begin
  insert into public.liquidez (foto_em, celula, carros_rodando, carros_por_ponta)
  select v_foto, x.celula, sum(x.n)::int, jsonb_object_agg(x.ponta, x.n)
    from (select extensions.st_geohash(pc.geo::extensions.geometry, 6) as celula,
                 interno.ponta_destino(s) as ponta, count(*) as n
            from public.sessoes_rodar s
            join public.posicoes_chofer pc on pc.sessao_id = s.id
            join public.usuarios u on u.id = s.chofer_id
           where s.estado = 'rodando' and not u.teste and not s.gps_simulado
             and s.ultimo_ping_em > v_agora - make_interval(secs => interno.param('ping_vivo_s'))
           group by 1, 2) x
   group by x.celula
  on conflict (foto_em, celula) do nothing;
end $$;
revoke all on function interno.foto_liquidez() from public, anon, authenticated;

select cron.schedule('liquidez', '*/5 * * * *', $cron$select interno.foto_liquidez()$cron$);
