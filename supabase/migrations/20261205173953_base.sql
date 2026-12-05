-- PY-040 · Migração base (arq §2.1, §2.2; spec §5)
-- Extensões, esquemas internos, utilitários e tabelas de configuração editadas no Studio.

-- ── Extensões ────────────────────────────────────────────────────────────────
create extension if not exists postgis  with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_net   with schema extensions;
create extension if not exists pg_cron;                 -- na nuvem: ligar em Integrations → Cron

-- ── Esquemas ─────────────────────────────────────────────────────────────────
create schema if not exists interno;                    -- não exposto na API
create schema if not exists painel;                     -- views do Studio, não exposto
revoke all on schema interno, painel from public, anon, authenticated;

-- ── Utilitários ──────────────────────────────────────────────────────────────
-- Relógio substituível nos testes (pgTAP): set local teste.agora = '...'
create function interno.agora() returns timestamptz
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('teste.agora', true), '')::timestamptz, now())
$$;

-- "Zona  Industrial " → "zona industrial"
create function interno.normalizar(t text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(trim(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))), '\s+', ' ', 'g'))
$$;

-- ── Configuração (Studio) ────────────────────────────────────────────────────
-- Spec §5.1: só parâmetros de D-021, D-028, D-036, D-048 (D-052). Valores no seed.sql.
create table public.parametros (
  chave      text primary key,
  valor      numeric not null,
  minimo     numeric,
  maximo     numeric,
  descricao  text not null,
  check (valor between coalesce(minimo, valor) and coalesce(maximo, valor))
);

-- Sobrescrita por ponta, marcada (L) na spec (D-036)
create table public.parametros_ponta (
  ponta_norm text not null,
  chave      text not null references public.parametros(chave),
  valor      numeric not null,
  primary key (ponta_norm, chave)
);

-- Spec §5.3 (D-054, D-059): versao_minima, otp_canal, contato_suporte, sms_teto_hora,
-- contato_alerta, esquina_raio_m
create table public.config (
  chave     text primary key,
  valor     text not null,
  descricao text
);

-- Grafias juntadas à mão (K-6). O servidor nunca junta sozinho (D-026).
create table public.apelidos_ponta (
  id             bigint generated always as identity primary key,
  variante       text not null,
  principal      text not null,
  variante_norm  text generated always as (interno.normalizar(variante)) stored unique,
  principal_norm text generated always as (interno.normalizar(principal)) stored
);

-- Palavrões e textos bloqueados (K-7, D-044/P-19): letreiro, nome, carro, referência
create table public.textos_bloqueados (
  texto      text primary key,
  texto_norm text generated always as (interno.normalizar(texto)) stored unique
);

-- Arq §3: RLS ligado em todas as tabelas de public, sem nenhuma política.
-- O app só lê estas tabelas pela RPC config_app() (PY-044).
alter table public.parametros        enable row level security;
alter table public.parametros_ponta  enable row level security;
alter table public.config            enable row level security;
alter table public.apelidos_ponta    enable row level security;
alter table public.textos_bloqueados enable row level security;
