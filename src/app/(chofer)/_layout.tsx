import { StyleSheet, View } from "react-native";

import { useEstado } from "@/api/consultas";
import { FaixaRevisao } from "@/componentes/cadastro/FaixaRevisao";
import { GuardaRota } from "@/componentes/GuardaRota";
import { useCicloRodar } from "@/servicos/rodar";

export default function Layout() {
  // Religa o envio ao reabrir com a sessão rodando (PY-065); desliga se acabou.
  useCicloRodar(useEstado().data?.sessao);
  // A faixa da revisão (D-080) fica acima da pilha, só na CH1.
  return (
    <View style={s.tela}>
      <FaixaRevisao escuro />
      <GuardaRota escuro />
    </View>
  );
}

const s = StyleSheet.create({ tela: { flex: 1 } });
