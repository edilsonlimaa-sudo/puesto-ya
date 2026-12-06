// CH3 · Rodando. Provisória até o PY-068: só a faixa da reabertura (PY-065) e o
// [Dejar de rodar] sem confirmação, para exercitar o rodar.ts.
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BotaoAcao } from "@/componentes/BotaoAcao";
import { EmConstrucao } from "@/componentes/EmConstrucao";
import { Faixa } from "@/componentes/Faixa";
import { cor, espaco } from "@/componentes/tema";
import { pararRodar, useVolviste } from "@/servicos/rodar";
import { t } from "@/textos/es";

export default function CH3() {
  const volviste = useVolviste((s) => s.volviste);
  return (
    <SafeAreaView style={s.tela}>
      {volviste && (
        <Faixa texto={t.chofer.ch3.volviste} tipo="escuro" estilo={s.faixa} />
      )}
      <View style={s.meio}>
        <EmConstrucao codigo="CH3 · Rodando" escuro />
      </View>
      <BotaoAcao
        testID="ch3-dejar"
        titulo={t.chofer.dejarDeRodar}
        variante="contorno"
        escuro
        estilo={s.botao}
        onPress={() => pararRodar(false)}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  faixa: { margin: espaco.margem },
  meio: { flex: 1 },
  botao: { margin: espaco.margem },
});
