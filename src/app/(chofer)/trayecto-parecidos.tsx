// CH1b · ¿Es uno de estos? (spec CH1b; D-090, D-094). Rota: /trayecto-parecidos.
// PROVISÓRIA DO R12 (PY-347): funciona ponta a ponta, sem o desenho final. A trilha
// Chofer refaz no PY-351. Recebe da CH1a `dados` (pontas, "Pasa por", posição) e `lista`
// (os parecidos, ou só o do `ya_existe` com yaExiste=1). Do link do trayecto (PY-348):
// `lista` com ele só e link=1 (sem [No, el mío es otro]).
// [Es este] → entrar_trayecto → CH1. [No, el mío es otro] → criar_trayecto → CH1.
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient } from "@/api/consultas";
import {
  ErroSemSinal,
  falhaTrayecto,
  type FalhaTrayecto,
} from "@/api/resposta";
import type { TrayectoParecido } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { cor, espaco } from "@/componentes/tema";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

const tx = t.chofer.ch1b;

interface Dados {
  pontaA: string;
  pontaB: string;
  pasaPor: string | null;
  lat: number;
  lng: number;
}

function lerJson<T>(v: string | string[] | undefined): T | null {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

function frase(f: FalhaTrayecto): string {
  switch (f.tipo) {
    case "limite_trayectos":
      return tx.limite;
    case "limite_dia":
      return `${t.chofer.ch1a.limiteDia} ${t.chofer.ch1a.limiteDiaApoio}`;
    case "texto_bloqueado":
      return t.chofer.ch1a.bloqueado;
    case "em_movimento":
      return t.chofer.ch1a.emMovimento;
    case "indisponivel":
      return t.trayectos.yaNoEsta;
    default:
      return t.geral.erroServidor;
  }
}

export default function CH1b() {
  const params = useLocalSearchParams<{
    dados?: string;
    lista?: string;
    yaExiste?: string;
    link?: string;
  }>();
  const doLink = params.link === "1";
  const dados = lerJson<Dados>(params.dados);
  const [lista, setLista] = useState<TrayectoParecido[]>(
    () => lerJson<TrayectoParecido[]>(params.lista) ?? [],
  );
  const [yaExiste, setYaExiste] = useState(params.yaExiste === "1");
  const [erro, setErro] = useState<string | null>(null);

  function voltar() {
    if (router.canGoBack()) router.back();
    else router.replace("/letrero" as Href);
  }

  async function pronto() {
    await queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
    router.dismissTo("/letrero" as Href);
  }

  async function esEste(x: TrayectoParecido) {
    setErro(null);
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.entrarTrayecto(x.id);
      if (!r.ok) return setErro(frase(falhaTrayecto(r)));
    } catch (e) {
      return setErro(
        e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      );
    }
    // o entrar_trayecto não sabe se veio do ya_existe (arq §11.1)
    if (yaExiste)
      void registrarEvento("trayecto_ya_existe_aceito", { trayecto_id: x.id });
    await pronto();
  }

  async function elMioEsOtro() {
    if (!dados) return;
    setErro(null);
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.criarTrayecto(dados);
      if (!r.ok) {
        const f = falhaTrayecto(r);
        if (f.tipo === "ya_existe") {
          setLista([f.trayecto]);
          setYaExiste(true);
          return;
        }
        return setErro(frase(f));
      }
    } catch (e) {
      return setErro(
        e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      );
    }
    await pronto();
  }

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <BotaoVoltar onPress={voltar} escuro />
        <Text style={s.titulo} accessibilityRole="header">
          {tx.titulo}
        </Text>
        <Text style={s.apoio}>{yaExiste ? tx.yaExiste : tx.apoio}</Text>
        {lista.map((x) => {
          const mes = tx.carrosMes(x.n_choferes_30d);
          return (
            <View key={x.id} style={s.cartao} testID={`ch1b-${x.id}`}>
              <View style={s.etiqueta}>
                <Text style={s.etiquetaTexto}>
                  {t.trayectos.etiqueta(x.ponta_a, x.ponta_b)}
                  {mes ? ` · ${mes}` : ""}
                </Text>
              </View>
              {x.pasa_por ? (
                <Text style={s.pasaPor}>{t.trayectos.pasaPor(x.pasa_por)}</Text>
              ) : null}
              {x.meu ? (
                <Text style={s.tuyo}>{tx.yaEsTuyo}</Text>
              ) : (
                <BotaoAcao
                  testID={`ch1b-es-este-${x.id}`}
                  titulo={tx.esEste}
                  variante="chofer"
                  escuro
                  avisoSemSinal={tx.semSinal}
                  onPress={() => esEste(x)}
                />
              )}
            </View>
          );
        })}
        {erro && (
          <Text style={s.erro} accessibilityRole="alert">
            {erro}
          </Text>
        )}
      </ScrollView>
      <View style={s.acao}>
        {yaExiste || doLink ? (
          <BotaoAcao
            titulo={tx.volver}
            variante="contornoNoite"
            escuro
            local
            onPress={voltar}
          />
        ) : (
          <BotaoAcao
            testID="ch1b-otro"
            titulo={tx.noOtro}
            variante="contornoNoite"
            escuro
            desligado={!dados}
            avisoSemSinal={tx.semSinal}
            onPress={elMioEsOtro}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 12, gap: 12 },
  titulo: { fontSize: 32, fontWeight: "700", color: cor.branco },
  apoio: { fontSize: 17, color: cor.noiteTexto2 },
  cartao: {
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: cor.noite2,
  },
  etiqueta: {
    alignSelf: "flex-start",
    backgroundColor: cor.amarelo,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  etiquetaTexto: { fontSize: 18, fontWeight: "900", color: cor.preto },
  pasaPor: { fontSize: 14, color: cor.noiteTexto2 },
  tuyo: { fontSize: 16, fontWeight: "700", color: cor.amarelo },
  erro: { fontSize: 16, fontWeight: "600", color: "#FF8A8F" },
  acao: { paddingHorizontal: espaco.margem, paddingBottom: 12, paddingTop: 8 },
});
