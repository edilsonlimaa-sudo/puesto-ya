// P2 · ¿En qué esquina esperas? (spec P2; tela p2-esquina.png; D-003, D-051, D-058).
// D-088: sem rua com nome no mapa, pede "¿En qué calle estás?" (obrigatório) e manda a rua
// escrita como nome da esquina.
// O pino é fixo no centro do mapa: quem se move é o mapa. A esquina da busca é o centro.
// R12 (PY-347, PY-353): recebe da P1 os `alvos` (1 a 3 pares trayecto + sentido) e cria a
// busca com eles. Topo (D-094): "→ CENTRO" em amarelo + "· Zona Industrial ⇄ Centro" (1 alvo)
// ou "· 3 trayectos" (2 ou 3, todos para a mesma ponta) + [Cambiar] (volta à P1).
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  router,
  useIsFocused,
  useLocalSearchParams,
  type Href,
} from "expo-router";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CHAVES, queryClient } from "@/api/consultas";
import { ErroSemSinal, ErroServidor } from "@/api/resposta";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import { alvosDoParam } from "@/api/trayectos";
import type { Posicao } from "@/componentes/pasajero/p1";
import {
  avisoGps,
  CENTRO_PAIS,
  distanciaM,
  falhaCriarBusca,
  fimDoLimite,
  restante,
  limparReferencia,
  limparRua,
  MAX_RUA,
  MAX_REFERENCIA,
  nomeEsquina,
  topoP2,
  type EsquinaServidor,
  type FalhaBusca,
} from "@/componentes/pasajero/p2";
import { PinoEsquina } from "@/componentes/pasajero/PinoEsquina";
import { usePosicao } from "@/componentes/pasajero/usePosicao";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { lerUltimaEsquina, salvarUltimaEsquina } from "@/local/loDeSiempre";
import { registrarEvento } from "@/servicos/eventos";
import { Mapa } from "@/servicos/mapa";
import { abrirAjustesApp, pedirLocalizacao } from "@/servicos/permissoes";
import { metros } from "@/textos/formato";
import { t } from "@/textos/es";

const tx = t.pasajero.p2;

const ZOOM_ESQUINA = 17;
const ZOOM_PAIS = 12; // o menor que o Mapa aceita
const ATUALIZA_GPS_MS = 15_000;
/** O cartão do mapa entra por baixo da folha (cantos arredondados). */
const SOBREPOSICAO_FOLHA = 28;

function chave(p: Posicao | null): string | null {
  return p ? `${p.lat.toFixed(5)},${p.lng.toFixed(5)}` : null;
}

async function buscarEsquina(p: Posicao): Promise<EsquinaServidor> {
  const { rpc } = await import("@/api/rpc");
  const r = await rpc.esquinaMaisProxima(p);
  if (!r.ok) throw new ErroServidor(r.erro);
  return { tipo: r.tipo, nome: r.nome };
}

type Falha = FalhaBusca | "semSinal";

