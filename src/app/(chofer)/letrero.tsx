// CH1 · ¿Por dónde vas a rodar? (spec CH1; D-090, D-092, D-094).
// PROVISÓRIA DO R12 (PY-347): só o mínimo para sair a rodar com um trayecto do
// `meus_trayectos`. A trilha Chofer refaz esta tela no PY-351 (cartões, CH1a/CH1b, faixas).
// Sem trayecto: [Agregar mi trayecto] → CH1a (/trayecto-nuevo).
// Link do trayecto (PY-348, arq §9.9): consome o `link_pendente`; já é dele → marcado aqui;
// senão → CH1b com ele e [Es este].
// Até aprovar a verificação (D-080), [Salir a rodar] fica desligado e o toque explica por quê.
import { router, useIsFocused, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  CHAVES,
  queryClient,
  useEstado,
  useMeusTrayectos,
} from "@/api/consultas";
import { ErroSemSinal, falhaTrayecto } from "@/api/resposta";
import type { MeuTrayecto, Sentido } from "@/api/tipos";
import { buscarTrayectoPublico } from "@/api/trayectoPublico";
import { pontasDoSentido } from "@/api/trayectos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { BotaoTravado } from "@/componentes/cadastro/BotaoTravado";
import { DialogoNaoAprovado } from "@/componentes/cadastro/DialogoNaoAprovado";
import { limitarLivres, linhaCarro } from "@/componentes/chofer/letreiro";
import { Dialogo } from "@/componentes/Dialogo";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { contaLiberada } from "@/estado/verificacao";
import { apagarLinkPendente, lerLinkPendente } from "@/local/linkPendente";
import { iniciarRodar } from "@/servicos/rodar";
import { t } from "@/textos/es";

const tx = t.chofer.ch1;
const MAX_TRAYECTOS = 3;

export default function CH1() {
  const estado = useEstado().data;
  if (!estado) return <SafeAreaView style={s.tela} />;
  return <Letrero estado={estado} />;
}

