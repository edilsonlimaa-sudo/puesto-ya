-- PY-316a · Contrato do Cadastro: o que o app precisa a mais do servidor da PY-313.
-- 1. A dona lê a própria foto de perfil aprovada (C6, FotoPerfil). O PY-315 acrescenta a da
--    outra parte durante o apartado.
-- 2. estado_atual.identidade ganha `foto` (caminho no bucket) para o FotoPerfil da C6.

create or replace function public.foto_permitida(p_nome text, p_acao text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_partes text[] := string_to_array(coalesce(p_nome, ''), '/');
begin
  if v_uid is null then return false; end if;
  if p_acao = 'ler' and interno.e_admin(v_uid) then
    return true;
  end if;
  -- a própria foto de perfil aprovada (C6, D-081)
  if p_acao = 'ler' and exists (select 1 from public.usuarios u
                                 where u.id = v_uid and u.foto_perfil = p_nome) then
    return true;
  end if;
  -- subir (e ler a própria foto ainda em rascunho, que o upsert do Storage exige)
  if p_acao in ('subir', 'ler') then
    if coalesce(array_length(v_partes, 1), 0) <> 3 or v_partes[1] <> v_uid::text then return false; end if;
    if v_partes[3] not in ('cedula.jpg', 'selfie.jpg', 'licencia.jpg', 'carro.jpg', 'perfil.jpg') then
      return false;
    end if;
    return exists (select 1 from public.verificacoes v
                    where v.id::text = v_partes[2] and v.usuario_id = v_uid and v.estado = 'rascunho');
  end if;
  return false;
end $$;

create or replace function public.estado_atual(p_com_viagens boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_base jsonb := interno.estado_atual_base(p_com_viagens);
  u public.usuarios;
begin
  select * into u from public.usuarios where id = auth.uid();
  if u.id is null then return v_base; end if;
  return v_base || jsonb_build_object(
    'identidade', jsonb_build_object(
      'nombres', u.nombres, 'apellidos', u.apellidos, 'cedula', u.cedula_mascara,
      'tem_foto', u.foto_perfil is not null,
      'foto', u.foto_perfil),
    'verificacao', jsonb_build_object(
      'estado', u.verificacao,
      'obrigatoria', interno.param('verificacao_obrigatoria') >= 1,
      'conta',  interno.verificacao_json((select v from public.verificacoes v
                  where v.usuario_id = u.id and v.tipo = 'conta'
                  order by v.criado_em desc limit 1)),
      'carro',  interno.verificacao_json((select v from public.verificacoes v
                  where v.usuario_id = u.id and v.tipo = 'carro'
                    and v.estado in ('rascunho', 'en_revision', 'rechazada') limit 1)),
      'perfil', interno.verificacao_json((select v from public.verificacoes v
                  where v.usuario_id = u.id and v.tipo = 'perfil'
                    and v.estado in ('rascunho', 'en_revision', 'rechazada') limit 1)),
      'carro_pendente', (select jsonb_build_object('modelo', p.modelo, 'cor', p.cor, 'placa', p.placa,
                                                   'puestos_total', p.puestos_total)
                           from public.carros_pendentes p where p.chofer_id = u.id)));
end $$;
