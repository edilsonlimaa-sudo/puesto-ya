import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLocal } from "@/estado/store";
import { salvarSimulacao } from "@/servicos/localizacao";
import { LINHAS_SIMULADAS } from "@/servicos/linhasSimuladas";
import { iniciarSimulacao, pausar, retomar } from "@/servicos/simulacao";

// Ferramenta de desenvolvimento: só existe com AMBIENTE=local (o _layout não monta
// este componente fora dele). Por isso os textos ficam aqui, fora de src/textos.

/**
 * Etiqueta pequena no canto, só com AMBIENTE=local, para nunca confundir com o app
 * de verdade (D-064). Tocar abre a posição simulada do chofer (PY-304).
 */
export function SeloLocal() {
  const insets = useSafeAreaInsets();
  const sim = useLocal((s) => s.simulacao);
  const [aberto, setAberto] = useState(false);

  const rotulo = sim
    ? `LOCAL · SIM${sim.pausadoEm !== null ? " · PARADO" : ""}`
    : "LOCAL";

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Posición simulada"
        onPress={() => setAberto(true)}
        hitSlop={8}
        style={[estilos.selo, { top: insets.top + 4 }]}
      >
        <Text style={estilos.texto}>{rotulo}</Text>
      </Pressable>

      <Modal
        visible={aberto}
        transparent
        animationType="fade"
        onRequestClose={() => setAberto(false)}
      >
        <Pressable style={estilos.fundo} onPress={() => setAberto(false)}>
          <Pressable style={estilos.painel} onPress={() => {}}>
            <Text style={estilos.titulo}>Posición simulada (solo local)</Text>

            <Opcao
              rotulo="GPS real"
              marcado={sim === null}
              onPress={() => void salvarSimulacao(null)}
            />
            {LINHAS_SIMULADAS.map((l) => (
              <Opcao
                key={l.id}
                rotulo={l.nome}
                marcado={sim?.linha === l.id}
                onPress={() =>
                  void salvarSimulacao(iniciarSimulacao(l.id, Date.now()))
                }
              />
            ))}

            {sim && (
              <Pressable
                accessibilityRole="button"
                style={estilos.botao}
                onPress={() =>
                  void salvarSimulacao(
                    sim.pausadoEm === null
                      ? pausar(sim, Date.now())
                      : retomar(sim, Date.now()),
                  )
                }
              >
                <Text style={estilos.botaoTexto}>
                  {sim.pausadoEm === null
                    ? "Detener el carro"
                    : "Seguir andando"}
                </Text>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              style={[estilos.botao, estilos.botaoSecundario]}
              onPress={() => setAberto(false)}
            >
              <Text style={[estilos.botaoTexto, estilos.botaoTextoSecundario]}>
                Cerrar
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function Opcao(p: { rotulo: string; marcado: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: p.marcado }}
      onPress={p.onPress}
      style={estilos.opcao}
    >
      <View style={[estilos.radio, p.marcado && estilos.radioMarcado]} />
      <Text style={estilos.opcaoTexto}>{p.rotulo}</Text>
    </Pressable>
  );
}

const VERMELHO = "#C62828";

const estilos = StyleSheet.create({
  selo: {
    position: "absolute",
    right: 6,
    backgroundColor: VERMELHO,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    opacity: 0.85,
    zIndex: 9999,
  },
  texto: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  fundo: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 24,
  },
  painel: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    gap: 4,
    borderTopWidth: 4,
    borderTopColor: VERMELHO,
  },
  titulo: { fontSize: 16, fontWeight: "700", marginBottom: 8, color: "#111" },
  opcao: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: "#888",
  },
  radioMarcado: { borderColor: VERMELHO, backgroundColor: VERMELHO },
  opcaoTexto: { fontSize: 15, color: "#111" },
  botao: {
    marginTop: 8,
    backgroundColor: VERMELHO,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  botaoSecundario: { backgroundColor: "transparent" },
  botaoTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  botaoTextoSecundario: { color: VERMELHO },
});
