// Botão de toda ação que chama o servidor (D-060, R7).
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";

import { useLocal } from "@/estado/store";

import { estadoBotao } from "./estadoBotao";
import { cor, raio } from "./tema";

export type VarianteBotao =
  | "primario"
  | "chofer"
  | "secundario"
  | "contorno"
  /** [Lleno] da CH3: texto branco e contorno amarelo, no fundo escuro (ch3-rodando) */
  | "contornoChofer"
  /** secundário no fundo escuro: cinza cheio e texto branco ([Cambiar a …], .screen--dark .btn--secondary) */
  | "secundarioChofer"
  /** contorno cinza e texto branco no fundo escuro ([No estaba], ch3-no-aparece) */
  | "contornoNoite"
  | "texto"
  | "perigo";

interface Props {
  titulo: string;
  /** Pode ser assíncrona: o botão fica desligado até ela terminar. */
  onPress: () => unknown;
  variante?: VarianteBotao;
  desligado?: boolean;
  /** Texto enquanto a ação corre (ex.: "Enviando…" na C1); sem ele, um indicador. */
  tituloOcupado?: string;
  /** Ação só no aparelho (ex.: [Listo] da C5): não desliga sem sinal. */
  local?: boolean;
  /** Fundo escuro (telas do chofer). */
  escuro?: boolean;
  /**
   * Sem sinal (PY-190): sem valor = "Sin señal. Intenta otra vez."; texto = o da tela;
   * null = nada embaixo do botão (a tela mostra o próprio aviso, com `useSemSinal`).
   */
  avisoSemSinal?: string | null;
  /** Texto à esquerda, como nas opções de uma folha ("¿Por qué cancelas?", p5-cancelar). */
  alinharEsquerda?: boolean;
  /** Meia largura (D-087: [Espero un poco más] [No estaba] lado a lado): letra menor,
   *  até 2 linhas centradas. */
  meio?: boolean;
  estilo?: ViewStyle;
  testID?: string;
}

/** true sem sinal (NetInfo respondeu e não há internet): para a tela mostrar o próprio aviso. */
export function useSemSinal(): boolean {
  return useLocal((s) => s.online === false);
}

export function BotaoAcao({
  titulo,
  onPress,
  variante = "primario",
  desligado,
  tituloOcupado,
  local,
  escuro,
  avisoSemSinal,
  alinharEsquerda,
  meio,
  estilo,
  testID,
}: Props) {
  const online = useLocal((s) => s.online);
  const [ocupado, setOcupado] = useState(false);
  const { ativo, aviso } = estadoBotao({
    online: local ? true : online,
    ocupado,
    desligado,
    avisoSemSinal,
  });

  const tocar = async () => {
    if (!ativo) return;
    setOcupado(true);
    try {
      await onPress();
    } finally {
      setOcupado(false);
    }
  };

  const v = variantes[variante];
  const corTexto = variante === "contorno" && escuro ? cor.branco : v.texto;
  return (
    <View style={estilo}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ disabled: !ativo, busy: ocupado }}
        disabled={!ativo}
        onPress={tocar}
        style={({ pressed }) => [
          s.base,
          v.caixa,
          alinharEsquerda && s.esquerda,
          meio && s.meio,
          variante === "contorno" && { borderColor: corTexto },
          !ativo && s.desligado,
          pressed && s.apertado,
        ]}
      >
        {ocupado && !tituloOcupado ? (
          <ActivityIndicator color={corTexto} />
        ) : (
          <Text
            style={[
              s.titulo,
              { color: corTexto },
              variante === "chofer" && s.tituloChofer,
              meio && s.tituloMeio,
            ]}
            numberOfLines={meio ? 2 : undefined}
          >
            {ocupado && tituloOcupado ? tituloOcupado : titulo}
          </Text>
        )}
      </Pressable>
      {aviso && (
        <Text style={[s.aviso, escuro && { color: cor.noiteTexto2 }]}>
          {aviso}
        </Text>
      )}
    </View>
  );
}

const variantes: Record<VarianteBotao, { caixa: ViewStyle; texto: string }> = {
  primario: { caixa: { backgroundColor: cor.azul }, texto: cor.branco },
  chofer: {
    caixa: { backgroundColor: cor.amarelo, height: 62, borderRadius: 24 },
    texto: cor.preto,
  },
  secundario: { caixa: { backgroundColor: cor.cinza100 }, texto: cor.preto },
  contorno: { caixa: { borderWidth: 2 }, texto: cor.preto },
  contornoChofer: {
    caixa: { borderWidth: 2, borderColor: cor.amarelo },
    texto: cor.branco,
  },
  secundarioChofer: {
    caixa: { backgroundColor: cor.noite3 },
    texto: cor.branco,
  },
  contornoNoite: {
    caixa: { borderWidth: 2, borderColor: cor.noiteLinha },
    texto: cor.branco,
  },
  texto: { caixa: { height: 48 }, texto: cor.azul },
  perigo: { caixa: { height: 48 }, texto: cor.vermelho },
};

const s = StyleSheet.create({
  base: {
    height: 56,
    borderRadius: raio.md,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  esquerda: { alignItems: "flex-start" },
  titulo: { fontSize: 19, fontWeight: "700" },
  tituloChofer: { fontSize: 21 },
  meio: { paddingHorizontal: 10 },
  tituloMeio: { fontSize: 17, lineHeight: 21, textAlign: "center" },
  desligado: { opacity: 0.38 },
  apertado: { opacity: 0.8 },
  aviso: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "500",
    color: cor.cinza500,
    textAlign: "center",
  },
});
