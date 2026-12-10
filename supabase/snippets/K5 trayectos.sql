-- K-5 · trayectos (era "letreros (14 días)"; D-090, D-094; arq §11.2; PY-342). Copiar para o
-- Studio do `prod` como snippet "K5 trayectos".
-- Por trayecto canônico: pontas, "Pasa por", criação, último uso, oculto, choferes na lista,
-- sessões e choferes distintos em 14 e 30 dias, buscas com esse alvo em 14 dias e fusões
-- recebidas. Só contagens: nem aqui aparece quem está em qual trayecto (D-094 item 2).
select * from painel.k5_trayectos;

-- Só quando houver abuso a investigar: quem criou (some depois de 90 dias, §2.8).
-- select t.ponta_a, t.ponta_b, t.pasa_por, u.telefone, u.primeiro_nome
--   from public.trayectos t left join public.usuarios u on u.id = t.criado_por
--  where t.id = '…uuid…';
