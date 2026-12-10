// C6 › Trayectos que sigo (passageira; spec C6; D-093, D-095). Rota: /cuenta/trayectos-que-sigo.
// Os até 5 seguidos ("Zona Industrial → Centro"), cada um com [Dejar de seguir]. Tudo no
// celular: sem servidor, funciona sem internet, sem interruptor de aviso na v1 (v1.1: "Aviso").
// [Dejar de seguir] tira da lista (e de "Tus trayectos" na P1) na hora; o único evento é o
// `seguir_alterado` −1, sem id (dentro de deixarDeSeguir).
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { queryClient } from "@/api/consultas";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { DesenhoEstrela } from "@/componentes/pasajero/Estrela";
import { cor, espaco, texto } from "@/componentes/tema";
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
        <BotaoVoltar
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/cuenta")
          }
        />
        <Text style={s.titulo}>{tx.titulo}</Text>

        {seguidos.isSuccess && lista.length === 0 && (
          <View style={s.vazio} testID="c6-sigo-vazio">
            <DesenhoEstrela
              cheia={false}
              tamanho={30}
              corLinha={cor.cinza500}
            />
            <Text style={s.vazioTexto}>{tx.vazio}</Text>
          </View>
        )}

        {lista.length > 0 && (
          <View style={s.lista}>
            {lista.map((x, i) => (
              <View
                key={`${x.trayecto_id}-${x.sentido}`}
                style={[s.linha, i > 0 && s.linhaDivisor]}
                testID={`c6-sigo-${x.trayecto_id}-${x.sentido}`}
              >
                <DesenhoEstrela cheia tamanho={22} />
                <View style={s.nomes}>
                  <Text style={s.nome}>
                    {t.trayectos.sentido(x.ponta_origem, x.ponta_destino)}
                  </Text>
                  {x.pasa_por ? (
                    <Text style={s.pasaPor}>
                      {t.trayectos.pasaPor(x.pasa_por)}
                    </Text>
                  ) : null}
                  <Pressable
                    testID={`c6-sigo-dejar-${x.trayecto_id}-${x.sentido}`}
                    accessibilityRole="button"
                    onPress={() => void dejar(x)}
                    hitSlop={6}
                    style={({ pressed }) => [s.dejar, pressed && s.apertado]}
                  >
                    <Text style={s.dejarTexto}>{tx.dejarDeSeguir}</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        <Text style={s.apoio}>{tx.soloTelefono}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: {
    paddingHorizontal: espaco.margem,
    paddingTop: 12,
    paddingBottom: 34,
  },
  titulo: { ...texto.h2, color: cor.preto, marginTop: 18 },
  lista: {
    marginTop: espaco.s5,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: cor.cinza200,
    paddingHorizontal: 16,
  },
  linha: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 16,
  },
  linhaDivisor: { borderTopWidth: 1, borderTopColor: cor.cinza200 },
  nomes: { flex: 1, minWidth: 0, gap: 2 },
  nome: { fontSize: 19, lineHeight: 23, fontWeight: "800", color: cor.preto },
  pasaPor: { fontSize: 14, color: cor.cinza500 },
  dejar: {
    alignSelf: "flex-start",
    marginTop: 10,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: cor.cinza300,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  dejarTexto: { fontSize: 14, fontWeight: "700", color: cor.preto },
  apertado: { opacity: 0.6 },
  vazio: {
    marginTop: espaco.s5,
    padding: espaco.s5,
    gap: 12,
    borderRadius: 20,
    backgroundColor: cor.cinza100,
  },
  vazioTexto: { ...texto.corpo, color: cor.cinza700 },
  apoio: {
    ...texto.pequeno,
    color: cor.cinza500,
    marginTop: espaco.s4,
  },
});
