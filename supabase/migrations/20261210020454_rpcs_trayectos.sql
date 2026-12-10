-- PY-338 · D-090, D-094 (1–3): RPCs dos trayectos do chofer e o trayecto público (arq §4.2).
-- criar_trayecto, trayectos_parecidos, entrar_trayecto, sair_trayecto, meus_trayectos e
-- trayecto_publico (anon também, para o link e a conferência de fusão sem sessão).
-- Sai sugerir_pontas (D-091: a passageira não digita destino; o chofer usa trayectos_parecidos).
-- Limites do D-094 são constantes no código: 3 trayectos por chofer, 1 criação por dia de
-- Caracas, ya_existe a ≤ 20 km, 60 dias sem uso somem do "¿Es uno de estos?".

-- ── código de erro novo: ya_existe ──────────────────────────────────────────────
create or replace function interno.erro(p_codigo text, p_dados jsonb default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if p_codigo not in ('vencido', 'estado_mudou', 'indisponivel', 'muito_perto', 'sem_puestos',
                      'tem_apartados', 'em_movimento', 'rodando', 'texto_bloqueado', 'limite',
                      'invalido', 'suspenso', 'ja_reportado',
                      'nao_aprovado', 'cedula_em_uso',
                      'longe',                                            -- PY-335
                      'ya_existe') then                                   -- PY-338 (D-090)
    raise exception 'código de erro desconhecido: %', p_codigo;   -- lista da arq §4.1
  end if;
  v := jsonb_build_object('ok', false, 'erro', p_codigo, 'agora', interno.agora())
       || coalesce(p_dados, '{}');
  if exists (select 1 from public.usuarios u where u.id = auth.uid()) then
    v := v || jsonb_build_object('estado', public.estado_atual(false));
  end if;
  return v;
end $$;

-- ── ajudantes ───────────────────────────────────────────────────────────────────
-- Segue o unido_a (a fusão mantém profundidade 1: um salto só). null se não existe.
create function interno.trayecto_raiz(p_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(t.unido_a, t.id) from public.trayectos t where t.id = p_id $$;

-- O que sai para fora de um trayecto: nunca criado_por nem zona_aprox (D-094 item 2)
create function interno.trayecto_json(t public.trayectos) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'ponta_a', t.ponta_a, 'ponta_b', t.ponta_b, 'pasa_por', t.pasa_por) $$;

-- "6 carros este mes": choferes distintos que RODARAM com ele em 30 dias (entrar não conta)
create function interno.n_choferes_30d(p_trayecto uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(distinct s.chofer_id)::int from public.sessoes_rodar s
   where s.trayecto_id = p_trayecto and s.iniciou_em > interno.agora() - interval '30 days' $$;

-- Parado como no atualizar_rodar: último ping abaixo de velocidade_parado_kmh e sem "andou"
-- nos 2 últimos pings. Sem posição ainda, conta como parado.
create function interno.sessao_em_movimento(p_sessao uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.posicoes_chofer;
begin
  select * into p from public.posicoes_chofer x where x.sessao_id = p_sessao;
  if p.sessao_id is null then return false; end if;
  return coalesce(p.velocidade_kmh, 0) >= interno.param('velocidade_parado_kmh')
      or (p.ultimo_movimento_em is not null
          and p.ultimo_movimento_em >= coalesce(p.anterior_em, p.atualizado_em));
end $$;

-- Pontas e "Pasa por" do CH1a: null = ok; senão o erro pronto (invalido / texto_bloqueado).
-- O texto só vai no evento quando o motivo é palavra (telefone, @, link, preço nunca são gravados).
create function interno.validar_trayecto(p_a text, p_b text, p_pasa text, p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_campo text;
  v_texto text;
  v_motivo text;
begin
  if p_a = '' then return interno.erro('invalido', '{"campo":"ponta_a","motivo":"vazia"}'); end if;
  if p_b = '' then return interno.erro('invalido', '{"campo":"ponta_b","motivo":"vazia"}'); end if;
  if char_length(p_a) > 30 then return interno.erro('invalido', '{"campo":"ponta_a","motivo":"longa"}'); end if;
  if char_length(p_b) > 30 then return interno.erro('invalido', '{"campo":"ponta_b","motivo":"longa"}'); end if;
  if char_length(p_pasa) > 60 then
    return interno.erro('invalido', '{"campo":"pasa_por","motivo":"longa"}');
  end if;
  for v_campo, v_texto in select * from (values ('ponta_a', p_a), ('ponta_b', p_b), ('pasa_por', p_pasa)) x(c, t)
                          where x.t is not null loop
    v_motivo := interno.motivo_bloqueio(v_texto, 'trayecto');
    if v_motivo is not null then
      perform interno.registrar_evento('letreiro_bloqueado',
        jsonb_build_object('campo', v_campo, 'motivo', v_motivo)
        || case when v_motivo = 'palavra' then jsonb_build_object('texto', v_texto) else '{}' end, p_uid);
      return interno.erro('texto_bloqueado', jsonb_build_object('campo', v_campo, 'motivo', v_motivo));
    end if;
  end loop;
  if interno.normalizar(p_a) = interno.normalizar(p_b) then
    return interno.erro('invalido', '{"campo":"ponta_b","motivo":"iguais"}');
  end if;
  return null;
end $$;

revoke all on function interno.trayecto_raiz(uuid), interno.trayecto_json(public.trayectos),
  interno.n_choferes_30d(uuid), interno.sessao_em_movimento(uuid),
  interno.validar_trayecto(text, text, text, uuid)
  from public, anon, authenticated;

-- ── criar_trayecto (CH1a [Seguir] → [No, el mío es otro]) ───────────────────────────
create function public.criar_trayecto(p_ponta_a text, p_ponta_b text, p_pasa_por text,
                                      p_lat double precision, p_lng double precision)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_agora timestamptz := interno.agora();
  v_a text := btrim(coalesce(p_ponta_a, ''));
  v_b text := btrim(coalesce(p_ponta_b, ''));
  v_pasa text := nullif(btrim(coalesce(p_pasa_por, '')), '');
  v_erro jsonb;
  v_ponto extensions.geometry;
  v_ses uuid;
  v_par record;
  r public.trayectos;
  t public.trayectos;
begin
  -- 1. conta aprovada e posição
  if not interno.conta_aprovada(v_uid) then
    perform interno.registrar_evento('verificacao_bloqueio_exibido', '{"acao":"trayecto"}', v_uid);
    return interno.erro('nao_aprovado');
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;

  -- 2. rodando: só parado
  select s.id into v_ses from public.sessoes_rodar s where s.chofer_id = v_uid and s.estado = 'rodando';
  if v_ses is not null and interno.sessao_em_movimento(v_ses) then
    return interno.erro('em_movimento');
  end if;

  -- 3. até 3 trayectos (a trava segura dois toques seguidos)
  perform pg_advisory_xact_lock(hashtextextended('trayectos:' || v_uid::text, 0));
  if (select count(*) from public.trayecto_choferes x where x.chofer_id = v_uid) >= 3 then
    return interno.erro('limite', '{"motivo":"trayectos"}');
  end if;

  -- 4. textos
  v_erro := interno.validar_trayecto(v_a, v_b, v_pasa, v_uid);
  if v_erro is not null then return v_erro; end if;

  -- 5. dois choferes criando o mesmo par ao mesmo tempo
  select least(interno.normalizar(v_a), interno.normalizar(v_b)) as menor,
         greatest(interno.normalizar(v_a), interno.normalizar(v_b)) as maior into v_par;
  perform pg_advisory_xact_lock(hashtextextended('trayecto_par:' || v_par.menor || '⇄' || v_par.maior, 0));
  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);

  -- 6. ya_existe: o mesmo par em qualquer ordem a ≤ 20 km (o mais perto; unido → o canônico)
  select x.* into t from public.trayectos x
   where least(x.ponta_a_norm, x.ponta_b_norm) = v_par.menor
     and greatest(x.ponta_a_norm, x.ponta_b_norm) = v_par.maior
     and extensions.st_dwithin(x.zona_aprox, v_ponto::extensions.geography, 20000)
   order by extensions.st_distance(x.zona_aprox, v_ponto::extensions.geography), x.criado_em
   limit 1;
  if t.id is not null then
    select x.* into r from public.trayectos x where x.id = coalesce(t.unido_a, t.id);
    if r.oculto or t.oculto then
      -- a grafia que o fundador tirou não volta
      perform interno.registrar_evento('letreiro_bloqueado', '{"campo":"trayecto","motivo":"oculto"}', v_uid);
      return interno.erro('texto_bloqueado', '{"campo":"trayecto","motivo":"oculto"}');
    end if;
    return interno.erro('ya_existe', jsonb_build_object('trayecto',
      interno.trayecto_json(r) || jsonb_build_object('n_choferes_30d', interno.n_choferes_30d(r.id))));
  end if;

  -- 7. 1 criação por dia (dia de Caracas); sair de um trayecto não devolve a criação
  if exists (select 1 from public.trayectos x
              where x.criado_por = v_uid
                and (x.criado_em at time zone 'America/Caracas')::date
                    = (v_agora at time zone 'America/Caracas')::date) then
    return interno.erro('limite', '{"motivo":"dia"}');
  end if;

  -- 8. cria e já entra
  insert into public.trayectos (ponta_a, ponta_b, pasa_por, zona_aprox, criado_por, criado_em, ultimo_uso)
  values (v_a, v_b, v_pasa, extensions.st_snaptogrid(v_ponto, 0.01)::extensions.geography,
          v_uid, v_agora, v_agora)
  returning * into t;
  insert into public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez) values (v_uid, t.id, v_agora);

  perform interno.registrar_evento('trayecto_criado', jsonb_build_object(
    'trayecto_id', t.id, 'celula', extensions.st_geohash(v_ponto, 6)), v_uid);
  return interno.ok(jsonb_build_object('trayecto', interno.trayecto_json(t)));
end $$;

-- ── trayectos_parecidos (CH1b "¿Es uno de estos?") ───────────────────────────────
create function public.trayectos_parecidos(p_ponta_a text, p_ponta_b text,
                                           p_lat double precision, p_lng double precision)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_agora timestamptz := interno.agora();
  v_a text := interno.normalizar(btrim(coalesce(p_ponta_a, '')));
  v_b text := interno.normalizar(btrim(coalesce(p_ponta_b, '')));
  v_ponto extensions.geography;
begin
  if char_length(btrim(coalesce(p_ponta_a, ''))) > 30 then
    return interno.erro('invalido', '{"campo":"ponta_a","motivo":"longa"}');
  end if;
  if char_length(btrim(coalesce(p_ponta_b, ''))) > 30 then
    return interno.erro('invalido', '{"campo":"ponta_b","motivo":"longa"}');
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return interno.erro('invalido', '{"campo":"posicao"}');
  end if;
  v_ponto := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  return interno.ok(jsonb_build_object('trayectos', coalesce((
    select jsonb_agg(interno.trayecto_json(x.t) || jsonb_build_object(
             'n_choferes_30d', x.n, 'meu', x.meu) order by x.nota desc, x.n desc, x.criado_em)
      from (select t as t, t.criado_em, n.n,
                   exists (select 1 from public.trayecto_choferes tc
                            where tc.chofer_id = v_uid and tc.trayecto_id = t.id) as meu,
                   s.nota
              from public.trayectos t
             cross join lateral (select greatest(
                      extensions.similarity(v_a, t.ponta_a_norm) + extensions.similarity(v_b, t.ponta_b_norm),
                      extensions.similarity(v_a, t.ponta_b_norm) + extensions.similarity(v_b, t.ponta_a_norm)
                    ) / 2 as nota) s
             cross join lateral (select interno.n_choferes_30d(t.id) as n) n
             where t.unido_a is null and not t.oculto
               and t.ultimo_uso > v_agora - interval '60 days'
               and extensions.st_dwithin(t.zona_aprox, v_ponto, 20000)
               and (t.ponta_a_norm operator(extensions.%) v_a or t.ponta_b_norm operator(extensions.%) v_a
                    or t.ponta_a_norm operator(extensions.%) v_b or t.ponta_b_norm operator(extensions.%) v_b)
               and s.nota >= 0.35
             order by s.nota desc, n.n desc, t.criado_em
             limit 5) x), '[]'::jsonb)));
end $$;

-- ── entrar / sair / meus ───────────────────────────────────────────────────────
create function public.entrar_trayecto(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_agora timestamptz := interno.agora();
  t public.trayectos;
begin
  if not interno.conta_aprovada(v_uid) then
    perform interno.registrar_evento('verificacao_bloqueio_exibido', '{"acao":"trayecto"}', v_uid);
    return interno.erro('nao_aprovado');
  end if;
  select x.* into t from public.trayectos x where x.id = interno.trayecto_raiz(p_id);
  if t.id is null or t.oculto then return interno.erro('indisponivel'); end if;

  perform pg_advisory_xact_lock(hashtextextended('trayectos:' || v_uid::text, 0));
  update public.trayecto_choferes set ultima_vez = v_agora
   where chofer_id = v_uid and trayecto_id = t.id;
  if found then                                                   -- já está: idempotente
    return interno.ok(jsonb_build_object('trayecto', interno.trayecto_json(t)));
  end if;
  if (select count(*) from public.trayecto_choferes x where x.chofer_id = v_uid) >= 3 then
    return interno.erro('limite', '{"motivo":"trayectos"}');
  end if;
  insert into public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez) values (v_uid, t.id, v_agora);
  perform interno.registrar_evento('trayecto_entrou', jsonb_build_object('trayecto_id', t.id), v_uid);
  return interno.ok(jsonb_build_object('trayecto', interno.trayecto_json(t)));
end $$;

create function public.sair_trayecto(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
  v_id uuid := coalesce(interno.trayecto_raiz(p_id), p_id);
begin
  perform pg_advisory_xact_lock(hashtextextended('trayectos:' || v_uid::text, 0));
  if exists (select 1 from public.sessoes_rodar s
              where s.chofer_id = v_uid and s.estado = 'rodando' and s.trayecto_id = v_id) then
    return interno.erro('rodando');
  end if;
  delete from public.trayecto_choferes where chofer_id = v_uid and trayecto_id = v_id;
  if found then
    perform interno.registrar_evento('trayecto_saiu', jsonb_build_object('trayecto_id', v_id), v_uid);
  end if;
  return interno.ok();
end $$;

create function public.meus_trayectos() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('chofer');
begin
  return interno.ok(jsonb_build_object('trayectos', coalesce((
    select jsonb_agg(interno.trayecto_json(t) || jsonb_build_object(
             'ultima_vez', tc.ultima_vez, 'oculto', t.oculto,
             -- o sentido da última saída dele com esse trayecto (sem coluna nova)
             'ultimo_sentido', (select s.sentido from public.sessoes_rodar s
                                 where s.chofer_id = v_uid and s.trayecto_id = t.id
                                 order by s.iniciou_em desc limit 1))
           order by tc.ultima_vez desc, t.id)
      from public.trayecto_choferes tc
      join public.trayectos t on t.id = tc.trayecto_id
     where tc.chofer_id = v_uid), '[]'::jsonb)));
end $$;

-- ── trayecto_publico (link /t/<id> e conferência de fusão, sem sessão) ─────────────
-- Sem exigir: o app chama sem JWT para o servidor não ligar a conta ao trayecto seguido (D-093).
-- Devolve o CANÔNICO; unido_a = id canônico quando o pedido era de um trayecto unido.
-- Não grava evento.
create function public.trayecto_publico(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t public.trayectos;
  r public.trayectos;
begin
  select x.* into t from public.trayectos x where x.id = p_id;
  if t.id is null then return interno.erro('indisponivel'); end if;
  select x.* into r from public.trayectos x where x.id = coalesce(t.unido_a, t.id);
  if r.oculto or t.oculto then return interno.erro('indisponivel'); end if;
  return interno.ok(jsonb_build_object('trayecto', interno.trayecto_json(r) || jsonb_build_object(
    'unido_a', t.unido_a, 'invertido', t.invertido)));
end $$;

revoke all on function public.criar_trayecto(text, text, text, double precision, double precision),
  public.trayectos_parecidos(text, text, double precision, double precision),
  public.entrar_trayecto(uuid), public.sair_trayecto(uuid), public.meus_trayectos(),
  public.trayecto_publico(uuid)
  from public, anon, authenticated;
grant execute on function public.criar_trayecto(text, text, text, double precision, double precision),
  public.trayectos_parecidos(text, text, double precision, double precision),
  public.entrar_trayecto(uuid), public.sair_trayecto(uuid), public.meus_trayectos()
  to authenticated;
grant execute on function public.trayecto_publico(uuid) to anon, authenticated;

-- ── sai sugerir_pontas ───────────────────────────────────────────────────────────
drop function public.sugerir_pontas(text, double precision, double precision);
