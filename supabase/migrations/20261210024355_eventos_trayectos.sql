-- PY-344 (servidor) · eventos dos trayectos (D-090, D-093; arq §11.1; spec §10)
-- Os do servidor já são gravados pelas RPCs (trayecto_criado, trayecto_entrou, trayecto_saiu,
-- trayecto_trocado, trayecto_unido, rodar_inicio com trayecto_id/sentido, letreiro_bloqueado).
-- Aqui: a lista dos que o app pode mandar (sai destino_escolhido) e o filtro dos dados, para
-- nenhum evento levar o par (usuária, trayecto seguido) nem o texto do filtro (D-093).

create or replace function interno.tipos_evento_cliente() returns text[]
language sql immutable set search_path = '' as $$
  select array['cadastro_passo', 'otp_verificado', 'permissao', 'c8_exibida', 'modelo_celular',
               'sessao_encerrada', 'trayecto_escolhido', 'oferta_vazia', 'seguir_alterado',
               'link_trayecto_compartilhado', 'trayecto_ya_existe_aceito', 'esquina_marcada',
               'cuantos_alterado', 'proximo_aceito', 'proximo_ver_lista', 'compartir_viaje',
               'push_latencia', 'reconexao', 'estrelas_pedidas', 'estrelas_puladas'] $$;

-- Dados aceitos de um evento do app: os tipos dos trayectos levam só as chaves do contrato
-- (o resto é descartado); null = evento recusado.
create function interno.dados_evento_cliente(p_tipo text, p_dados jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case p_tipo
    -- sem id de trayecto e sem distinguir seguido de "Lo de siempre"
    when 'trayecto_escolhido' then
      case when jsonb_typeof(p_dados -> 'n_alvos') = 'number' and (p_dados ->> 'n_alvos') in ('1', '2', '3')
                and p_dados ->> 'origem' in ('tus_trayectos', 'lista', 'filtro', 'link')
           then jsonb_build_object('n_alvos', (p_dados ->> 'n_alvos')::int, 'origem', p_dados ->> 'origem') end
    -- só a célula: nunca o texto do filtro
    when 'oferta_vazia' then
      case when coalesce(p_dados ->> 'celula', '') ~ '^[0-9a-z]{1,12}$'
           then jsonb_build_object('celula', p_dados ->> 'celula') end
    -- só +1 / −1, sem id
    when 'seguir_alterado' then
      case when jsonb_typeof(p_dados -> 'delta') = 'number' and (p_dados ->> 'delta') in ('1', '-1')
           then jsonb_build_object('delta', (p_dados ->> 'delta')::int) end
    when 'link_trayecto_compartilhado' then
      case when coalesce(p_dados ->> 'trayecto_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then jsonb_build_object('trayecto_id', p_dados ->> 'trayecto_id') else '{}'::jsonb end
    when 'trayecto_ya_existe_aceito' then
      case when coalesce(p_dados ->> 'trayecto_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then jsonb_build_object('trayecto_id', p_dados ->> 'trayecto_id') end
    else p_dados
  end $$;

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
      -- o link compartilhado é gravado sem usuário (spec §10)
      insert into public.eventos (tipo, ts, ts_cliente, usuario_id, papel, versao_app, dados)
      values (v_item ->> 'tipo', v_agora, v_ts,
              case when v_item ->> 'tipo' = 'link_trayecto_compartilhado' then null else v_uid end,
              v_papel, v_item ->> 'versao_app', v_dados);
      v_aceitos := v_aceitos + 1;
    else
      v_recusados := v_recusados + 1;
    end if;
  end loop;

  return interno.ok(jsonb_build_object('aceitos', v_aceitos, 'recusados', v_recusados));
end $$;

revoke all on function interno.tipos_evento_cliente(), interno.dados_evento_cliente(text, jsonb)
  from public, anon, authenticated;
