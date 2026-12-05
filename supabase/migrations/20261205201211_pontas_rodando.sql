-- PY-064 · sugerir_pontas (autocompletar da P1 e da CH1) e rodando_ahora (grade da P1)
-- (arq §4.2; spec P1, CH1; D-026, D-046). O app nunca conhece rotas: tudo sai dos
-- letreiros que os choferes digitaram.

-- Nome mostrado de uma ponta canônica: o principal do apelido; senão a grafia mais usada
-- (no empate, a que tem maiúscula).
create function interno.nome_ponta(p_canon text, p_grafias text[]) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.principal from public.apelidos_ponta a where a.principal_norm = p_canon
      order by a.id limit 1),
    (select g from unnest(p_grafias) g group by g order by count(*) desc, (g = lower(g)), g limit 1)) $$;
revoke all on function interno.nome_ponta(text, text[]) from public, anon, authenticated;

-- ── sugerir_pontas ────────────────────────────────────────────────────────
-- Pontas das sessões dos últimos 14 dias com início a ≤ 20 km. O texto casa por
-- prefixo (normalizado) com a grafia digitada ou com o nome canônico. Texto vazio:
-- as mais usadas. Sem posição: a cidade toda (o app é só de Maturín).
create function public.sugerir_pontas(p_texto text, p_lat double precision default null,
                                      p_lng double precision default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_pref text := interno.normalizar(p_texto);
  v_ponto extensions.geography;
begin
  if char_length(coalesce(p_texto, '')) > 30 then
    return interno.erro('invalido', '{"campo":"texto"}');
  end if;
  if p_lat is not null and p_lng is not null then
    if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
      return interno.erro('invalido', '{"campo":"posicao"}');
    end if;
    v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  end if;

  return interno.ok(jsonb_build_object('pontas', coalesce((
    select jsonb_agg(x.nome order by x.n desc, x.nome)
      from (select interno.nome_ponta(t.canon, array_agg(t.grafia)) as nome, count(*) as n
              from public.sessoes_rodar s
             cross join lateral (values (s.ponta_a, s.ponta_a_norm), (s.ponta_b, s.ponta_b_norm))
                     as t(grafia, canon)
             where s.iniciou_em >= interno.agora() - interval '14 days'
               and (v_ponto is null or extensions.st_dwithin(s.inicio_aprox, v_ponto, 20000))
               and (left(interno.normalizar(t.grafia), char_length(v_pref)) = v_pref
                    or left(t.canon, char_length(v_pref)) = v_pref)
             group by t.canon
             order by count(*) desc, 1
             limit 8) x), '[]'::jsonb)));
end $$;
grant execute on function public.sugerir_pontas(text, double precision, double precision) to authenticated;

-- ── rodando_ahora ─────────────────────────────────────────────────────────
-- Sessões rodando com ping < ping_vivo_s, que se moveram nos últimos 10 min, a ≤ 5 km.
-- Agrupa pela ponta de DESTINO canônica; até 8, por nº de carros. Só contagens.
create function public.rodando_ahora(p_lat double precision, p_lng double precision) returns jsonb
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
               and s.chofer_id is distinct from v_uid
               and s.ultimo_ping_em > v_agora - make_interval(secs => interno.param('ping_vivo_s', d.canon))
               and p.ultimo_movimento_em > v_agora - interval '10 minutes'
               and extensions.st_dwithin(p.geo, v_ponto, 5000)
             group by d.canon
             order by count(*) desc, 1
             limit 8) x), '[]'::jsonb)));
end $$;
grant execute on function public.rodando_ahora(double precision, double precision) to authenticated;
