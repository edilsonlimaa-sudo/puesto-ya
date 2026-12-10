-- D-103 fase 2 · Demanda por ruta e sentido.
-- A passageira escolhe a ruta e o sentido (mesmo sem carro perto), marca a esquina e
-- fica na P3: essa busca aberta, com a P3 consultada há pouco, é "gente esperando".
-- O chofer vê, no catálogo, quantas pessoas esperam em cada sentido de cada ruta.
-- Só contagens: nunca quem, nem a esquina.
--   1. parâmetro demanda_janela_s (10 min);
--   2. rutas_catalogo ganha esperando_a / esperando_b e põe as com demanda primeiro.

insert into public.parametros (chave, valor, minimo, maximo, descricao) values
  ('demanda_janela_s', 600, 60, 3600,
   'Busca aberta com a P3 consultada há até isto conta como gente esperando na ruta (D-103)');

-- Esperando numa ruta: busca aberta com o letreiro inteiro (origem e destino), P3
-- consultada dentro da janela e sem apartado em andamento.
create function interno.esperando_na_ruta(p_canon_1 text, p_canon_2 text, p_hacia text)
returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int
    from public.buscas b
   where b.encerrada_em is null
     and b.origem_norm is not null
     and least(b.ponta_norm, b.origem_norm) = p_canon_1
     and greatest(b.ponta_norm, b.origem_norm) = p_canon_2
     and b.ponta_norm = p_hacia
     and b.ultima_consulta_em > interno.agora() - make_interval(secs => interno.param('demanda_janela_s'))
     and not exists (select 1 from public.apartados a
                      where a.busca_id = b.id and a.estado <> 'fechado')
$$;
revoke all on function interno.esperando_na_ruta(text, text, text) from public, anon, authenticated;

-- ── rutas_catalogo ────────────────────────────────────────────────────────
-- Ordem: as com gente esperando primeiro, depois as mais usadas em 14 dias, depois o
-- nome. `esperando_a` = indo para ponta_a; `esperando_b` = indo para ponta_b.
create or replace function public.rutas_catalogo() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := interno.exigir(null);
  v_agora timestamptz := interno.agora();
begin
  return interno.ok(jsonb_build_object('rutas', coalesce((
    select jsonb_agg(interno.ruta_json(x.r, x.rodando)
                     || jsonb_build_object('esperando_a', x.esp_a, 'esperando_b', x.esp_b)
                     order by x.esp_a + x.esp_b desc, x.usos desc, (x.r).ponta_a, (x.r).ponta_b)
      from (
        select r as r,
               (select count(*)::int
                  from public.sessoes_rodar s
                 where s.estado = 'rodando'
                   and s.chofer_id is distinct from v_uid
                   and least(s.ponta_a_norm, s.ponta_b_norm) = r.canon_1
                   and greatest(s.ponta_a_norm, s.ponta_b_norm) = r.canon_2
                   and s.ultimo_ping_em > v_agora - make_interval(secs => interno.param('ping_vivo_s'))) as rodando,
               (select count(*)::int
                  from public.sessoes_rodar s
                 where least(s.ponta_a_norm, s.ponta_b_norm) = r.canon_1
                   and greatest(s.ponta_a_norm, s.ponta_b_norm) = r.canon_2
                   and s.iniciou_em >= v_agora - interval '14 days') as usos,
               interno.esperando_na_ruta(r.canon_1, r.canon_2, interno.ponta_canonica(r.ponta_a)) as esp_a,
               interno.esperando_na_ruta(r.canon_1, r.canon_2, interno.ponta_canonica(r.ponta_b)) as esp_b
          from public.rutas r) x), '[]'::jsonb)));
end $$;
