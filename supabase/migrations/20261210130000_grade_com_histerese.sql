-- PY-361 · histerese na grade da P3 (D-074; rodada 13, achado): um carro parado ou andando
-- perto da fronteira de duas casas de ~250 m ia e voltava na lista a cada leitura, e
-- "pular para trás" parece "se está yendo". Agora cada sessão guarda a casa que está
-- sendo mostrada; ela só muda quando o carro passa da borda com folga (65% da casa a
-- partir do centro, ~37 m além da borda: mais que o erro típico do GPS de 20–30 m).
-- A posição entregue continua sendo um ponto da grade (nunca a exata) e fica no máximo
-- ~160 m do carro (antes, ~125 m). Não muda D-074 nem D-075.

alter table public.posicoes_chofer
  add column grade_lat double precision,   -- casa da grade mostrada na lista (D-074)
  add column grade_lng double precision;

-- Casa nova, com histerese: fica na anterior enquanto o ponto estiver a ≤ 65% de uma casa
-- do centro dela (nos dois eixos); senão, a casa do ponto.
create function interno.grade_com_folga(p_lat double precision, p_lng double precision,
                                        p_glat double precision, p_glng double precision)
returns jsonb language sql immutable set search_path = '' as $$
  select case
    when p_glat is not null and p_glng is not null
         and abs(p_lat - p_glat) <= 0.65 * 0.00225 and abs(p_lng - p_glng) <= 0.65 * 0.00225
      then jsonb_build_object('lat', round(p_glat::numeric, 6), 'lng', round(p_glng::numeric, 6))
    else interno.posicao_grade(p_lat, p_lng)
  end $$;

create function interno.posicao_chofer_grade() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_lat double precision := extensions.st_y(new.geo::extensions.geometry);
  v_lng double precision := extensions.st_x(new.geo::extensions.geometry);
  v_g jsonb;
begin
  if tg_op = 'UPDATE' then
    v_g := interno.grade_com_folga(v_lat, v_lng, old.grade_lat, old.grade_lng);
  else
    v_g := interno.posicao_grade(v_lat, v_lng);
  end if;
  new.grade_lat := (v_g ->> 'lat')::double precision;
  new.grade_lng := (v_g ->> 'lng')::double precision;
  return new;
end $$;

create trigger posicao_chofer_grade before insert or update of geo on public.posicoes_chofer
  for each row execute function interno.posicao_chofer_grade();

-- sessões que já estão rodando: a casa de hoje
update public.posicoes_chofer set geo = geo;

-- A casa mostrada de uma sessão (sem linha ainda: a casa do ponto).
create function interno.grade_da_sessao(p_sessao uuid, p_lat double precision, p_lng double precision)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('lat', round(pc.grade_lat::numeric, 6), 'lng', round(pc.grade_lng::numeric, 6))
       from public.posicoes_chofer pc
      where pc.sessao_id = p_sessao and pc.grade_lat is not null and pc.grade_lng is not null),
    interno.posicao_grade(p_lat, p_lng)) $$;

revoke all on function interno.grade_com_folga(double precision, double precision, double precision, double precision),
                       interno.posicao_chofer_grade(),
                       interno.grade_da_sessao(uuid, double precision, double precision)
  from public, anon, authenticated;

-- ── vienen_hacia_ti: igual à da 20261207010218_lista_5km, com a casa da sessão ──────────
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
    select (to_jsonb(c) - 'direcao') || interno.grade_da_sessao(c.sessao_id, c.lat, c.lng)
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
