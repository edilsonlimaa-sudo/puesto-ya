-- K-13 · calificaciones bajas (spec §8; D-047, D-083; PY-315). Copiar para o Studio do `prod`
-- como snippet "K13 calificaciones bajas".
-- Choferes com média < 3,5 e 5+ notas nos últimos 90 dias, com os reports contra eles
-- (inclui "Manejó mal") e as faltas ao lado. Nada é automático: quem decide é o fundador
-- (falar com o chofer por WhatsApp; suspender pela K4 se for o caso).

with cal as (
  select chofer_id, round(avg(nota), 1) as media, count(*) as notas,
         count(*) filter (where nota <= 2) as notas_1_2
    from public.avaliacoes
   where criado_em > now() - interval '90 days'
   group by chofer_id
  having count(*) >= 5 and avg(nota) < 3.5
)
select u.telefone, u.primeiro_nome, c.modelo || ' ' || c.cor || ' · ' || c.placa as carro,
       cal.media, cal.notas, cal.notas_1_2, u.viagens,
       (select count(*) from public.reports r
         where r.contra_usuario_id = u.id and r.criado_em > now() - interval '90 days') as reports,
       (select string_agg(r.motivo, ', ' order by r.criado_em desc) from public.reports r
         where r.contra_usuario_id = u.id and r.criado_em > now() - interval '90 days') as motivos,
       (select count(*) from public.reports r
         where r.contra_usuario_id = u.id and r.motivo = 'manejo_mal'
           and r.criado_em > now() - interval '90 days') as manejo_mal,
       (select coalesce(sum(f.quantidade), 0) from public.faltas f
         where f.usuario_id = u.id and not f.desconsiderada
           and f.criado_em > now() - interval '90 days') as faltas,
       u.suspenso
  from cal
  join public.usuarios u on u.id = cal.chofer_id
  left join public.carros c on c.chofer_id = u.id
 order by cal.media, cal.notas desc;
