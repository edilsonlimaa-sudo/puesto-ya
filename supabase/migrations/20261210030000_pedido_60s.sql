-- D-096: o chofer tem 60 s para responder ao pedido (era 20) e a folga da resposta
-- sobe para 5 s (era 3), para a volta lenta em 3G. O prazo passa a recibo + 60 + 5 s.
-- Só troca o valor global; sobrescritas por trayecto (parametros_trayecto) ficam como estão.
-- Num banco novo a tabela ainda está vazia aqui e o seed já entra com 60 e 5.

update public.parametros set valor = 60,
       descricao = 'Prazo do chofer para responder (D-028; 60 s pela D-096). Aceita sobrescrita por trayecto'
 where chave = 'pedido_resposta_s';
update public.parametros set valor = 5,
       descricao = 'Folga da resposta (D-028; 5 s pela D-096)'
 where chave = 'pedido_folga_s';
