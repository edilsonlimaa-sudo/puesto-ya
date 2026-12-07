-- PY-315 · Sinais de confiança no servidor (D-083, D-081, D-047; spec P3–P5, CH2, CH3, E1, C7).
-- 1. Contador de viagens: `usuarios.viagens` (subidas confirmadas, sem "No me he subido"),
--    mantido por gatilho em `apartados` (o apartado some aos 90 dias; o contador fica até a
--    conta ser apagada, spec §7). Do chofer em `candidatos` e `dados_do_carro`; da passageira
--    no pedido (A2, CH2) como `viagens` (só com 3+) e `cuenta_nueva`.
-- 2. Estrelas (ex-PY-201): `avaliacoes`, `interno.calificacao` (90 dias, com `interno.agora()`),
--    `avaliar`; "★" só com 5+ notas; `estado_atual` traz a E1 pendente (passageira) e a
--    calificación (chofer, C6). Eventos `estrelas_pedidas`/`estrelas_puladas` vêm do app.
-- 3. Código da viagem (D-082): 4 dígitos do apartado em `apartado_para_passageiro`.
-- 4. Foto de perfil da outra parte (D-081): o caminho vai em `apartado_para_*` só com o
--    apartado ativo, e `foto_permitida` deixa o participante ler a foto só nesse intervalo.
--    O app pede a URL assinada de 10 min (FotoPerfil); nunca em push.
-- 5. Reportar: "Manejó mal" (`manejo_mal`, D-083) e "No era la persona de la foto"
--    (`nao_era_a_pessoa`, D-081), só da passageira.

-- ── 1. contador ────────────────────────────────────────────────────────────────
alter table public.usuarios add column viagens int not null default 0;

create function interno.conta_como_viagem(p_resultado text, p_contestada boolean) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_resultado in ('subiu_chofer', 'subiu_passageiro') and not p_contestada, false) $$;

create function interno.contar_viagem() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_delta int := interno.conta_como_viagem(new.resultado, new.subida_contestada)::int
               - interno.conta_como_viagem(old.resultado, old.subida_contestada)::int;
begin
  if v_delta <> 0 then
    update public.usuarios set viagens = greatest(0, viagens + v_delta)
     where id in (new.chofer_id, new.passageiro_id);
  end if;
  return null;
end $$;
create trigger apartados_contar_viagem
  after update of resultado, subida_contestada on public.apartados
  for each row execute function interno.contar_viagem();

update public.usuarios u set viagens = x.n
  from (select q.id, count(*)::int as n
          from public.apartados a
         cross join lateral (values (a.chofer_id), (a.passageiro_id)) q(id)
         where interno.conta_como_viagem(a.resultado, a.subida_contestada) and q.id is not null
         group by q.id) x
 where x.id = u.id;

