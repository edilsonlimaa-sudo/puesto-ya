// Placa amarela da CH1 com os dois campos do letreiro (kit v4 `.placa-y`).
// Fora da edição a ponta aparece em maiúsculas, como no letreiro do carro; tocar edita.
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { cor } from "@/componentes/tema";

import { type Campo, MAX_PONTA, tamanhoPonta } from "./letreiro";

interface PropsPonta {
  campo: Campo;
  valor: string;
  placeholder: string;
  editando: boolean;
  aoEditar: (c: Campo) => void;
  aoMudar: (c: Campo, t: string) => void;
  aoSair: (c: Campo) => void;
}

function Ponta({
  campo,
  valor,
  placeholder,
  editando,
  aoEditar,
  aoMudar,
  aoSair,
}: PropsPonta) {
  if (!editando && valor.trim() !== "") {
    return (
      <Pressable
        testID={`ch1-ponta-${campo}`}
        accessibilityRole="button"
        accessibilityLabel={valor}
        onPress={() => aoEditar(campo)}
        style={s.ponta}
      >
        <Text
          numberOfLines={1}
          style={[s.pontaTexto, { fontSize: tamanhoPonta(valor) }]}
        >
          {valor.trim().toLocaleUpperCase("es")}
        </Text>
      </Pressable>
    );
  }
  return (
    <View style={s.ponta}>
      <TextInput
        testID={`ch1-campo-${campo}`}
        value={valor}
        placeholder={placeholder}
        placeholderTextColor="rgba(22,24,29,0.5)"
        onChangeText={(t) => aoMudar(campo, t)}
        onFocus={() => aoEditar(campo)}
        onBlur={() => aoSair(campo)}
        autoFocus={editando}
        autoCapitalize="words"
        autoCorrect={false}
        // deixa passar um a mais, para a frase "Muy largo" aparecer (spec CH1)
        maxLength={MAX_PONTA + 10}
        returnKeyType="done"
        style={s.campo}
      />
    </View>
  );
}

interface Props {
  pontaA: string;
  pontaB: string;
  placeholderA: string;
  placeholderB: string;
  editando: Campo | null;
  aoEditar: (c: Campo) => void;
  aoMudar: (c: Campo, t: string) => void;
  aoSair: (c: Campo) => void;
}

export function PlacaLetreiro(p: Props) {
  const comum = { aoEditar: p.aoEditar, aoMudar: p.aoMudar, aoSair: p.aoSair };
  return (
    <View style={s.placa}>
      <View style={s.filete} pointerEvents="none" />
      <Ponta
        campo="a"
        valor={p.pontaA}
        placeholder={p.placeholderA}
        editando={p.editando === "a"}
        {...comum}
      />
      <View style={s.sep}>
        <View style={s.tracejado} />
        <Text style={s.setas}>⇄</Text>
      </View>
      <Ponta
        campo="b"
        valor={p.pontaB}
        placeholder={p.placeholderB}
        editando={p.editando === "b"}
        {...comum}
      />
    </View>
  );
}

const s = StyleSheet.create({
  placa: {
    marginTop: 22,
    backgroundColor: cor.amarelo,
    borderRadius: 22,
    paddingVertical: 10,
    paddingHorizontal: 14,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  filete: {
    position: "absolute",
    top: 7,
    left: 7,
    right: 7,
    bottom: 7,
    borderWidth: 2,
    borderColor: "#9C7C00",
    borderRadius: 16,
  },
  ponta: { height: 66, justifyContent: "center", paddingHorizontal: 14 },
  pontaTexto: {
    fontWeight: "900",
    color: cor.preto,
    letterSpacing: -0.5,
  },
  campo: {
    fontSize: 17,
    fontWeight: "600",
    color: cor.preto,
    paddingVertical: 8,
  },
  sep: {
    marginHorizontal: 14,
    height: 2,
    justifyContent: "center",
  },
  tracejado: {
    borderTopWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(22,24,29,0.25)",
  },
  setas: {
    position: "absolute",
    right: 8,
    top: -14,
    width: 30,
    height: 30,
    lineHeight: 30,
    textAlign: "center",
    backgroundColor: cor.amarelo,
    fontSize: 18,
    fontWeight: "700",
    color: cor.preto,
  },
});
