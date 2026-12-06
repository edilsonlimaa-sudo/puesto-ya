// Folha escura de baixo da CH3 (ch3-menu-apartado.png, ch3-se-monto-maria.png):
// pergunta grande em branco, botão principal amarelo. Voltar do Android fecha.
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { BotaoAcao } from "@/componentes/BotaoAcao";
import { cor, espaco } from "@/componentes/tema";

export interface BotaoFolha {
  titulo: string;
  onPress: () => unknown;
  /** amarelo; os outros são cinza-escuros */
  principal?: boolean;
  /** só fecha, sem servidor ([Volver], [No] das perguntas da tela) */
  local?: boolean;
  testID?: string;
}

interface Props {
  visivel: boolean;
  /** linha pequena acima da pergunta ("Se cerró el apartado de María.") */
  apoio?: string;
  titulo: string;
  botoes: BotaoFolha[];
  /** botões lado a lado ([No] [Sí]); sem isso, um embaixo do outro */
  ladoALado?: boolean;
  onFechar: () => void;
}

export function FolhaChofer({
  visivel,
  apoio,
  titulo,
  botoes,
  ladoALado,
  onFechar,
}: Props) {
  return (
    <Modal
      transparent
      visible={visivel}
      animationType="fade"
      onRequestClose={onFechar}
    >
      <View style={s.fundo}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onFechar}
          accessibilityLabel="Cerrar"
        />
        <View style={s.folha}>
          {apoio ? <Text style={s.apoio}>{apoio}</Text> : null}
          <Text style={s.titulo}>{titulo}</Text>
          <View style={[s.botoes, ladoALado && s.lado]}>
            {botoes.map((b) =>
              b.local ? (
                <Pressable
                  key={b.titulo}
                  testID={b.testID}
                  accessibilityRole="button"
                  onPress={b.onPress}
                  style={({ pressed }) => [
                    s.local,
                    ladoALado && s.botaoLado,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text style={s.localTexto}>{b.titulo}</Text>
                </Pressable>
              ) : (
                <BotaoAcao
                  key={b.titulo}
                  testID={b.testID}
                  titulo={b.titulo}
                  onPress={b.onPress}
                  escuro
                  // cinza cheio pede uma variante da base; por ora, contorno escuro
                  variante={b.principal ? "chofer" : "contorno"}
                  estilo={ladoALado ? s.botaoLado : undefined}
                />
              ),
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fundo: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  folha: {
    backgroundColor: cor.noite2,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    padding: espaco.margem,
    paddingTop: espaco.s8,
    paddingBottom: espaco.s8,
    gap: 10,
  },
  apoio: { fontSize: 18, color: cor.noiteTexto2 },
  titulo: {
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -1.2,
    color: cor.branco,
  },
  botoes: { gap: 12, marginTop: espaco.s4 },
  lado: { flexDirection: "row-reverse" },
  local: {
    height: 62,
    borderRadius: 24,
    backgroundColor: cor.noite3,
    alignItems: "center",
    justifyContent: "center",
  },
  localTexto: { fontSize: 21, fontWeight: "700", color: cor.branco },
  botaoLado: { flex: 1 },
});
