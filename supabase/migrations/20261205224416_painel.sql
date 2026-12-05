-- PY-221 · views do Studio antes do lançamento: K-1, K-8, K-11 e faltas_chofer (D-049) (arq §11.2; spec §8; D-060)
-- PY-223 · saúde mínima (arq §11.3; D-060)
-- Todas excluem `usuarios.teste`; as que têm pessoa trazem a coluna `testador` para filtrar
-- (`where testador` = só o teste fechado). Horas e semanas no fuso de Caracas.
-- Só o dono (Studio) lê: painel continua fechado para anon e authenticated.

-- ── K-1 reports pendientes ────────────────────────────────────────────────
create view painel.k1_reports_pendientes as
select r.criado_em, r.motivo, r.texto,
       au.primeiro_nome as autor_nome, au.papel as autor_papel, au.telefone as autor_telefone,
       co.primeiro_nome as contra_nome, co.telefone as contra_telefone, ca.placa as contra_placa,
       r.apartado_id, r.id as report_id,
       coalesce(au.testador, false) or coalesce(co.testador, false) as testador
  from public.reports r
  left join public.usuarios au on au.id = r.autor_id
  left join public.usuarios co on co.id = r.contra_usuario_id
  left join public.carros ca on ca.chofer_id = r.contra_usuario_id
 where not r.revisado
   and not coalesce(au.teste, false) and not coalesce(co.teste, false)
 order by r.criado_em;

-- ── "José no llegó": a regra de D-049 (usada pela K-3) ─────────────────────
-- Conta falta do chofer se, no toque: distância ≥ menor + 100 m, ou trocou de sentido,
-- ou estava sem ping há mais de 2 min. A ≤ 150 m da esquina é sinal fraco (avenida paralela).
create view painel.faltas_chofer as
select a.fechado_em, a.id as apartado_id, a.chofer_id,
       ch.primeiro_nome as chofer_nome, ch.telefone as chofer_telefone, ca.placa,
       a.dist_no_toque_m, a.menor_distancia_m, a.trocou_sentido, a.ping_idade_no_toque_s,
       coalesce(a.dist_no_toque_m >= a.menor_distancia_m + 100, false)
         or a.trocou_sentido
         or coalesce(a.ping_idade_no_toque_s > 120, false) as conta_falta,
       coalesce(a.menor_distancia_m <= 150, false) as sinal_fraco,
       s.gps_simulado,
       coalesce(ch.testador, false) or coalesce(pa.testador, false) as testador
  from public.apartados a
  left join public.usuarios ch on ch.id = a.chofer_id
  left join public.usuarios pa on pa.id = a.passageiro_id
  left join public.carros ca on ca.chofer_id = a.chofer_id
  left join public.sessoes_rodar s on s.id = a.sessao_id
 where a.resultado = 'nao_chegou'
   and not coalesce(ch.teste, false) and not coalesce(pa.teste, false);

-- ── K-8 liquidez por celda y franja (1 h) ─────────────────────────────────
create view painel.k8_liquidez as
with
  carros as (
    select celula, date_trunc('hour', foto_em at time zone 'America/Caracas') as hora,
           round(avg(carros_rodando), 1) as carros_rodando_media, max(carros_rodando) as carros_rodando_max
      from public.liquidez group by 1, 2),
  bus as (
    select extensions.st_geohash(b.esquina::extensions.geometry, 6) as celula,
           date_trunc('hour', b.criada_em at time zone 'America/Caracas') as hora, count(*) as buscas
      from public.buscas b left join public.usuarios u on u.id = b.passageiro_id
     where not coalesce(u.teste, false) group by 1, 2),
  ped as (
    select extensions.st_geohash(b.esquina::extensions.geometry, 6) as celula,
           date_trunc('hour', p.criado_em at time zone 'America/Caracas') as hora, count(*) as pedidos
      from public.pedidos p join public.buscas b on b.id = p.busca_id
      left join public.usuarios u on u.id = p.passageiro_id
     where not coalesce(u.teste, false) group by 1, 2),
  apa as (
    select extensions.st_geohash(a.esquina::extensions.geometry, 6) as celula,
           date_trunc('hour', a.aceito_em at time zone 'America/Caracas') as hora,
           count(*) as apartados,
           count(*) filter (where a.resultado in ('subiu_chofer', 'subiu_passageiro')) as subidas
      from public.apartados a left join public.usuarios u on u.id = a.passageiro_id
     where not coalesce(u.teste, false) group by 1, 2),
  listas as (
    select e.dados ->> 'celula' as celula, date_trunc('hour', e.ts at time zone 'America/Caracas') as hora,
           count(*) as listas, count(*) filter (where (e.dados ->> 'vazia')::boolean) as listas_vazias
      from public.eventos e left join public.usuarios u on u.id = e.usuario_id
     where e.tipo = 'lista_exibida' and not coalesce(u.teste, false) group by 1, 2)
