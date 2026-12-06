import { useEstado } from "@/api/consultas";
import { GuardaRota } from "@/componentes/GuardaRota";
import { useCicloRodar } from "@/servicos/rodar";

export default function Layout() {
  // Religa o envio ao reabrir com a sessão rodando (PY-065); desliga se acabou.
  useCicloRodar(useEstado().data?.sessao);
  return <GuardaRota escuro />;
}
