
-- PY-360 · evento mapa_gesto (D-097; rodadas/13-resultado.md): a métrica do time de mapa é
-- "quantas vezes a pessoa precisou mexer no mapa por espera". O app manda um por gesto que
-- tira o mapa de seguir, com a tela e o estado; nunca coordenadas nem ids.

create or replace function interno.tipos_evento_cliente() returns text[]
language sql immutable set search_path = '' as $$
  select array['cadastro_passo', 'otp_verificado', 'permissao', 'c8_exibida', 'modelo_celular',
               'sessao_encerrada', 'destino_escolhido', 'esquina_marcada', 'cuantos_alterado',
               'proximo_aceito', 'proximo_ver_lista', 'compartir_viaje', 'push_latencia', 'reconexao',
               'estrelas_pedidas', 'estrelas_puladas', 'mapa_gesto'] $$;

-- Dados aceitos de um evento do app: o mapa_gesto leva só as chaves do contrato
-- (o resto é descartado); null = evento recusado. Os outros tipos passam como vieram.
create or replace function interno.dados_evento_cliente(p_tipo text, p_dados jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case p_tipo
    -- D-097: só a tela e o estado em que o dedo mexeu no mapa; nunca coordenadas
    when 'mapa_gesto' then
      case when p_dados ->> 'tela' in ('p2', 'p3', 'p5')
                and coalesce(p_dados ->> 'estado', '') ~ '^[a-z_]{1,20}$'
           then jsonb_build_object('tela', p_dados ->> 'tela', 'estado', p_dados ->> 'estado') end
    else p_dados
  end $$;

-- registrar_eventos passa os dados pelo filtro acima antes de gravar
create or replace function public.registrar_eventos(p_lote jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null, true);
  v_papel text;
  v_agora timestamptz := interno.agora();
  v_item jsonb;
  v_ts timestamptz;
  v_dados jsonb;
  v_aceitos int := 0;
  v_recusados int := 0;
begin
  if jsonb_typeof(p_lote) is distinct from 'array' or jsonb_array_length(p_lote) > 50 then
    raise exception using errcode = '22023', message = 'lote_invalido';   -- bug do app
  end if;
  select u.papel into v_papel from public.usuarios u where u.id = v_uid;
  for v_item in select * from jsonb_array_elements(p_lote) loop
    v_ts := null;
    v_dados := null;
    begin
      v_ts := (v_item ->> 'ts_cliente')::timestamptz;
    exception when others then
      v_ts := null;
    end;
    if jsonb_typeof(v_item) = 'object'
       and (v_item ->> 'tipo') = any (interno.tipos_evento_cliente())
       and v_ts is not null and v_ts >= v_agora - interval '24 hours'
       and coalesce(jsonb_typeof(v_item -> 'dados'), 'object') = 'object'
       and octet_length(coalesce(v_item -> 'dados', '{}')::text) <= 2048
       and coalesce(char_length(v_item ->> 'versao_app'), 0) <= 20 then
      v_dados := interno.dados_evento_cliente(v_item ->> 'tipo', coalesce(v_item -> 'dados', '{}'));
    end if;
    if v_dados is not null then
      insert into public.eventos (tipo, ts, ts_cliente, usuario_id, papel, versao_app, dados)
      values (v_item ->> 'tipo', v_agora, v_ts, v_uid, v_papel, v_item ->> 'versao_app', v_dados);
      v_aceitos := v_aceitos + 1;
    else
      v_recusados := v_recusados + 1;
    end if;
  end loop;
  return interno.ok(jsonb_build_object('aceitos', v_aceitos, 'recusados', v_recusados));
end $$;

revoke all on function interno.tipos_evento_cliente(), interno.dados_evento_cliente(text, jsonb)
  from public, anon, authenticated;
