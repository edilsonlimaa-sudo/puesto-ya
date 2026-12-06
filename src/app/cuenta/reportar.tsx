// C7 · Reportar (spec C7; tela c7-reportar.png; D-020: revisão humana, sem bloqueio automático).
// Contrato de rota (também usado pela trilha Passageiro, P5 e "No me he subido"):
//   /cuenta/reportar?apartado=<id>&motivo=<motivo opcional, já marcado>
// Entradas: P5, ⋮ da CH3, C6 "Reportar un viaje de hoy", "No me he subido".
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useEstado } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import type { MotivoReport } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { CarroLado } from "@/componentes/CarroLado";
import {
  apartadoDaRota,
  desfecho,
  motivoInicial,
  motivosPara,
  sobreQuem,
  TEXTO_MAX,
  textoParaEnviar,
  type Desfecho,
} from "@/componentes/chofer/reportar";
import { Icone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { inicial } from "@/estado/conta";
import { t } from "@/textos/es";

function fechar() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** Os apartados das últimas 24 h trazem o nome da outra pessoa (estado_atual com viagens). */
function useViagens() {
  return useQuery({
    queryKey: ["viagens"],
    queryFn: async () => {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.estadoAtual(true);
      if (!r.ok) throw new Error(r.erro);
      return r.viagens ?? [];
    },
  });
}

export default function C7() {
  const params = useLocalSearchParams<{ apartado?: string; motivo?: string }>();
  const estado = useEstado().data;
  const viagens = useViagens().data;
  const papel = estado?.usuario.papel ?? null;
  const apartadoId = apartadoDaRota(params.apartado);

  // O motivo da rota só se conhece depois do papel: marca uma vez, quando ele chega.
  const [motivo, setMotivo] = useState<MotivoReport | null>(null);
  const [marcouDaRota, setMarcouDaRota] = useState(false);
  if (!marcouDaRota && papel) {
    setMarcouDaRota(true);
    setMotivo(motivoInicial(params.motivo, papel));
  }
  const [texto, setTexto] = useState("");
  const [fim, setFim] = useState<Desfecho | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  if (!estado) return <SafeAreaView style={s.tela} />;

  const sobre = apartadoId
    ? sobreQuem(apartadoId, {
        papel,
        viagens,
        apartados: estado.apartados,
        apartado: estado.apartado,
      })
    : null;

  async function enviar() {
    if (!motivo || !apartadoId) return;
    setFalha(null);
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.reportar({
        apartado: apartadoId,
        motivo,
        texto: textoParaEnviar(texto),
      });
      const d = desfecho(r);
      if (d === "erro") setFalha(t.geral.erroServidor);
      else setFim(d);
    } catch (e) {
      setFalha(
        e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor,
      );
    }
  }

  if (fim) {
    return (
      <SafeAreaView style={s.tela}>
        <View style={s.fim}>
          <View style={[s.selo, fim === "jaReportado" && s.seloCinza]}>
            <Icone
              nome={fim === "enviado" ? "check" : "bandeira"}
              cor={fim === "enviado" ? cor.branco : cor.preto}
              tamanho={30}
              traco={2.6}
            />
          </View>
          <Text style={s.fimTexto} testID="c7-fim">
            {fim === "enviado" ? t.c7.enviado : t.c7.jaReportado}
          </Text>
        </View>
        <View style={s.rodape}>
          <BotaoAcao
            titulo={t.c7.listo}
            local
            onPress={fechar}
            testID="c7-listo"
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView
        contentContainerStyle={s.conteudo}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          testID="c7-fechar"
          accessibilityRole="button"
          accessibilityLabel={t.chofer.conta.cerrar}
          onPress={fechar}
          hitSlop={8}
          style={({ pressed }) => [s.fechar, pressed && { opacity: 0.7 }]}
        >
          <Icone nome="close" traco={2.4} cor={cor.preto} />
        </Pressable>

        <Text style={s.titulo} accessibilityRole="header">
          {t.c7.titulo}
        </Text>

        {sobre && (
          <View style={s.sobre}>
            {papel === "chofer" ? (
              <View style={s.avatar}>
                <Text style={s.avatarLetra}>{inicial(sobre.nome)}</Text>
              </View>
            ) : (
              <CarroLado largura={64} />
            )}
            <Text style={s.sobreTexto} testID="c7-sobre">
              {sobre.carro
                ? t.c7.sobreChofer(sobre.nome, sobre.carro)
                : t.c7.sobrePassageiro(sobre.nome)}
            </Text>
          </View>
        )}

        <View style={s.opcoes} accessibilityRole="radiogroup">
          {motivosPara(papel).map((m) => {
            const marcado = motivo === m;
            return (
              <Pressable
                key={m}
                testID={`c7-motivo-${m}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: marcado }}
                onPress={() => setMotivo(m)}
                style={({ pressed }) => [
                  s.opcao,
                  marcado && s.opcaoMarcada,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <View style={[s.radio, marcado && s.radioMarcado]}>
                  {marcado && <View style={s.radioMiolo} />}
                </View>
                <Text style={[s.opcaoTexto, marcado && s.opcaoTextoMarcado]}>
                  {t.c7.motivos[m]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          testID="c7-texto"
          value={texto}
          onChangeText={setTexto}
          placeholder={t.c7.maisDetalhes}
          placeholderTextColor={cor.cinza500}
          accessibilityLabel={t.c7.maisDetalhes}
          maxLength={TEXTO_MAX}
          multiline
          textAlignVertical="top"
          style={s.campo}
        />
      </ScrollView>

      <View style={s.rodape}>
        {falha && <Text style={s.falha}>{falha}</Text>}
        <BotaoAcao
          titulo={t.c7.botao}
          onPress={enviar}
          desligado={!motivo || !apartadoId}
          testID="c7-enviar"
        />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 20 },
  fechar: {
    width: 44,
    height: 44,
    marginLeft: -4,
    borderRadius: 22,
    backgroundColor: cor.branco,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  titulo: {
    marginTop: 26,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: "700",
    letterSpacing: -1.4,
    color: cor.preto,
  },
  sobre: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  sobreTexto: { flex: 1, fontSize: 17, lineHeight: 22, color: cor.cinza700 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: cor.preto,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLetra: { fontSize: 18, fontWeight: "700", color: cor.branco },
  opcoes: { marginTop: 22, gap: 10 },
  opcao: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 58,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: cor.cinza100,
    backgroundColor: cor.cinza100,
  },
  opcaoMarcada: { borderColor: cor.azul, backgroundColor: cor.azulClaro },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: cor.cinza300,
    backgroundColor: cor.branco,
    alignItems: "center",
    justifyContent: "center",
  },
  radioMarcado: { borderColor: cor.azul, backgroundColor: cor.azul },
  radioMiolo: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: cor.branco,
  },
  opcaoTexto: { flex: 1, fontSize: 18, lineHeight: 23, color: cor.preto },
  opcaoTextoMarcado: { fontWeight: "700" },
  campo: {
    marginTop: 16,
    marginBottom: 24,
    minHeight: 110,
    borderRadius: 20,
    backgroundColor: cor.cinza100,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 18,
    lineHeight: 23,
    color: cor.preto,
  },
  rodape: { paddingHorizontal: espaco.margem, paddingBottom: 24, gap: 10 },
  falha: { textAlign: "center", fontSize: 15, color: cor.vermelho },
  fim: {
    flex: 1,
    paddingHorizontal: espaco.margem,
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
  },
  selo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: cor.verde,
    alignItems: "center",
    justifyContent: "center",
  },
  seloCinza: { backgroundColor: cor.cinza100 },
  fimTexto: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    textAlign: "center",
    color: cor.preto,
  },
});
