// CH1a · Tu trayecto (spec CH1a; D-090, D-094). Rota: /trayecto-nuevo.
// Bloco amarelo com as duas pontas (⇄) e o "Pasa por"; sem sugestões nem autocompletar
// (os parecidos aparecem na CH1b). [Seguir] → trayectos_parecidos: com algum → CH1b
// (/trayecto-parecidos); sem nenhum → criar_trayecto direto → CH1 com ele marcado.
// Só parado e com sinal: a tela confere o GPS antes e o servidor confere de novo.
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useConfig } from "@/api/consultas";
import {
  type CampoTrayecto,
  ErroSemSinal,
  falhaTrayecto,
  type FalhaTrayecto,
} from "@/api/resposta";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import {
  avisarTrayectoNovo,
  consumirFalhaCH1a,
} from "@/componentes/chofer/fluxoTrayecto";
import {
  emMovimento,
  erroLocalCH1a,
  type ErroLocalCH1a,
  podeSeguirCH1a,
} from "@/componentes/chofer/trayectosChofer";
import { Icone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { lerPosicaoAtual } from "@/servicos/localizacao";
import { t } from "@/textos/es";

const tx = t.chofer.ch1a;

/** O que a tela mostra embaixo do bloco: a frase e qual campo fica marcado. */
type Aviso =
  | { tipo: "frase"; texto: string; campo: CampoTrayecto | null }
  /** "Activa tu ubicación…" + [Activar ubicación] */
  | { tipo: "semLocalizacao" }
  /** limites: a frase e [Volver] no lugar do [Seguir] */
  | { tipo: "limite"; texto: string; apoio: string | null };

function avisoDaFalha(f: FalhaTrayecto | ErroLocalCH1a): Aviso {
  switch (f.tipo) {
    case "iguais":
      return { tipo: "frase", texto: tx.iguais, campo: "ponta_b" };
    case "longa":
      return {
        tipo: "frase",
        texto: f.campo === "pasa_por" ? tx.pasaPorLongo : tx.longa,
        campo: f.campo,
      };
    case "texto_bloqueado":
      return { tipo: "frase", texto: tx.bloqueado, campo: f.campo };
    case "em_movimento":
      return { tipo: "frase", texto: tx.emMovimento, campo: null };
    case "sem_posicao":
      return { tipo: "semLocalizacao" };
    case "limite_trayectos":
      return { tipo: "limite", texto: tx.limiteTrayectos, apoio: null };
    case "limite_dia":
      return { tipo: "limite", texto: tx.limiteDia, apoio: tx.limiteDiaApoio };
    default:
      return { tipo: "frase", texto: t.geral.erroServidor, campo: null };
  }
}

export default function CH1a() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [pasa, setPasa] = useState("");
  /** recusa do servidor (ou do GPS); some quando ele mexe no texto */
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const paradoKmh = useConfig().data?.parametros.velocidade_parado_kmh;

  // [No, el mío es otro] recusado na CH1b pelo texto: a frase aparece aqui
  useFocusEffect(
    useCallback(() => {
      const f = consumirFalhaCH1a();
      if (f) setAviso(avisoDaFalha(f));
    }, []),
  );

  const local = erroLocalCH1a(a, b, pasa);
  const mostrado: Aviso | null = local ? avisoDaFalha(local) : aviso;
  const campoErrado = mostrado?.tipo === "frase" ? mostrado.campo : null;
  const limite = mostrado?.tipo === "limite";

  function mudar(set: (v: string) => void) {
    return (v: string) => {
      set(v);
      if (aviso && aviso.tipo !== "limite") setAviso(null);
    };
  }

  function voltar() {
    if (router.canGoBack()) router.back();
    else router.replace("/letrero" as Href);
  }

  async function seguir() {
    setAviso(null);
    const pos = await lerPosicaoAtual();
    if (!pos) return setAviso({ tipo: "semLocalizacao" });
    // andando: nem chama o servidor (ele recusaria com em_movimento)
    if (emMovimento(pos.velKmh, paradoKmh) === true)
      return setAviso(avisoDaFalha({ tipo: "em_movimento" }));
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
      if (!p.ok) return setAviso(avisoDaFalha(falhaTrayecto(p)));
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
        return setAviso(avisoDaFalha(f));
      }
      avisarTrayectoNovo(r.trayecto?.id ?? null);
    } catch (e) {
      return setAviso({
        tipo: "frase",
        texto: e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
        campo: null,
      });
    }
    await queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
    router.dismissTo("/letrero" as Href);
  }

  // vazio, o exemplo cabe numa linha em letra menor; escrito, a ponta fica grande
  const valor = { ponta_a: a, ponta_b: b, pasa_por: pasa };
  const campo = (c: CampoTrayecto) => [
    s.campo,
    valor[c] === "" && s.campoVazio,
    c === "pasa_por" && s.campoPequeno,
    campoErrado === c && s.campoErrado,
  ];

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
          <View style={s.filete} pointerEvents="none" />
          <TextInput
            testID="ch1a-ponta-a"
            style={campo("ponta_a")}
            value={a}
            onChangeText={mudar(setA)}
            placeholder={tx.pontaA}
            placeholderTextColor="rgba(22,24,29,0.45)"
            accessibilityLabel={tx.pontaA}
            // deixa passar alguns a mais, para o "Muy largo" aparecer (spec CH1a)
            maxLength={40}
            autoCapitalize="words"
            autoCorrect={false}
          />
          <View style={s.sep}>
            <View style={s.tracejado} />
            <Text style={s.setas}>⇄</Text>
          </View>
          <TextInput
            testID="ch1a-ponta-b"
            style={campo("ponta_b")}
            value={b}
            onChangeText={mudar(setB)}
            placeholder={tx.pontaB}
            placeholderTextColor="rgba(22,24,29,0.45)"
            accessibilityLabel={tx.pontaB}
            maxLength={40}
            autoCapitalize="words"
            autoCorrect={false}
          />
          <View style={s.linhaPasa} />
          <TextInput
            testID="ch1a-pasa-por"
            style={campo("pasa_por")}
            value={pasa}
            onChangeText={mudar(setPasa)}
            placeholder={tx.pasaPor}
            placeholderTextColor="rgba(22,24,29,0.45)"
            accessibilityLabel={tx.pasaPor}
            maxLength={75}
            autoCorrect={false}
            // o exemplo do "Pasa por" é comprido: quebra em duas linhas
            multiline
            submitBehavior="blurAndSubmit"
            scrollEnabled={false}
          />
        </View>

        {mostrado?.tipo === "frase" && (
          <View style={s.erro} accessibilityRole="alert" testID="ch1a-erro">
            <Icone nome="warn" cor="#FF8A8F" tamanho={22} />
            <Text style={s.erroTexto}>{mostrado.texto}</Text>
          </View>
        )}
        {mostrado?.tipo === "semLocalizacao" && (
          <View style={s.caixa} testID="ch1a-sem-localizacao">
            <Text style={s.caixaTexto}>{tx.semLocalizacao}</Text>
            <BotaoAcao
              titulo={tx.activarUbicacion}
              variante="secundarioChofer"
              local
              onPress={() => router.push("/prepara")}
            />
          </View>
        )}
        {mostrado?.tipo === "limite" && (
          <View style={s.caixa} testID="ch1a-limite">
            <Text style={s.caixaTexto}>{mostrado.texto}</Text>
            {mostrado.apoio && (
              <Text style={s.caixaApoio}>{mostrado.apoio}</Text>
            )}
          </View>
        )}
      </ScrollView>

      <View style={s.acao}>
        {limite ? (
          <BotaoAcao
            testID="ch1a-volver"
            titulo={tx.volver}
            variante="secundarioChofer"
            escuro
            local
            onPress={voltar}
          />
        ) : (
          <BotaoAcao
            testID="ch1a-seguir"
            titulo={tx.seguir}
            tituloOcupado={tx.buscando}
            variante="chofer"
            escuro
            desligado={!podeSeguirCH1a(a, b, pasa)}
            avisoSemSinal={tx.semSinal}
            onPress={seguir}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  conteudo: {
    paddingHorizontal: espaco.margem,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 14,
  },
  titulo: {
    marginTop: 8,
    fontSize: 36,
    lineHeight: 39,
    fontWeight: "700",
    letterSpacing: -1.08,
    color: cor.branco,
  },
  apoio: { fontSize: 18, lineHeight: 24, color: cor.noiteTexto2 },
  bloco: {
    marginTop: 8,
    backgroundColor: cor.amarelo,
    borderRadius: 22,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  filete: {
    position: "absolute",
    top: 7,
    left: 7,
    right: 7,
    bottom: 7,
    borderWidth: 2,
    borderColor: "#9C7C00",
    borderRadius: 16,
  },
  campo: {
    height: 60,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
    fontSize: 21,
    fontWeight: "800",
    color: cor.preto,
  },
  campoVazio: { fontSize: 16, fontWeight: "700" },
  campoPequeno: {
    height: undefined,
    minHeight: 60,
    overflow: "hidden",
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: "600",
  },
  campoErrado: { borderColor: cor.vermelho, backgroundColor: "#FFE36B" },
  sep: { marginHorizontal: 12, height: 2, justifyContent: "center" },
  tracejado: {
    borderTopWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(22,24,29,0.25)",
  },
  setas: {
    position: "absolute",
    right: 8,
    top: -14,
    width: 30,
    height: 30,
    lineHeight: 30,
    textAlign: "center",
    backgroundColor: cor.amarelo,
    fontSize: 18,
    fontWeight: "700",
    color: cor.preto,
  },
  linhaPasa: {
    marginHorizontal: 12,
    marginTop: 4,
    borderTopWidth: 2,
    borderColor: "rgba(22,24,29,0.15)",
  },
  erro: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "rgba(200,32,43,0.16)",
  },
  erroTexto: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "600",
    color: "#FFB3B7",
  },
  caixa: {
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: cor.noite2,
  },
  caixaTexto: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    color: cor.branco,
  },
  caixaApoio: { fontSize: 16, lineHeight: 22, color: cor.noiteTexto2 },
  acao: { paddingHorizontal: espaco.margem, paddingBottom: 12, paddingTop: 8 },
});