-- A passageira vista pelo chofer (CH2/A2): "12 viajes en Puesto Ya" com 3+, senão "Cuenta nueva"
create function interno.sinais_passageira(p_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('viagens', case when n >= 3 then n end, 'cuenta_nueva', n < 3)
    from (select coalesce((select viagens from public.usuarios where id = p_uid), 0) as n) x $$;

-- ── 2. estrelas ────────────────────────────────────────────────────────────────
create table public.avaliacoes (              -- D-045/D-047; some com o apartado (90 dias)
  apartado_id   uuid primary key references public.apartados(id) on delete cascade,
  chofer_id     uuid not null references public.usuarios(id) on delete cascade,
  passageiro_id uuid references public.usuarios(id) on delete set null,
  nota          smallint not null check (nota between 1 and 5),
  criado_em     timestamptz not null default now()
);
create index avaliacoes_chofer on public.avaliacoes(chofer_id, criado_em);
alter table public.avaliacoes enable row level security;   -- sem policy: só via RPC
revoke all on public.avaliacoes from anon, authenticated;

insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('estrelas_min_notas', 5, 1, 50, 'A nota do chofer só aparece com isso de avaliações em 90 dias (D-047)')
on conflict (chave) do nothing;

-- Média (1 casa) e quantidade dos últimos 90 dias
create function interno.calificacao(p_chofer uuid, out media numeric, out n int)
language sql stable security definer set search_path = '' as $$
  select round(avg(nota), 1), count(*)::int from public.avaliacoes
   where chofer_id = p_chofer and criado_em > interno.agora() - interval '90 days' $$;

-- A nota que os outros veem: null com menos de 5 notas
create function interno.calificacao_publica(p_chofer uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when c.n >= interno.param('estrelas_min_notas') then c.media end
    from interno.calificacao(p_chofer) c $$;

-- E1: só a passageira do apartado; fechado como subiu, sem "No me he subido"; até 24 h;
-- uma vez (repetir devolve ok com ja_avaliado, a tela agradece igual).
create function public.avaliar(p_apartado uuid, p_nota int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir('passageiro');
  a public.apartados;
begin
  if p_nota is null or p_nota not between 1 and 5 then
    return interno.erro('invalido', '{"campo":"nota"}');
  end if;
  select * into a from public.apartados where id = p_apartado and passageiro_id = v_uid;
  if not found or not interno.conta_como_viagem(a.resultado, a.subida_contestada)
     or a.fechado_em <= interno.agora() - interval '24 hours' then
    return interno.erro('estado_mudou');
  end if;
  insert into public.avaliacoes (apartado_id, chofer_id, passageiro_id, nota, criado_em)
  values (a.id, a.chofer_id, v_uid, p_nota, interno.agora())
  on conflict (apartado_id) do nothing;
  if not found then
    return interno.ok(jsonb_build_object('ja_avaliado', true));
  end if;
  perform interno.registrar_evento('estrelas_dadas', jsonb_build_object(
    'apartado_id', a.id, 'nota', p_nota), v_uid);
  return interno.ok(jsonb_build_object('ja_avaliado', false));
end $$;
revoke all on function public.avaliar(uuid, int) from public, anon, authenticated;
grant execute on function public.avaliar(uuid, int) to authenticated;

-- A E1 a mostrar agora: o último apartado dela que fechou como subiu há 10 min–24 h, sem nota.
-- "Uma vez por viagem" é do app (ele guarda que mostrou e manda `estrelas_pedidas`).
create function interno.estrelas_pendente(p_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('apartado_id', a.id, 'nome_chofer', u.primeiro_nome, 'fechado_em', a.fechado_em)
    from public.apartados a
    left join public.usuarios u on u.id = a.chofer_id
   where a.passageiro_id = p_uid
     and interno.conta_como_viagem(a.resultado, a.subida_contestada)
     and a.fechado_em between interno.agora() - interval '24 hours' and interno.agora() - interval '10 minutes'
     and not exists (select 1 from public.avaliacoes v where v.apartado_id = a.id)
   order by a.fechado_em desc
   limit 1 $$;

create or replace function interno.tipos_evento_cliente() returns text[]
language sql immutable set search_path = '' as $$
  select array['cadastro_passo', 'otp_verificado', 'permissao', 'c8_exibida', 'modelo_celular',
               'sessao_encerrada', 'destino_escolhido', 'esquina_marcada', 'cuantos_alterado',
               'proximo_aceito', 'proximo_ver_lista', 'compartir_viaje', 'push_latencia', 'reconexao',
               'estrelas_pedidas', 'estrelas_puladas'] $$;                          -- PY-315

-- ── 3. código da viagem ────────────────────────────────────────────────────────
-- "PY-" + 4 dígitos (spec P5): não é único; acha-se a viagem com data e placa (K-15)
create function interno.codigo_viagem(p_apartado uuid) returns text
language sql immutable set search_path = '' as $$
  select 'PY-' || lpad((abs(hashtext(p_apartado::text)::bigint) % 10000)::text, 4, '0') $$;

-- ── o carro, a lista, o pedido e o apartado com os sinais ──────────────────────
create or replace function interno.dados_do_carro(p_chofer uuid, p_sessao uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'chofer_id', p_chofer, 'nome_chofer', u.primeiro_nome,
    'modelo', c.modelo, 'cor', c.cor, 'placa', c.placa,
    'ponta_origem', case s.sentido when 'a' then s.ponta_b else s.ponta_a end,
    'ponta_destino', case s.sentido when 'a' then s.ponta_a else s.ponta_b end,
    'viagens', coalesce(u.viagens, 0),                                   -- PY-315
    'calificacao', interno.calificacao_publica(p_chofer))
    from public.sessoes_rodar s
    left join public.usuarios u on u.id = p_chofer
    left join public.carros c on c.chofer_id = p_chofer
   where s.id = p_sessao $$;

-- candidatos: igual ao de 20261207010218_lista_5km, com `viagens` e `calificacao` (não mudam a ordem)
drop function interno.candidatos(uuid, int, boolean);
create function interno.candidatos(p_busca uuid, p_cuantos int, p_incluir_perto boolean default false)
returns table (chofer_id uuid, sessao_id uuid, nome text, modelo text, cor text,
               ponta_origem text, ponta_destino text, livres int, distancia_m int,
               lat double precision, lng double precision, direcao text, perto boolean,
               viagens int, calificacao numeric)
language sql stable security definer set search_path = '' as $$
  with b as (select x.*, interno.ponta_canonica(x.ponta_norm) as alvo
               from public.buscas x where x.id = p_busca and x.encerrada_em is null),
  prm as (select interno.param('ping_vivo_s')               as vivo,
                 interno.param('lista_raio_max_m',  b.alvo)   as rmax,
                 interno.param('lista_raio_min_m',  b.alvo)   as rmin,
                 interno.param('aproximacao_m',     b.alvo)   as aprox,
                 interno.param('parado_na_lista_s', b.alvo)   as parado_s,
                 interno.param('lista_max_carros')          as maxc,
                 interno.param('nao_repetir_min')           as nao_rep
            from b),
  c as (
    select s.chofer_id, s.id as sessao_id, u.primeiro_nome as nome, c.modelo, c.cor,
           case s.sentido when 'a' then s.ponta_b else s.ponta_a end as ponta_origem,
           case s.sentido when 'a' then s.ponta_a else s.ponta_b end as ponta_destino,
           s.livres::int as livres, d.d0,
           extensions.st_y(pc.geo::extensions.geometry) as lat, extensions.st_x(pc.geo::extensions.geometry) as lng,
           case
             when d.tem_m2 and d.d3 - d.d1 >= prm.aprox                                  -- caiu ≥ 50 m
                  and d.d0 <= d.d1 + greatest(20, 2 * coalesce(pc.precisao_m, 10))       -- não se afasta (ruído)
                  and (pc.parado_desde is null
                       or pc.parado_desde > interno.agora() - make_interval(secs => prm.parado_s))
               then 'vem'
             when not d.tem_m2 or pc.parado_desde is not null then 'parado'
             else 'outra'
           end as direcao,
           d.d0 < prm.rmin as perto,
           u.viagens
      from b cross join prm
      join public.posicoes_chofer pc on extensions.st_dwithin(pc.geo, b.esquina, prm.rmax)   -- GiST, 5 km
      join public.sessoes_rodar s    on s.id = pc.sessao_id and s.estado = 'rodando'
      join public.usuarios u         on u.id = s.chofer_id
      join public.carros c           on c.chofer_id = s.chofer_id
     cross join lateral interno.distancias_esquina(pc, b.esquina) d
     where pc.atualizado_em > interno.agora() - make_interval(secs => prm.vivo)         -- ping < 40 s
       and not s.sem_sinal_forcado
       and not u.suspenso
       and interno.ponta_canonica(case s.sentido when 'a' then s.ponta_a_norm else s.ponta_b_norm end) = b.alvo
       and s.livres >= p_cuantos                                                       -- ¿Cuántos?
       and s.chofer_id is distinct from b.passageiro_id
       and not exists (select 1 from public.pedidos p                                  -- D-023: sem pedido aberto
                        where p.chofer_id = s.chofer_id and p.estado in ('criado', 'entregue'))
       and not exists (select 1 from public.pedidos p                                  -- D-055: No/silêncio NESTA busca
                        where p.busca_id = b.id and p.chofer_id = s.chofer_id
                          and p.estado in ('recusado', 'sem_resposta'))
       and not exists (select 1 from public.pedidos p                                  -- D-075: No há < 30 min
                        where p.passageiro_id = b.passageiro_id and p.chofer_id = s.chofer_id
                          and p.estado = 'recusado'
                          and p.respondido_em > interno.agora() - make_interval(mins => prm.nao_rep::int))
       and (p_incluir_perto or d.d0 >= prm.rmin))
  select c.chofer_id, c.sessao_id, c.nome, c.modelo, c.cor, c.ponta_origem, c.ponta_destino, c.livres,
         (case when c.d0 < 1000 then greatest(100, round(c.d0 / 100) * 100)
               else round(c.d0 / 500) * 500 end)::int,
         c.lat, c.lng, c.direcao, c.perto,
         c.viagens, interno.calificacao_publica(c.chofer_id)
    from c
   order by (c.direcao = 'vem') desc, c.d0
   limit (select maxc from prm) $$;
revoke all on function interno.candidatos(uuid, int, boolean) from public, anon, authenticated;

-- O pedido visto pelo chofer (CH2 e reapresentação do A2) ganha o contador dela
create or replace function interno.dados_a2(p public.pedidos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('esquina_nome', b.esquina_nome, 'referencia', b.referencia,
                            'cuantos', p.cuantos, 'distancia_m', p.distancia_m)
         || interno.sinais_passageira(p.passageiro_id)
    from public.buscas b where b.id = p.busca_id $$;

-- O A2 do `apartar_base` monta os dados à mão: o aviso completa com o contador dela
create or replace function interno.avisar(p_usuario uuid, p_tipo text, p_entidade uuid, p_seq bigint,
                                          p_vence_em timestamptz, p_dados jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_env jsonb;
  v_dados jsonb := coalesce(p_dados, '{}');
begin
  if p_usuario is null then return; end if;                 -- conta apagada
  if p_tipo is null or p_tipo not in ('A2','A3','A4','A5','A6','A7','A8','A9','A10','A11',
                                      'A12','A13','A14',                         -- PY-313
                                      'B1','B3a','B3b','B4','B5','B6','B7','B8','B9','B10','B11',
                                      'B12','B13') then                          -- PY-313
    raise exception 'tipo de aviso desconhecido: %', p_tipo;
  end if;
  if p_tipo = 'A2' then                                                          -- PY-315
    v_dados := v_dados || coalesce((select interno.sinais_passageira(p.passageiro_id)
                                      from public.pedidos p where p.id = p_entidade), '{}');
  end if;
  v_env := jsonb_build_object('aviso_id', gen_random_uuid(), 'tipo', p_tipo, 'entidade_id', p_entidade,
           'seq', p_seq, 'vence_em', p_vence_em, 'enviado_em', interno.agora(),
           'dados', v_dados);
  perform realtime.send(v_env, 'aviso', 'usuario:' || p_usuario, true);
  insert into public.fila_push (aviso_id, usuario_id, tipo, envelope, vence_em, criado_em)
  values ((v_env ->> 'aviso_id')::uuid, p_usuario, p_tipo, v_env, p_vence_em, interno.agora());
end $$;

-- A foto de perfil da outra parte: só enquanto o apartado não fechou (D-081, R11)
create function interno.foto_no_apartado(a public.apartados, p_de uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when a.estado <> 'fechado' then
           (select u.foto_perfil from public.usuarios u where u.id = p_de) end $$;

-- iguais aos de 20261207020000_embarque, com foto (os dois) e código (passageira)
create or replace function interno.apartado_para_chofer(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'nome', u.primeiro_nome, 'esquina_nome', a.esquina_nome, 'referencia', a.referencia,
    'puestos', a.puestos, 'estado', a.estado, 'resultado', a.resultado,
    'resposta_vencido', a.resposta_vencido, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'seq', a.seq,
    'lat', round(extensions.st_y(coalesce(a.esquina_exata, a.esquina)::extensions.geometry)::numeric, 6),
    'lng', round(extensions.st_x(coalesce(a.esquina_exata, a.esquina)::extensions.geometry)::numeric, 6),
    'embarque_ate', interno.embarque_ate(a), 'aqui_estoy_em', a.aqui_estoy_em,
    'foto', interno.foto_no_apartado(a, a.passageiro_id))                    -- PY-315
    from (select 1) _ left join public.usuarios u on u.id = a.passageiro_id $$;

create or replace function interno.apartado_para_passageiro(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'pedido_id', a.pedido_id, 'busca_id', a.busca_id, 'estado', a.estado,
    'resultado', a.resultado, 'puestos', a.puestos, 'esquina_nome', a.esquina_nome,
    'referencia', a.referencia, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'ultima_queda_em', a.ultima_queda_em,
    'ultimo_ping_em', s.ultimo_ping_em, 'aceito_em', a.aceito_em, 'fechado_em', a.fechado_em,
    'seq', a.seq, 'carro', interno.dados_do_carro(a.chofer_id, a.sessao_id),
    'embarque_ate', interno.embarque_ate(a),
    'codigo', interno.codigo_viagem(a.id),                                    -- PY-315
    'foto_chofer', interno.foto_no_apartado(a, a.chofer_id))
    from public.sessoes_rodar s where s.id = a.sessao_id $$;

revoke all on function interno.conta_como_viagem(text, boolean), interno.contar_viagem(),
  interno.sinais_passageira(uuid), interno.calificacao(uuid), interno.calificacao_publica(uuid),
  interno.estrelas_pendente(uuid), interno.codigo_viagem(uuid), interno.foto_no_apartado(public.apartados, uuid)
  from public, anon, authenticated;

-- ── 4. leitura da foto da outra parte ──────────────────────────────────────────
create or replace function public.foto_permitida(p_nome text, p_acao text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_partes text[] := string_to_array(coalesce(p_nome, ''), '/');
begin
  if v_uid is null then return false; end if;
  if p_acao = 'ler' and interno.e_admin(v_uid) then
    return true;
  end if;
  -- a própria foto de perfil aprovada (C6, D-081)
  if p_acao = 'ler' and exists (select 1 from public.usuarios u
                                 where u.id = v_uid and u.foto_perfil = p_nome) then
    return true;
  end if;
  -- a da outra parte, só com um apartado ativo entre os dois (PY-315, D-081)
  if p_acao = 'ler' and exists (
       select 1 from public.apartados a
         join public.usuarios o on o.id = case when a.passageiro_id = v_uid then a.chofer_id
                                               else a.passageiro_id end
        where (a.passageiro_id = v_uid or a.chofer_id = v_uid)
          and a.estado <> 'fechado' and o.foto_perfil = p_nome) then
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

-- ── estado_atual: E1 pendente (passageira) e calificación (chofer, C6) ─────────
create or replace function public.estado_atual(p_com_viagens boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_base jsonb := interno.estado_atual_base(p_com_viagens);
  u public.usuarios;
  cal record;
begin
  select * into u from public.usuarios where id = auth.uid();
  if u.id is null then return v_base; end if;
  select * into cal from interno.calificacao(u.id);
  return v_base || jsonb_build_object(
    'identidade', jsonb_build_object(
      'nombres', u.nombres, 'apellidos', u.apellidos, 'cedula', u.cedula_mascara,
      'tem_foto', u.foto_perfil is not null,
      'foto', u.foto_perfil),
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
                           from public.carros_pendentes p where p.chofer_id = u.id)),
    -- PY-315
    'estrelas_pendente', case when u.papel = 'passageiro' then interno.estrelas_pendente(u.id) end,
    'calificacao', case when u.papel = 'chofer' then jsonb_build_object(
                     'media', case when cal.n >= interno.param('estrelas_min_notas') then cal.media end,
                     'n', cal.n) end);
end $$;

-- ── 5. reportar: "Manejó mal" e "No era la persona de la foto" (passageira) ───
alter table public.reports
  drop constraint reports_motivo_check,
  add constraint reports_motivo_check check (motivo in
    ('me_tratou_mal', 'letreiro_falso', 'carro_nao_confere', 'marcou_que_subi', 'outro',
     'manejo_mal', 'nao_era_a_pessoa'));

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
       when 'passageiro' then array['me_tratou_mal', 'letreiro_falso', 'carro_nao_confere', 'marcou_que_subi',
                                    'manejo_mal', 'nao_era_a_pessoa', 'outro']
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
    update public.apartados set subida_contestada = true where id = a.id;   -- sem estrelas e sem contar viagem
  end if;
  perform interno.registrar_evento('report_criado', jsonb_build_object(
    'report_id', v_id, 'motivo', p_motivo, 'apartado_id', a.id, 'contra_usuario_id', v_contra), v_uid);
  return interno.ok(jsonb_build_object('report_id', v_id));
end $$;
