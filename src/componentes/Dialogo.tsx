// Diálogo de confirmação ("¿Cancelar el pedido?", "¿Cerrar sesión?", "¿Borrar tu cuenta?").
// O primeiro botão é o principal. Voltar do Android fecha (onFechar).
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { BotaoAcao, type VarianteBotao } from "./BotaoAcao";
import { cor, espaco, raio, texto } from "./tema";

export interface BotaoDialogo {
  titulo: string;
  onPress: () => unknown;
  variante?: VarianteBotao;
  /** Só fecha o diálogo, sem chamar o servidor (ex.: "Cancelar"). */
  local?: boolean;
}

interface Props {
  visivel: boolean;
  titulo: string;
  texto?: string;
  botoes: BotaoDialogo[];
  onFechar: () => void;
}

export function Dialogo({
  visivel,
  titulo,
  texto: corpo,
  botoes,
  onFechar,
}: Props) {
  return (
    <Modal
      transparent
      visible={visivel}
      animationType="fade"
      onRequestClose={onFechar}
    >
      <Pressable style={s.fundo} onPress={onFechar} accessibilityLabel="Cerrar">
        <Pressable style={s.caixa} accessibilityRole="none" onPress={() => {}}>
          <Text style={s.titulo}>{titulo}</Text>
          {corpo ? <Text style={s.corpo}>{corpo}</Text> : null}
          <View style={s.botoes}>
            {botoes.map((b, i) =>
              b.local ? (
                <Pressable
                  key={b.titulo}
                  onPress={b.onPress}
                  style={s.local}
                  accessibilityRole="button"
                >
                  <Text style={s.localTexto}>{b.titulo}</Text>
                </Pressable>
              ) : (
                <BotaoAcao
                  key={b.titulo}
                  titulo={b.titulo}
                  onPress={b.onPress}
                  variante={b.variante ?? (i === 0 ? "primario" : "secundario")}
                />
              ),
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: espaco.margem,
  },
  caixa: {
    backgroundColor: cor.branco,
    borderRadius: raio.lg,
    padding: espaco.s6,
    gap: espaco.s3,
  },
  titulo: { ...texto.h2, color: cor.preto },
  corpo: { ...texto.corpo, color: cor.cinza500 },
  botoes: { gap: espaco.s3, marginTop: espaco.s3 },
  local: { height: 48, alignItems: "center", justifyContent: "center" },
  localTexto: { fontSize: 19, fontWeight: "700", color: cor.preto },
});
