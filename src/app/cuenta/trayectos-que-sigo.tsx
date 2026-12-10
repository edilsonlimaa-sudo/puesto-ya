// C6 › Trayectos que sigo (passageira; spec C6; D-093, D-095). Rota: /cuenta/trayectos-que-sigo.
// PROVISÓRIA DO R12 (PY-347): só a lista local e [Dejar de seguir]. A trilha Passageiro
// refaz no PY-354. Tudo no celular: sem servidor, funciona sem internet, sem interruptor
// de aviso na v1.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { queryClient } from "@/api/consultas";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { cor, espaco } from "@/componentes/tema";
import {
  CHAVE_SEGUIDOS,
  deixarDeSeguir,
  lerSeguidos,
  type Seguido,
} from "@/local/trayectosSeguidos";
import { t } from "@/textos/es";

const tx = t.c6.trayectosQueSigo;

export default function TrayectosQueSigo() {
  const seguidos = useQuery({
    queryKey: CHAVE_SEGUIDOS,
    queryFn: lerSeguidos,
    staleTime: Infinity,
  });
  const lista = seguidos.data ?? [];

  async function dejar(x: Seguido) {
    await deixarDeSeguir(x);
    await queryClient.invalidateQueries({ queryKey: CHAVE_SEGUIDOS });
  }

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <View style={s.cabeca}>
          <BotaoVoltar
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/cuenta")
            }
          />
          <Text style={s.titulo}>{tx.titulo}</Text>
        </View>

        {seguidos.isSuccess && lista.length === 0 && (
          <Text style={s.texto} testID="c6-sigo-vazio">
            {tx.vazio}
          </Text>
        )}

        {lista.map((x) => (
          <View
            key={`${x.trayecto_id}-${x.sentido}`}
            style={s.cartao}
            testID={`c6-sigo-${x.trayecto_id}-${x.sentido}`}
          >
            <Text style={s.nome}>
              {t.trayectos.sentido(x.ponta_origem, x.ponta_destino)}
            </Text>
            <BotaoAcao
              titulo={tx.dejarDeSeguir}
              variante="contorno"
              local
              onPress={() => dejar(x)}
            />
          </View>
        ))}

        <Text style={s.apoio}>{tx.soloTelefono}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 12, gap: 14 },
  cabeca: { flexDirection: "row", alignItems: "center", gap: 12 },
  titulo: { fontSize: 28, fontWeight: "700", color: cor.preto },
  texto: { fontSize: 17, color: cor.cinza700 },
  cartao: {
    gap: 10,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: cor.cinza200,
  },
  nome: { fontSize: 20, fontWeight: "800", color: cor.preto },
  apoio: { fontSize: 15, color: cor.cinza500 },
});
