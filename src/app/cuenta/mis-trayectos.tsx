// C6 › Mis trayectos (chofer; spec C6; D-090, D-094). Rota: /cuenta/mis-trayectos.
// PROVISÓRIA DO R12 (PY-347/PY-348): lista, [Compartir] e [Dejar este trayecto]. A trilha
// Chofer refaz no PY-352. Sem número de choferes nem de seguidores (D-094).
import { router, type Href } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useMeusTrayectos } from "@/api/consultas";
import { ErroSemSinal, falhaTrayecto } from "@/api/resposta";
import type { MeuTrayecto } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoCompartirTrayecto } from "@/componentes/BotaoCompartirTrayecto";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { Dialogo } from "@/componentes/Dialogo";
import { cor, espaco } from "@/componentes/tema";
import { t } from "@/textos/es";

const tx = t.c6.misTrayectos;
const dj = t.chofer.ch1.dejar;

export default function MisTrayectos() {
  const meus = useMeusTrayectos();
  const [dejando, setDejando] = useState<MeuTrayecto | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function dejar(x: MeuTrayecto) {
    setDejando(null);
    setAviso(null);
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.sairTrayecto(x.id);
      if (!r.ok)
        return setAviso(
          falhaTrayecto(r).tipo === "rodando"
            ? tx.rodando
            : t.geral.erroServidor,
        );
    } catch (e) {
      return setAviso(
        e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      );
    }
    await queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
  }

  const lista = meus.data ?? [];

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

        {meus.isSuccess && lista.length === 0 && (
          <View style={s.vazio} testID="c6-mis-trayectos-vazio">
            <Text style={s.texto}>{tx.vazio}</Text>
            <BotaoAcao
              titulo={tx.agregarMi}
              local
              onPress={() => router.push("/trayecto-nuevo" as Href)}
            />
          </View>
        )}

        {lista.map((x) => (
          <View key={x.id} style={s.cartao} testID={`c6-trayecto-${x.id}`}>
            <View style={s.etiqueta}>
              <Text style={s.etiquetaTexto}>
                {t.trayectos.etiqueta(x.ponta_a, x.ponta_b)}
              </Text>
            </View>
            {x.pasa_por ? (
              <Text style={s.pasaPor}>{t.trayectos.pasaPor(x.pasa_por)}</Text>
            ) : null}
            <BotaoCompartirTrayecto
              trayecto={x}
              titulo={t.trayectos.compartir}
              testID={`c6-compartir-${x.id}`}
            />
            <BotaoAcao
              titulo={tx.dejar}
              variante="contorno"
              local
              onPress={() => setDejando(x)}
            />
          </View>
        ))}

        {aviso && (
          <Text style={s.aviso} accessibilityRole="alert">
            {aviso}
          </Text>
        )}
      </ScrollView>

      <Dialogo
        visivel={dejando !== null}
        titulo={dj.titulo}
        texto={dj.texto}
        onFechar={() => setDejando(null)}
        botoes={[
          { titulo: dj.si, onPress: () => dejando && dejar(dejando) },
          { titulo: dj.cancelar, onPress: () => setDejando(null), local: true },
        ]}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 12, gap: 14 },
  cabeca: { flexDirection: "row", alignItems: "center", gap: 12 },
  titulo: { fontSize: 28, fontWeight: "700", color: cor.preto },
  vazio: {
    gap: 14,
    padding: 18,
    borderRadius: 18,
    backgroundColor: cor.cinza100,
  },
  texto: { fontSize: 17, color: cor.cinza700 },
  cartao: {
    gap: 10,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: cor.cinza200,
  },
  etiqueta: {
    alignSelf: "flex-start",
    backgroundColor: cor.amarelo,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  etiquetaTexto: { fontSize: 18, fontWeight: "900", color: cor.preto },
  pasaPor: { fontSize: 14, color: cor.cinza500 },
  aviso: { fontSize: 15, fontWeight: "600", color: cor.vermelho },
});