select coalesce(c.celula, b.celula, p.celula, a.celula, l.celula) as celula,
       coalesce(c.hora, b.hora, p.hora, a.hora, l.hora) as hora_caracas,
       coalesce(c.carros_rodando_media, 0) as carros_rodando_media,
       coalesce(c.carros_rodando_max, 0) as carros_rodando_max,
       coalesce(b.buscas, 0) as buscas, coalesce(p.pedidos, 0) as pedidos,
       coalesce(a.apartados, 0) as apartados, coalesce(a.subidas, 0) as subidas,
       case when coalesce(l.listas, 0) > 0 then round(100.0 * l.listas_vazias / l.listas) end as pct_listas_vazias
  from carros c
  full join bus b on b.celula = c.celula and b.hora = c.hora
  full join ped p on p.celula = coalesce(c.celula, b.celula) and p.hora = coalesce(c.hora, b.hora)
  full join apa a on a.celula = coalesce(c.celula, b.celula, p.celula) and a.hora = coalesce(c.hora, b.hora, p.hora)
  full join listas l on l.celula = coalesce(c.celula, b.celula, p.celula, a.celula)
                    and l.hora = coalesce(c.hora, b.hora, p.hora, a.hora);

-- ── K-11 viajes y respuestas, por semana ──────────────────────────────────
create view painel.k11_viajes as
with
  ped as (
    select date_trunc('week', p.criado_em at time zone 'America/Caracas')::date as semana,
           coalesce(up.testador, false) or coalesce(uc.testador, false) as testador,
           count(*) as pedidos,
           count(*) filter (where p.estado = 'aceito') as si,
           count(*) filter (where p.estado in ('recusado', 'sem_puestos')) as no,
           count(*) filter (where p.estado in ('sem_resposta', 'sem_recibo')) as sem_resposta,
           count(*) filter (where p.repostado_em is not null) as repostados,
           count(*) filter (where p.repostado_em is not null
                              and p.estado in ('aceito', 'recusado', 'sem_puestos')) as repostados_respondidos
      from public.pedidos p
      left join public.usuarios up on up.id = p.passageiro_id
      left join public.usuarios uc on uc.id = p.chofer_id
     where not coalesce(up.teste, false) and not coalesce(uc.teste, false)
       and p.estado not in ('criado', 'entregue')
     group by 1, 2),
  apa as (
    select date_trunc('week', a.aceito_em at time zone 'America/Caracas')::date as semana,
           coalesce(up.testador, false) or coalesce(uc.testador, false) as testador,
           count(*) filter (where a.estado = 'fechado') as apartados_fechados,
           count(*) filter (where a.resultado in ('subiu_chofer', 'subiu_passageiro')) as subidas,
           percentile_cont(0.5) within group (order by extract(epoch from a.fechado_em - a.aceito_em))
             filter (where a.resultado in ('subiu_chofer', 'subiu_passageiro')) as espera_mediana_s
      from public.apartados a
      left join public.usuarios up on up.id = a.passageiro_id
      left join public.usuarios uc on uc.id = a.chofer_id
     where not coalesce(up.teste, false) and not coalesce(uc.teste, false)
     group by 1, 2)
select coalesce(p.semana, a.semana) as semana, coalesce(p.testador, a.testador) as testador,
       coalesce(p.pedidos, 0) as pedidos,
       round(100.0 * p.si / nullif(p.pedidos, 0)) as pct_si,
       round(100.0 * p.no / nullif(p.pedidos, 0)) as pct_no,
       round(100.0 * p.sem_resposta / nullif(p.pedidos, 0)) as pct_sem_resposta,
       round(100.0 * p.repostados_respondidos / nullif(p.repostados, 0)) as pct_repostados_respondidos,
       coalesce(a.apartados_fechados, 0) as apartados_fechados,
       round(100.0 * a.subidas / nullif(a.apartados_fechados, 0)) as pct_subida,
       round(a.espera_mediana_s::numeric) as espera_mediana_s
  from ped p full join apa a on a.semana = p.semana and a.testador = p.testador
 order by 1 desc, 2;

-- ── Saúde mínima (PY-223): uma linha ──────────────────────────────────────
create view painel.saude as
select
  (select count(*) from cron.job_run_details d
    where d.status = 'failed' and d.start_time > now() - interval '1 hour') as cron_falhas_1h,
  (select max(d.end_time) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
    where j.jobname = 'vencer-prazos' and d.status = 'succeeded') as vencer_prazos_ultimo_ok,
  (select count(*) from public.eventos e
    where e.tipo = 'cron_erro' and e.ts > interno.agora() - interval '1 hour') as cron_erro_1h,
  (select count(*) from public.fila_push f
    where f.enviado_em is null and f.erro is null and f.vence_em > interno.agora()
      and f.criado_em < interno.agora() - interval '10 seconds') as push_parados,
  (select count(*) from public.fila_push f
    where f.erro is not null and f.criado_em > interno.agora() - interval '1 hour') as push_erro_1h,
  (select count(*) from public.sessoes_rodar s join public.usuarios u on u.id = s.chofer_id
    where s.estado = 'rodando' and not u.teste) as rodando_agora,
  (select count(*) from public.fila_push f
    where f.tipo = 'A11' and f.criado_em > interno.agora() - interval '1 hour') as a11_1h,
  (select count(*) from public.otp_envios o
    where o.estado = 'enviado' and o.criado_em > interno.agora() - interval '1 hour') as sms_1h,
  (select coalesce((select c.valor::int from public.config c where c.chave = 'sms_teto_hora'), 150)) as sms_teto_hora;

revoke all on all tables in schema painel from public, anon, authenticated;
