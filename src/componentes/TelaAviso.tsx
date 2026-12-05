// Molde da C8 (spec C8): título, texto e ações, centrado na tela.
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { cor, espaco, texto } from "./tema";

export function TelaAviso({
  titulo,
  texto: corpo,
  children,
}: {
  titulo: string;
  texto: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={s.tela}>
      <View style={s.meio}>
        <Text style={s.titulo}>{titulo}</Text>
        <Text style={s.corpo}>{corpo}</Text>
      </View>
      <View style={s.acoes}>{children}</View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco, padding: espaco.margem },
  meio: { flex: 1, justifyContent: "center", gap: espaco.s3 },
  titulo: { ...texto.h1, color: cor.preto },
  corpo: { ...texto.lead, color: cor.cinza500 },
  acoes: { gap: espaco.s3, paddingBottom: espaco.s4 },
});
