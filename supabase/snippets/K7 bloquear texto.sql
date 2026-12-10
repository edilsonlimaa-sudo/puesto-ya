-- K-7 · bloquear texto e ocultar trayecto (D-044, D-094 item 3; arq §4.8, §4.9; PY-342).
-- Copiar para o Studio do `prod` como snippet "K7 bloquear texto".

-- 1) Palavra bloqueada. so_trayecto = true vale só no nome do trayecto (ex.: "cooperativa",
--    legítima numa referência); false vale também em nome, carro, referência e esquina.
-- insert into public.textos_bloqueados (texto, so_trayecto) values ('…', true);

-- 2) Ocultar um trayecto ("Quitamos nombres ofensivos, datos personales o precios"): some da P1,
--    do "¿Es uno de estos?", do link e das listas dos choferes. Quem está rodando nele continua
--    até acabar. Pelo id unido, oculta o canônico.
-- select painel.ocultar_trayecto('…uuid…');

-- 3) Reverter: os choferes entram de novo pelo "¿Es uno de estos?".
-- update public.trayectos set oculto = false where id = '…uuid…';
