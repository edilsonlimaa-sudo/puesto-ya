-- PY-332 (D-087): a CH2 dentro do app mostra um mapa com o carro e a esquina do pedido.
-- O pedido visto pelo chofer passa a levar a esquina da busca, já na grade de ~55 m
-- (D-058): é a mesma esquina que ele lê em texto, nunca o GPS dela (R11, D-019).
-- O push A2 (`dados_a2`) não muda: a notificação continua só com texto.
create or replace function interno.pedido_para_chofer(p public.pedidos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select interno.dados_a2(p) || jsonb_build_object(
    'id', p.id, 'estado', p.estado, 'expira_em', p.expira_em, 'recibo_em', p.recibo_em,
    'repostado', p.repostado_em is not null, 'seq', p.seq,
    'lat', (select round(extensions.st_y(b.esquina::extensions.geometry)::numeric, 6)
              from public.buscas b where b.id = p.busca_id),
    'lng', (select round(extensions.st_x(b.esquina::extensions.geometry)::numeric, 6)
              from public.buscas b where b.id = p.busca_id)) $$;
revoke all on function interno.pedido_para_chofer(public.pedidos) from public, anon, authenticated;
