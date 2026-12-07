-- PY-308 (D-076): o mapa da CH3 mostra o pino de quem apartou. O apartado visto pelo
-- chofer passa a levar a esquina do apartado (a da busca, na grade de ~55 m, D-058).
-- O pino exato depois do Sí entra com o modo embarque (D-077, PY-309).
create or replace function interno.apartado_para_chofer(a public.apartados) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'nome', u.primeiro_nome, 'esquina_nome', a.esquina_nome, 'referencia', a.referencia,
    'puestos', a.puestos, 'estado', a.estado, 'resultado', a.resultado,
    'resposta_vencido', a.resposta_vencido, 'distancia_m', a.distancia_atual_m,
    'tolerancia_fim', a.tolerancia_fim, 'seq', a.seq,
    'lat', round(extensions.st_y(a.esquina::extensions.geometry)::numeric, 6),
    'lng', round(extensions.st_x(a.esquina::extensions.geometry)::numeric, 6))
    from (select 1) _ left join public.usuarios u on u.id = a.passageiro_id $$;
