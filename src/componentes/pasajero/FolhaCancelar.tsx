// Folha "¿Por qué cancelas?" da P5 (p5-cancelar.png; D-049): [Ya no lo necesito]
// [José no llegó] [Volver], em todos os estados ativos. Quem decide se "José no llegó"
// conta falta é o servidor (a trava de D-049), pelo momento do toque.
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotaoAcao } from "@/componentes/BotaoAcao";
import { t } from "@/textos/es";

import { cor, espaco, raio } from "../tema";

const tx = t.pasajero.p5;

export type MotivoCancelar = "nao_preciso" | "nao_chegou";

export function FolhaCancelar({
  visivel,
  nome,
  onEscolher,
  onFechar,
}: {
  visivel: boolean;
  nome: string;
  onEscolher: (m: MotivoCancelar) => unknown;
  onFechar: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      visible={visivel}
      animationType="slide"
      onRequestClose={onFechar}
    >
      <Pressable style={s.fundo} onPress={onFechar} accessibilityLabel="Cerrar">
        <Pressable
          style={[s.folha, { paddingBottom: insets.bottom + 18 }]}
          accessibilityRole="none"
          onPress={() => {}}
        >
          <View style={s.alca} />
          <Text style={s.titulo}>{tx.porQueCancelas}</Text>
          <View style={s.opcoes}>
            <BotaoAcao
              testID="p5-cancelar-nao-preciso"
              titulo={tx.yaNoLoNecesito}
              variante="secundario"
              onPress={() => onEscolher("nao_preciso")}
              estilo={s.opcao}
            />
            <BotaoAcao
              testID="p5-cancelar-nao-chegou"
              titulo={tx.noLlego(nome)}
              variante="secundario"
              onPress={() => onEscolher("nao_chegou")}
              estilo={s.opcao}
            />
            <Pressable
              onPress={onFechar}
              style={s.volver}
              accessibilityRole="button"
            >
              <Text style={s.volverTexto}>{tx.volver}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  folha: {
    backgroundColor: cor.branco,
    borderTopLeftRadius: raio.lg,
    borderTopRightRadius: raio.lg,
    paddingHorizontal: espaco.margem,
    paddingTop: 8,
  },
  alca: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: cor.cinza200,
  },
  titulo: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -1,
    color: cor.preto,
    marginTop: 24,
  },
  opcoes: { gap: 14, marginTop: 22 },
  opcao: {
    height: 64,
    borderRadius: 22,
    alignItems: "flex-start",
    paddingHorizontal: 22,
  },
  volver: { height: 60, alignItems: "center", justifyContent: "center" },
  volverTexto: { fontSize: 19, fontWeight: "700", color: cor.cinza700 },
});
