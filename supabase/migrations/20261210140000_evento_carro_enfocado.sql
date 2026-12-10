-- D-100 · evento carro_enfocado: a passageira tocou num cartão da P3 e o mapa pôs o carro
-- em foco. Mede se o foco é usado (e se vem antes de apartar). Só a posição do cartão na
-- lista e a direção do carro; nunca coordenadas nem ids. Não conta como mapa_gesto.

create or replace function interno.tipos_evento_cliente() returns text[]
language sql immutable set search_path = '' as $$
  select array['cadastro_passo', 'otp_verificado', 'permissao', 'c8_exibida', 'modelo_celular',
               'sessao_encerrada', 'destino_escolhido', 'esquina_marcada', 'cuantos_alterado',
               'proximo_aceito', 'proximo_ver_lista', 'compartir_viaje', 'push_latencia', 'reconexao',
               'estrelas_pedidas', 'estrelas_puladas', 'mapa_gesto', 'carro_enfocado'] $$;

create or replace function interno.dados_evento_cliente(p_tipo text, p_dados jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case p_tipo
    -- D-097: só a tela e o estado em que o dedo mexeu no mapa; nunca coordenadas
    when 'mapa_gesto' then
      case when p_dados ->> 'tela' in ('p2', 'p3', 'p5')
                and coalesce(p_dados ->> 'estado', '') ~ '^[a-z_]{1,20}$'
           then jsonb_build_object('tela', p_dados ->> 'tela', 'estado', p_dados ->> 'estado') end
    -- D-100: posição do cartão (0 = o primeiro, até 7) e direção do carro
    when 'carro_enfocado' then
      case when jsonb_typeof(p_dados -> 'posicao') = 'number'
                and (p_dados ->> 'posicao') ~ '^[0-7]$'
                and p_dados ->> 'direcao' in ('vem', 'outra', 'parado')
           then jsonb_build_object('posicao', (p_dados ->> 'posicao')::int,
                                   'direcao', p_dados ->> 'direcao') end
    else p_dados
  end $$;

revoke all on function interno.tipos_evento_cliente(), interno.dados_evento_cliente(text, jsonb)
  from public, anon, authenticated;
