-- PY-046 · registrar_eventos(lote): eventos que só o app vê (arq §4.2, §9.6, §11.1)
-- A tabela eventos já existe (PY-042).

-- Tipos que o app pode mandar (arq §11.1, coluna "Grava o app"), sem os [v1.1]:
-- sem_aproximacao_exibida, estrelas_pedidas, estrelas_puladas.
-- O que a RPC sabe, o servidor grava; um tipo de servidor vindo do app é recusado.
create function interno.tipos_evento_cliente() returns text[]
language sql immutable set search_path = '' as $$
  select array['cadastro_passo', 'otp_verificado', 'permissao', 'c8_exibida', 'modelo_celular',
               'sessao_encerrada', 'destino_escolhido', 'esquina_marcada', 'cuantos_alterado',
               'proximo_aceito', 'proximo_ver_lista', 'compartir_viaje', 'push_latencia', 'reconexao'] $$;
revoke all on function interno.tipos_evento_cliente() from public, anon, authenticated;

-- Lote de até 50 itens {tipo, ts_cliente, versao_app?, dados?}.
-- Item ruim não derruba o lote: é contado em `recusados` e o app tira o lote
-- inteiro do buffer quando recebe ok (não há reenvio de item recusado).
-- Recusa: tipo fora da lista; ts_cliente ausente, ilegível ou com mais de 24 h;
-- dados que não são objeto ou passam de 2 KB; versao_app com mais de 20 caracteres.
-- Suspenso pode mandar (c8_exibida com motivo suspendida).
create function public.registrar_eventos(p_lote jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null, true);
  v_papel text;
  v_agora timestamptz := interno.agora();
  v_item jsonb;
  v_ts timestamptz;
  v_aceitos int := 0;
  v_recusados int := 0;
begin
  if jsonb_typeof(p_lote) is distinct from 'array' or jsonb_array_length(p_lote) > 50 then
    raise exception using errcode = '22023', message = 'lote_invalido';   -- bug do app
  end if;
  select u.papel into v_papel from public.usuarios u where u.id = v_uid;

  for v_item in select * from jsonb_array_elements(p_lote) loop
    v_ts := null;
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
      insert into public.eventos (tipo, ts, ts_cliente, usuario_id, papel, versao_app, dados)
      values (v_item ->> 'tipo', v_agora, v_ts, v_uid, v_papel, v_item ->> 'versao_app',
              coalesce(v_item -> 'dados', '{}'));
      v_aceitos := v_aceitos + 1;
    else
      v_recusados := v_recusados + 1;
    end if;
  end loop;

  return interno.ok(jsonb_build_object('aceitos', v_aceitos, 'recusados', v_recusados));
end $$;
grant execute on function public.registrar_eventos(jsonb) to authenticated;
