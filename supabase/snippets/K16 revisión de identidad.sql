-- K-16 · revisión de identidad (spec §8.1; D-080, D-084; PY-318). Copiar para o Studio do
-- `prod` como snippet "K16 revisión de identidad". Meta: decidir cada envio em menos de 24 h.
--
-- PASSO 1 · A fila. Rode só esta consulta. O mais antigo vem em cima; `atrasada` = passou de 18 h.
select verificacao_id, tipo, tentativa, enviado, horas_na_fila, atrasada,
       nombres, apellidos, cedula, nacimiento, edad, gesto_pedido,
       carro, carro_actual, declaracion_c4, motivos_anteriores, carpeta, fotos, foto_perfil_actual, telefone
  from painel.verificacoes_pendentes;

-- PASSO 2 · As fotos. No Studio: Storage → bucket `verificacao` → pasta da coluna `carpeta`
-- (usuario_id / verificacao_id). Abra cada foto ali mesmo; não baixe para o computador.
--
-- PASSO 3 · O checklist (aprovar só com tudo certo):
--   Cuenta nueva (todas):
--     [ ] nome e número da cédula na foto batem com `nombres`, `apellidos` e `cedula`
--     [ ] o rosto da selfie é o da foto da cédula
--     [ ] o gesto da selfie é o `gesto_pedido`
--     [ ] 18 anos ou mais pela cédula (`edad`)
--     [ ] a foto de perfil é a mesma pessoa, rosto visível
--   Cuenta nueva · Chofer, além disso:
--     [ ] a licença está no mesmo nome da cédula e a foto é a mesma pessoa
--     [ ] a licença não está vencida (o grado não se anota em lugar nenhum)
--     [ ] carro e placa da foto batem com `carro`
--   Carro nuevo: [ ] carro e placa da foto batem com `carro` (o atual está em `carro_actual`)
--   Foto nueva:  [ ] a foto nova é a mesma pessoa da `foto_perfil_actual`, rosto visível
--
-- PASSO 4 · A decisão. Cole o `verificacao_id` e rode UMA das linhas.
--   Aprovar: cifra a cédula, apaga as fotos de documento (fica só a de perfil) e avisa a pessoa.
select painel.aprobar('cole-o-verificacao_id-aqui');
--   Rejeitar: um ou mais motivos fixos, sem texto livre:
--     cedula · selfie · datos · licencia (chofer) · placa (chofer, carro nuevo) · perfil
--   Apaga as fotos rejeitadas e avisa. Na 3ª rejeição de uma conta, bloqueia e apaga todas.
select painel.rechazar('cole-o-verificacao_id-aqui', 'selfie', 'perfil');
-- O resultado mostra `resultado` (aprobada / rechazada / bloqueada). Se vier `erro`:
--   estado_mudou = já foi decidida (ou não está mais em revisão); invalido + motivos = motivo errado.

-- EXTRAS
-- Conta bloqueada, depois de falar com a pessoa pelo WhatsApp: volta para o começo (V1).
select painel.dar_otro_intento((select id from public.usuarios where telefone = '+58414XXXXXXX'));
-- Conta de teste do revisor da Play (só contas `teste`): aprovada sem fotos.
select painel.aprobar_prueba((select id from public.usuarios where telefone = '+58414XXXXXXX'));
