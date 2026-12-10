// P3 · Carros para CENTRO (spec P3; telas p3-carros.png e p3-vacia.png;
// D-036, D-050, D-053, D-055, D-058, D-075). A lista vem do `vienen_hacia_ti` a cada
// 10 s, só com a tela na frente: todos os carros do letreiro dela a até 5 km, primeiro
// os que vêm; quem saiu fica 5 s num cartão cinza com o motivo.
import { useQuery } from "@tanstack/react-query";
import {
  router,
  useIsFocused,
  useLocalSearchParams,
  type Href,
} from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { ErroSemSinal, ErroServidor } from "@/api/resposta";
import type { CarroLista } from "@/api/tipos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { DialogoNaoAprovado } from "@/componentes/cadastro/DialogoNaoAprovado";
import { Dialogo } from "@/componentes/Dialogo";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import {
  CartaoCarro,
  CartaoEsqueleto,
} from "@/componentes/pasajero/CartaoCarro";
import { distanciaM, fimDoLimite, restante } from "@/componentes/pasajero/p2";
import {
  agoraMs,
  aplicarResposta,
  ATUALIZA_MS,
  cartoes,
  comecouAVir,
  CUANTOS,
  estadoLista,
  exibidos,
  FAIXA_VINDO_MS,
  falhaApartar,
  focoValido,
  idadeDados,
  inicioDosOutros,
  LISTA_VAZIA,
  marcadoresLista,
  nomeCarro,
  proximoVencimento,
  quadroP3,
  revisadoHa,
  type Cuantos,
  type FalhaApartar,
  type Lista,
  ZOOM_MAX_P3,
} from "@/componentes/pasajero/p3";
import { letreiroTexto } from "@/componentes/pasajero/p1";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { contaLiberada } from "@/estado/verificacao";
import { lerUltimaEsquina } from "@/local/ultimaEsquina";
import { registrarEvento } from "@/servicos/eventos";
import { Mapa, type Enquadramento } from "@/servicos/mapa";
import { abrirAjustesApp, lerAvisos, pedirAvisos } from "@/servicos/permissoes";
import { useSeguirMapa } from "@/servicos/useSeguirMapa";
import { aDistancia, metros } from "@/textos/formato";
import { t } from "@/textos/es";

const tx = t.pasajero.p3;

/** A folha nunca passa disto; o resto rola (D-097: o mapa precisa de espaço). */
const FOLHA_MAX = 0.5;
/** Folga entre o mapa útil e o que o cobre (cabeçalho, folha). */
const FOLGA_MAPA = 8;
const TICK_MS = 5_000;

type Falha = FalhaApartar | "semSinal";

/** Pulso da lista vazia: a tela mostra que está procurando (D-075, "vazio vivo"). */
function Pulso() {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={s.pulso}>
      <Animated.View
        style={[
          s.pulsoOnda,
          {
            opacity: v.interpolate({
              inputRange: [0, 1],
              outputRange: [0.5, 0],
            }),
            transform: [
              {
                scale: v.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 2.6],
                }),
              },
            ],
          },
        ]}
      />
      <View style={s.pulsoMiolo} />
    </View>
  );
}

function textoVolta(volta?: string, nome?: string): string | null {
  const quem = nome || t.pasajero.p4.oChofer;
  const m = t.pasajero.p4.motivo;
  switch (volta) {
    case "noPasa":
    case "noRespondio":
    case "semPuestos":
    case "dejoDeRodar":
      return m[volta](quem);
    case "limite":
      return tx.limite;
    case "indisponivel":
      return tx.indisponivel;
    default:
      return null;
  }
}

