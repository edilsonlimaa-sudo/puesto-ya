// C6 › Mis trayectos (chofer; spec C6; D-090, D-094; PY-352). Rota: /cuenta/mis-trayectos.
// Os 1 a 3 trayectos dele (etiqueta + "Pasa por"), cada um com [Compartir] (link do
// trayecto) e [Dejar este trayecto] → "¿Dejar este trayecto?". Sem número de choferes nem
// de seguidores (D-094). Ninguém edita: grafia errada se corrige criando outro.
// Rodando com ele não deixa: "Para dejar este trayecto, primero toca Dejar de rodar."
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  CHAVES,
  queryClient,
  useEstado,
  useMeusTrayectos,
} from "@/api/consultas";
import { ErroSemSinal, falhaTrayecto } from "@/api/resposta";
import type { MeuTrayecto } from "@/api/tipos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { BotaoCompartirTrayecto } from "@/componentes/BotaoCompartirTrayecto";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { DialogoNaoAprovado } from "@/componentes/cadastro/DialogoNaoAprovado";
import {
  EtiquetaTrayecto,
  LinhaPasaPor,
} from "@/componentes/chofer/EtiquetaTrayecto";
import { visiveis } from "@/componentes/chofer/trayectosChofer";
import { Dialogo } from "@/componentes/Dialogo";
import { Icone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { contaLiberada } from "@/estado/verificacao";
import { t } from "@/textos/es";

const tx = t.c6.misTrayectos;
const dj = t.chofer.ch1.dejar;

export default function MisTrayectos() {
  const estado = useEstado().data;
  const meus = useMeusTrayectos();
  const semSinal = useSemSinal();
  const [dejando, setDejando] = useState<MeuTrayecto | null>(null);
  /** "Para dejar este trayecto, primero toca Dejar de rodar." [Entendido] */
  const [rodando, setRodando] = useState(false);
  const [naoAprovado, setNaoAprovado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const sessao = estado?.sessao;
  const rodandoCom = sessao?.estado === "rodando" ? sessao.trayecto_id : null;

  function pedirDejar(x: MeuTrayecto) {
    setAviso(null);
    // rodando com ele: nem pergunta (o servidor também recusa com `rodando`)
    if (x.id === rodandoCom) return setRodando(true);
    setDejando(x);
  }

  async function dejar(x: MeuTrayecto) {
    setDejando(null);
    setAviso(null);
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.sairTrayecto(x.id);
      if (!r.ok) {
        if (falhaTrayecto(r).tipo === "rodando") return setRodando(true);
        return setAviso(t.geral.erroServidor);
      }
    } catch (e) {
      return setAviso(
        e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      );
    }
    await queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
  }

  function agregar() {
    if (estado && !contaLiberada(estado.verificacao))
      return setNaoAprovado(true);
    router.push("/trayecto-nuevo" as Href);
  }

  const lista = visiveis(meus.data ?? []);

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <View style={s.cabeca}>
          <BotaoVoltar
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/cuenta")
            }
          />
          <Text style={s.titulo} accessibilityRole="header">
            {tx.titulo}
          </Text>
        </View>

        {meus.isError && (
          <Text style={s.aviso} accessibilityRole="alert">
            {meus.error instanceof ErroSemSinal
              ? tx.semSinal
              : t.geral.erroServidor}
          </Text>
        )}

        {meus.isSuccess && lista.length === 0 && (
          <View style={s.vazio} testID="c6-mis-trayectos-vazio">
            <Text style={s.vazioTexto}>{tx.vazio}</Text>
            <BotaoAcao
              testID="c6-agregar-mi"
              titulo={tx.agregarMi}
              variante="chofer"
              local
              desligado={semSinal}
              onPress={agregar}
            />
          </View>
        )}

        {lista.map((x) => (
          <View key={x.id} style={s.cartao} testID={`c6-trayecto-${x.id}`}>
            <EtiquetaTrayecto trayecto={x} />
            <LinhaPasaPor pasaPor={x.pasa_por} claro />
            <View style={s.acoes}>
              <BotaoCompartirTrayecto
                trayecto={x}
                titulo={t.trayectos.compartir}
                testID={`c6-compartir-${x.id}`}
              />
              <Pressable
                testID={`c6-dejar-${x.id}`}
                accessibilityRole="button"
                onPress={() => pedirDejar(x)}
                disabled={semSinal}
                hitSlop={8}
                style={({ pressed }) => [
                  s.dejar,
                  semSinal && { opacity: 0.4 },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Icone nome="lixeira" tamanho={20} cor={cor.cinza700} />
                <Text style={s.dejarTexto}>{tx.dejar}</Text>
              </Pressable>
            </View>
          </View>
        ))}

        {aviso && (
          <Text style={s.aviso} accessibilityRole="alert">
            {aviso}
          </Text>
        )}
        {semSinal && lista.length > 0 && (
          <Text style={s.semSinal}>{tx.semSinal}</Text>
        )}
      </ScrollView>

      <Dialogo
        visivel={dejando !== null}
        titulo={dj.titulo}
        texto={dj.texto}
        onFechar={() => setDejando(null)}
        botoes={[
          {
            titulo: dj.si,
            variante: "chofer",
            onPress: () => dejando && dejar(dejando),
          },
          { titulo: dj.cancelar, onPress: () => setDejando(null), local: true },
        ]}
      />
      <Dialogo
        visivel={rodando}
        titulo={tx.rodando}
        onFechar={() => setRodando(false)}
        botoes={[
          {
            titulo: tx.entendido,
            variante: "chofer",
            onPress: () => setRodando(false),
          },
        ]}
      />
      {estado && (
        <DialogoNaoAprovado
          visivel={naoAprovado}
          verificacao={estado.verificacao}
          acao="rodar"
          onFechar={() => setNaoAprovado(false)}
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: {
    paddingHorizontal: espaco.margem,
    paddingTop: 24,
    paddingBottom: 32,
    gap: 14,
  },
  cabeca: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 6,
  },
  titulo: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.9,
    color: cor.preto,
  },
  vazio: {
    gap: 16,
    padding: 20,
    borderRadius: 24,
    backgroundColor: cor.cinza100,
  },
  vazioTexto: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: "700",
    color: cor.preto,
  },
  cartao: {
    gap: 10,
    padding: 16,
    borderRadius: 24,
    backgroundColor: cor.cinza100,
  },
  acoes: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 2,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: cor.cinza200,
  },
  dejar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  dejarTexto: { fontSize: 16, fontWeight: "700", color: cor.cinza700 },
  aviso: { fontSize: 15, fontWeight: "600", color: cor.vermelho },
  semSinal: { fontSize: 15, fontWeight: "500", color: cor.cinza500 },
});
