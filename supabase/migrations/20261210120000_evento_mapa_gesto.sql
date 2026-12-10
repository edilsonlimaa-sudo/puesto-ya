-- PY-360 · evento mapa_gesto (D-097; rodadas/13-resultado.md): a métrica do time de mapa é
-- "quantas vezes a pessoa precisou mexer no mapa por espera". O app manda um por gesto que
-- tira o mapa de seguir, com a tela e o estado; nunca coordenadas nem ids.

create or replace function interno.tipos_evento_cliente() returns text[]
language sql immutable set search_path = '' as $$
  select array['cadastro_passo', 'otp_verificado', 'permissao', 'c8_exibida', 'modelo_celular',
               'sessao_encerrada', 'trayecto_escolhido', 'oferta_vazia', 'seguir_alterado',
               'link_trayecto_compartilhado', 'trayecto_ya_existe_aceito', 'esquina_marcada',
               'cuantos_alterado', 'proximo_aceito', 'proximo_ver_lista', 'compartir_viaje',
               'push_latencia', 'reconexao', 'estrelas_pedidas', 'estrelas_puladas', 'mapa_gesto'] $$;

-- Dados aceitos de um evento do app: os tipos dos trayectos levam só as chaves do contrato
-- (o resto é descartado); null = evento recusado.
create or replace function interno.dados_evento_cliente(p_tipo text, p_dados jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case p_tipo
    -- sem id de trayecto e sem distinguir seguido de "Lo de siempre"
    when 'trayecto_escolhido' then
      case when jsonb_typeof(p_dados -> 'n_alvos') = 'number' and (p_dados ->> 'n_alvos') in ('1', '2', '3')
                and p_dados ->> 'origem' in ('tus_trayectos', 'lista', 'filtro', 'link')
           then jsonb_build_object('n_alvos', (p_dados ->> 'n_alvos')::int, 'origem', p_dados ->> 'origem') end
    -- só a célula: nunca o texto do filtro
    when 'oferta_vazia' then
      case when coalesce(p_dados ->> 'celula', '') ~ '^[0-9a-z]{1,12}$'
           then jsonb_build_object('celula', p_dados ->> 'celula') end
    -- só +1 / −1, sem id
    when 'seguir_alterado' then
      case when jsonb_typeof(p_dados -> 'delta') = 'number' and (p_dados ->> 'delta') in ('1', '-1')
           then jsonb_build_object('delta', (p_dados ->> 'delta')::int) end
    when 'link_trayecto_compartilhado' then
      case when coalesce(p_dados ->> 'trayecto_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then jsonb_build_object('trayecto_id', p_dados ->> 'trayecto_id') else '{}'::jsonb end
    when 'trayecto_ya_existe_aceito' then
      case when coalesce(p_dados ->> 'trayecto_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then jsonb_build_object('trayecto_id', p_dados ->> 'trayecto_id') end
    -- D-097: só a tela e o estado em que o dedo mexeu no mapa; nunca coordenadas
    when 'mapa_gesto' then
      case when p_dados ->> 'tela' in ('p2', 'p3', 'p5')
                and coalesce(p_dados ->> 'estado', '') ~ '^[a-z_]{1,20}$'
           then jsonb_build_object('tela', p_dados ->> 'tela', 'estado', p_dados ->> 'estado') end
    else p_dados
  end $$;