export default function P3() {
  const focada = useIsFocused();
  const insets = useSafeAreaInsets();
  const semSinal = useSemSinal();
  // Volta da P4 sem próximo carro (ou com limite / carro sumido): faixa do motivo.
  const params = useLocalSearchParams<{ volta?: string; nome?: string }>();
  const faixaVolta = textoVolta(params.volta, params.nome);
  const estado = useEstado();
  const busca = estado.data?.busca ?? null;

  const ultima = useQuery({
    queryKey: ["pasajero", "ultimaEsquina"],
    queryFn: lerUltimaEsquina,
    staleTime: Infinity,
  });

  const [cuantos, setCuantos] = useState<Cuantos>(1);
  const listaRef = useRef<Lista>(LISTA_VAZIA);
  const aberturaRef = useRef(true);
  // a primeira lista desta tela (ou deste ¿Cuántos?) não dá faixa de "viene hacia ti"
  const jaViuRef = useRef(false);
  const [vindo, setVindo] = useState<CarroLista | null>(null);
  useEffect(() => {
    if (!vindo) return;
    const id = setTimeout(() => setVindo(null), FAIXA_VINDO_MS);
    return () => clearTimeout(id);
  }, [vindo]);

  const lista = useQuery({
    queryKey: ["pasajero", "vienen", busca?.id ?? null, cuantos],
    enabled: focada && !!busca,
    refetchInterval: focada ? ATUALIZA_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.vienenHaciaTi({
        busca: busca!.id,
        cuantos,
        exibidos: exibidos(listaRef.current),
        // `abertura` grava lista_exibida (D-052): só a primeira desta tela
        modo: aberturaRef.current ? "abertura" : "lista",
      });
      if (!r.ok) {
        // Busca substituída ou encerrada: a guarda leva à tela certa.
        void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
        throw new ErroServidor(r.erro);
      }
      aberturaRef.current = false;
      const nova = aplicarResposta(listaRef.current, r);
      const comecou = comecouAVir(
        jaViuRef.current ? listaRef.current : null,
        nova,
      );
      jaViuRef.current = true;
      listaRef.current = nova;
      if (comecou) {
        setVindo(comecou);
        try {
          Vibration.vibrate(400); // sem push: só com a tela na frente
        } catch {
          // sem vibração no aparelho (ou na web): a faixa basta
        }
      }
      return nova;
    },
  });

  // Relógio da tela: some o cartão cinza aos 5 s e conta o "Actualizado hace".
  const [agora, setAgora] = useState(agoraMs);
  useEffect(() => {
    if (!focada) return;
    const id = setInterval(() => setAgora(agoraMs()), TICK_MS);
    return () => clearInterval(id);
  }, [focada]);
  const vence = lista.data ? proximoVencimento(lista.data, agora) : null;
  useEffect(() => {
    if (vence === null) return;
    const id = setTimeout(
      () => setAgora(agoraMs()),
      Math.max(0, vence - agoraMs()) + 50,
    );
    return () => clearTimeout(id);
  }, [vence]);

  const [falha, setFalha] = useState<Falha | null>(null);
  const [limiteAte, setLimiteAte] = useState<number | null>(null);
  useEffect(() => {
    if (limiteAte === null) return;
    const id = setTimeout(() => setLimiteAte(null), restante(limiteAte));
    return () => clearTimeout(id);
  }, [limiteAte]);

  // D-053: sem permissão de avisos, um único diálogo antes de apartar.
  const [semAvisosPara, setSemAvisosPara] = useState<CarroLista | null>(null);
  const apartarIgualRef = useRef(false);
  // D-080: conta ainda não aprovada (com a trava ligada) → o diálogo explica, sem pedido.
  const [naoAprovado, setNaoAprovado] = useState(false);

  const [tela, setTela] = useState({ largura: 0, altura: 0 });
  const [alturaFolha, setAlturaFolha] = useState(0);
  const [fimTopo, setFimTopo] = useState(0);
  // D-097: o mapa segue Tú e os carros até o dedo mexer; o centrar volta a seguir.
  const mapa = useSeguirMapa("p3");
  // D-100: o carro em foco (chofer_id), escolhido tocando no cartão
  const [foco, setFoco] = useState<string | null>(null);

  // Sem busca aberta (aberta à mão, ou a busca acabou): volta à P1.
  useEffect(() => {
    if (estado.data && !estado.data.busca) router.replace("/destino" as Href);
  }, [estado.data]);

  function mudarCuantos(n: Cuantos) {
    if (n === cuantos) return;
    void registrarEvento("cuantos_alterado", { de: cuantos, para: n });
    // outro filtro: a lista recomeça (quem some por falta de puestos não é "saída")
    listaRef.current = LISTA_VAZIA;
    jaViuRef.current = false;
    setVindo(null);
    setFoco(null);
    setFalha(null);
    setCuantos(n);
  }

  async function apartar(c: CarroLista) {
    if (!busca) return;
    setFalha(null);
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.apartar({
        busca: busca.id,
        chofer: c.chofer_id,
        cuantos,
        origem: "lista",
      });
    } catch (e) {
      setFalha(e instanceof ErroSemSinal ? "semSinal" : "erro");
      return;
    }
    if (!r.ok && r.erro === "nao_aprovado") {
      // O app achava que estava liberada: o servidor manda (R7).
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      setNaoAprovado(true);
      return;
    }
    const f = falhaApartar(r);
    if (f === null || f === "estadoMudou") {
      // Pedido criado (→ P4) ou já há outro pedido/apartado: a guarda leva à tela.
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      return;
    }
    if (f === "limite") setLimiteAte(fimDoLimite());
    if (f === "indisponivel") void lista.refetch();
    setFalha(f);
  }

  async function tocarApartar(c: CarroLista) {
    const v = estado.data?.verificacao;
    if (v && !contaLiberada(v)) {
      setNaoAprovado(true);
      return;
    }
    if (!apartarIgualRef.current && (await lerAvisos()) !== "concedida") {
      setSemAvisosPara(c);
      return;
    }
    await apartar(c);
  }

  // D-100: tocar no cartão foca o carro (de novo: tira o foco) e o mapa volta a seguir
  function tocarCartao(c: CarroLista, posicao: number) {
    if (foco === c.chofer_id) {
      setFoco(null);
    } else {
      setFoco(c.chofer_id);
      void registrarEvento("carro_enfocado", { posicao, direcao: c.direcao });
    }
    mapa.centrar();
  }
  function centrar() {
    setFoco(null);
    mapa.centrar();
  }

  function voltarDestino() {
    router.dismissTo("/destino" as Href);
  }
  function voltarEsquina() {
    if (!busca) return;
    router.dismissTo({
      pathname: "/esquina",
      params: { ponta: busca.ponta, origem: busca.origem ?? "" },
    } as Href);
  }

  const dados = lista.data ?? null;
  const visiveis = dados ? cartoes(dados, agora) : [];
  const ativos = visiveis.filter((c) => c.tipo === "carro").length;
  const situacao = estadoLista(dados);
  const idade = idadeDados(lista.dataUpdatedAt, agora);
  const revisado = revisadoHa(lista.dataUpdatedAt, agora);
  const outrosEm = inicioDosOutros(visiveis);
  const ponta = busca?.ponta ?? "";
  // D-100: o foco segue o chofer_id; o carro sumiu da lista → o foco termina
  const focoAtual = focoValido(foco, visiveis);
  if (foco && !focoAtual) setFoco(null);
  const bloqueado = limiteAte !== null;

  // A esquina da busca vem do estado; o nome mostrado ("Cerca de …") é o que a P2
  // salvou no celular, se for a mesma esquina (o servidor guarda só a rua).
  const esquinaPos = busca ? { lat: busca.lat, lng: busca.lng } : null;
  const ultimaAqui =
    ultima.data && esquinaPos && distanciaM(ultima.data, esquinaPos) < 120
      ? ultima.data
      : null;
  const esquinaNome = ultimaAqui?.nome ?? busca?.esquina_nome ?? "";
  // PY-089: "Tú" na esquina e os carros da lista, com a mesma distância do cartão.
  const marcadores = marcadoresLista(
    esquinaPos,
    visiveis,
    t.pasajero.p2.tu,
    metros,
    focoAtual?.id ?? null,
  );
  // apareceu o 1º carro (ou sumiu o último): volta a seguir; e é o estado do mapa_gesto
  mapa.marcar(visiveis.length > 0 ? "com_carros" : "sem_carros");
  // D-097: o Tú fica parado no meio da área livre (entre o cabeçalho e a folha) e os
  // carros do mapa cabem por zoom; os que saíram (apagados) podem ficar fora.
  // D-100: com foco, só o Tú e o carro (marco: vai na hora); foco num carro saindo,
  // sem quadro: a câmera fica parada até o cartão sumir.
  const quadro = quadroP3(focoAtual, marcadores);
  const enquadrar: Enquadramento | null =
    mapa.seguindo && quadro && esquinaPos && fimTopo > 0 && alturaFolha > 0
      ? {
          ids: quadro.ids,
          ancora: "tu",
          marco: quadro.marco,
          margem: {
            topo: fimTopo + FOLGA_MAPA,
            base: alturaFolha + FOLGA_MAPA,
            esquerda: 0,
            direita: 0,
          },
          zoomMax: ZOOM_MAX_P3,
          zoomMin: quadro.zoomMin,
        }
      : null;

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
      {/* D-097: mapa em tela cheia atrás da folha (como a P5); nunca muda de tamanho */}
      <View style={StyleSheet.absoluteFill}>
        {esquinaPos && (
          <Mapa
            centro={esquinaPos}
            zoom={ZOOM_MAX_P3}
            marcadores={marcadores}
            enquadrar={enquadrar}
            aoMoverInicio={mapa.pararDeSeguir}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>

      {(!mapa.seguindo || focoAtual) && esquinaPos && (
        <Pressable
          testID="p3-centrar"
          accessibilityRole="button"
          accessibilityLabel={t.pasajero.p5.centrarMapa}
          onPress={centrar}
          style={[s.centrar, { bottom: alturaFolha + 14 }]}
        >
          <Icone nome="centrar" tamanho={24} />
        </Pressable>
      )}

      <View
        style={[s.topo, { top: insets.top + 6 }]}
        onLayout={(e) =>
          setFimTopo(e.nativeEvent.layout.y + e.nativeEvent.layout.height)
        }
      >
        <View style={s.topoLinha}>
          <View style={s.letrero}>
            <Text style={s.letreroTexto} numberOfLines={1}>
              {letreiroTexto(busca?.origem, busca?.ponta ?? "")}
            </Text>
          </View>
          <Pressable
            testID="p3-cambiar-ponta"
            accessibilityRole="button"
            onPress={voltarDestino}
            hitSlop={8}
            style={s.cambiar}
          >
            <Text style={s.cambiarTexto}>{tx.cambiar}</Text>
          </Pressable>
        </View>
        <View style={[s.topoLinha, s.topoLinha2]}>
          <View style={s.esquina}>
            <Icone nome="pin" cor={cor.azul} tamanho={22} />
            <Text style={s.esquinaTexto} numberOfLines={1}>
              {esquinaNome}
            </Text>
          </View>
          <Pressable
            testID="p3-cambiar-esquina"
            accessibilityRole="button"
            onPress={voltarEsquina}
            hitSlop={8}
            style={s.cambiar}
          >
            <Text style={s.cambiarTexto}>{tx.cambiar}</Text>
          </Pressable>
        </View>
      </View>

      <View
        style={[s.folha, { maxHeight: tela.altura * FOLHA_MAX || undefined }]}
        onLayout={(e) => setAlturaFolha(e.nativeEvent.layout.height)}
      >
        <ScrollView
          contentContainerStyle={[
            s.folhaConteudo,
            { paddingBottom: 24 + insets.bottom },
          ]}
          bounces={false}
        >
          {faixaVolta && <Faixa texto={faixaVolta} estilo={s.faixa} />}
          {vindo && (
            <View style={s.vindo} testID="p3-vindo" accessibilityRole="alert">
              <Text style={s.vindoTitulo}>{tx.vindo}</Text>
              <Text style={s.vindoTexto}>
                {tx.vindoCarro(nomeCarro(vindo), aDistancia(vindo.distancia_m))}
              </Text>
            </View>
          )}
          {semSinal && (
            <Faixa texto={tx.semSinal} tipo="erro" estilo={s.faixa} />
          )}

          {situacao === "vazia" ? (
            <>
              <View style={s.buscandoLinha}>
                <Pulso />
                <Text style={s.buscando} testID="p3-vazia">
                  {tx.buscando(ponta)}
                </Text>
              </View>
              <Text style={s.vaziaApoio}>{tx.vazia}</Text>
              {revisado !== null && (
                <Text style={s.seActualiza} testID="p3-revisado">
                  {tx.revisado(revisado)}
                </Text>
              )}
              <Text style={s.vaziaRodape}>{tx.vaziaApoio}</Text>
            </>
          ) : (
            <>
              <Text style={s.titulo} testID="p3-titulo">
                {situacao === "carregando" ? " " : tx.titulo(ponta)}
              </Text>
              <Text style={s.apoio}>
                {situacao === "carregando"
                  ? tx.apoio
                  : `${tx.rodando(ativos)} ${tx.apoio}`}
              </Text>
            </>
          )}

          <View style={s.cuantos}>
            <Text style={s.cuantosRotulo}>{tx.cuantos}</Text>
            <View style={s.cuantosOpcoes}>
              {CUANTOS.map((n) => (
                <Pressable
                  key={n}
                  testID={`p3-cuantos-${n}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: n === cuantos }}
                  onPress={() => mudarCuantos(n)}
                  style={[s.cuantosOpcao, n === cuantos && s.cuantosOn]}
                >
                  <Text
                    style={[s.cuantosTexto, n === cuantos && s.cuantosTextoOn]}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {falha && (
            <Faixa
              texto={
                falha === "limite"
                  ? tx.limite
                  : falha === "indisponivel"
                    ? tx.indisponivel
                    : falha === "muitoPerto"
                      ? tx.muitoPerto
                      : falha === "semSinal"
                        ? t.geral.semSinal
                        : t.geral.erroServidor
              }
              tipo={falha === "erro" || falha === "semSinal" ? "erro" : "aviso"}
              estilo={s.faixa}
            />
          )}
          {bloqueado && falha !== "limite" && (
            <Faixa texto={tx.limite} estilo={s.faixa} />
          )}

          {situacao === "vazia" && (
            <BotaoAcao
              testID="p3-cambiar-destino"
              titulo={tx.cambiarDestino}
              variante="secundario"
              local
              onPress={voltarDestino}
              estilo={s.cambiarDestino}
            />
          )}

          <View style={s.cartoes}>
            {situacao === "carregando" && (
              <>
                <CartaoEsqueleto />
                <CartaoEsqueleto />
              </>
            )}
            {visiveis.map((c, i) => (
              <View key={c.carro.chofer_id} style={s.cartoes}>
                {i === outrosEm && (
                  <Text style={s.outros} testID="p3-outros">
                    {tx.outros}
                  </Text>
                )}
                {c.tipo === "carro" ? (
                  <CartaoCarro
                    carro={c.carro}
                    desligado={bloqueado}
                    onApartar={() => tocarApartar(c.carro)}
                    focado={focoAtual?.id === c.carro.chofer_id}
                    onFocar={() => tocarCartao(c.carro, i)}
                  />
                ) : (
                  <CartaoCarro
                    carro={c.carro}
                    motivo={tx.motivo[c.motivo] ?? ""}
                  />
                )}
              </View>
            ))}
          </View>

          {idade !== null && (
            <Text style={s.actualizado} testID="p3-actualizado">
              {tx.actualizado(idade)}
            </Text>
          )}
        </ScrollView>
      </View>

      <Dialogo
        visivel={semAvisosPara !== null}
        titulo={tx.semAvisos}
        onFechar={() => setSemAvisosPara(null)}
        botoes={[
          {
            titulo: tx.activarAvisos,
            onPress: async () => {
              const c = semAvisosPara;
              const p = await pedirAvisos();
              setSemAvisosPara(null);
              if (p === "concedida") {
                if (c) await apartar(c);
              } else if (p === "negada") {
                await abrirAjustesApp();
              }
            },
          },
          {
            titulo: tx.apartarIgual,
            variante: "secundario",
            onPress: async () => {
              const c = semAvisosPara;
              apartarIgualRef.current = true;
              setSemAvisosPara(null);
              if (c) await apartar(c);
            },
          },
        ]}
      />
      {estado.data && (
        <DialogoNaoAprovado
          visivel={naoAprovado}
          verificacao={estado.data.verificacao}
          acao="apartar"
          onFechar={() => setNaoAprovado(false)}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#ECEDEC" },
  centrar: {
    position: "absolute",
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: cor.branco,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  topo: {
    position: "absolute",
    left: 16,
    right: 16,
    backgroundColor: cor.branco,
    borderRadius: 22,
    paddingVertical: 4,
    paddingLeft: 12,
    paddingRight: 6,
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  topoLinha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 50,
  },
  topoLinha2: { borderTopWidth: 1, borderTopColor: cor.cinza200 },
  letrero: {
    flexShrink: 1,
    backgroundColor: cor.amarelo,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#9C7C00", // --amarelo-linha do kit
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  letreroTexto: {
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.4,
    color: cor.preto,
  },
  esquina: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  esquinaTexto: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "600",
    color: cor.preto,
  },
  cambiar: { paddingVertical: 12, paddingHorizontal: 10 },
  cambiarTexto: { fontSize: 16, fontWeight: "700", color: cor.azul },
  folha: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: cor.branco,
    borderTopLeftRadius: raio.lg,
    borderTopRightRadius: raio.lg,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 8,
  },
  folhaConteudo: { paddingTop: 20, paddingHorizontal: 20 },
  faixa: { marginBottom: espaco.s3 },
  titulo: { ...texto.h2, color: cor.preto },
  apoio: { ...texto.pequeno, color: cor.cinza500, marginTop: 4 },
  buscandoLinha: { flexDirection: "row", alignItems: "center", gap: 14 },
  buscando: {
    flex: 1,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: cor.preto,
  },
  pulso: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  pulsoOnda: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: cor.azul,
  },
  pulsoMiolo: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: cor.azul,
  },
  vaziaApoio: { ...texto.lead, color: cor.preto, marginTop: espaco.s3 },
  seActualiza: { ...texto.pequeno, color: cor.cinza500, marginTop: espaco.s2 },
  vaziaRodape: { ...texto.corpo, color: cor.cinza500, marginTop: espaco.s3 },
  vindo: {
    backgroundColor: "#E3F3EA",
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: espaco.s3,
  },
  vindoTitulo: { fontSize: 17, fontWeight: "800", color: cor.verde },
  vindoTexto: { ...texto.corpo, color: cor.preto, marginTop: 2 },
  outros: {
    ...texto.pequeno,
    color: cor.cinza500,
    marginTop: espaco.s2,
  },
  cuantos: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 12,
  },
  cuantosRotulo: { fontSize: 18, fontWeight: "700", color: cor.preto },
  cuantosOpcoes: { flexDirection: "row", gap: 8 },
  cuantosOpcao: {
    width: 50,
    height: 42,
    borderRadius: 14,
    backgroundColor: cor.cinza100,
    alignItems: "center",
    justifyContent: "center",
  },
  cuantosOn: { backgroundColor: cor.preto },
  cuantosTexto: { fontSize: 20, fontWeight: "500", color: cor.preto },
  cuantosTextoOn: { color: cor.branco },
  cambiarDestino: { marginTop: espaco.s2 },
  cartoes: { gap: 8 },
  actualizado: {
    ...texto.pequeno,
    color: cor.cinza500,
    textAlign: "center",
    marginTop: espaco.s3,
  },
});
