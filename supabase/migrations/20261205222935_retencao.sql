-- PY-138 · retenção diária (arq §2.8, §5; D-019; spec §7.2). No ar antes do primeiro dado de testador.
-- 03:00 em Caracas = 07:00 UTC (o pg_cron roda em GMT). O `limpar-cron` (de hora em hora) já veio no PY-024.
-- `reports` entra na retenção junto com a tabela, no PY-200.

create function interno.reter_dados() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_agora timestamptz := interno.agora();
  v_30 timestamptz := v_agora - interval '30 days';
  v_90 timestamptz := v_agora - interval '90 days';
  v_2  timestamptz := v_agora - interval '2 days';
begin
  -- 90 dias: apaga (buscas leva pedidos, apartados e faltas em cascata)
  delete from public.buscas where criada_em < v_90;
  delete from public.sessoes_rodar where estado = 'fora' and terminou_em < v_90;
  delete from public.eventos where ts < v_90;

  -- 30 dias: esquina a ~220 m, sem nome nem referência
  update public.buscas
     set esquina = extensions.st_snaptogrid(esquina::extensions.geometry, 0.002)::extensions.geography,
         esquina_nome = null, referencia = null, arredondada = true
   where criada_em < v_30 and not arredondada;
  update public.apartados a
     set esquina = extensions.st_snaptogrid(a.esquina::extensions.geometry, 0.002)::extensions.geography,
         esquina_nome = null, referencia = null
   where a.aceito_em < v_30 and (a.esquina_nome is not null or a.referencia is not null);
  update public.eventos e
     set dados = (e.dados - 'nome') || jsonb_build_object(
           'lat', round((e.dados ->> 'lat')::numeric, 3),
           'lng', round((e.dados ->> 'lng')::numeric, 3),
           'arredondado', true)
   where e.tipo = 'esquina_marcada' and e.ts < v_30 and not (e.dados ? 'arredondado')
     and jsonb_typeof(e.dados -> 'lat') = 'number' and jsonb_typeof(e.dados -> 'lng') = 'number';

  -- 2 dias: filas
  delete from public.fila_push where criado_em < v_2;
  delete from public.otp_envios where criado_em < v_2;
end $$;
revoke all on function interno.reter_dados() from public, anon, authenticated;

select cron.schedule('retencao', '0 7 * * *', $cron$select interno.reter_dados()$cron$);
