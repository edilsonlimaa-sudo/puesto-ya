-- PY-043 · Função nova nasce fechada em qualquer esquema (arq §3, §12.1)
-- O Postgres dá EXECUTE a PUBLIC em toda função nova. O revoke "in schema public"
-- do PY-041 não tira isso: default privileges por esquema só somam aos globais.
-- Por isso o revoke é global, para as funções criadas por postgres (migrações e Studio).
-- Cada RPC ganha `grant execute` explícito e entra na lista permitida do seguranca_test.sql.
alter default privileges for role postgres revoke execute on functions from public;
