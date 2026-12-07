-- PY-318 · Revisão de identidade pelo Studio (D-084; spec §8.1, K-16).
-- Sem página web na v1: a fila é uma view do `painel` e as decisões são funções do `painel`
-- que o fundador roda no editor SQL do Studio (como postgres, sem auth.uid()). O efeito é o
-- mesmo das RPCs de admin da PY-313, que continuam para a página web de depois (backlog §6.2):
-- as duas passam pelo mesmo interno.decidir.

-- ── 1. O núcleo da decisão sai da RPC ───────────────────────────────────────
create function interno.decidir(p_verificacao uuid, p_aprovar boolean, p_motivos text[],
                                p_admin uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := p_admin;       -- null = decidido pelo Studio (D-084)
  v public.verificacoes;
  u public.usuarios;
  p public.carros_pendentes;
  v_motivos text[] := coalesce(p_motivos, '{}');
  v_validos text[];
  v_apagadas int := 0;
  v_resultado text;
begin
  select * into v from public.verificacoes where id = p_verificacao for update;
  if v.id is null or v.estado <> 'en_revision' then return interno.erro('estado_mudou'); end if;
  select * into u from public.usuarios where id = v.usuario_id for update;

  if p_aprovar then
    v_resultado := 'aprobada';
    if v.tipo = 'conta' then
      update public.usuarios
         set verificacao = 'aprobada',
             cedula_cifrada = interno.cifrar(v.cedula_digitada),
             foto_perfil = v.usuario_id || '/' || v.id || '/perfil.jpg'
       where id = u.id;
      if u.foto_perfil is not null then
        v_apagadas := v_apagadas + interno.apagar_fotos(array[u.foto_perfil]);
      end if;
      v_apagadas := v_apagadas + interno.apagar_fotos_da_verificacao(v, array['perfil']);
      perform interno.avisar(u.id, case when u.papel = 'chofer' then 'A12' else 'B12' end, v.id, 1,
                             interno.agora() + interval '7 days',
                             jsonb_build_object('nome', u.primeiro_nome));
    elsif v.tipo = 'carro' then
      select * into p from public.carros_pendentes where chofer_id = u.id for update;
      if p.chofer_id is not null then
        update public.carros
           set modelo = p.modelo, cor = p.cor, placa = p.placa, puestos_total = p.puestos_total,
               declaracao_em = p.declaracao_em, atualizado_em = interno.agora()
         where chofer_id = u.id;
        delete from public.carros_pendentes where chofer_id = u.id;
        perform interno.registrar_evento('carro_editado', '{"primeiro":false}', u.id);
      end if;
      v_apagadas := v_apagadas + interno.apagar_fotos_da_verificacao(v);
      perform interno.avisar(u.id, 'A14', v.id, 1, interno.agora() + interval '7 days',
                             jsonb_build_object('aprovado', true, 'modelo', p.modelo, 'cor', p.cor,
                                                'placa', p.placa));
    else  -- perfil
      if u.foto_perfil is not null then
        v_apagadas := v_apagadas + interno.apagar_fotos(array[u.foto_perfil]);
      end if;
      update public.usuarios set foto_perfil = v.usuario_id || '/' || v.id || '/perfil.jpg' where id = u.id;
      perform interno.registrar_evento('foto_perfil_trocada', '{"resultado":"aprobada"}', u.id);
    end if;
    update public.verificacoes
       set estado = 'aprobada', motivos = '{}', cedula_digitada = null, nascimento = null,
           decidido_em = interno.agora(), decidido_por = v_admin
     where id = v.id;
  else
    v_validos := case v.tipo
                   when 'conta'  then case when u.papel = 'chofer'
                                           then array['cedula', 'selfie', 'datos', 'licencia', 'placa', 'perfil']
                                           else array['cedula', 'selfie', 'datos', 'perfil'] end
                   when 'carro'  then array['placa']
                   else array['perfil'] end;
    if cardinality(v_motivos) = 0 or not (v_motivos <@ v_validos) then
      return interno.erro('invalido', '{"campo":"motivos"}');
    end if;

    if v.tipo = 'conta' and v.tentativa >= 3 then
      v_resultado := 'bloqueada';
      update public.verificacoes
         set estado = 'bloqueada', motivos = v_motivos, cedula_digitada = null, nascimento = null,
             decidido_em = interno.agora(), decidido_por = v_admin
       where id = v.id;
      update public.usuarios set verificacao = 'bloqueada' where id = u.id;
      v_apagadas := interno.apagar_fotos_da_verificacao(v);
    else
      v_resultado := 'rechazada';
      update public.verificacoes
         set estado = 'rechazada', motivos = v_motivos,
             decidido_em = interno.agora(), decidido_por = v_admin
       where id = v.id;
      if v.tipo = 'conta' then
        update public.usuarios set verificacao = 'rechazada' where id = u.id;
      end if;
      -- só as fotos rejeitadas; as outras esperam o reenvio (no máximo 30 dias)
      v_apagadas := interno.apagar_fotos(array(
        select u.id || '/' || v.id || '/' || interno.peca_do_motivo(m) || '.jpg'
          from unnest(v_motivos) m where interno.peca_do_motivo(m) is not null));
    end if;

    if v.tipo = 'conta' then
      perform interno.avisar(u.id, case when u.papel = 'chofer' then 'A13' else 'B13' end, v.id, v.tentativa,
                             interno.agora() + interval '7 days',
                             jsonb_build_object('nome', u.primeiro_nome, 'motivos', to_jsonb(v_motivos),
                                                'bloqueada', v_resultado = 'bloqueada'));
    elsif v.tipo = 'carro' then
      perform interno.avisar(u.id, 'A14', v.id, v.tentativa, interno.agora() + interval '7 days',
                             jsonb_build_object('aprovado', false, 'motivos', to_jsonb(v_motivos)));
    else
      perform interno.registrar_evento('foto_perfil_trocada', '{"resultado":"rechazada"}', u.id);
    end if;
  end if;

  perform interno.registrar_evento('verificacao_decidida',
    jsonb_build_object('tipo', v.tipo, 'resultado', v_resultado, 'motivos', to_jsonb(v_motivos),
                       'tentativa', v.tentativa,
                       'horas_na_fila', round(extract(epoch from interno.agora() - v.enviado_em) / 3600, 1)),
    u.id);
  return interno.ok(jsonb_build_object('resultado', v_resultado, 'fotos_apagadas', v_apagadas));
end $$;
revoke all on function interno.decidir(uuid, boolean, text[], uuid) from public, anon, authenticated;

create or replace function public.decidir_verificacao(p_verificacao uuid, p_aprovar boolean,
                                                      p_motivos text[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return interno.decidir(p_verificacao, p_aprovar, p_motivos, interno.exigir_admin());
end $$;

create function interno.dar_outro_intento(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.usuarios u where u.id = p_usuario and u.verificacao = 'bloqueada') then
    return interno.erro('estado_mudou');
  end if;
  update public.verificacoes set estado = 'expirada'
   where usuario_id = p_usuario and tipo = 'conta' and estado = 'bloqueada';
  update public.usuarios set verificacao = 'sem_enviar' where id = p_usuario;
  return interno.ok();
end $$;
revoke all on function interno.dar_outro_intento(uuid) from public, anon, authenticated;

create or replace function public.dar_outro_intento(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform interno.exigir_admin();
  return interno.dar_outro_intento(p_usuario);
end $$;

create function interno.aprovar_prueba(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.usuarios set verificacao = 'aprobada' where id = p_usuario and teste;
  if not found then return interno.erro('invalido', '{"campo":"usuario"}'); end if;
  return interno.ok();
end $$;
revoke all on function interno.aprovar_prueba(uuid) from public, anon, authenticated;

create or replace function public.aprovar_conta_de_prueba(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform interno.exigir_admin();
  return interno.aprovar_prueba(p_usuario);
end $$;

-- ── 2. A fila (K-16) ────────────────────────────────────────────────────────
-- Uma linha por envio em revisão, o mais antigo em cima. As fotos ficam no navegador de
-- Storage do Studio: bucket `verificacao` → pasta `usuario_id` → pasta `verificacao_id`.
-- Não exclui contas `teste`: o revisor da Play passa por `painel.aprobar_prueba`.
create view painel.verificacoes_pendentes as
select v.id as verificacao_id,
       case v.tipo when 'conta' then 'Cuenta nueva · ' || case u.papel when 'chofer' then 'Chofer' else 'Pasajero' end
                   when 'carro' then 'Carro nuevo'
                   else 'Foto nueva' end as tipo,
       v.tentativa,
       to_char(v.enviado_em at time zone 'America/Caracas', 'DD/MM HH24:MI') as enviado,
       round(extract(epoch from interno.agora() - v.enviado_em) / 3600, 1) as horas_na_fila,
       interno.agora() - v.enviado_em > interval '18 hours' as atrasada,
       u.nombres, u.apellidos,
       v.cedula_digitada as cedula,
       to_char(v.nascimento, 'DD/MM/YYYY') as nacimiento,
       extract(year from age((interno.agora() at time zone 'America/Caracas')::date, v.nascimento))::int as edad,
       case v.gesto when 'uno' then '1 dedo' when 'dos' then '2 dedos' when 'tres' then '3 dedos'
                    when 'pulgar' then 'pulgar arriba' end as gesto_pedido,
       case when v.tipo = 'carro' then (select p.modelo || ' · ' || p.cor || ' · ' || p.placa || ' · ' || p.puestos_total || ' puestos'
                                          from public.carros_pendentes p where p.chofer_id = u.id)
            when u.papel = 'chofer' then (select c.modelo || ' · ' || c.cor || ' · ' || c.placa || ' · ' || c.puestos_total || ' puestos'
                                            from public.carros c where c.chofer_id = u.id) end as carro,
       case when v.tipo = 'carro' then (select c.modelo || ' · ' || c.cor || ' · ' || c.placa
                                          from public.carros c where c.chofer_id = u.id) end as carro_actual,
       case when u.papel = 'chofer' then (select to_char(coalesce(p.declaracao_em, c.declaracao_em) at time zone 'America/Caracas', 'DD/MM/YYYY')
                                            from public.carros c left join public.carros_pendentes p on p.chofer_id = c.chofer_id
                                           where c.chofer_id = u.id) end as declaracion_c4,
       case when v.tentativa > 1 then array_to_string(v.motivos, ', ') end as motivos_anteriores,
       u.id || '/' || v.id as carpeta,
       (select string_agg(split_part(o.name, '/', 3), ', ' order by o.name) from storage.objects o
         where o.bucket_id = 'verificacao' and o.name like u.id || '/' || v.id || '/%') as fotos,
       case when v.tipo = 'perfil' then u.foto_perfil end as foto_perfil_actual,
       u.telefone, u.teste, u.id as usuario_id
  from public.verificacoes v
  join public.usuarios u on u.id = v.usuario_id
 where v.estado = 'en_revision'
 order by v.enviado_em;

-- ── 3. As ações (só o dono, no editor SQL) ──────────────────────────────────
create function painel.aprobar(p_verificacao uuid) returns jsonb
language sql set search_path = '' as $$
  select interno.decidir(p_verificacao, true, null, null) $$;

-- Motivos fixos (V7): cedula, selfie, datos, licencia, placa, perfil. Ex.:
--   select painel.rechazar('…uuid…', 'selfie', 'perfil');
create function painel.rechazar(p_verificacao uuid, variadic p_motivos text[]) returns jsonb
language sql set search_path = '' as $$
  select interno.decidir(p_verificacao, false, p_motivos, null) $$;

create function painel.dar_otro_intento(p_usuario uuid) returns jsonb
language sql set search_path = '' as $$
  select interno.dar_outro_intento(p_usuario) $$;

create function painel.aprobar_prueba(p_usuario uuid) returns jsonb
language sql set search_path = '' as $$
  select interno.aprovar_prueba(p_usuario) $$;

revoke all on painel.verificacoes_pendentes from public, anon, authenticated;
revoke all on function painel.aprobar(uuid), painel.rechazar(uuid, text[]),
                       painel.dar_otro_intento(uuid), painel.aprobar_prueba(uuid)
  from public, anon, authenticated;
