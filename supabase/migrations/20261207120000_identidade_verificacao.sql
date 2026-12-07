-- PY-313 · Identidade e verificação humana remota (D-080, D-081; spec C3, V1–V7, §4.4, §8.1)
--
-- O que entra:
--   1. segredos internos (pepper do hash da cédula, chave pública PGP da cifra);
--   2. identidade em `usuarios` (nombres, apellidos, cédula cifrada + hash + máscara,
--      estado da verificação, foto de perfil) e `carros_pendentes` (troca de carro em revisão);
--   3. `verificacoes` (conta, carro, perfil) e o bucket privado `verificacao`;
--   4. RPCs do app: salvar_identidade, iniciar_verificacao, enviar_verificacao;
--   5. RPCs do painel (admins): fila_verificacao, decidir_verificacao, dar_outro_intento,
--      aprovar_conta_de_prueba;
--   6. fila de fotos para apagar (o Storage só apaga pela API: Edge `apagar-fotos`);
--   7. travas: apartar e sair_a_rodar → `nao_aprovado` quando o parâmetro
--      `verificacao_obrigatoria` = 1 (fica 0 até o APK com a câmera, PY-330);
--   8. estado_atual com o bloco `verificacao`; salvar_carro manda a troca para revisão.
--
-- Nunca se guarda grado nem vencimento da licença, nem nada sobre línea (D-014, D-080).

-- ── 1. Segredos internos ────────────────────────────────────────────────────
create table interno.segredos (
  chave text primary key,
  valor text not null
);
revoke all on interno.segredos from public, anon, authenticated;

-- Pepper do HMAC da cédula: gerado uma vez, nunca sai do banco.
insert into interno.segredos (chave, valor)
values ('pepper_cedula', encode(extensions.gen_random_bytes(32), 'hex'));
-- A chave pública da cifra (`chave_publica_rastro`, PGP RSA armored) é gravada à parte:
-- no local pelo seed.sql (chave de teste), na nuvem pelo fundador (a privada fica com ele).

create function interno.segredo(p_chave text) returns text
language sql stable security definer set search_path = '' as $$
  select s.valor from interno.segredos s where s.chave = p_chave $$;
revoke all on function interno.segredo(text) from public, anon, authenticated;

