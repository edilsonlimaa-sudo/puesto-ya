// Os três avisos da câmera (spec V1): antes do diálogo do sistema, negada e não abre.
// Na V1 aparecem no lugar do [Empezar]; nas câmeras V2–V6, se a permissão sumiu no meio.
import { StyleSheet, Text, View } from "react-native";

import { abrirAjustesCamera } from "@/servicos/camera";
import { t } from "@/textos/es";

import { BotaoAcao, type VarianteBotao } from "../BotaoAcao";
import { cor, espaco, texto } from "../tema";

export type TipoAvisoCamera = "pedir" | "negada" | "naoAbre";

export function AvisoCamera({
  tipo,
  aoPermitir,
  aoReintentar,
  variante = "primario",
  escuro,
}: {
  tipo: TipoAvisoCamera;
  aoPermitir: () => unknown;
  aoReintentar: () => unknown;
  variante?: VarianteBotao;
  escuro?: boolean;
}) {
  const v1 = t.verificacao.v1;
  const frase =
    tipo === "pedir"
      ? v1.camaraAntes
      : tipo === "negada"
        ? v1.camaraNegada
        : v1.camaraNaoAbre;
  return (
    <View style={s.caixa}>
      <Text
        style={[s.frase, escuro && { color: cor.branco }]}
        accessibilityRole="alert"
      >
        {frase}
      </Text>
      {tipo === "pedir" && (
        <BotaoAcao
          testID="v-permitir"
          titulo={v1.permitir}
          variante={variante}
          local
          onPress={aoPermitir}
        />
      )}
      {tipo === "negada" && (
        <BotaoAcao
          testID="v-ajustes"
          titulo={v1.abrirAjustes}
          variante={variante}
          local
          onPress={abrirAjustesCamera}
        />
      )}
      {tipo === "naoAbre" && (
        <BotaoAcao
          testID="v-reintentar"
          titulo={v1.reintentar}
          variante={variante}
          local
          onPress={aoReintentar}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  caixa: { gap: espaco.s4 },
  frase: { ...texto.lead, color: cor.preto, textAlign: "center" },
});
