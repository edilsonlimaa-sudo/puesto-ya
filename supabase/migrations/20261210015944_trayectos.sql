-- PY-337 · D-090, D-094: trayectos criados pelos choferes (arq §2.2a, §4.8, §16.1).
-- (1) pg_trgm para o "¿Es uno de estos?" (trayectos_parecidos, PY-338).
-- (2) public.trayectos: pontas ≤ 30, "Pasa por" ≤ 60, nomes normalizados, zona ~1 km da criação,
--     fusão (unido_a, invertido), oculto e último uso. A→B e B→A são o mesmo trayecto.
-- (3) public.trayecto_choferes: quem roda com qual trayecto. Ninguém lê direto (RLS sem política);
--     o próprio chofer vê as linhas dele pelo meus_trayectos() (PY-338).
-- (4) sessoes_rodar.trayecto_id (nulo por enquanto: o sair_a_rodar passa a gravá-lo no PY-339).
-- (5) textos_bloqueados.so_trayecto + interno.texto_bloqueado(t, contexto) e interno.motivo_bloqueio:
--     no nome do trayecto valem também telefone, @, links e preços (D-094 item 3).
-- (6) Retenção: trayectos.criado_por vira null aos 90 dias (arq §2.8).
-- A tabela apelidos_ponta sai junto com a ponta canônica, no PY-340 (as comparações ainda a usam).

create extension if not exists pg_trgm with schema extensions;

-- ── trayectos ────────────────────────────────────────────────────────────────────
create table public.trayectos (
  id            uuid primary key default gen_random_uuid(),   -- uuid: o link /t/<id> não é enumerável
  ponta_a       text not null check (char_length(ponta_a) between 1 and 30),
  ponta_b       text not null check (char_length(ponta_b) between 1 and 30),
  pasa_por      text check (char_length(pasa_por) between 1 and 60),
  ponta_a_norm  text generated always as (interno.normalizar(ponta_a)) stored,
  ponta_b_norm  text generated always as (interno.normalizar(ponta_b)) stored,
  pasa_por_norm text generated always as (interno.normalizar(pasa_por)) stored,
  zona_aprox    extensions.geography(Point, 4326) not null,   -- ponto da criação, grade de 0,01° (~1 km)
  criado_por    uuid references public.usuarios(id) on delete set null,   -- "1 por dia"; null aos 90 dias
  criado_em     timestamptz not null default now(),
  unido_a       uuid references public.trayectos(id),         -- fusão (painel); sempre um canônico
  invertido     boolean not null default false,               -- com unido_a: a ponta_a daqui é a ponta_b de lá
  oculto        boolean not null default false,               -- painel.ocultar_trayecto
  ultimo_uso    timestamptz not null default now(),           -- criação e cada saída a rodar (60 dias)
  constraint trayectos_pontas_diferentes check (ponta_a_norm <> ponta_b_norm),
  constraint trayectos_unido_outro check (unido_a is null or unido_a <> id),
  constraint trayectos_invertido_so_unido check (unido_a is not null or not invertido)
);
-- ya_existe: o par normalizado em qualquer ordem, só entre canônicos
create index trayectos_par on public.trayectos
  (least(ponta_a_norm, ponta_b_norm), greatest(ponta_a_norm, ponta_b_norm)) where unido_a is null;
-- "¿Es uno de estos?": trigramas nas duas pontas
create index trayectos_a_trgm on public.trayectos using gin (ponta_a_norm extensions.gin_trgm_ops)
  where unido_a is null and not oculto;
create index trayectos_b_trgm on public.trayectos using gin (ponta_b_norm extensions.gin_trgm_ops)
  where unido_a is null and not oculto;
create index trayectos_zona    on public.trayectos using gist (zona_aprox);
create index trayectos_unidos  on public.trayectos (unido_a) where unido_a is not null;
create index trayectos_criador on public.trayectos (criado_por, criado_em);

alter table public.trayectos enable row level security;            -- sem política: só por RPC
revoke all on public.trayectos from anon, authenticated;

-- ── quem roda com qual trayecto (até 3 por chofer, conferido nas RPCs) ─────────────
create table public.trayecto_choferes (
  chofer_id   uuid not null references public.usuarios(id) on delete cascade,
  trayecto_id uuid not null references public.trayectos(id),
  ultima_vez  timestamptz not null,           -- entrou ou saiu a rodar com ele
  primary key (chofer_id, trayecto_id)
);
create index trayecto_choferes_trayecto on public.trayecto_choferes (trayecto_id);

