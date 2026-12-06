// Entrada do app (arq §7.2, §9.1): as tasks de fundo são definidas ANTES do expo-router,
// para existirem também quando o Android sobe só o JS (app morto, push chegando).
import "./src/servicos/avisoFundo";
import "expo-router/entry";
