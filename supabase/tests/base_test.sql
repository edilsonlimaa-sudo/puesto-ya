BEGIN;
SELECT plan(1);

-- Fumaça: o banco local responde e o esquema public existe.
-- Os testes de verdade (segurança, pedido, apartado, D-036…) chegam com as migrações.
SELECT has_schema('public');

SELECT * FROM finish();
ROLLBACK;