alter table public.trayecto_choferes enable row level security;    -- sem política (D-094 item 2)
revoke all on public.trayecto_choferes from anon, authenticated;

-- ── sessão com trayecto (o sair_a_rodar grava a partir do PY-339) ──────────────────
alter table public.sessoes_rodar add column trayecto_id uuid references public.trayectos(id);
create index sessoes_trayecto on public.sessoes_rodar (trayecto_id, iniciou_em);

-- ── textos bloqueados: palavras só do nome do trayecto ─────────────────────────────
alter table public.textos_bloqueados add column so_trayecto boolean not null default false;

-- D-094 item 3. Com plural: a regra é palavra inteira. "línea" e "linea" dão o mesmo texto_norm.
-- "cooperativa", "oficial"... são legítimos numa referência; por isso só valem no trayecto.
insert into public.textos_bloqueados (texto, so_trayecto) values
  ('línea', true), ('líneas', true),
  ('cooperativa', true), ('cooperativas', true),
  ('asociación', true), ('asociaciones', true),
  ('sindicato', true), ('sindicatos', true),
  ('oficial', true), ('oficiales', true),
  ('autorizada', true), ('autorizadas', true), ('autorizado', true), ('autorizados', true),
  ('ruta', true), ('rutas', true)
on conflict do nothing;

-- Motivo do bloqueio (null = passa). Sobre n = normalizar(t). Os padrões de telefone, @, link e
-- preço valem só no contexto 'trayecto' (arq §4.8): nome, carro, referência e esquina seguem
-- só com as palavras.
create function interno.motivo_bloqueio(t text, p_contexto text default 'geral') returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  n text := interno.normalizar(t);
  v_palavras text := ' ' || regexp_replace(regexp_replace(n, '[^[:alnum:] ]', ' ', 'g'), '\s+', ' ', 'g') || ' ';
begin
  if p_contexto is null or p_contexto not in ('geral', 'trayecto') then
    raise exception 'contexto de bloqueio desconhecido: %', p_contexto;
  end if;
  if t is null or n = '' then return null; end if;

  if exists (select 1 from public.textos_bloqueados b
              where (p_contexto = 'trayecto' or not b.so_trayecto)
                and position(' ' || b.texto_norm || ' ' in v_palavras) > 0) then
    return 'palavra';
  end if;
  if p_contexto = 'geral' then return null; end if;

  -- 7+ dígitos seguidos, mesmo separados por espaço, ponto ou hífen
  if regexp_replace(n, '(\d)[-. ]+(?=\d)', '\1', 'g') ~ '\d{7,}' then return 'telefone'; end if;
  if position('@' in t) > 0 then return 'arroba'; end if;
  if n ~ '(https?|www\.|wa\.me)' or n ~ '\.(com|ve|net|org)\y' then return 'link'; end if;
  if t ~ '[$€]' or n ~ '\y(bs|bsf|bss|bsd|usd|dolar|dolares)\y' or n ~ '\d\s*(bs|\$)' then
    return 'preco';
  end if;
  return null;
end $$;

-- A assinatura de 1 argumento sai; as chamadas existentes (texto_bloqueado(x)) usam o default.
drop function interno.texto_bloqueado(text);
create function interno.texto_bloqueado(t text, p_contexto text default 'geral') returns boolean
language sql stable security definer set search_path = '' as $$
  select interno.motivo_bloqueio(t, p_contexto) is not null $$;

revoke all on function interno.motivo_bloqueio(text, text), interno.texto_bloqueado(text, text)
  from public, anon, authenticated;

-- ── retenção: criado_por só serve ao "1 por dia" e a investigar abuso logo depois ───
create or replace function interno.reter_dados() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_agora timestamptz := interno.agora();
  v_30 timestamptz := v_agora - interval '30 days';
  v_90 timestamptz := v_agora - interval '90 days';
  v_2  timestamptz := v_agora - interval '2 days';
begin
  -- 90 dias: apaga (buscas leva pedidos e apartados em cascata; reports.apartado_id vira null)
  delete from public.buscas where criada_em < v_90;
  delete from public.sessoes_rodar where estado = 'fora' and terminou_em < v_90;
  delete from public.eventos where ts < v_90;
  delete from public.reports where criado_em < v_90;
  -- trayectos nunca se apagam (ocultos barram a mesma grafia); só quem criou some (D-090)
  update public.trayectos set criado_por = null where criado_por is not null and criado_em < v_90;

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
