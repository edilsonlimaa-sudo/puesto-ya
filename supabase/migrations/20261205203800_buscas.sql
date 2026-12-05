-- PY-082 · buscas + criar_busca (arq §2.5, §4.2; spec P2, §6; D-058)
-- Recusar quando há pedido aberto ou apartado ativo entra com essas tabelas (M5/M6).
-- + estado_atual ganha o bloco `busca` (a busca aberta da passageira).

create table public.buscas (                -- ponta + esquina; termina só com "subiu" (glossário)
  id                 uuid primary key default gen_random_uuid(),
  passageiro_id      uuid references public.usuarios(id) on delete set null,
  ponta              text not null check (char_length(ponta) between 1 and 30),  -- como ela escolheu/escreveu
  ponta_norm         text not null,          -- canônica (apelidos aplicados)
  esquina            extensions.geography(Point,4326) not null,  -- ARREDONDADA a ~50 m na criação (D-058)
  esquina_nome       text,                   -- "Av. Orinoco con Av. Juncal" | null
  referencia         text check (char_length(referencia) <= 40),
  criada_em          timestamptz not null default now(),
  ultima_consulta_em timestamptz,            -- P3 aberta: alimenta o proximo_intervalo dos choferes
  encerrada_em       timestamptz,
  encerrada_motivo   text check (encerrada_motivo in ('subiu', 'substituida')),
  check ((encerrada_em is null) = (encerrada_motivo is null)),
  arredondada        boolean not null default false   -- D-019, 30 dias (~220 m)
);
create unique index buscas_uma_aberta on public.buscas(passageiro_id) where encerrada_em is null;
create index buscas_abertas_geo on public.buscas using gist(esquina) where encerrada_em is null;
create index buscas_passageiro_criada on public.buscas(passageiro_id, criada_em);   -- limite 6/10 min

alter table public.buscas enable row level security;
revoke all on public.buscas from anon, authenticated;

-- ── criar_busca ───────────────────────────────────────────────────────────
-- 6 buscas nos últimos 10 min → limite (a 7ª é recusada). A esquina é gravada já
-- arredondada a ~50 m; o nome vem do app (o que a esquina_mais_proxima devolveu).
create function public.criar_busca(p_ponta text, p_lat double precision, p_lng double precision,
                                   p_esquina_nome text default null, p_referencia text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  v_ponta text := btrim(coalesce(p_ponta, ''));
  v_ref text := nullif(btrim(coalesce(p_referencia, '')), '');
  v_nome text := left(nullif(btrim(coalesce(p_esquina_nome, '')), ''), 120);
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('busca:' || v_uid::text, 0));

  if v_ponta = '' then return interno.erro('invalido', '{"campo":"ponta","motivo":"vazia"}'); end if;
  if char_length(v_ponta) > 30 then
    return interno.erro('invalido', '{"campo":"ponta","motivo":"longa"}');
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  if char_length(v_ref) > 40 then
    return interno.erro('invalido', '{"campo":"referencia","motivo":"longa"}');
  end if;
  if v_ref is not null and interno.texto_bloqueado(v_ref) then
    return interno.erro('texto_bloqueado', '{"campo":"referencia"}');
  end if;

  if (select count(*) from public.buscas b
       where b.passageiro_id = v_uid and b.criada_em > v_agora - interval '10 minutes') >= 6 then
    perform interno.registrar_evento('limite_atingido', '{"tipo":"busca"}', v_uid);
    return interno.erro('limite');
  end if;

  update public.buscas
     set encerrada_em = v_agora, encerrada_motivo = 'substituida'
   where passageiro_id = v_uid and encerrada_em is null;

  insert into public.buscas (passageiro_id, ponta, ponta_norm, esquina, esquina_nome, referencia, criada_em)
  values (v_uid, v_ponta, interno.ponta_canonica(v_ponta),
          extensions.st_snaptogrid(
            extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326), 0.0005)::extensions.geography,
          v_nome, v_ref, v_agora)
  returning id into v_id;

  return interno.ok(jsonb_build_object('busca_id', v_id));
end $$;
grant execute on function public.criar_busca(text, double precision, double precision, text, text)
  to authenticated;

-- ── estado_atual: + bloco `busca` ─────────────────────────────────────────
create or replace function public.estado_atual(p_com_viagens boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null, true);
  u public.usuarios;
  c public.carros;
  s public.sessoes_rodar;
  b public.buscas;
  v_estado jsonb;
begin
  select * into u from public.usuarios where id = v_uid;
  select * into c from public.carros where chofer_id = v_uid;
  if u.papel = 'chofer' then
    select * into s from public.sessoes_rodar x where x.chofer_id = v_uid
     order by (x.estado = 'rodando') desc, x.iniciou_em desc limit 1;
  else
    select * into b from public.buscas x where x.passageiro_id = v_uid and x.encerrada_em is null;
  end if;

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
    'sessao', case when s.id is null then null else interno.sessao_json(s) end,
    -- chofer e passageiro (PY-108)
    'pedido', null,
    -- passageiro: o apartado ativo (PY-108) e a busca aberta
    'apartado', null,
    'busca', case when b.id is null then null else jsonb_build_object(
      'id', b.id, 'ponta', b.ponta, 'esquina_nome', b.esquina_nome, 'referencia', b.referencia) end,
    -- chofer (PY-108): apartados ativos da sessão
    'apartados', '[]'::jsonb);

  if p_com_viagens then
    v_estado := v_estado || jsonb_build_object('viagens', '[]'::jsonb);   -- C6 › Reportar (PY-108)
  end if;

  return interno.ok(v_estado);
end $$;
