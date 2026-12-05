-- PY-042 · Ajudantes do servidor (arq §2.1, §4.1, §4.8) e dos testes (arq §12.1)
-- A tabela eventos (arq §2.7) entra aqui porque registrar_evento depende dela;
-- a RPC registrar_eventos(lote) continua no PY-046.

create table public.eventos (                 -- §6 da spec (+ cron_erro, sms_teto)
  id          bigint generated always as identity primary key,
  tipo        text not null,
  ts          timestamptz not null default now(),
  ts_cliente  timestamptz,
  usuario_id  uuid,                           -- sem FK: vira null ao apagar a conta
  papel       text,
  versao_app  text,
  dados       jsonb not null default '{}'
);
create index eventos_tipo_ts on public.eventos(tipo, ts);
create index eventos_ts on public.eventos(ts);
alter table public.eventos enable row level security;

-- ── Exceções que o app reconhece (rpc.ts) ───────────────────────────────────
-- Erro de negócio não dá raise (arq §4.1): volta como interno.erro(). Estas três
-- são bug ou acesso indevido, e vêm com SQLSTATE próprio:
--   PY001 suspenso      → o app abre a C8 "suspendida"
--   PY002 papel_errado  → RPC de chofer chamada por passageiro (ou o contrário, ou sem papel)
--   PY003 sem_sessao    → sem auth.uid() ou sem linha em usuarios

-- Toda RPC do app começa aqui. Devolve o uid depois de conferir conta e papel.
-- papel null = qualquer papel, inclusive conta ainda sem papel (C3).
create function interno.exigir(p_papel text default null) returns uuid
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
  if v_usuario.suspenso then
    raise exception using errcode = 'PY001', message = 'suspenso';
  end if;
  if p_papel is not null and v_usuario.papel is distinct from p_papel then
    raise exception using errcode = 'PY002', message = 'papel_errado',
      detail = format('esperado %s, veio %s', p_papel, coalesce(v_usuario.papel, 'nenhum'));
  end if;
  return v_uid;
end $$;

-- {ok:true, agora, ...}
create function interno.ok(p_dados jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object('ok', true, 'agora', interno.agora()) || coalesce(p_dados, '{}');
end $$;

-- {ok:false, erro, agora, ...}. O PY-045 acrescenta `estado` (estado_atual) com create or replace.
create function interno.erro(p_codigo text, p_dados jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_codigo not in ('vencido', 'estado_mudou', 'indisponivel', 'muito_perto', 'sem_puestos',
                      'tem_apartados', 'em_movimento', 'rodando', 'texto_bloqueado', 'limite',
                      'invalido', 'suspenso', 'ja_reportado') then
    raise exception 'código de erro desconhecido: %', p_codigo;   -- lista da arq §4.1
  end if;
  return jsonb_build_object('ok', false, 'erro', p_codigo, 'agora', interno.agora())
         || coalesce(p_dados, '{}');
end $$;

-- "Centro", "centro ", "CENTRÓ" e os apelidos de K-6 → o nome canônico normalizado
create function interno.ponta_canonica(t text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce(
    (select a.principal_norm from public.apelidos_ponta a where a.variante_norm = interno.normalizar(t)),
    interno.normalizar(t));
end $$;

-- Valor do parâmetro (spec §5.1), com a sobrescrita da ponta quando houver (L)
create function interno.param(p_chave text, p_ponta_norm text default null) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  v numeric;
begin
  select coalesce(
           (select pp.valor from public.parametros_ponta pp
             where pp.chave = p_chave and pp.ponta_norm = p_ponta_norm),
           (select p.valor from public.parametros p where p.chave = p_chave))
    into v;
  if v is null then
    raise exception 'parâmetro inexistente: %', p_chave;
  end if;
  return v;
end $$;

-- Algum texto bloqueado aparece como palavra inteira? Pontuação vira espaço
-- ("¡puta!" pega), e a busca é por posição, sem LIKE (um "_" na lista não vira curinga).
create function interno.texto_bloqueado(t text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_texto text := ' ' || regexp_replace(
                     regexp_replace(interno.normalizar(t), '[^[:alnum:] ]', ' ', 'g'),
                     '\s+', ' ', 'g') || ' ';
begin
  return exists (
    select 1 from public.textos_bloqueados b
     where position(' ' || b.texto_norm || ' ' in v_texto) > 0);
end $$;

-- Evento do servidor (arq §11.1). ts pelo relógio de interno.agora() (testável).
-- Sem usuário explícito, usa quem chamou a RPC; o papel vem de usuarios.
create function interno.registrar_evento(p_tipo text, p_dados jsonb default '{}',
                                         p_usuario uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid := coalesce(p_usuario, auth.uid());
begin
  insert into public.eventos (tipo, ts, usuario_id, papel, dados)
  values (p_tipo, interno.agora(), v_usuario,
          (select u.papel from public.usuarios u where u.id = v_usuario),
          coalesce(p_dados, '{}'));
end $$;

-- ── Ajudantes do pgTAP (arq §12.1) ──────────────────────────────────────────
-- Ficam no esquema testes, fechado para a API. Só fazem sentido dentro de uma
-- transação de teste (set local), e só o dono (postgres) chama.
create schema if not exists testes;
revoke all on schema testes from public, anon, authenticated;

-- Age como o usuário: role authenticated + jwt com o sub. Para voltar a postgres, `reset role`.
-- Sem security definer: set role não é permitido dentro de função definer.
create function testes.como(p_uid uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('request.jwt.claims',
                     jsonb_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- Só o jwt, sem trocar de role: para chamar interno.* direto como postgres.
create function testes.jwt(p_uid uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('request.jwt.claims',
                     jsonb_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- Anda o relógio de interno.agora() (que parte de now() na primeira vez). Devolve o novo agora.
create function testes.avancar(p_segundos numeric) returns timestamptz
language plpgsql set search_path = '' as $$
declare
  v timestamptz := interno.agora() + make_interval(secs => p_segundos);
begin
  perform set_config('teste.agora', v::text, true);
  return v;
end $$;

revoke all on all functions in schema interno from public, anon, authenticated;
revoke all on all functions in schema testes  from public, anon, authenticated;
