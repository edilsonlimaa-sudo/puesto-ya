-- PY-224 · conferência dos eventos da spec §6
-- 1. report_criado ganha o report_id (spec: report_id, motivo, contra_usuario_id).
-- 2. sigues_rodando e vencido_resposta com resposta 'nenhuma' quando o chofer não responde:
--    A9 vale 10 min; A10 aceita resposta por 30 min depois do fecho (acao_apartado).
--    Cron de 1 min, idempotente (procura o próprio evento antes de gravar).

create or replace function public.reportar(p_apartado uuid, p_motivo text, p_texto text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir();
  v_papel text;
  v_texto text := nullif(btrim(p_texto), '');
  a public.apartados;
  v_contra uuid;
  v_id uuid;
begin
  select papel into v_papel from public.usuarios where id = v_uid;
  if p_motivo is null or not (p_motivo = any (case v_papel
       when 'passageiro' then array['me_tratou_mal', 'letreiro_falso', 'carro_nao_confere', 'marcou_que_subi', 'outro']
       when 'chofer' then array['me_tratou_mal', 'outro']
       else array[]::text[] end)) then
    return interno.erro('invalido', '{"campo":"motivo"}');
  end if;
  if char_length(v_texto) > 300 then
    return interno.erro('invalido', '{"campo":"texto","motivo":"longo"}');
  end if;

  select * into a from public.apartados
   where id = p_apartado and (passageiro_id = v_uid or chofer_id = v_uid) for update;
  if not found then return interno.erro('estado_mudou'); end if;
  if p_motivo = 'marcou_que_subi' and a.resultado is distinct from 'subiu_chofer' then
    return interno.erro('invalido', '{"campo":"motivo"}');
  end if;
  if exists (select 1 from public.reports r where r.autor_id = v_uid and r.apartado_id = a.id) then
    return interno.erro('ja_reportado');
  end if;

  v_contra := case when a.passageiro_id = v_uid then a.chofer_id else a.passageiro_id end;
  insert into public.reports (autor_id, contra_usuario_id, apartado_id, motivo, texto)
  values (v_uid, v_contra, a.id, p_motivo, v_texto)
  returning id into v_id;
  if p_motivo = 'marcou_que_subi' then
    update public.apartados set subida_contestada = true where id = a.id;   -- bloqueia as estrelas (v1.1)
  end if;
  perform interno.registrar_evento('report_criado', jsonb_build_object(
    'report_id', v_id, 'motivo', p_motivo, 'apartado_id', a.id, 'contra_usuario_id', v_contra), v_uid);
  return interno.ok(jsonb_build_object('report_id', v_id));
end $$;

create function interno.registrar_sem_resposta() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_agora timestamptz := interno.agora();
  r record;
begin
  -- A9 "¿Sigues rodando?" vencido sem [Sí] nem [Dejar de rodar]
  for r in
    select f.usuario_id, f.aviso_id, f.criado_em, f.vence_em, f.envelope -> 'dados' ->> 'motivo' as motivo
      from public.fila_push f
     where f.tipo = 'A9' and f.vence_em <= v_agora and f.vence_em > v_agora - interval '1 day'
       and not exists (select 1 from public.eventos e
                        where e.tipo = 'sigues_rodando' and e.usuario_id = f.usuario_id
                          and e.ts between f.criado_em and f.vence_em)
       and not exists (select 1 from public.eventos e
                        where e.tipo = 'sigues_rodando' and e.ts >= f.vence_em
                          and e.dados ->> 'aviso_id' = f.aviso_id::text)
  loop
    perform interno.registrar_evento('sigues_rodando', jsonb_build_object(
      'motivo', r.motivo, 'resposta', 'nenhuma', 'aviso_id', r.aviso_id), r.usuario_id);
  end loop;

  -- A10 "¿Se montó María?" sem resposta em 30 min
  for r in
    select a.id, a.chofer_id, a.puestos, a.fechado_em
      from public.apartados a
     where a.resultado = 'vencido' and a.resposta_vencido is null
       and a.fechado_em <= v_agora - interval '30 minutes'
       and a.fechado_em > v_agora - interval '1 day'
       and not exists (select 1 from public.eventos e
                        where e.tipo = 'vencido_resposta' and e.ts >= a.fechado_em
                          and e.dados ->> 'apartado_id' = a.id::text)
  loop
    perform interno.registrar_evento('vencido_resposta', jsonb_build_object(
      'apartado_id', r.id, 'resposta', 'nenhuma', 'puestos', r.puestos), r.chofer_id);
  end loop;
end $$;
revoke all on function interno.registrar_sem_resposta() from public, anon, authenticated;

select cron.schedule('sem-resposta', '* * * * *', $cron$select interno.registrar_sem_resposta()$cron$);
