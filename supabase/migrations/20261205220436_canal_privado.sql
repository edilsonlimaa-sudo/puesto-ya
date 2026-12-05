-- PY-110 (parte do servidor) · canal privado `usuario:{id}` (arq §3, §6.1; D-057)
-- Cada usuário só escuta o próprio canal. Sem política de INSERT: só o banco publica
-- (`realtime.send`, como postgres). O Realtime confere a assinatura fazendo um SELECT
-- em realtime.messages com `realtime.topic` = o canal pedido.
create policy "escuta o proprio canal" on realtime.messages
  for select to authenticated
  using ( (select realtime.topic()) = 'usuario:' || (select auth.uid())::text );
