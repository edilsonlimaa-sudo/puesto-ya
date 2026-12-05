-- PY-044 · RPCs comuns: config_app, salvar_perfil, salvar_carro, registrar_push_token (arq §4.2)

-- ── Ajudante de teste: chama uma RPC como o app chamaria ────────────────────
-- p_uid null = anon (antes do login). Troca o role só durante a chamada; se a
-- chamada falhar, o rollback da subtransação (throws_ok) desfaz o role também.
create function testes.chamar(p_uid uuid, p_sql text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  r jsonb;
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claims',
                       jsonb_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
  end if;
  execute p_sql into r;
  execute 'reset role';
  return r;
end $$;
revoke all on function testes.chamar(uuid, text) from public, anon, authenticated;

-- ── config_app (anon também: a C8 vem antes do login) ───────────────────────
-- Só as chaves de config que o app usa (lista fechada: contato_alerta e
-- sms_teto_hora nunca saem).
create function public.config_app() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return interno.ok(jsonb_build_object(
    'parametros',
      (select coalesce(jsonb_object_agg(p.chave, p.valor), '{}') from public.parametros p),
    'parametros_ponta',
      (select coalesce(jsonb_object_agg(x.ponta_norm, x.valores), '{}')
         from (select pp.ponta_norm, jsonb_object_agg(pp.chave, pp.valor) as valores
                 from public.parametros_ponta pp group by pp.ponta_norm) x),
    'config',
      (select coalesce(jsonb_object_agg(c.chave, c.valor), '{}') from public.config c
        where c.chave in ('versao_minima', 'otp_canal', 'contato_suporte'))));
end $$;

-- ── salvar_perfil (C3; o nome também pela C6) ───────────────────────────────
-- Papel só quando ainda é null (D-040/K-5), e só com os termos aceitos.
-- Mandar o mesmo papel de novo é aceito; outro papel é `invalido`.
create function public.salvar_perfil(p_nome text, p_papel text default null,
                                     p_aceito boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir();
  v_papel_atual text;
  v_nome text := btrim(coalesce(p_nome, ''));
begin
  select u.papel into v_papel_atual from public.usuarios u where u.id = v_uid for update;

  if interno.texto_bloqueado(v_nome) then
    return interno.erro('texto_bloqueado', '{"campo":"nome"}');
  end if;
  if v_nome !~ '^[[:alpha:]]{1,20}$' then
    return interno.erro('invalido', '{"campo":"nome"}');
  end if;

  if v_papel_atual is null then
    if p_papel is null or p_papel not in ('passageiro', 'chofer') then
      return interno.erro('invalido', '{"campo":"papel"}');
    end if;
    if p_aceito is not true then
      return interno.erro('invalido', '{"campo":"aceito"}');
    end if;
    update public.usuarios
       set primeiro_nome = v_nome, papel = p_papel, termos_aceitos_em = interno.agora()
     where id = v_uid;
    perform interno.registrar_evento('conta_criada', jsonb_build_object('papel', p_papel), v_uid);
  else
    if p_papel is not null and p_papel <> v_papel_atual then
      return interno.erro('invalido', '{"campo":"papel"}');   -- papel é imutável
    end if;
    update public.usuarios set primeiro_nome = v_nome where id = v_uid;
  end if;

  return interno.ok();
end $$;

-- ── salvar_carro (C4) ───────────────────────────────────────────────────────
-- Placa normalizada aqui: maiúsculas, sem espaço nem hífen.
-- A recusa com `rodando` entra no PY-060, quando sessoes_rodar existir.
create function public.salvar_carro(p_modelo text, p_cor text, p_placa text,
                                    p_puestos int, p_declaracao boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_modelo text := btrim(coalesce(p_modelo, ''));
  v_cor    text := btrim(coalesce(p_cor, ''));
  v_placa  text := upper(regexp_replace(coalesce(p_placa, ''), '[\s-]', '', 'g'));
  v_novo   boolean;
begin
  if interno.texto_bloqueado(v_modelo) then return interno.erro('texto_bloqueado', '{"campo":"modelo"}'); end if;
  if interno.texto_bloqueado(v_cor)    then return interno.erro('texto_bloqueado', '{"campo":"cor"}');    end if;
  if interno.texto_bloqueado(v_placa)  then return interno.erro('texto_bloqueado', '{"campo":"placa"}');  end if;
  if char_length(v_modelo) not between 1 and 30 then return interno.erro('invalido', '{"campo":"modelo"}'); end if;
  if char_length(v_cor)    not between 1 and 20 then return interno.erro('invalido', '{"campo":"cor"}');    end if;
  if v_placa !~ '^[A-Z0-9]{6,7}$'                then return interno.erro('invalido', '{"campo":"placa"}');  end if;
  if p_puestos is null or p_puestos not between 1 and 6 then
    return interno.erro('invalido', '{"campo":"puestos"}');
  end if;
  if p_declaracao is not true then return interno.erro('invalido', '{"campo":"declaracao"}'); end if;

  v_novo := not exists (select 1 from public.carros c where c.chofer_id = v_uid);
  insert into public.carros (chofer_id, modelo, cor, placa, puestos_total, declaracao_em, atualizado_em)
  values (v_uid, v_modelo, v_cor, v_placa, p_puestos, interno.agora(), interno.agora())
  on conflict (chofer_id) do update
    set modelo = excluded.modelo, cor = excluded.cor, placa = excluded.placa,
        puestos_total = excluded.puestos_total, declaracao_em = excluded.declaracao_em,
        atualizado_em = excluded.atualizado_em;
  perform interno.registrar_evento('carro_editado', jsonb_build_object('primeiro', v_novo), v_uid);

  return interno.ok();
end $$;

-- ── registrar_push_token ────────────────────────────────────────────────────
-- Último aparelho vale. Se o aparelho era de outra conta (cerrar sesión e entrar
-- com outro número), o token sai da conta antiga: o push dela não cai neste celular.
create function public.registrar_push_token(p_token text, p_instalacao_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir();
begin
  if coalesce(char_length(p_token), 0) not between 1 and 4096
     or coalesce(char_length(p_instalacao_id), 0) not between 1 and 200 then
    return interno.erro('invalido');
  end if;
  delete from public.push_tokens
   where (instalacao_id = p_instalacao_id or token = p_token) and usuario_id <> v_uid;
  insert into public.push_tokens (usuario_id, token, instalacao_id, atualizado_em)
  values (v_uid, p_token, p_instalacao_id, interno.agora())
  on conflict (usuario_id) do update
    set token = excluded.token, instalacao_id = excluded.instalacao_id,
        atualizado_em = excluded.atualizado_em;
  return interno.ok();
end $$;

grant execute on function public.config_app() to anon, authenticated;
grant execute on function public.salvar_perfil(text, text, boolean) to authenticated;
grant execute on function public.salvar_carro(text, text, text, int, boolean) to authenticated;
grant execute on function public.registrar_push_token(text, text) to authenticated;
