-- PY-304 · D-074: privacidade da lista e do tempo real (Rodada 9).
-- (1) A lista nunca entrega a posição exata de um carro que a passageira não apartou:
--     lat/lng vão encaixados numa grade de ~250 m, no servidor (antes iam exatos).
--     A posição exata continua só para quem apartou (canal `posicao`, D-019).
-- (2) Nada de coordenada fica guardado: o realtime.send grava cada mensagem em
--     realtime.messages (o Supabase só apaga depois de dias). Um cron apaga as
--     mensagens com mais de 1 min; o app não depende de replay (D-057).

-- ── grade de ~250 m (0,00225° ≈ 249 m de latitude; ≈ 246 m de longitude em Maturín) ──
create function interno.posicao_grade(p_lat double precision, p_lng double precision)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'lat', round((round(p_lat / 0.00225) * 0.00225)::numeric, 6),
    'lng', round((round(p_lng / 0.00225) * 0.00225)::numeric, 6)) $$;
revoke all on function interno.posicao_grade(double precision, double precision) from public, anon, authenticated;

-- ── limpeza do tempo real ──────────────────────────────────────────────────────
create function interno.limpar_realtime()
returns void language sql security definer set search_path = '' as $$
  delete from realtime.messages where inserted_at < now() - interval '1 minute' $$;
revoke all on function interno.limpar_realtime() from public, anon, authenticated;
select cron.schedule('limpar-realtime', '30 seconds', $cron$select interno.limpar_realtime()$cron$);

-- ── vienen_hacia_ti: igual à da PY-083, com a posição em grade ────────────────────
create or replace function public.vienen_hacia_ti(p_busca uuid, p_cuantos int, p_exibidos uuid[] default '{}',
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

  select coalesce(jsonb_agg(to_jsonb(c) || interno.posicao_grade(c.lat, c.lng) order by c.distancia_m), '[]')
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