-- Hash da cédula normalizada ("V12345678"): uma conta por cédula, sem guardar o número.
create function interno.hash_cedula(p_cedula text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_pepper text := interno.segredo('pepper_cedula');
begin
  if v_pepper is null then raise exception 'pepper_cedula ausente'; end if;
  return encode(extensions.hmac(p_cedula, v_pepper, 'sha256'), 'hex');
end $$;
revoke all on function interno.hash_cedula(text) from public, anon, authenticated;

-- Cifra com a chave pública: só quem tem a privada (o fundador, fora do servidor) lê.
create function interno.cifrar(p_texto text) returns bytea
language plpgsql stable security definer set search_path = '' as $$
declare
  v_chave text := interno.segredo('chave_publica_rastro');
begin
  if p_texto is null then return null; end if;
  if v_chave is null then
    raise exception 'chave_publica_rastro ausente: grave a chave pública antes de aprovar contas';
  end if;
  return extensions.pgp_pub_encrypt(p_texto, extensions.dearmor(v_chave));
end $$;
revoke all on function interno.cifrar(text) from public, anon, authenticated;

-- ── 2. Identidade ───────────────────────────────────────────────────────────
alter table public.usuarios
  add column nombres        text check (nombres   ~ '^[[:alpha:]]+([ ''-][[:alpha:]]+)*$' and char_length(nombres)   <= 40),
  add column apellidos      text check (apellidos ~ '^[[:alpha:]]+([ ''-][[:alpha:]]+)*$' and char_length(apellidos) <= 40),
  add column cedula_hash    text unique,
  add column cedula_cifrada bytea,                         -- preenchida na aprovação
  add column cedula_mascara text,                          -- "V-••••5678" (C6)
  add column verificacao    text not null default 'sem_enviar'
    check (verificacao in ('sem_enviar', 'en_revision', 'aprobada', 'rechazada', 'bloqueada')),
  add column foto_perfil    text;                          -- caminho no bucket `verificacao`

-- Troca de carro de quem já foi aprovado (C4 "Cambiar carro"): fica aqui até o painel
-- aprovar a foto. Enquanto isso, `carros` segue com o carro anterior.
create table public.carros_pendentes (
  chofer_id      uuid primary key references public.usuarios(id) on delete cascade,
  modelo         text not null check (char_length(modelo) between 1 and 30),
  cor            text not null check (char_length(cor) between 1 and 20),
  placa          text not null check (placa ~ '^[A-Z0-9]{6,7}$'),
  puestos_total  smallint not null check (puestos_total between 1 and 6),
  declaracao_em  timestamptz not null,
  criado_em      timestamptz not null default now()
);
alter table public.carros_pendentes enable row level security;

create table public.admins (                               -- quem abre o painel (§8.1)
  usuario_id uuid primary key references public.usuarios(id) on delete cascade,
  criado_em  timestamptz not null default now()
);
alter table public.admins enable row level security;

-- ── 3. Verificações e o bucket ──────────────────────────────────────────────
-- Uma linha por envio de um tipo. Os dados digitados para conferência (cédula em claro,
-- data de nascimento) só existem enquanto a revisão está aberta: somem na decisão.
create table public.verificacoes (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null references public.usuarios(id) on delete cascade,
  tipo            text not null check (tipo in ('conta', 'carro', 'perfil')),
  estado          text not null default 'rascunho'
    check (estado in ('rascunho', 'en_revision', 'aprobada', 'rechazada', 'bloqueada', 'expirada')),
  tentativa       smallint not null default 1,
  gesto           text not null check (gesto in ('uno', 'dos', 'tres', 'pulgar')),
  motivos         text[] not null default '{}'
    check (motivos <@ array['cedula', 'selfie', 'datos', 'licencia', 'placa', 'perfil']),
  cedula_digitada text,                                    -- "V12345678", só até a decisão
  nascimento      date,                                    -- só até a decisão
  criado_em       timestamptz not null default now(),
  enviado_em      timestamptz,
  decidido_em     timestamptz,
  decidido_por    uuid
);
create unique index verificacoes_uma_aberta on public.verificacoes (usuario_id, tipo)
  where estado in ('rascunho', 'en_revision', 'rechazada');
create index verificacoes_fila on public.verificacoes (enviado_em) where estado = 'en_revision';
alter table public.verificacoes enable row level security;

revoke all on public.carros_pendentes, public.admins, public.verificacoes from anon, authenticated;

-- Bucket privado: JPEG de até 2 MB (a foto é reduzida no celular, spec §5.2).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verificacao', 'verificacao', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

-- Peças de cada tipo. Caminho: {usuario}/{verificacao}/{peça}.jpg
create function interno.pecas_verificacao(p_tipo text, p_papel text) returns text[]
language sql immutable set search_path = '' as $$
  select case p_tipo
           when 'conta'  then case when p_papel = 'chofer'
                                   then array['cedula', 'selfie', 'licencia', 'carro', 'perfil']
                                   else array['cedula', 'selfie', 'perfil'] end
           when 'carro'  then array['carro']
           when 'perfil' then array['perfil']
         end $$;
revoke all on function interno.pecas_verificacao(text, text) from public, anon, authenticated;

-- Motivo de rejeição → peça a refazer ('datos' não tem foto: volta à C3).
create function interno.peca_do_motivo(p_motivo text) returns text
language sql immutable set search_path = '' as $$
  select case p_motivo when 'cedula' then 'cedula' when 'selfie' then 'selfie'
                       when 'licencia' then 'licencia' when 'placa' then 'carro'
                       when 'perfil' then 'perfil' end $$;
revoke all on function interno.peca_do_motivo(text) from public, anon, authenticated;

-- Peças que ainda faltam subir numa verificação em rascunho.
create function interno.pecas_pendentes(v public.verificacoes) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  v_papel text;
  v_pedidas text[];
begin
  select u.papel into v_papel from public.usuarios u where u.id = v.usuario_id;
  if v.tentativa > 1 and v.decidido_em is not null then
    -- reenvio pela V7: só as peças dos motivos, e só fotos novas (depois da decisão)
    select coalesce(array_agg(p), '{}') into v_pedidas
      from (select interno.peca_do_motivo(m) as p from unnest(v.motivos) m) x where p is not null;
  else
    v_pedidas := interno.pecas_verificacao(v.tipo, v_papel);
  end if;
  return coalesce((
    select array_agg(p order by array_position(v_pedidas, p))
      from unnest(v_pedidas) p
     where not exists (
       select 1 from storage.objects o
        where o.bucket_id = 'verificacao'
          and o.name = v.usuario_id || '/' || v.id || '/' || p || '.jpg'
          and (v.decidido_em is null or coalesce(o.updated_at, o.created_at) > v.decidido_em))), '{}');
end $$;
revoke all on function interno.pecas_pendentes(public.verificacoes) from public, anon, authenticated;

create function interno.e_admin(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.usuario_id = p_uid) $$;
revoke all on function interno.e_admin(uuid) from public, anon, authenticated;

-- Usada pelas policies do Storage (avaliadas com o papel de quem chama, por isso fica em
-- public com execute para authenticated). `subir`: o dono, numa verificação dele em
-- rascunho, com o nome de uma peça; `ler`: só admin (o PY-315 acrescenta a foto de perfil
-- para quem está no apartado ativo).
create function public.foto_permitida(p_nome text, p_acao text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_partes text[] := string_to_array(coalesce(p_nome, ''), '/');
begin
  if v_uid is null then return false; end if;
  if p_acao = 'ler' and interno.e_admin(v_uid) then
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
revoke all on function public.foto_permitida(text, text) from public, anon, authenticated;
grant execute on function public.foto_permitida(text, text) to authenticated;

create policy verificacao_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'verificacao' and public.foto_permitida(name, 'subir'));
create policy verificacao_trocar on storage.objects for update to authenticated
  using (bucket_id = 'verificacao' and public.foto_permitida(name, 'subir'))
  with check (bucket_id = 'verificacao' and public.foto_permitida(name, 'subir'));
create policy verificacao_ler on storage.objects for select to authenticated
  using (bucket_id = 'verificacao' and public.foto_permitida(name, 'ler'));
-- Sem policy de delete: só a Edge `apagar-fotos` (service role) apaga.

-- ── 4. Fotos para apagar ────────────────────────────────────────────────────
-- O Storage não deixa apagar por SQL (storage.protect_delete). O banco anota o caminho e
-- chama a Edge `apagar-fotos` pelo pg_net (mesma URL base e segredo da `enviar-push`);
-- um cron repesca o que ficou.
create table interno.fotos_apagar (
  caminho    text primary key,
  pedido_em  timestamptz not null default now(),
  tentativas int not null default 0,
  apagado_em timestamptz
);
revoke all on interno.fotos_apagar from public, anon, authenticated;

create function interno.chamar_apagar_fotos() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_segredo text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'enviar_push_url';
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'enviar_push_segredo';
  if v_url is null or v_segredo is null then return; end if;     -- sem Vault: fica para o cron
  perform net.http_post(url := replace(v_url, 'enviar-push', 'apagar-fotos'), body := '{}'::jsonb,
                        headers := jsonb_build_object('Content-Type', 'application/json',
                                                      'x-segredo', v_segredo));
end $$;
revoke all on function interno.chamar_apagar_fotos() from public, anon, authenticated;

create function interno.apagar_fotos(p_caminhos text[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  insert into interno.fotos_apagar (caminho, pedido_em)
  select o.name, interno.agora() from storage.objects o
   where o.bucket_id = 'verificacao' and o.name = any(p_caminhos)
  on conflict (caminho) do update set pedido_em = excluded.pedido_em, apagado_em = null;
  get diagnostics n = row_count;
  if n > 0 then perform interno.chamar_apagar_fotos(); end if;
  return n;
end $$;
revoke all on function interno.apagar_fotos(text[]) from public, anon, authenticated;

-- Todas as fotos de uma verificação, menos as da lista `p_manter` (peças).
create function interno.apagar_fotos_da_verificacao(v public.verificacoes, p_manter text[] default '{}')
returns int language plpgsql security definer set search_path = '' as $$
begin
  return interno.apagar_fotos(array(
    select o.name from storage.objects o
     where o.bucket_id = 'verificacao'
       and o.name like v.usuario_id || '/' || v.id || '/%'
       and split_part(o.name, '/', 3) <> all (select p || '.jpg' from unnest(p_manter) p)));
end $$;
revoke all on function interno.apagar_fotos_da_verificacao(public.verificacoes, text[])
  from public, anon, authenticated;

-- Conta apagada (C6 ou K-9): todas as fotos dela vão para a fila.
create function interno.usuario_apagado_fotos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform interno.apagar_fotos(array(
    select o.name from storage.objects o
     where o.bucket_id = 'verificacao' and o.name like old.id || '/%'));
  return old;
end $$;
revoke all on function interno.usuario_apagado_fotos() from public, anon, authenticated;
create trigger usuarios_apagar_fotos before delete on public.usuarios
  for each row execute function interno.usuario_apagado_fotos();

-- Para a Edge (service role): o que apagar e a confirmação.
create function public.fotos_para_apagar(p_limite int default 100) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_caminhos jsonb;
begin
  with escolhidas as (
    select f.caminho from interno.fotos_apagar f
     where f.apagado_em is null and f.tentativas < 20
     order by f.pedido_em limit greatest(1, least(coalesce(p_limite, 100), 1000))
     for update skip locked),
  marcadas as (
    update interno.fotos_apagar f set tentativas = f.tentativas + 1
      from escolhidas e where f.caminho = e.caminho
    returning f.caminho)
  select coalesce(jsonb_agg(m.caminho), '[]') into v_caminhos from marcadas m;
  return jsonb_build_object('caminhos', v_caminhos);
end $$;
revoke all on function public.fotos_para_apagar(int) from public, anon, authenticated;
grant execute on function public.fotos_para_apagar(int) to service_role;

create function public.marcar_fotos_apagadas(p_caminhos text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update interno.fotos_apagar set apagado_em = interno.agora()
   where caminho = any(coalesce(p_caminhos, '{}')) and apagado_em is null;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.marcar_fotos_apagadas(text[]) from public, anon, authenticated;
grant execute on function public.marcar_fotos_apagadas(text[]) to service_role;

-- ── 5. Erros e avisos novos ─────────────────────────────────────────────────
create or replace function interno.erro(p_codigo text, p_dados jsonb default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if p_codigo not in ('vencido', 'estado_mudou', 'indisponivel', 'muito_perto', 'sem_puestos',
                      'tem_apartados', 'em_movimento', 'rodando', 'texto_bloqueado', 'limite',
                      'invalido', 'suspenso', 'ja_reportado',
                      'nao_aprovado', 'cedula_em_uso') then              -- PY-313
    raise exception 'código de erro desconhecido: %', p_codigo;   -- lista da arq §4.1
  end if;
  v := jsonb_build_object('ok', false, 'erro', p_codigo, 'agora', interno.agora())
       || coalesce(p_dados, '{}');
  if exists (select 1 from public.usuarios u where u.id = auth.uid()) then
    v := v || jsonb_build_object('estado', public.estado_atual(false));
  end if;
  return v;
end $$;

create or replace function interno.avisar(p_usuario uuid, p_tipo text, p_entidade uuid, p_seq bigint,
                                          p_vence_em timestamptz, p_dados jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_env jsonb;
begin
  if p_usuario is null then return; end if;                 -- conta apagada
  if p_tipo is null or p_tipo not in ('A2','A3','A4','A5','A6','A7','A8','A9','A10','A11',
                                      'A12','A13','A14',                         -- PY-313
                                      'B1','B3a','B3b','B4','B5','B6','B7','B8','B9','B10','B11',
                                      'B12','B13') then                          -- PY-313
    raise exception 'tipo de aviso desconhecido: %', p_tipo;
  end if;
  v_env := jsonb_build_object('aviso_id', gen_random_uuid(), 'tipo', p_tipo, 'entidade_id', p_entidade,
           'seq', p_seq, 'vence_em', p_vence_em, 'enviado_em', interno.agora(),
           'dados', coalesce(p_dados, '{}'));
  perform realtime.send(v_env, 'aviso', 'usuario:' || p_usuario, true);
  insert into public.fila_push (aviso_id, usuario_id, tipo, envelope, vence_em, criado_em)
  values ((v_env ->> 'aviso_id')::uuid, p_usuario, p_tipo, v_env, p_vence_em, interno.agora());
end $$;

-- ── 6. A trava ──────────────────────────────────────────────────────────────
insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('verificacao_obrigatoria', 0, 0, 1,
   'D-080: 1 = conta não aprovada não aparta nem sai a rodar. Fica 0 até o APK com a câmera (PY-330).')
on conflict (chave) do nothing;

create function interno.conta_aprovada(p_uid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if interno.param('verificacao_obrigatoria') < 1 then return true; end if;
  return exists (select 1 from public.usuarios u
                  where u.id = p_uid and (u.verificacao = 'aprobada' or u.teste));
end $$;
revoke all on function interno.conta_aprovada(uuid) from public, anon, authenticated;

-- apartar e sair_a_rodar viram invólucros: a função original vai para interno (sem
-- execute para o app) e a pública confere a aprovação antes. Quem mudar estas RPCs
-- daqui em diante muda a `interno.*_base`.
alter function public.apartar(uuid, uuid, int, text, uuid) rename to apartar_base;
alter function public.apartar_base(uuid, uuid, int, text, uuid) set schema interno;
revoke all on function interno.apartar_base(uuid, uuid, int, text, uuid) from public, anon, authenticated;

create function public.apartar(p_busca uuid, p_chofer uuid, p_cuantos int,
                               p_origem text default 'lista', p_pedido_anterior uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
begin
  if not interno.conta_aprovada(v_uid) then
    perform interno.registrar_evento('verificacao_bloqueio_exibido', '{"acao":"apartar"}', v_uid);
    return interno.erro('nao_aprovado');
  end if;
  return interno.apartar_base(p_busca, p_chofer, p_cuantos, p_origem, p_pedido_anterior);
end $$;
revoke all on function public.apartar(uuid, uuid, int, text, uuid) from public, anon, authenticated;
grant execute on function public.apartar(uuid, uuid, int, text, uuid) to authenticated;

alter function public.sair_a_rodar(text, text, text, int, double precision, double precision)
  rename to sair_a_rodar_base;
alter function public.sair_a_rodar_base(text, text, text, int, double precision, double precision)
  set schema interno;
revoke all on function interno.sair_a_rodar_base(text, text, text, int, double precision, double precision)
  from public, anon, authenticated;

create function public.sair_a_rodar(p_ponta_a text, p_ponta_b text, p_sentido text,
                                    p_livres int, p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
begin
  if not interno.conta_aprovada(v_uid) then
    perform interno.registrar_evento('verificacao_bloqueio_exibido', '{"acao":"rodar"}', v_uid);
    return interno.erro('nao_aprovado');
  end if;
  return interno.sair_a_rodar_base(p_ponta_a, p_ponta_b, p_sentido, p_livres, p_lat, p_lng);
end $$;
revoke all on function public.sair_a_rodar(text, text, text, int, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.sair_a_rodar(text, text, text, int, double precision, double precision)
  to authenticated;

-- ── 7. salvar_carro: troca de quem já foi aprovado vai para revisão ────────
create or replace function public.salvar_carro(p_modelo text, p_cor text, p_placa text,
                                               p_puestos int, p_declaracao boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_modelo text := btrim(coalesce(p_modelo, ''));
  v_cor    text := btrim(coalesce(p_cor, ''));
  v_placa  text := upper(regexp_replace(coalesce(p_placa, ''), '[\s-]', '', 'g'));
  v_novo   boolean;
  v_revisao boolean;
begin
  if exists (select 1 from public.sessoes_rodar s
              where s.chofer_id = v_uid and s.estado = 'rodando') then
    return interno.erro('rodando');
  end if;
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
  -- Conta aprovada com carro: a troca espera a foto e o painel (spec C4, D-080).
  v_revisao := not v_novo and exists (select 1 from public.usuarios u
                                       where u.id = v_uid and u.verificacao = 'aprobada');
  if v_revisao then
    insert into public.carros_pendentes (chofer_id, modelo, cor, placa, puestos_total, declaracao_em, criado_em)
    values (v_uid, v_modelo, v_cor, v_placa, p_puestos, interno.agora(), interno.agora())
    on conflict (chofer_id) do update
      set modelo = excluded.modelo, cor = excluded.cor, placa = excluded.placa,
          puestos_total = excluded.puestos_total, declaracao_em = excluded.declaracao_em,
          criado_em = excluded.criado_em;
    perform interno.registrar_evento('carro_troca', '{"etapa":"pedida"}', v_uid);
    return interno.ok('{"em_revisao":true}');
  end if;

  insert into public.carros (chofer_id, modelo, cor, placa, puestos_total, declaracao_em, atualizado_em)
  values (v_uid, v_modelo, v_cor, v_placa, p_puestos, interno.agora(), interno.agora())
  on conflict (chofer_id) do update
    set modelo = excluded.modelo, cor = excluded.cor, placa = excluded.placa,
        puestos_total = excluded.puestos_total, declaracao_em = excluded.declaracao_em,
        atualizado_em = excluded.atualizado_em;
  perform interno.registrar_evento('carro_editado', jsonb_build_object('primeiro', v_novo), v_uid);

  return interno.ok('{"em_revisao":false}');
end $$;

-- ── 8. RPCs do app ──────────────────────────────────────────────────────────
create function interno.sortear_gesto() returns text
language sql volatile set search_path = '' as $$
  select (array['uno', 'dos', 'tres', 'pulgar'])[1 + floor(random() * 4)::int] $$;
revoke all on function interno.sortear_gesto() from public, anon, authenticated;

-- C3 · Cuéntanos de ti. Primeiro cadastro, conta antiga (só os campos novos) ou volta
-- pela V7 com o motivo "datos" (único caso em que o nome reabre, D-082).
create function public.salvar_identidade(p_nombres text, p_apellidos text, p_cedula text,
                                         p_nascimento date, p_papel text default null,
                                         p_aceito boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir();
  u public.usuarios;
  v public.verificacoes;
  v_nombres   text := regexp_replace(btrim(coalesce(p_nombres, '')), '\s+', ' ', 'g');
  v_apellidos text := regexp_replace(btrim(coalesce(p_apellidos, '')), '\s+', ' ', 'g');
  v_cedula    text := upper(regexp_replace(coalesce(p_cedula, ''), '[\s.\-]', '', 'g'));
  v_primeiro  text;
  v_hash      text;
  v_reabre    boolean;
begin
  select * into u from public.usuarios where id = v_uid for update;
  select * into v from public.verificacoes
   where usuario_id = v_uid and tipo = 'conta' and estado in ('rascunho', 'en_revision', 'rechazada');

  v_reabre := coalesce(u.verificacao = 'sem_enviar'
                       or (u.verificacao = 'rechazada' and v.id is not null and 'datos' = any(v.motivos)),
                       false);
  if not v_reabre then
    return interno.erro('invalido', '{"campo":"identidade","motivo":"travada"}');
  end if;

  if interno.texto_bloqueado(v_nombres) then return interno.erro('texto_bloqueado', '{"campo":"nombres"}'); end if;
  if interno.texto_bloqueado(v_apellidos) then return interno.erro('texto_bloqueado', '{"campo":"apellidos"}'); end if;
  if v_nombres !~ '^[[:alpha:]]+([ ''-][[:alpha:]]+)*$' or char_length(v_nombres) > 40 then
    return interno.erro('invalido', '{"campo":"nombres"}');
  end if;
  if v_apellidos !~ '^[[:alpha:]]+([ ''-][[:alpha:]]+)*$' or char_length(v_apellidos) > 40 then
    return interno.erro('invalido', '{"campo":"apellidos"}');
  end if;
  v_primeiro := split_part(regexp_replace(v_nombres, '[''-]', ' ', 'g'), ' ', 1);
  if v_primeiro !~ '^[[:alpha:]]{1,20}$' then
    return interno.erro('invalido', '{"campo":"nombres"}');
  end if;
  if v_cedula !~ '^[VE][0-9]{6,9}$' then
    return interno.erro('invalido', '{"campo":"cedula"}');
  end if;
  if p_nascimento is null or p_nascimento < date '1900-01-01'
     or p_nascimento > (interno.agora() at time zone 'America/Caracas')::date then
    return interno.erro('invalido', '{"campo":"nascimento"}');
  end if;
  if p_nascimento > ((interno.agora() at time zone 'America/Caracas')::date - interval '18 years')::date then
    perform interno.registrar_evento('cadastro_recusado', '{"motivo":"menor"}', v_uid);
    return interno.erro('invalido', '{"campo":"nascimento","motivo":"menor"}');
  end if;

  v_hash := interno.hash_cedula(v_cedula);
  if exists (select 1 from public.usuarios o where o.cedula_hash = v_hash and o.id <> v_uid) then
    perform interno.registrar_evento('cadastro_recusado', '{"motivo":"cedula_em_uso"}', v_uid);
    return interno.erro('cedula_em_uso');
  end if;

  -- Papel: só uma vez, com os termos (como o salvar_perfil, D-040/K-5)
  if u.papel is null then
    if p_papel is null or p_papel not in ('passageiro', 'chofer') then
      return interno.erro('invalido', '{"campo":"papel"}');
    end if;
    if p_aceito is not true then
      return interno.erro('invalido', '{"campo":"aceito"}');
    end if;
  elsif p_papel is not null and p_papel <> u.papel then
    return interno.erro('invalido', '{"campo":"papel"}');
  end if;

  update public.usuarios
     set nombres = v_nombres, apellidos = v_apellidos, primeiro_nome = v_primeiro,
         cedula_hash = v_hash,
         cedula_mascara = left(v_cedula, 1) || '-••••' || right(v_cedula, 4),
         papel = coalesce(papel, p_papel),
         termos_aceitos_em = coalesce(termos_aceitos_em, interno.agora())
   where id = v_uid;
  if u.papel is null then
    perform interno.registrar_evento('conta_criada', jsonb_build_object('papel', p_papel), v_uid);
  end if;

  if v.id is null then
    insert into public.verificacoes (usuario_id, tipo, gesto, cedula_digitada, nascimento, criado_em)
    values (v_uid, 'conta', interno.sortear_gesto(), v_cedula, p_nascimento, interno.agora());
  else
    update public.verificacoes set cedula_digitada = v_cedula, nascimento = p_nascimento where id = v.id;
  end if;

  return interno.ok();
end $$;
revoke all on function public.salvar_identidade(text, text, text, date, text, boolean) from public, anon, authenticated;
grant execute on function public.salvar_identidade(text, text, text, date, text, boolean) to authenticated;

create function interno.verificacao_json(v public.verificacoes) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if v.id is null then return null; end if;
  return jsonb_build_object(
    'id', v.id, 'tipo', v.tipo, 'estado', v.estado, 'tentativa', v.tentativa,
    'gesto', v.gesto, 'motivos', to_jsonb(v.motivos),
    'pecas_faltando', case when v.estado = 'rascunho' then to_jsonb(interno.pecas_pendentes(v)) end,
    'pasta', v.usuario_id || '/' || v.id,
    'enviado_em', v.enviado_em, 'decidido_em', v.decidido_em);
end $$;
revoke all on function interno.verificacao_json(public.verificacoes) from public, anon, authenticated;

-- V1/V5/V6: abre (ou retoma) a verificação de um tipo e diz o que falta subir.
create function public.iniciar_verificacao(p_tipo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir();
  u public.usuarios;
  v public.verificacoes;
begin
  select * into u from public.usuarios where id = v_uid;
  if p_tipo is null or p_tipo not in ('conta', 'carro', 'perfil') then
    return interno.erro('invalido', '{"campo":"tipo"}');
  end if;
  if u.verificacao = 'bloqueada' then
    return interno.erro('invalido', '{"campo":"tipo","motivo":"bloqueada"}');
  end if;

  if p_tipo = 'conta' then
    if u.cedula_hash is null then return interno.erro('invalido', '{"campo":"identidade"}'); end if;
    if u.verificacao in ('en_revision', 'aprobada') then
      return interno.erro('invalido', '{"campo":"tipo","motivo":"ja_enviada"}');
    end if;
    if u.papel = 'chofer' and not exists (select 1 from public.carros c where c.chofer_id = v_uid) then
      return interno.erro('invalido', '{"campo":"carro"}');
    end if;
  else
    if u.verificacao <> 'aprobada' then
      return interno.erro('invalido', '{"campo":"tipo","motivo":"conta_nao_aprovada"}');
    end if;
    if p_tipo = 'carro' and not exists (select 1 from public.carros_pendentes p where p.chofer_id = v_uid) then
      return interno.erro('invalido', '{"campo":"carro"}');
    end if;
  end if;

  select * into v from public.verificacoes
   where usuario_id = v_uid and tipo = p_tipo and estado in ('rascunho', 'en_revision', 'rechazada')
   for update;

  if v.id is null then
    insert into public.verificacoes (usuario_id, tipo, gesto, criado_em)
    values (v_uid, p_tipo, interno.sortear_gesto(), interno.agora())
    returning * into v;
  elsif v.estado = 'en_revision' then
    return interno.erro('invalido', '{"campo":"tipo","motivo":"ja_enviada"}');
  elsif v.estado = 'rechazada' then
    -- reenvio pela V7: nova tentativa; gesto novo se a selfie voltou
    update public.verificacoes
       set estado = 'rascunho', tentativa = tentativa + 1,
           gesto = case when 'selfie' = any(motivos) then interno.sortear_gesto() else gesto end
     where id = v.id returning * into v;
  end if;

  perform interno.registrar_evento('verificacao_passo',
    jsonb_build_object('tipo', p_tipo, 'passo', 'iniciar', 'tentativa', v.tentativa), v_uid);
  return interno.ok(jsonb_build_object('verificacao', interno.verificacao_json(v)));
end $$;
revoke all on function public.iniciar_verificacao(text) from public, anon, authenticated;
grant execute on function public.iniciar_verificacao(text) to authenticated;

-- [Enviar] (V6, V5 na troca de carro, V7): só passa a en_revision com todas as fotos.
create function public.enviar_verificacao(p_verificacao uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir();
  v public.verificacoes;
  v_faltam text[];
begin
  select * into v from public.verificacoes
   where id = p_verificacao and usuario_id = v_uid for update;
  if v.id is null then return interno.erro('invalido', '{"campo":"verificacao"}'); end if;
  if v.estado <> 'rascunho' then
    return interno.erro('estado_mudou');
  end if;
  v_faltam := interno.pecas_pendentes(v);
  if cardinality(v_faltam) > 0 then
    perform interno.registrar_evento('verificacao_envio_falhou',
      jsonb_build_object('tipo', v.tipo, 'faltam', to_jsonb(v_faltam)), v_uid);
    return interno.erro('invalido', jsonb_build_object('campo', 'fotos', 'faltam', to_jsonb(v_faltam)));
  end if;

  update public.verificacoes set estado = 'en_revision', enviado_em = interno.agora()
   where id = v.id returning * into v;
  if v.tipo = 'conta' then
    update public.usuarios set verificacao = 'en_revision' where id = v_uid;
  end if;
  perform interno.registrar_evento('verificacao_enviada',
    jsonb_build_object('tipo', v.tipo, 'tentativa', v.tentativa), v_uid);
  return interno.ok(jsonb_build_object('verificacao', interno.verificacao_json(v)));
end $$;
revoke all on function public.enviar_verificacao(uuid) from public, anon, authenticated;
grant execute on function public.enviar_verificacao(uuid) to authenticated;

-- ── 9. RPCs do painel (§8.1) ────────────────────────────────────────────────
create function interno.exigir_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir();
begin
  if not interno.e_admin(v_uid) then
    raise exception using errcode = 'PY002', message = 'papel_errado', detail = 'esperado admin';
  end if;
  return v_uid;
end $$;
revoke all on function interno.exigir_admin() from public, anon, authenticated;

create function public.fila_verificacao() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin uuid := interno.exigir_admin();
begin
  return interno.ok(jsonb_build_object('pendentes', coalesce((
    select jsonb_agg(jsonb_build_object(
             'verificacao', interno.verificacao_json(v),
             'horas_na_fila', round(extract(epoch from interno.agora() - v.enviado_em) / 3600, 1),
             'usuario', jsonb_build_object(
               'id', u.id, 'papel', u.papel, 'telefone', u.telefone, 'teste', u.teste,
               'nombres', u.nombres, 'apellidos', u.apellidos,
               'cedula', coalesce(v.cedula_digitada, u.cedula_mascara),
               'nascimento', v.nascimento,
               'idade', extract(year from age((interno.agora() at time zone 'America/Caracas')::date, v.nascimento))::int,
               'foto_perfil_atual', u.foto_perfil),
             'carro', case
               when v.tipo = 'carro' then (select jsonb_build_object('modelo', p.modelo, 'cor', p.cor,
                                                    'placa', p.placa, 'puestos', p.puestos_total)
                                             from public.carros_pendentes p where p.chofer_id = u.id)
               when u.papel = 'chofer' then (select jsonb_build_object('modelo', c.modelo, 'cor', c.cor,
                                                    'placa', c.placa, 'puestos', c.puestos_total)
                                               from public.carros c where c.chofer_id = u.id) end,
             'fotos', (select coalesce(jsonb_object_agg(split_part(o.name, '/', 3), o.name), '{}')
                         from storage.objects o
                        where o.bucket_id = 'verificacao' and o.name like u.id || '/' || v.id || '/%'))
           order by v.enviado_em)
      from public.verificacoes v join public.usuarios u on u.id = v.usuario_id
     where v.estado = 'en_revision'), '[]')));
end $$;
revoke all on function public.fila_verificacao() from public, anon, authenticated;
grant execute on function public.fila_verificacao() to authenticated;

-- [Aprobar] / [Rechazar]. Motivos fixos (V7); a 3ª rejeição bloqueia e apaga tudo.
create function public.decidir_verificacao(p_verificacao uuid, p_aprovar boolean,
                                           p_motivos text[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := interno.exigir_admin();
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
revoke all on function public.decidir_verificacao(uuid, boolean, text[]) from public, anon, authenticated;
grant execute on function public.decidir_verificacao(uuid, boolean, text[]) to authenticated;

-- [Dar otro intento]: conta bloqueada recomeça na V1 (as fotos já foram apagadas).
create function public.dar_outro_intento(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := interno.exigir_admin();
begin
  if not exists (select 1 from public.usuarios u where u.id = p_usuario and u.verificacao = 'bloqueada') then
    return interno.erro('estado_mudou');
  end if;
  update public.verificacoes set estado = 'expirada'
   where usuario_id = p_usuario and tipo = 'conta' and estado = 'bloqueada';
  update public.usuarios set verificacao = 'sem_enviar' where id = p_usuario;
  return interno.ok();
end $$;
revoke all on function public.dar_outro_intento(uuid) from public, anon, authenticated;
grant execute on function public.dar_outro_intento(uuid) to authenticated;

-- [Aprobar cuenta de prueba]: só contas `teste` (revisor da Play), sem fotos (§9).
create function public.aprovar_conta_de_prueba(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := interno.exigir_admin();
begin
  update public.usuarios set verificacao = 'aprobada' where id = p_usuario and teste;
  if not found then return interno.erro('invalido', '{"campo":"usuario"}'); end if;
  return interno.ok();
end $$;
revoke all on function public.aprovar_conta_de_prueba(uuid) from public, anon, authenticated;
grant execute on function public.aprovar_conta_de_prueba(uuid) to authenticated;

-- ── 10. estado_atual com o bloco `verificacao` ──────────────────────────────
alter function public.estado_atual(boolean) rename to estado_atual_base;
alter function public.estado_atual_base(boolean) set schema interno;
revoke all on function interno.estado_atual_base(boolean) from public, anon, authenticated;

create function public.estado_atual(p_com_viagens boolean default false) returns jsonb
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
      'tem_foto', u.foto_perfil is not null),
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
revoke all on function public.estado_atual(boolean) from public, anon, authenticated;
grant execute on function public.estado_atual(boolean) to authenticated;

-- ── 11. Crons ───────────────────────────────────────────────────────────────
-- Fotos que não foram apagadas (Edge fora do ar): repesca a cada 10 min.
-- Rejeições sem reenvio há 30 dias: a verificação expira, tudo é apagado, recomeça na V1.
create function interno.limpar_verificacoes() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.verificacoes;
begin
  for v in select * from public.verificacoes
            where estado = 'rechazada' and decidido_em < interno.agora() - interval '30 days'
            for update loop
    perform interno.apagar_fotos_da_verificacao(v);
    update public.verificacoes set estado = 'expirada', cedula_digitada = null, nascimento = null
     where id = v.id;
    if v.tipo = 'conta' then
      update public.usuarios set verificacao = 'sem_enviar' where id = v.usuario_id;
    elsif v.tipo = 'carro' then
      delete from public.carros_pendentes where chofer_id = v.usuario_id;
    end if;
  end loop;
  if exists (select 1 from interno.fotos_apagar f
              where f.apagado_em is null and f.pedido_em < interno.agora() - interval '5 minutes') then
    perform interno.chamar_apagar_fotos();
  end if;
end $$;
revoke all on function interno.limpar_verificacoes() from public, anon, authenticated;

select cron.schedule('limpar-verificacoes', '*/10 * * * *', $$ select interno.limpar_verificacoes() $$);
