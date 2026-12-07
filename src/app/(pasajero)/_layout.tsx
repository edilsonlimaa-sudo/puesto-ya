import { StyleSheet, View } from "react-native";

import { FaixaRevisao } from "@/componentes/cadastro/FaixaRevisao";
import { GuardaRota } from "@/componentes/GuardaRota";

export default function Layout() {
  // A faixa da revisão (D-080) fica acima da pilha, só na P1.
  return (
    <View style={s.tela}>
      <FaixaRevisao />
      <GuardaRota />
    </View>
  );
}

const s = StyleSheet.create({ tela: { flex: 1 } });
