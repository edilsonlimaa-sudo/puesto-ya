-- PY-200 · reports + reportar (arq §2.6, §2.8, §4.2; D-020; spec C7)
-- Revisão humana, nunca bloqueio automático (D-020): o report só fica guardado para a K-1.

create table public.reports (
  id                uuid primary key default gen_random_uuid(),
  autor_id          uuid references public.usuarios(id) on delete set null,
  contra_usuario_id uuid references public.usuarios(id) on delete set null,
  apartado_id       uuid references public.apartados(id) on delete set null,
  motivo            text not null check (motivo in
                    ('me_tratou_mal', 'letreiro_falso', 'carro_nao_confere', 'marcou_que_subi', 'outro')),
  texto             text check (char_length(texto) <= 300),
  criado_em         timestamptz not null default now(),
  revisado          boolean not null default false,
  nota              text,
  unique (autor_id, apartado_id)              -- "Ya reportaste este viaje."
);
create index reports_pendentes on public.reports(criado_em) where not revisado;
create index reports_contra on public.reports(contra_usuario_id, criado_em);
alter table public.reports enable row level security;   -- sem policy: só via RPC

-- C7. Passageira: os 5 motivos; chofer: "Me trató mal" e "Otro".
-- `marcou_que_subi` ("Marcó que me subí, pero no me subí") só quando o chofer fechou como subiu.
create function public.reportar(p_apartado uuid, p_motivo text, p_texto text default null)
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
    'motivo', p_motivo, 'apartado_id', a.id, 'contra_usuario_id', v_contra), v_uid);
  return interno.ok(jsonb_build_object('report_id', v_id));
end $$;
grant execute on function public.reportar(uuid, text, text) to authenticated;

-- Retenção: + reports de 90 dias (privacidade §7.2)
create or replace function interno.reter_dados() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_agora timestamptz := interno.agora();
  v_30 timestamptz := v_agora - interval '30 days';
  v_90 timestamptz := v_agora - interval '90 days';
  v_2  timestamptz := v_agora - interval '2 days';
begin
  -- 90 dias: apaga (buscas leva pedidos, apartados e faltas em cascata; reports.apartado_id vira null)
  delete from public.buscas where criada_em < v_90;
  delete from public.sessoes_rodar where estado = 'fora' and terminou_em < v_90;
  delete from public.eventos where ts < v_90;
  delete from public.reports where criado_em < v_90;

  -- 30 dias: esquina a ~220 m, sem nome nem referência
  update public.buscas
     set esquina = extensions.st_snaptogrid(esquina::extensions.geometry, 0.002)::extensions.geography,
         esquina_nome = null, referencia = null, arredondada = true
   where criada_em < v_30 and not arredondada;
  update public.apartados a
     set esquina = extensions.st_snaptogrid(a.esquina::extensions.geometry, 0.002)::extensions.geography,
         esquina_nome = null, referencia = null
   where a.aceito_em < v_30 and (a.esquina_nome is not null or a.referencia is not null);
  update public.eventos e
     set dados = (e.dados - 'nome') || jsonb_build_object(
           'lat', round((e.dados ->> 'lat')::numeric, 3),
           'lng', round((e.dados ->> 'lng')::numeric, 3),
           'arredondado', true)
   where e.tipo = 'esquina_marcada' and e.ts < v_30 and not (e.dados ? 'arredondado')
     and jsonb_typeof(e.dados -> 'lat') = 'number' and jsonb_typeof(e.dados -> 'lng') = 'number';

  -- 2 dias: filas
  delete from public.fila_push where criado_em < v_2;
  delete from public.otp_envios where criado_em < v_2;
end $$;
