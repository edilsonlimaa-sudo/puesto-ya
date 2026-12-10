// CH1b · ¿Es uno de estos? (spec CH1b; D-090, D-094). Rota: /trayecto-parecidos.
// Recebe da CH1a `dados` (pontas, "Pasa por", posição) e `lista` (os parecidos, ou só o
// do `ya_existe` com yaExiste=1). Do link do trayecto (PY-348): `lista` com ele só e
// link=1 (sem [No, el mío es otro]).
// [Es este] → entrar_trayecto → CH1 com ele marcado. [No, el mío es otro] →
// criar_trayecto → CH1; recusa de texto, posição ou carro andando volta à CH1a.
// Nunca quem criou nem quem roda nele: só "6 carros este mes" (D-094 item 2).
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
import {
  EtiquetaTrayecto,
  LinhaPasaPor,
} from "@/componentes/chofer/EtiquetaTrayecto";
import {
  avisarTrayectoNovo,
  devolverFalhaCH1a,
  falhaEhDaCH1a,
} from "@/componentes/chofer/fluxoTrayecto";
import { Icone } from "@/componentes/Icone";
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

/** As recusas que ficam aqui (as de texto voltam à CH1a). */
function frase(f: FalhaTrayecto): { texto: string; apoio?: string } {
  switch (f.tipo) {
    case "limite_trayectos":
      return { texto: tx.limite };
    case "limite_dia":
      return {
        texto: t.chofer.ch1a.limiteDia,
        apoio: t.chofer.ch1a.limiteDiaApoio,
      };
    case "em_movimento":
      return { texto: t.chofer.ch1a.emMovimento };
    case "indisponivel":
      return { texto: t.trayectos.yaNoEsta };
    default:
      return { texto: t.geral.erroServidor };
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
  const [erro, setErro] = useState<{ texto: string; apoio?: string } | null>(
    null,
  );
  /** "Puedes tener hasta 3…": só resta [Volver] */
  const [noLimite, setNoLimite] = useState(false);

  function voltar() {
    if (router.canGoBack()) router.back();
    else router.replace("/letrero" as Href);
  }

  async function pronto(id: string | null) {
    avisarTrayectoNovo(id);
    await queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
    router.dismissTo("/letrero" as Href);
  }

  async function esEste(x: TrayectoParecido) {
    setErro(null);
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.entrarTrayecto(x.id);
      if (!r.ok) {
        const f = falhaTrayecto(r);
        if (f.tipo === "limite_trayectos") setNoLimite(true);
        return setErro(frase(f));
      }
    } catch (e) {
      return setErro({
        texto: e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      });
    }
    // o entrar_trayecto não sabe se veio do ya_existe (arq §11.1)
    if (yaExiste)
      void registrarEvento("trayecto_ya_existe_aceito", { trayecto_id: x.id });
    await pronto(x.id);
  }

  async function elMioEsOtro() {
    if (!dados) return;
    setErro(null);
    const { rpc } = await import("@/api/rpc");
    let id: string | null = null;
    try {
      const r = await rpc.criarTrayecto(dados);
      if (!r.ok) {
        const f = falhaTrayecto(r);
        if (f.tipo === "ya_existe") {
          setLista([f.trayecto]);
          setYaExiste(true);
          return;
        }
        if (falhaEhDaCH1a(f)) {
          // a frase e os campos para corrigir estão na CH1a
          devolverFalhaCH1a(f);
          return voltar();
        }
        if (f.tipo === "limite_trayectos") setNoLimite(true);
        return setErro(frase(f));
      }
      id = r.trayecto?.id ?? null;
    } catch (e) {
      return setErro({
        texto: e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      });
    }
    await pronto(id);
  }

  const soVolver = yaExiste || doLink || noLimite;

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <BotaoVoltar onPress={voltar} escuro />
        <Text style={s.titulo} accessibilityRole="header">
          {tx.titulo}
        </Text>
        {yaExiste ? (
          <Text style={s.yaExiste} testID="ch1b-ya-existe">
            {tx.yaExiste}
          </Text>
        ) : (
          <Text style={s.apoio}>{tx.apoio}</Text>
        )}

        {lista.map((x) => {
          const mes = tx.carrosMes(x.n_choferes_30d);
          return (
            <View key={x.id} style={s.cartao} testID={`ch1b-${x.id}`}>
              <EtiquetaTrayecto trayecto={x} />
              {(x.pasa_por || mes) && (
                <View style={s.info}>
                  <LinhaPasaPor pasaPor={x.pasa_por} />
                  {mes ? <Text style={s.mes}>{mes}</Text> : null}
                </View>
              )}
              {x.meu ? (
                <View style={s.tuyo}>
                  <Icone
                    nome="check"
                    cor={cor.amarelo}
                    tamanho={22}
                    traco={3}
                  />
                  <Text style={s.tuyoTexto}>{tx.yaEsTuyo}</Text>
                </View>
              ) : (
                <BotaoAcao
                  testID={`ch1b-es-este-${x.id}`}
                  titulo={tx.esEste}
                  variante="chofer"
                  escuro
                  desligado={noLimite}
                  avisoSemSinal={tx.semSinal}
                  onPress={() => esEste(x)}
                />
              )}
            </View>
          );
        })}

        {erro && (
          <View style={s.erro} accessibilityRole="alert" testID="ch1b-erro">
            <Text style={s.erroTexto}>{erro.texto}</Text>
            {erro.apoio ? <Text style={s.erroApoio}>{erro.apoio}</Text> : null}
          </View>
        )}
      </ScrollView>

      <View style={s.acao}>
        {soVolver ? (
          <BotaoAcao
            testID="ch1b-volver"
            titulo={tx.volver}
            variante="secundarioChofer"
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
  yaExiste: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    color: cor.amarelo,
  },
  cartao: {
    gap: 12,
    padding: 16,
    borderRadius: 22,
    backgroundColor: cor.noite2,
  },
  info: { gap: 4 },
  mes: { fontSize: 15, lineHeight: 20, fontWeight: "700", color: cor.branco },
  tuyo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 48,
  },
  tuyoTexto: { fontSize: 18, fontWeight: "800", color: cor.amarelo },
  erro: {
    gap: 6,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "rgba(200,32,43,0.16)",
  },
  erroTexto: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "600",
    color: "#FFB3B7",
  },
  erroApoio: { fontSize: 16, lineHeight: 22, color: cor.branco },
  acao: { paddingHorizontal: espaco.margem, paddingBottom: 12, paddingTop: 8 },
});
