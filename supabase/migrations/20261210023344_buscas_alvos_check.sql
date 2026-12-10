-- PY-341 · busca com até 3 alvos: o check de buscas.alvos (arq §2.5) como estava aceitava busca
-- ABERTA com alvos = null, porque cardinality(null) deixa a expressão nula e um check nulo passa.
-- Agora: null só nas encerradas; aberta ou não, se houver alvos, 1 a 3 no formato '<uuid>_<a|b>'.
alter table public.buscas drop constraint buscas_alvos_check;
alter table public.buscas add constraint buscas_alvos_check check (
  case when alvos is null then encerrada_em is not null
       else cardinality(alvos) between 1 and 3
            and array_to_string(alvos, ' ') ~ '^[0-9a-f-]{36}_[ab]( [0-9a-f-]{36}_[ab]){0,2}$' end);
