-- PY-045 · estado_atual v1 (arq §4.2; spec §1.4) + estado em todo {ok:false}

-- exigir ganha p_aceita_suspenso: estado_atual e registrar_eventos precisam
-- responder ao suspenso (o app mostra a C8 e grava c8_exibida).
-- Drop + create: um segundo parâmetro com default criaria uma sobrecarga ambígua.
drop function interno.exigir(text);
create function interno.exigir(p_papel text default null, p_aceita_suspenso boolean default false)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_usuario public.usuarios;
begin
  if v_uid is null then
    raise exception using errcode = 'PY003', message = 'sem_sessao';
  end if;
  select * into v_usuario from public.usuarios where id = v_uid;
  if not found then
    raise exception using errcode = 'PY003', message = 'sem_sessao';
  end if;
  if v_usuario.suspenso and not p_aceita_suspenso then
    raise exception using errcode = 'PY001', message = 'suspenso';
  end if;
  if p_papel is not null and v_usuario.papel is distinct from p_papel then
    raise exception using errcode = 'PY002', message = 'papel_errado',
      detail = format('esperado %s, veio %s', p_papel, coalesce(v_usuario.papel, 'nenhum'));
  end if;
  return v_uid;
end $$;
revoke all on function interno.exigir(text, boolean) from public, anon, authenticated;

-- Tudo o que a rotaPara (spec §1.4) precisa. v1: usuário, cadastro e carro.
-- Os blocos sessao/pedido/apartado/busca já existem no contrato, sempre vazios
-- por enquanto: crescem no PY-065 (chofer) e no PY-108 (passageiro).
--   cadastro: 'C3' sem nome ou papel · 'C4' chofer sem carro · 'completo'
--   (a C5 é do celular, arq §2.3)
create function public.estado_atual(p_com_viagens boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null, true);
  u public.usuarios;
  c public.carros;
  v_estado jsonb;
begin
  select * into u from public.usuarios where id = v_uid;
  select * into c from public.carros where chofer_id = v_uid;

  v_estado := jsonb_build_object(
    'usuario', jsonb_build_object(
      'id', u.id, 'telefone', u.telefone, 'nome', u.primeiro_nome,
      'papel', u.papel, 'suspenso', u.suspenso),
    'cadastro', case
      when u.papel is null or u.primeiro_nome is null or u.termos_aceitos_em is null then 'C3'
      when u.papel = 'chofer' and c.chofer_id is null then 'C4'
      else 'completo' end,
    'carro', case when c.chofer_id is null then null else jsonb_build_object(
      'modelo', c.modelo, 'cor', c.cor, 'placa', c.placa, 'puestos', c.puestos_total) end,
    -- chofer (PY-065)
    'sessao', null,
    -- chofer e passageiro (PY-065, PY-108)
    'pedido', null,
    -- passageiro (PY-108): o apartado ativo e a busca aberta
    'apartado', null,
    'busca', null,
    -- chofer (PY-108): apartados ativos da sessão
    'apartados', '[]'::jsonb);

  if p_com_viagens then
    v_estado := v_estado || jsonb_build_object('viagens', '[]'::jsonb);   -- C6 › Reportar (PY-108)
  end if;

  return interno.ok(v_estado);
end $$;
grant execute on function public.estado_atual(boolean) to authenticated;

-- {ok:false} sempre leva o estado real (arq §4.1): o app redesenha com ele.
create or replace function interno.erro(p_codigo text, p_dados jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if p_codigo not in ('vencido', 'estado_mudou', 'indisponivel', 'muito_perto', 'sem_puestos',
                      'tem_apartados', 'em_movimento', 'rodando', 'texto_bloqueado', 'limite',
                      'invalido', 'suspenso', 'ja_reportado') then
    raise exception 'código de erro desconhecido: %', p_codigo;   -- lista da arq §4.1
  end if;
  v := jsonb_build_object('ok', false, 'erro', p_codigo, 'agora', interno.agora())
       || coalesce(p_dados, '{}');
  if exists (select 1 from public.usuarios u where u.id = auth.uid()) then
    v := v || jsonb_build_object('estado', public.estado_atual(false));
  end if;
  return v;
end $$;
