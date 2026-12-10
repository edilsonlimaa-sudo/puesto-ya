// CH3, parado: folha "¿Con qué letrero sigues?" (spec CH3; D-094; PY-352). Os outros
// trayectos dele; escolhido um, "¿Hacia dónde vas ahora?" com as duas pontas e
// [Rodar con este letrero] · [Volver]. Ninguém cria nem edita trayecto rodando (isso é a
// CH1a, com ele fora). Quem decide se pode é o servidor (`atualizar_rodar('trayecto')`).
import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import type { MeuTrayecto, Sentido } from "@/api/tipos";
import { pontasDoSentido } from "@/api/trayectos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { cor, espaco } from "@/componentes/tema";
import { t } from "@/textos/es";

import { CartaoTrayecto } from "./EtiquetaTrayecto";

const tx = t.chofer.ch3.cambiarTrayecto;

interface Props {
  visivel: boolean;
  /** os outros trayectos dele (sem o atual) */
  trayectos: MeuTrayecto[];
  /** troca; devolve a frase de erro para mostrar aqui, ou null (a folha fecha quem chamou) */
  aoTrocar: (id: string, sentido: Sentido) => Promise<string | null>;
  onFechar: () => void;
}

export function FolhaTrocarTrayecto(p: Props) {
  return (
    <Modal
      transparent
      visible={p.visivel}
      animationType="fade"
      onRequestClose={p.onFechar}
    >
      {/* montada só aberta: cada vez que abre, começa do zero */}
      {p.visivel && <Conteudo {...p} />}
    </Modal>
  );
}

function Conteudo({ trayectos, aoTrocar, onFechar }: Props) {
  // com um só, ele já vem marcado
  const [escolhido, setEscolhido] = useState<string | null>(() =>
    trayectos.length === 1 ? (trayectos[0]?.id ?? null) : null,
  );
  const [sentido, setSentido] = useState<Sentido | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const trayecto = trayectos.find((x) => x.id === escolhido) ?? null;

  async function rodar() {
    if (!trayecto || !sentido) return;
    setErro(null);
    setErro(await aoTrocar(trayecto.id, sentido));
  }

  return (
    <View style={s.fundo}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onFechar}
        accessibilityLabel="Cerrar"
      />
      <View style={s.folha} testID="ch3-folha-trayecto">
        <ScrollView
          contentContainerStyle={s.conteudo}
          bounces={false}
          style={s.rolagem}
        >
          <Text style={s.titulo} accessibilityRole="header">
            {tx.titulo}
          </Text>
          <View style={s.lista} accessibilityRole="radiogroup">
            {trayectos.map((x) => (
              <CartaoTrayecto
                key={x.id}
                testID={`ch3-trayecto-${x.id}`}
                trayecto={x}
                marcado={x.id === escolhido}
                pequena
                fundo={cor.noite3}
                aoTocar={() => {
                  if (x.id !== escolhido) setSentido(null);
                  setEscolhido(x.id);
                  setErro(null);
                }}
              />
            ))}
          </View>

          {trayecto && (
            <>
              <Text style={s.pergunta}>{tx.sentido}</Text>
              <View style={s.seg} accessibilityRole="radiogroup">
                {(["a", "b"] as const).map((sn) => {
                  const on = sentido === sn;
                  return (
                    <Pressable
                      key={sn}
                      testID={`ch3-trayecto-sentido-${sn}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      onPress={() => setSentido(sn)}
                      style={[s.segItem, on && s.segOn]}
                    >
                      <Text
                        numberOfLines={2}
                        style={[s.segTexto, on && { color: cor.preto }]}
                      >
                        {`→ ${pontasDoSentido(trayecto, sn).destino}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {erro && (
            <Text style={s.erro} accessibilityRole="alert">
              {erro}
            </Text>
          )}
        </ScrollView>

        <View style={s.botoes}>
          <BotaoAcao
            testID="ch3-rodar-con-este"
            titulo={tx.rodar}
            variante="chofer"
            escuro
            desligado={!trayecto || !sentido}
            avisoSemSinal={t.geral.semSinal}
            onPress={rodar}
          />
          <Pressable
            testID="ch3-trayecto-volver"
            accessibilityRole="button"
            onPress={onFechar}
            style={({ pressed }) => [s.volver, pressed && { opacity: 0.8 }]}
          >
            <Text style={s.volverTexto}>{tx.volver}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fundo: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  folha: {
    maxHeight: "92%",
    backgroundColor: cor.noite2,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    paddingTop: espaco.s8,
    paddingBottom: espaco.s6,
  },
  rolagem: { flexGrow: 0 },
  conteudo: { paddingHorizontal: espaco.margem, gap: 12 },
  titulo: {
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -1.2,
    color: cor.branco,
  },
  lista: { gap: 10, marginTop: 6 },
  pergunta: {
    marginTop: 12,
    fontSize: 17,
    fontWeight: "600",
    color: cor.noiteTexto2,
  },
  seg: {
    flexDirection: "row",
    gap: 6,
    padding: 6,
    borderRadius: 22,
    backgroundColor: cor.noite,
  },
  segItem: {
    flex: 1,
    minHeight: 56,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  segOn: { backgroundColor: cor.amarelo },
  segTexto: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
    color: cor.branco,
  },
  erro: { fontSize: 16, fontWeight: "600", color: "#FF8A8F" },
  botoes: { gap: 12, paddingHorizontal: espaco.margem, marginTop: espaco.s4 },
  volver: {
    height: 62,
    borderRadius: 24,
    backgroundColor: cor.noite3,
    alignItems: "center",
    justifyContent: "center",
  },
  volverTexto: { fontSize: 21, fontWeight: "700", color: cor.branco },
});
