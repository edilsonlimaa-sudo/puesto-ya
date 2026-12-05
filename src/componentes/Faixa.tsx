// Aviso dentro da tela (kit v4 `.banner`): "Volviste. Sigues rodando.", motivos da P3 etc.
import type { ReactNode } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";

import { cor } from "./tema";

export type TipoFaixa = "aviso" | "info" | "erro" | "escuro";

interface Props {
  texto: string;
  tipo?: TipoFaixa;
  icone?: ReactNode;
  estilo?: ViewStyle;
}

const fundo: Record<TipoFaixa, string> = {
  aviso: cor.faixaAviso,
  info: cor.azulClaro,
  erro: cor.faixaErro,
  escuro: cor.noite3,
};

export function Faixa({ texto, tipo = "aviso", icone, estilo }: Props) {
  return (
    <View
      accessibilityRole="alert"
      style={[s.caixa, { backgroundColor: fundo[tipo] }, estilo]}
    >
      {icone}
      <Text style={[s.texto, tipo === "escuro" && { color: cor.branco }]}>
        {texto}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  caixa: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
  },
  texto: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    color: cor.preto,
  },
});
