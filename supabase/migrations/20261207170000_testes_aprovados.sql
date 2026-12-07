-- PY-316a · Ajudante de teste: contas já aprovadas por padrão (D-080).
-- Com `verificacao_obrigatoria` = 1 no banco local (trilha Cadastro, e na nuvem depois do
-- PY-330), os testes de pedido e de rodar não podem depender do parâmetro. Quem testa a
-- verificação passa p_verificacao => 'sem_enviar'.
drop function testes.usuario(uuid, text, text);

create function testes.usuario(p_uid uuid, p_papel text, p_nome text default null,
                               p_verificacao text default 'aprobada') returns uuid
language plpgsql set search_path = '' as $$
begin
  insert into auth.users (id, phone, aud, role)
  values (p_uid, '58416' || lpad((abs(hashtextextended(p_uid::text, 0)) % 10000000)::text, 7, '0'),
          'authenticated', 'authenticated');
  perform testes.chamar(p_uid, format('select public.salvar_perfil(%L, %L, true)',
                        coalesce(p_nome, case p_papel when 'chofer' then 'José' else 'María' end), p_papel));
  if p_papel = 'chofer' then
    perform testes.chamar(p_uid, $q$ select public.salvar_carro('Corsa', 'gris', 'AB123CD', 4, true) $q$);
  end if;
  update public.usuarios set verificacao = p_verificacao where id = p_uid;
  return p_uid;
end $$;
revoke all on function testes.usuario(uuid, text, text, text) from public, anon, authenticated;
