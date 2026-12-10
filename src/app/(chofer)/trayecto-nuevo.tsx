// CH1a · Tu trayecto (spec CH1a; D-090, D-094). Rota: /trayecto-nuevo.
// PROVISÓRIA DO R12 (PY-347): funciona ponta a ponta, sem o desenho final. A trilha
// Chofer refaz no PY-351 (bloco amarelo, estados da tabela CH1a).
// [Seguir] → trayectos_parecidos: com algum → CH1b (/trayecto-parecidos); sem nenhum →
// criar_trayecto direto → volta à CH1. Só parado e com sinal (o servidor confere).
import { router, type Href } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient } from "@/api/consultas";
import {
  ErroSemSinal,
  falhaTrayecto,
  type FalhaTrayecto,
} from "@/api/resposta";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { cor, espaco } from "@/componentes/tema";
import { lerPosicaoAtual } from "@/servicos/localizacao";
import { t } from "@/textos/es";

const tx = t.chofer.ch1a;

/** A frase de cada recusa (spec CH1a). */
function fraseCH1a(f: FalhaTrayecto): string {
  switch (f.tipo) {
    case "iguais":
      return tx.iguais;
    case "longa":
      return f.campo === "pasa_por" ? tx.pasaPorLongo : tx.longa;
    case "texto_bloqueado":
      return tx.bloqueado;
    case "em_movimento":
      return tx.emMovimento;
    case "sem_posicao":
      return tx.semLocalizacao;
    case "limite_trayectos":
      return tx.limiteTrayectos;
    case "limite_dia":
      return `${tx.limiteDia} ${tx.limiteDiaApoio}`;
    default:
      return t.geral.erroServidor;
  }
}

export default function CH1a() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [pasa, setPasa] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  function voltar() {
    if (router.canGoBack()) router.back();
    else router.replace("/letrero" as Href);
  }

  async function seguir() {
    setErro(null);
    const pos = await lerPosicaoAtual();
    if (!pos) return setErro(tx.semLocalizacao);
    const dados = {
      pontaA: a.trim(),
      pontaB: b.trim(),
      pasaPor: pasa.trim() || null,
      lat: pos.lat,
      lng: pos.lng,
    };
    const { rpc } = await import("@/api/rpc");
    try {
      const p = await rpc.trayectosParecidos(dados);
      if (!p.ok) return setErro(fraseCH1a(falhaTrayecto(p)));
      if (p.trayectos.length > 0) {
        router.push({
          pathname: "/trayecto-parecidos",
          params: {
            dados: JSON.stringify(dados),
            lista: JSON.stringify(p.trayectos),
          },
        } as Href);
        return;
      }
      const r = await rpc.criarTrayecto(dados);
      if (!r.ok) {
        const f = falhaTrayecto(r);
        if (f.tipo === "ya_existe") {
          router.push({
            pathname: "/trayecto-parecidos",
            params: {
              dados: JSON.stringify(dados),
              lista: JSON.stringify([f.trayecto]),
              yaExiste: "1",
            },
          } as Href);
          return;
        }
        return setErro(fraseCH1a(f));
      }
    } catch (e) {
      return setErro(
        e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      );
    }
    await queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
    router.dismissTo("/letrero" as Href);
  }

  const pronto = a.trim() !== "" && b.trim() !== "";

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={s.conteudo}
        keyboardShouldPersistTaps="handled"
      >
        <BotaoVoltar onPress={voltar} escuro />
        <Text style={s.titulo} accessibilityRole="header">
          {tx.titulo}
        </Text>
        <Text style={s.apoio}>{tx.apoio}</Text>
        <View style={s.bloco}>
          <TextInput
            testID="ch1a-ponta-a"
            style={s.campo}
            value={a}
            onChangeText={setA}
            placeholder={tx.pontaA}
            placeholderTextColor="#6B5A00"
            maxLength={40}
            autoCapitalize="words"
          />
          <TextInput
            testID="ch1a-ponta-b"
            style={s.campo}
            value={b}
            onChangeText={setB}
            placeholder={tx.pontaB}
            placeholderTextColor="#6B5A00"
            maxLength={40}
            autoCapitalize="words"
          />
          <TextInput
            testID="ch1a-pasa-por"
            style={[s.campo, s.campoPequeno]}
            value={pasa}
            onChangeText={setPasa}
            placeholder={tx.pasaPor}
            placeholderTextColor="#6B5A00"
            maxLength={80}
          />
        </View>
        {erro && (
          <Text style={s.erro} accessibilityRole="alert" testID="ch1a-erro">
            {erro}
          </Text>
        )}
      </ScrollView>
      <View style={s.acao}>
        <BotaoAcao
          testID="ch1a-seguir"
          titulo={tx.seguir}
          tituloOcupado={tx.buscando}
          variante="chofer"
          escuro
          desligado={!pronto}
          avisoSemSinal={tx.semSinal}
          onPress={seguir}
        />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 12, gap: 12 },
  titulo: { fontSize: 32, fontWeight: "700", color: cor.branco },
  apoio: { fontSize: 17, color: cor.noiteTexto2 },
  bloco: {
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: cor.amarelo,
  },
  campo: {
    height: 52,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#FFE36B",
    fontSize: 20,
    fontWeight: "800",
    color: cor.preto,
  },
  campoPequeno: { fontSize: 16, fontWeight: "600" },
  erro: { fontSize: 16, fontWeight: "600", color: "#FF8A8F" },
  acao: { paddingHorizontal: espaco.margem, paddingBottom: 12, paddingTop: 8 },
});