export default function P2() {
  const params = useLocalSearchParams<{ alvos?: string }>();
  const [alvos] = useState(() => alvosDoParam(params.alvos));
  const topo = topoP2(alvos);
  const focada = useIsFocused();
  const insets = useSafeAreaInsets();

  const { posicao: gps, reler } = usePosicao({
    ativa: focada,
    intervaloMs: ATUALIZA_GPS_MS,
  });
  const gpsOk = typeof gps === "object" ? gps : null;
  const ultima = useQuery({
    queryKey: ["pasajero", "ultimaEsquina"],
    queryFn: lerUltimaEsquina,
    staleTime: Infinity,
  });

  // Onde o mapa está. Antes de a pessoa mexer, ele segue o GPS (ou a última esquina,
  // ou o país inteiro); depois, fica onde ela deixou.
  const [movido, setMovido] = useState<Posicao | null>(null);
  const [movendo, setMovendo] = useState(false);
  const [mapaKey, setMapaKey] = useState(0);
  const [mapaFalhou, setMapaFalhou] = useState(false);
  const ultimaPos = ultima.data ?? null;
  const automatico: Posicao | null =
    gpsOk ??
    ultimaPos ??
    (gps === "carregando" || ultima.isPending ? null : CENTRO_PAIS);
  // Mapa que não carregou: [Esperar aquí] usa a posição do GPS (spec P2).
  const pino: Posicao | null =
    mapaFalhou && gpsOk ? gpsOk : (movido ?? automatico);
  const noPais = !movido && pino === CENTRO_PAIS;

  const [referencia, setReferencia] = useState("");
  const [rua, setRua] = useState("");
  const [focoRua, setFocoRua] = useState(false);
  const [focoRef, setFocoRef] = useState(false);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [limiteAte, setLimiteAte] = useState<number | null>(null);
  const [tela, setTela] = useState({ largura: 0, altura: 0 });
  const [alturaFolha, setAlturaFolha] = useState(0);

  useEffect(() => {
    if (limiteAte === null) return;
    const id = setTimeout(() => setLimiteAte(null), restante(limiteAte));
    return () => clearTimeout(id);
  }, [limiteAte]);

  const esquina = useQuery({
    queryKey: ["pasajero", "esquina", chave(pino)],
    queryFn: () => buscarEsquina(pino!),
    enabled: focada && pino !== null && !noPais && !movendo,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
  const nome =
    esquina.data && !esquina.isPlaceholderData
      ? nomeEsquina(esquina.data)
      : null;

  let tituloEsquina = "";
  if (!movendo) {
    if (nome) tituloEsquina = nome.tela;
    else if (gps === "carregando" && !movido) tituloEsquina = tx.buscandoGps;
  }

  const aviso = pino && !mapaFalhou ? avisoGps(gps, pino) : null;
  const pedeRua = !movendo && nome?.pedeRua === true;
  const ruaEscrita = limparRua(rua);
  /** o nome que vai ao chofer: o do mapa ou a rua escrita por ela (D-088) */
  const nomeServidor = nome?.pedeRua ? ruaEscrita : (nome?.servidor ?? null);
  const bloqueado = limiteAte !== null;

  function voltarP1() {
    if (router.canGoBack()) router.back();
    else router.replace("/destino" as Href);
  }

  async function activarUbicacion() {
    const p = await pedirLocalizacao();
    if (p === "negada") await abrirAjustesApp();
    setMovido(null);
    await reler();
  }

  async function esperarAqui() {
    if (!pino || alvos.length === 0) return;
    setFalha(null);
    const ref = limparReferencia(referencia);
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.criarBusca({
        alvos,
        lat: pino.lat,
        lng: pino.lng,
        esquinaNome: nomeServidor,
        referencia: ref,
      });
    } catch (e) {
      setFalha(e instanceof ErroSemSinal ? "semSinal" : "erro");
      return;
    }
    const f = falhaCriarBusca(r);
    if (f === "limite") setLimiteAte(fimDoLimite());
    if (f === "estadoMudou") {
      // Tem pedido ou apartado aberto: a guarda leva à tela certa.
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      return;
    }
    if (f) {
      setFalha(f);
      return;
    }

    void registrarEvento("esquina_marcada", {
      lat: pino.lat,
      lng: pino.lng,
      nome: nome?.pedeRua ? null : (nome?.tela ?? null),
      rua_escrita: nome?.pedeRua === true,
      dist_gps_m: gpsOk ? Math.round(distanciaM(gpsOk, pino)) : null,
      precisao_gps_m:
        gpsOk?.precisaoM != null ? Math.round(gpsOk.precisaoM) : null,
      origem: movido ? "mapa" : gpsOk ? "gps" : "ultima_esquina",
      tem_referencia: ref !== null,
    });
    void salvarUltimaEsquina({
      lat: pino.lat,
      lng: pino.lng,
      nome: (nome?.pedeRua ? ruaEscrita : nome?.tela) ?? tx.semNome,
    });
    void queryClient.invalidateQueries({
      queryKey: ["pasajero", "ultimaEsquina"],
    });
    await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    router.push("/carros" as Href);
  }

  // Sem alvo (aberta à mão ou parâmetro velho): volta à P1.
  const semAlvo = alvos.length === 0;
  useEffect(() => {
    if (semAlvo) router.replace("/destino" as Href);
  }, [semAlvo]);

  const alturaMapa = Math.max(
    0,
    tela.altura - alturaFolha + SOBREPOSICAO_FOLHA,
  );
  const marcadorZoom = noPais ? ZOOM_PAIS : ZOOM_ESQUINA;

  return (
    <View
      style={s.tela}
      onLayout={(e) =>
        setTela({
          largura: e.nativeEvent.layout.width,
          altura: e.nativeEvent.layout.height,
        })
      }
    >
      <View style={[s.mapa, { height: alturaMapa }]}>
        {pino && alturaMapa > 0 && !mapaFalhou && (
          <>
            <Mapa
              // só o Reintentar recria o mapa; do país para a esquina ele desliza (D-097)
              key={mapaKey}
              centro={pino}
              zoom={marcadorZoom}
              aoMoverInicio={() => setMovendo(true)}
              aoMoverFim={(c) => {
                setMovido(c);
                setMovendo(false);
              }}
              aoFalhar={() => setMapaFalhou(true)}
              // bolinha "Tú" na posição real do GPS (spec P2; o pino da esquina é da tela)
              marcadores={
                gpsOk
                  ? [{ id: "tu", coord: gpsOk, tipo: "gps", rotulo: tx.tu }]
                  : []
              }
              style={StyleSheet.absoluteFill}
            />
            <PinoEsquina
              x={tela.largura / 2}
              y={alturaMapa / 2}
              rotulo={tx.esperoAqui}
            />
          </>
        )}
        {mapaFalhou && (
          <View style={s.mapaFalhou}>
            <Faixa texto={tx.mapaFalhou} tipo="erro" />
            <BotaoAcao
              titulo={tx.reintentar}
              variante="secundario"
              local
              onPress={() => {
                setMapaFalhou(false);
                setMapaKey((k) => k + 1);
              }}
            />
          </View>
        )}
      </View>

      <View style={[s.topo, { top: insets.top + 6 }]}>
        <View style={s.letrero}>
          <Text style={s.letreroTexto} numberOfLines={1}>
            {topo?.destino ?? ""}
          </Text>
        </View>
        <Text style={s.topoResto} numberOfLines={2} testID="p2-topo">
          {topo?.resto ?? ""}
        </Text>
        <Pressable
          testID="p2-cambiar"
          accessibilityRole="button"
          onPress={voltarP1}
          hitSlop={8}
          style={s.cambiar}
        >
          <Text style={s.cambiarTexto}>{tx.cambiar}</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={s.folhaCaixa}
      >
        <View
          style={[s.folha, { paddingBottom: 24 + insets.bottom }]}
          onLayout={(e) => setAlturaFolha(e.nativeEvent.layout.height)}
        >
          <Text style={s.pergunta}>{tx.pergunta}</Text>
          <Text style={s.esquina} testID="p2-esquina" numberOfLines={2}>
            {tituloEsquina || " "}
          </Text>
          {pedeRua && (
            <>
              <View
                style={[
                  s.campo,
                  s.campoRua,
                  focoRua && s.campoFoco,
                  falha === "ruaBloqueada" && s.campoErro,
                ]}
              >
                <Icone nome="pin" cor={cor.cinza500} />
                <TextInput
                  testID="p2-rua"
                  style={s.entrada}
                  value={rua}
                  onChangeText={(v) => {
                    setRua(v);
                    if (falha === "ruaBloqueada") setFalha(null);
                  }}
                  onFocus={() => setFocoRua(true)}
                  onBlur={() => setFocoRua(false)}
                  placeholder={tx.callePlaceholder}
                  placeholderTextColor={cor.cinza500}
                  maxLength={MAX_RUA}
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </View>
              {falha === "ruaBloqueada" ? (
                <Text style={s.erro} accessibilityRole="alert">
                  {tx.calleBloqueada}
                </Text>
              ) : (
                <Text style={s.refApoio}>{tx.calleApoio}</Text>
              )}
            </>
          )}
          <Text style={s.apoio}>{tx.apoio}</Text>

          {aviso && (
            <View style={s.aviso} testID={`p2-${aviso.tipo}`}>
              <Faixa
                texto={
                  aviso.tipo === "semGps"
                    ? tx.semGps
                    : aviso.tipo === "gpsImpreciso"
                      ? tx.gpsImpreciso
                      : tx.pinoLonge(metros(aviso.distanciaM))
                }
              />
              {aviso.tipo === "semGps" && (
                <BotaoAcao
                  titulo={tx.activarUbicacion}
                  variante="texto"
                  local
                  onPress={activarUbicacion}
                />
              )}
            </View>
          )}

          <Text style={s.refRotulo}>
            {tx.referencia} <Text style={s.refOpcional}>{tx.opcional}</Text>
          </Text>
          <View
            style={[
              s.campo,
              focoRef && s.campoFoco,
              falha === "referenciaBloqueada" && s.campoErro,
            ]}
          >
            <Icone nome="bandeira" cor={cor.cinza500} />
            <TextInput
              testID="p2-referencia"
              style={s.entrada}
              value={referencia}
              onChangeText={(v) => {
                setReferencia(v);
                if (falha === "referenciaBloqueada") setFalha(null);
              }}
              onFocus={() => setFocoRef(true)}
              onBlur={() => setFocoRef(false)}
              placeholder={tx.referenciaPlaceholder}
              placeholderTextColor={cor.cinza500}
              maxLength={MAX_REFERENCIA}
              returnKeyType="done"
            />
          </View>
          {falha === "referenciaBloqueada" ? (
            <Text style={s.erro} accessibilityRole="alert">
              {tx.referenciaBloqueada}
            </Text>
          ) : (
            <Text style={s.refApoio}>{tx.referenciaApoio}</Text>
          )}

          <BotaoAcao
            testID="p2-esperar"
            titulo={tx.esperarAqui}
            onPress={esperarAqui}
            desligado={
              !pino ||
              noPais ||
              movendo ||
              bloqueado ||
              alvos.length === 0 ||
              (pedeRua && !ruaEscrita)
            }
            estilo={s.acao}
          />
          {(bloqueado || falha === "limite") && (
            <Text style={s.erro} accessibilityRole="alert">
              {tx.limite}
            </Text>
          )}
          {(falha === "erro" || falha === "referenciaLonga") && (
            <Text style={s.erro} accessibilityRole="alert">
              {t.geral.erroServidor}
            </Text>
          )}
          {falha === "semSinal" && (
            <Text style={s.erro} accessibilityRole="alert">
              {t.geral.semSinal}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#ECEDEC" },
  mapa: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  mapaFalhou: {
    flex: 1,
    justifyContent: "center",
    padding: espaco.margem,
    gap: espaco.s3,
  },
  topo: {
    position: "absolute",
    left: 16,
    right: 16,
    backgroundColor: cor.branco,
    borderRadius: 22,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  letrero: {
    flexShrink: 1,
    backgroundColor: cor.amarelo,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#9C7C00", // --amarelo-linha do kit
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  letreroTexto: {
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: -0.4,
    color: cor.preto,
  },
  topoResto: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: cor.cinza700,
  },
  cambiar: { paddingVertical: 12, paddingLeft: 8, paddingRight: 6 },
  cambiarTexto: { fontSize: 17, fontWeight: "700", color: cor.azul },
  folhaCaixa: { position: "absolute", left: 0, right: 0, bottom: 0 },
  folha: {
    backgroundColor: cor.branco,
    borderTopLeftRadius: raio.lg,
    borderTopRightRadius: raio.lg,
    paddingTop: 24,
    paddingHorizontal: espaco.margem,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 8,
  },
  pergunta: { ...texto.corpo, color: cor.cinza500 },
  esquina: {
    fontSize: 28,
    lineHeight: 31,
    fontWeight: "700",
    letterSpacing: -0.7,
    color: cor.preto,
    marginTop: 6,
    minHeight: 31,
  },
  apoio: { ...texto.corpo, color: cor.cinza500, marginTop: espaco.s2 },
  aviso: { marginTop: espaco.s3 },
  refRotulo: {
    fontSize: 15,
    fontWeight: "600",
    color: cor.preto,
    marginTop: 18,
    marginBottom: espaco.s2,
  },
  refOpcional: { color: cor.cinza500, fontWeight: "500" },
  campo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: raio.md,
    backgroundColor: cor.cinza100,
  },
  campoFoco: {
    backgroundColor: cor.branco,
    borderWidth: 2,
    borderColor: cor.azul,
    paddingHorizontal: 16,
  },
  campoErro: {
    borderWidth: 2,
    borderColor: cor.vermelho,
    paddingHorizontal: 16,
  },
  entrada: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    fontSize: 18,
    color: cor.preto,
    outlineColor: "transparent", // web: o foco já pinta a borda azul do campo
  },
  refApoio: { ...texto.pequeno, color: cor.cinza500, marginTop: 6 },
  campoRua: { marginTop: 10 },
  erro: {
    ...texto.pequeno,
    color: cor.vermelho,
    marginTop: 6,
  },
  acao: { marginTop: espaco.s4 },
});
