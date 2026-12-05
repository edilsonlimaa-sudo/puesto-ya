-- PY-041 · Pessoas, carros e tokens de push (arq §2.3) + permissões fechadas (arq §3)

create table public.usuarios (
  id                uuid primary key references auth.users(id) on delete cascade,
  telefone          text not null unique,               -- E.164, copiado de auth.users
  primeiro_nome     text check (primeiro_nome ~ '^[[:alpha:]]{1,20}$'),
  papel             text check (papel in ('passageiro', 'chofer')),  -- imutável (D-040/K-5)
  termos_aceitos_em timestamptz,
  suspenso          boolean not null default false,     -- K-1/K-4
  motivo_suspensao  text,
  teste             boolean not null default false,     -- contas do revisor da Play e do fundador; fora das métricas
  testador          boolean not null default false,     -- 12 do teste fechado, em produção (D-055)
  criado_em         timestamptz not null default now()
);

create table public.carros (                             -- um carro por chofer (D-044/P-14)
  chofer_id      uuid primary key references public.usuarios(id) on delete cascade,
  modelo         text not null check (char_length(modelo) between 1 and 30),
  cor            text not null check (char_length(cor) between 1 and 20),
  placa          text not null check (placa ~ '^[A-Z0-9]{6,7}$'),  -- pode repetir entre contas
  puestos_total  smallint not null check (puestos_total between 1 and 6),
  declaracao_em  timestamptz not null,                   -- caixa da C4
  atualizado_em  timestamptz not null default now()
);

create table public.push_tokens (                        -- último aparelho vale (login novo substitui)
  usuario_id    uuid primary key references public.usuarios(id) on delete cascade,
  token         text not null,                           -- token FCM do aparelho
  instalacao_id text not null,
  atualizado_em timestamptz not null default now()
);

-- Toda conta nova da Auth (login por telefone) ganha a linha em usuarios.
-- O GoTrue guarda o telefone sem o "+"; aqui fica em E.164.
create function interno.criar_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.phone is null or new.phone = '' then
    return new;                                          -- só existe login por telefone (D-017)
  end if;
  insert into public.usuarios (id, telefone)
  values (new.id, case when left(new.phone, 1) = '+' then new.phone else '+' || new.phone end)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger usuarios_ao_criar_auth
  after insert on auth.users
  for each row execute function interno.criar_usuario();

alter table public.usuarios    enable row level security;
alter table public.carros      enable row level security;
alter table public.push_tokens enable row level security;

-- ── Arq §3: o app não lê nem escreve tabela nenhuma; tudo passa pelas RPCs ──
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
-- As RPCs ganham `grant execute` uma a uma (arq §4.2); o teste de segurança confere a lista.
