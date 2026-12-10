-- D-102: o celular do chofer tem 30 s para avisar que o pedido chegou (era 5). Só depois
-- disso o pedido cai como sem_recibo. O A2 usa o expira_em do pedido como vence_em, então
-- o TTL do push no FCM também passa a 30 s. A resposta continua em recibo + 60 + 5 s (D-096).
-- Num banco novo a tabela ainda está vazia aqui e o seed já entra com 30.

update public.parametros set valor = 30,
       descricao = 'Sem recibo do celular do chofer nesse prazo, o pedido cai (D-028; 30 s pela D-102)'
 where chave = 'recibo_pedido_s';
