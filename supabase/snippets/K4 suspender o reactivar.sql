-- K-4 · suspender / reactivar (spec §8; PY-222). Copiar para o Studio do `prod` como
-- snippet "K4 suspender / reactivar".
-- Antes de suspender um chofer, falar com ele por WhatsApp (spec §8).
-- Efeito: a próxima chamada do app recebe PY001 e vai à C8 ("suspendida"); se ele está
-- rodando, o próximo ping encerra a sessão com motivo `suspenso` e o GPS para.

-- 1) Troque o telefone (+58…) e o motivo, e rode. Para reativar, use false e motivo null.
update public.usuarios
   set suspenso = true,
       motivo_suspensao = 'escreva o motivo aqui'
 where telefone = '+58414XXXXXXX'
returning telefone, primeiro_nome, papel, suspenso, motivo_suspensao;