function Letrero({
  estado,
}: {
  estado: NonNullable<ReturnType<typeof useEstado>["data"]>;
}) {
  const meus = useMeusTrayectos();
  const lista = meus.data ?? [];
  const total = estado.carro?.puestos ?? 0;
  // o último usado vem marcado (a lista já chega do mais recente para o mais antigo)
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [sentido, setSentido] = useState<Sentido | null>(null);
  const [livres, setLivres] = useState(total);
  const [dejando, setDejando] = useState<MeuTrayecto | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [naoAprovado, setNaoAprovado] = useState(false);
  const semSinal = useSemSinal();
  const liberada = contaLiberada(estado.verificacao);
  const perdimosSenal =
    estado.sessao?.estado === "fora" && estado.sessao.motivo_fim === "sem_ping";

  const trayecto = lista.find((x) => x.id === escolhido) ?? lista[0] ?? null;
  const sentidoAtual =
    sentido ??
    (trayecto && (escolhido === null || escolhido === trayecto.id)
      ? trayecto.ultimo_sentido
      : null);

  const focada = useIsFocused();
  const carregou = meus.isSuccess;
  useEffect(() => {
    if (!focada || !carregou) return;
    let viva = true;
    void (async () => {
      const id = await lerLinkPendente();
      if (!id) return;
      try {
        const r = await buscarTrayectoPublico(id);
        await apagarLinkPendente();
        if (!viva) return;
        if (r.tipo !== "ok") return setErroGeral(t.trayectos.yaNoEsta);
        const x = r.trayecto;
        const meusAgora =
          queryClient.getQueryData<MeuTrayecto[]>(CHAVES.meusTrayectos) ?? [];
        if (meusAgora.some((m) => m.id === x.id)) return setEscolhido(x.id);
        router.push({
          pathname: "/trayecto-parecidos",
          params: {
            link: "1",
            lista: JSON.stringify([{ ...x, n_choferes_30d: 0, meu: false }]),
          },
        } as Href);
      } catch {
        // sem sinal: fica pendente para a próxima vez
      }
    })();
    return () => {
      viva = false;
    };
  }, [focada, carregou]);

  function marcar(x: MeuTrayecto) {
    setEscolhido(x.id);
    setSentido(x.ultimo_sentido);
    setErroGeral(null);
  }

  function agregar() {
    if (!liberada) return setNaoAprovado(true);
    router.push("/trayecto-nuevo" as Href);
  }

  async function dejar(x: MeuTrayecto) {
    setDejando(null);
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.sairTrayecto(x.id);
      if (!r.ok) {
        const f = falhaTrayecto(r);
        setErroGeral(
          f.tipo === "rodando"
            ? t.c6.misTrayectos.rodando
            : t.geral.erroServidor,
        );
        return;
      }
    } catch (e) {
      setErroGeral(
        e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor,
      );
      return;
    }
    if (escolhido === x.id) {
      setEscolhido(null);
      setSentido(null);
    }
    await queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
  }

  // ── [Salir a rodar] ──────────────────────────────────────────────────────
  async function salir() {
    if (!trayecto || !sentidoAtual) return;
    setErroGeral(null);
    const r = await iniciarRodar({
      trayectoId: trayecto.id,
      sentido: sentidoAtual,
      livres,
    });
    if (r.tipo === "c5") router.push("/prepara");
    else if (r.tipo === "semSinal") setErroGeral(tx.semSinal);
    else if (r.tipo === "semPosicao") setErroGeral(tx.semPosicao);
    else if (r.tipo === "erro") setErroGeral(t.geral.erroServidor);
    else if (r.tipo === "recusa") {
      const f = falhaTrayecto(r.resposta);
      if (f.tipo === "nao_aprovado") {
        // O app achava que estava liberada: o servidor manda (R7).
        void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
        setNaoAprovado(true);
      } else if (f.tipo === "indisponivel") {
        // oculto pelo fundador ou lista velha: relê
        void queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
        setEscolhido(null);
        setSentido(null);
      } else setErroGeral(t.geral.erroServidor);
    } else {
      void queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
    }
    // ok: a sessão entrou no estado e a guarda leva à CH3
  }

  const semTrayecto = meus.isSuccess && lista.length === 0;

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <View style={s.cabeca}>
          <Text style={s.titulo} accessibilityRole="header">
            {tx.titulo}
          </Text>
          <Pressable
            testID="ch1-conta"
            accessibilityRole="button"
            accessibilityLabel={t.c6.titulo}
            onPress={() => router.push("/cuenta")}
            hitSlop={8}
            style={({ pressed }) => [s.conta, pressed && { opacity: 0.7 }]}
          >
            <Icone nome="user" cor={cor.branco} />
          </Pressable>
        </View>

        {perdimosSenal && (
          <Faixa
            texto={tx.perdimosSenal}
            tipo="aviso"
            estilo={s.faixa}
            icone={<Icone nome="warn" cor={cor.preto} />}
          />
        )}

        {meus.isError && (
          <Text style={s.apoio}>
            {meus.error instanceof ErroSemSinal
              ? tx.semSinal
              : t.geral.erroServidor}
          </Text>
        )}

        {semTrayecto ? (
          <View style={s.vazio} testID="ch1-primeira-vez">
            <Text style={s.vazioTexto}>{tx.primeraVez}</Text>
            <BotaoAcao
              testID="ch1-agregar-mi"
              titulo={tx.agregarMi}
              variante="chofer"
              escuro
              local
              onPress={agregar}
            />
          </View>
        ) : (
          <>
            <Text style={s.pergunta}>{tx.tusTrayectos}</Text>
            <View style={s.cartoes} testID="ch1-trayectos">
              {lista.map((x) => {
                const on = trayecto?.id === x.id;
                return (
                  <Pressable
                    key={x.id}
                    testID={`ch1-trayecto-${x.id}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => marcar(x)}
                    onLongPress={() => setDejando(x)}
                    delayLongPress={450}
                    style={[s.cartao, on && s.cartaoOn]}
                  >
                    <View style={s.etiqueta}>
                      <Text style={s.etiquetaTexto} numberOfLines={2}>
                        {t.trayectos.etiqueta(x.ponta_a, x.ponta_b)}
                      </Text>
                    </View>
                    {x.pasa_por ? (
                      <Text style={s.pasaPor} numberOfLines={1}>
                        {t.trayectos.pasaPor(x.pasa_por)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            {lista.length >= MAX_TRAYECTOS ? (
              <Text style={s.apoio}>{tx.hastaTres}</Text>
            ) : meus.isSuccess ? (
              <Pressable
                testID="ch1-agregar-otro"
                accessibilityRole="link"
                onPress={agregar}
                disabled={semSinal}
                hitSlop={8}
              >
                <Text style={[s.link, semSinal && { opacity: 0.45 }]}>
                  {tx.agregarOtro}
                </Text>
              </Pressable>
            ) : null}

            {trayecto && (
              <>
                <Text style={s.pergunta}>{tx.sentido}</Text>
                <View style={s.seg} accessibilityRole="radiogroup">
                  {(["a", "b"] as const).map((sn) => {
                    const on = sentidoAtual === sn;
                    const nome = pontasDoSentido(trayecto, sn).destino;
                    return (
                      <Pressable
                        key={sn}
                        testID={`ch1-sentido-${sn}`}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        onPress={() => {
                          setEscolhido(trayecto.id);
                          setSentido(sn);
                        }}
                        style={[s.segItem, on && s.segOn]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[s.segTexto, on && { color: cor.preto }]}
                        >
                          {`→ ${nome}`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </>
        )}

        <View style={s.libres}>
          <Text style={s.libresRotulo}>{tx.livres}</Text>
          <View style={s.stepper}>
            <Pressable
              testID="ch1-menos"
              accessibilityRole="button"
              accessibilityLabel={tx.menos}
              disabled={livres <= 0}
              onPress={() => setLivres((n) => limitarLivres(n - 1, total))}
              style={({ pressed }) => [
                s.stepBtn,
                livres <= 0 && s.stepOff,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Icone nome="minus" cor={cor.branco} tamanho={28} />
            </Pressable>
            <Text style={s.stepVal} testID="ch1-livres">
              {livres}
            </Text>
            <Pressable
              testID="ch1-mais"
              accessibilityRole="button"
              accessibilityLabel={tx.mais}
              disabled={livres >= total}
              onPress={() => setLivres((n) => limitarLivres(n + 1, total))}
              style={({ pressed }) => [
                s.stepBtn,
                livres >= total && s.stepOff,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Icone nome="plus" cor={cor.branco} tamanho={28} />
            </Pressable>
          </View>
        </View>
        {livres === 0 && <Text style={s.apoio}>{tx.zeroLivres}</Text>}

        {estado.carro && (
          <View style={s.carro}>
            <Text style={s.carroTexto} numberOfLines={1} testID="ch1-carro">
              {linhaCarro(estado.carro)}
            </Text>
            <Pressable
              testID="ch1-cambiar-carro"
              accessibilityRole="button"
              onPress={() => router.push("/cuenta/carro")}
              style={({ pressed }) => [s.mudar, pressed && { opacity: 0.7 }]}
            >
              <Text style={s.mudarTexto}>{tx.cambiar}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View style={s.acao}>
        {erroGeral && !semSinal && (
          <Text style={s.erroGeral} accessibilityRole="alert">
            {erroGeral}
          </Text>
        )}
        {semTrayecto ? null : liberada ? (
          <BotaoAcao
            testID="ch1-salir"
            titulo={tx.salir}
            tituloOcupado={tx.saliendo}
            variante="chofer"
            escuro
            desligado={!trayecto || !sentidoAtual}
            avisoSemSinal={tx.semSinal}
            onPress={salir}
          />
        ) : (
          <BotaoTravado
            testID="ch1-salir-travado"
            rotulo={tx.salir}
            aoTocar={() => setNaoAprovado(true)}
          >
            <BotaoAcao
              titulo={tx.salir}
              variante="chofer"
              escuro
              local
              desligado
              onPress={() => {}}
            />
          </BotaoTravado>
        )}
        <DialogoNaoAprovado
          visivel={naoAprovado}
          verificacao={estado.verificacao}
          acao="rodar"
          onFechar={() => setNaoAprovado(false)}
        />
        <Dialogo
          visivel={dejando !== null}
          titulo={tx.dejar.titulo}
          texto={tx.dejar.texto}
          onFechar={() => setDejando(null)}
          botoes={[
            {
              titulo: tx.dejar.si,
              onPress: () => dejando && dejar(dejando),
            },
            {
              titulo: tx.dejar.cancelar,
              onPress: () => setDejando(null),
              local: true,
            },
          ]}
        />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  conteudo: {
    paddingHorizontal: espaco.margem,
    paddingTop: 16,
    paddingBottom: 24,
  },
  cabeca: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
  },
  titulo: {
    flex: 1,
    fontSize: 36,
    lineHeight: 39,
    fontWeight: "700",
    letterSpacing: -1.08,
    color: cor.branco,
  },
  conta: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cor.noite2,
    alignItems: "center",
    justifyContent: "center",
  },
  faixa: { marginTop: 18 },
  vazio: {
    marginTop: 26,
    padding: 20,
    gap: 16,
    borderRadius: 22,
    backgroundColor: cor.noite2,
  },
  vazioTexto: { fontSize: 20, fontWeight: "700", color: cor.branco },
  cartoes: { gap: 10 },
  cartao: {
    padding: 12,
    gap: 6,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: cor.noite2,
  },
  cartaoOn: { borderColor: cor.amarelo },
  etiqueta: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    backgroundColor: cor.amarelo,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  etiquetaTexto: { fontSize: 20, fontWeight: "900", color: cor.preto },
  pasaPor: { fontSize: 14, color: cor.noiteTexto2 },
  link: {
    marginTop: 14,
    fontSize: 17,
    fontWeight: "700",
    color: cor.amarelo,
  },
  pergunta: {
    marginTop: 26,
    marginBottom: 10,
    fontSize: 17,
    fontWeight: "600",
    color: cor.noiteTexto2,
  },
  seg: {
    flexDirection: "row",
    gap: 6,
    padding: 6,
    borderRadius: 22,
    backgroundColor: cor.noite2,
  },
  segItem: {
    flex: 1,
    height: 56,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  segOn: { backgroundColor: cor.amarelo },
  segTexto: { fontSize: 17, fontWeight: "700", color: cor.branco },
  libres: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 24,
  },
  libresRotulo: { fontSize: 20, fontWeight: "700", color: cor.branco },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: cor.noite3,
    alignItems: "center",
    justifyContent: "center",
  },
  stepOff: { opacity: 0.38 },
  stepVal: {
    width: 52,
    textAlign: "center",
    fontSize: 40,
    fontWeight: "700",
    color: cor.branco,
  },
  apoio: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    color: cor.noiteTexto2,
  },
  carro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 20,
    paddingVertical: 8,
    paddingRight: 8,
    paddingLeft: 18,
    borderRadius: 20,
    backgroundColor: cor.noite2,
  },
  carroTexto: { flex: 1, fontSize: 17, fontWeight: "600", color: cor.branco },
  mudar: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: cor.noite3,
    justifyContent: "center",
  },
  mudarTexto: { fontSize: 16, fontWeight: "700", color: cor.branco },
  acao: { paddingHorizontal: espaco.margem, paddingBottom: 12, paddingTop: 8 },
  erroGeral: {
    marginBottom: 10,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    color: "#FF8A8F",
  },
});
