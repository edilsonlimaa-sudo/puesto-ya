-- K-6 · juntar grafía (D-090; arq §4.9, §11.2; PY-342). Copiar para o Studio do `prod` como
-- snippet "K6 juntar grafía". Substitui os apelidos de ponta (saíram).
-- 1) Pares de trayectos parecidos (a ≤ 20 km), com o destino sugerido (o de mais choferes em
--    30 dias) e o `invertido` sugerido (true = a ordem das pontas é a contrária).
select * from painel.k6_trayectos_parecidos;

-- 2) Conferido o par, copie o `sql_k6` da linha e rode. Quem decide origem, destino e
--    invertido é você. A origem passa a apontar para o destino; choferes, sessões, buscas
--    abertas e parâmetros vão junto; ninguém recebe aviso. Não tem desfazer automático.
-- select painel.unir_trayectos('…origem…', '…destino…', false);
