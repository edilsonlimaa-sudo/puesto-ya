// Assentos grandes da CH3: "Tú" fixo + um quadrado por puesto (ch3-rodando.png).
// Libre (tracejado amarelo) → toca e monta; Ocupado → toca e baixa.
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icone } from "@/componentes/Icone";
import { cor } from "@/componentes/tema";
import { t } from "@/textos/es";

import { fileiras, type TipoAssento } from "./assentos";

interface Props {
  assentos: TipoAssento[];
  desligado: boolean;
  /** índice na lista de assentos (sem o "Tú") */
  aoTocar: (indice: number) => void;
}

export function GradeAssentos({ assentos, desligado, aoTocar }: Props) {
  const tx = t.chofer.ch3;
  return (
    <View style={s.carro}>
      <View style={s.parabrisa} />
      {fileiras(assentos).map((linha, i) => (
        <View key={i} style={s.linha}>
          {linha.map((a, j) => {
            if (a === null) return <View key={j} style={s.vao} />;
            if (a === "tu")
              return (
                <View key={j} style={[s.assento, s.tu]}>
                  <Icone nome="volante" cor={cor.noiteTexto2} tamanho={26} />
                  <Text style={s.tuTexto}>{tx.tu}</Text>
                </View>
              );
            const rotulo =
              a === "livre"
                ? tx.libre
                : a === "ocupado"
                  ? tx.ocupado
                  : tx.apartado;
            return (
              <Pressable
                key={j}
                testID={`ch3-assento-${a}`}
                accessibilityRole="button"
                accessibilityLabel={rotulo}
                accessibilityState={{ disabled: desligado }}
                disabled={desligado || a === "apartado"}
                onPress={() => aoTocar(i === 0 ? 0 : 1 + (i - 1) * 3 + j)}
                style={({ pressed }) => [
                  s.assento,
                  s[a],
                  desligado && s.desligado,
                  pressed && s.apertado,
                ]}
              >
                <Text style={[s.rotulo, s[`${a}Texto`]]} numberOfLines={1}>
                  {rotulo}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  carro: {
    backgroundColor: cor.noite2,
    borderRadius: 32,
    padding: 14,
    paddingTop: 10,
    gap: 10,
  },
  parabrisa: {
    height: 10,
    borderRadius: 5,
    backgroundColor: cor.noite3,
    marginHorizontal: 28,
    marginBottom: 4,
  },
  linha: { flexDirection: "row", gap: 10 },
  vao: { flex: 1 },
  assento: {
    flex: 1,
    height: 80,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  tu: { borderWidth: 2, borderColor: cor.noite3 },
  tuTexto: { fontSize: 22, fontWeight: "800", color: cor.noiteTexto2 },
  livre: {
    borderWidth: 3,
    borderStyle: "dashed",
    borderColor: cor.amarelo,
  },
  ocupado: { backgroundColor: cor.noite3 },
  apartado: { backgroundColor: cor.amarelo },
  rotulo: { fontSize: 20, fontWeight: "800" },
  livreTexto: { color: cor.amarelo },
  ocupadoTexto: { color: cor.branco },
  apartadoTexto: { color: cor.preto, fontSize: 17 },
  desligado: { opacity: 0.45 },
  apertado: { opacity: 0.75 },
});
