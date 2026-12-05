-- D-069 · a grade "Rodando ahora" conta só carros com pelo menos 1 puesto livre.

-- ── rodando_ahora ─────────────────────────────────────────────────────────
-- Sessões rodando com puesto livre (D-069), ping < ping_vivo_s, movidas nos últimos 10 min, a ≤ 5 km.
-- Agrupa pela ponta de DESTINO canônica; até 8, por nº de carros. Só contagens.
create or replace function public.rodando_ahora(p_lat double precision, p_lng double precision) returns jsonb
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

  return interno.ok(jsonb_build_object('pontas', coalesce((
    select jsonb_agg(jsonb_build_object('ponta', x.nome, 'carros', x.n) order by x.n desc, x.nome)
      from (select interno.nome_ponta(d.canon, array_agg(d.grafia)) as nome, count(*)::int as n
              from public.sessoes_rodar s
              join public.posicoes_chofer p on p.sessao_id = s.id
             cross join lateral (select case s.sentido when 'a' then s.ponta_a else s.ponta_b end,
                                        case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end)
                     as d(grafia, canon)
             where s.estado = 'rodando'
               and s.livres > 0
               and s.chofer_id is distinct from v_uid
               and s.ultimo_ping_em > v_agora - make_interval(secs => interno.param('ping_vivo_s', d.canon))
               and p.ultimo_movimento_em > v_agora - interval '10 minutes'
               and extensions.st_dwithin(p.geo, v_ponto, 5000)
             group by d.canon
             order by count(*) desc, 1
             limit 8) x), '[]'::jsonb)));
end $$;
