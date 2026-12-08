-- PY-334 (D-088): sempre o nome da rua. Cruzamento a ≤ 60 m como antes; a rua com nome
-- agora vale até 150 m (era 60 m). Sem nenhuma, a P2 pede "¿En qué calle estás?" e manda
-- o que ela escreveu em p_esquina_nome: por isso o criar_busca passa a filtrar o nome
-- como já filtrava a referência (o chofer vê e ouve os dois).
create or replace function public.esquina_mais_proxima(p_lat double precision, p_lng double precision)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_p extensions.geography;
  v_nome text;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  v_p := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  select c.rua_1 || ' con ' || c.rua_2 into v_nome
    from public.cruzamentos c
   where extensions.st_dwithin(c.geo, v_p, 60)
   order by c.geo operator(extensions.<->) v_p
   limit 1;
  if v_nome is not null then
    return interno.ok(jsonb_build_object('tipo', 'cruzamento', 'nome', v_nome));
  end if;

  select r.nome into v_nome
    from public.ruas r
   where extensions.st_dwithin(r.geo, v_p, 150)
   order by r.geo operator(extensions.<->) v_p
   limit 1;
  if v_nome is not null then
    return interno.ok(jsonb_build_object('tipo', 'rua', 'nome', v_nome));
  end if;

  return interno.ok(jsonb_build_object('tipo', 'sem_nome', 'nome', null));
end $$;

create or replace function public.criar_busca(p_ponta text, p_lat double precision, p_lng double precision,
                                   p_esquina_nome text default null, p_referencia text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  v_agora timestamptz := interno.agora();
  v_ponta text := btrim(coalesce(p_ponta, ''));
  v_ref text := nullif(btrim(coalesce(p_referencia, '')), '');
  v_nome text := left(nullif(btrim(coalesce(p_esquina_nome, '')), ''), 120);
  v_ponto extensions.geometry;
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
  if v_nome is not null and interno.texto_bloqueado(v_nome) then                -- D-088
    return interno.erro('texto_bloqueado', '{"campo":"esquina"}');
  end if;

  -- a busca só termina com "subiu" ou substituída; com pedido/apartado em andamento, não
  if exists (select 1 from public.pedidos x where x.passageiro_id = v_uid and x.estado in ('criado', 'entregue'))
     or exists (select 1 from public.apartados x where x.passageiro_id = v_uid and x.estado <> 'fechado') then
    return interno.erro('estado_mudou');
  end if;

  if (select count(*) from public.buscas b
       where b.passageiro_id = v_uid and b.criada_em > v_agora - interval '10 minutes') >= 6 then
    perform interno.registrar_evento('limite_atingido', '{"tipo":"busca"}', v_uid);
    return interno.erro('limite');
  end if;

  update public.buscas
     set encerrada_em = v_agora, encerrada_motivo = 'substituida'
   where passageiro_id = v_uid and encerrada_em is null;

  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);
  insert into public.buscas (passageiro_id, ponta, ponta_norm, esquina, esquina_exata, esquina_nome,
                             referencia, criada_em)
  values (v_uid, v_ponta, interno.ponta_canonica(v_ponta),
          extensions.st_snaptogrid(v_ponto, 0.0005)::extensions.geography,
          v_ponto::extensions.geography, v_nome, v_ref, v_agora)
  returning id into v_id;

  return interno.ok(jsonb_build_object('busca_id', v_id));
end $$;
