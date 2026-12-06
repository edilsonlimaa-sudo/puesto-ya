// P3 · Carros que vienen hacia ti (spec P3; telas p3-carros.png e p3-vacia.png;
// D-036, D-050, D-053, D-055, D-058). A lista vem do `vienen_hacia_ti` a cada 10 s,
// só com a tela na frente; quem saiu fica 5 s num cartão cinza com o motivo.
import { useQuery } from "@tanstack/react-query";
import {
  router,
  useIsFocused,
  useLocalSearchParams,
  type Href,
} from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { ErroSemSinal, ErroServidor } from "@/api/resposta";
import type { CarroLista } from "@/api/tipos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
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
  CUANTOS,
  estadoLista,
  exibidos,
  falhaApartar,
  idadeDados,
  LISTA_VAZIA,
  marcadoresLista,
  proximoVencimento,
  zoomLista,
  type Cuantos,
  type FalhaApartar,
  type Lista,
} from "@/componentes/pasajero/p3";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { lerUltimaEsquina } from "@/local/loDeSiempre";
import { registrarEvento } from "@/servicos/eventos";
import { Mapa } from "@/servicos/mapa";
import { abrirAjustesApp, lerAvisos, pedirAvisos } from "@/servicos/permissoes";
import { metros } from "@/textos/formato";
import { t } from "@/textos/es";

const tx = t.pasajero.p3;

/** O mapa entra por baixo da folha (cantos arredondados). */
const SOBREPOSICAO_FOLHA = 28;
/** A folha nunca passa disto; o resto rola. */
const FOLHA_MAX = 0.62;
const TICK_MS = 5_000;

type Falha = FalhaApartar | "semSinal";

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
      listaRef.current = nova;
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

  const [tela, setTela] = useState({ largura: 0, altura: 0 });
  const [alturaFolha, setAlturaFolha] = useState(0);

  // Sem busca aberta (aberta à mão, ou a busca acabou): volta à P1.
  useEffect(() => {
    if (estado.data && !estado.data.busca) router.replace("/destino" as Href);
  }, [estado.data]);

  function mudarCuantos(n: Cuantos) {
    if (n === cuantos) return;
    void registrarEvento("cuantos_alterado", { de: cuantos, para: n });
    // outro filtro: a lista recomeça (quem some por falta de puestos não é "saída")
    listaRef.current = LISTA_VAZIA;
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
    if (!apartarIgualRef.current && (await lerAvisos()) !== "concedida") {
      setSemAvisosPara(c);
      return;
    }
    await apartar(c);
  }

  function voltarDestino() {
    router.dismissTo("/destino" as Href);
  }
  function voltarEsquina() {
    if (!busca) return;
    router.dismissTo({
      pathname: "/esquina",
      params: { ponta: busca.ponta },
    } as Href);
  }

  const dados = lista.data ?? null;
  const visiveis = dados ? cartoes(dados, agora) : [];
  const ativos = visiveis.filter((c) => c.tipo === "carro").length;
  const situacao = estadoLista(dados);
  const idade = idadeDados(lista.dataUpdatedAt, agora);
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
  );
  const zoom = zoomLista(visiveis);

  const alturaMapa = Math.max(
    0,
    tela.altura - alturaFolha + SOBREPOSICAO_FOLHA,
  );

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
        {esquinaPos && alturaMapa > 0 && (
          <Mapa
            key={zoom}
            centro={esquinaPos}
            zoom={zoom}
            marcadores={marcadores}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>

      <View style={[s.topo, { top: insets.top + 6 }]}>
        <View style={s.topoLinha}>
          <View style={s.letrero}>
            <Text style={s.letreroTexto} numberOfLines={1}>
              {(busca?.ponta ?? "").toUpperCase()}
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
          {semSinal && (
            <Faixa texto={tx.semSinal} tipo="erro" estilo={s.faixa} />
          )}

          {situacao === "vazia" ? (
            <>
              <Text style={s.vazia} testID="p3-vazia">
                {tx.vazia}
              </Text>
              <Text style={s.vaziaApoio}>{tx.vaziaApoio}</Text>
              <Text style={s.seActualiza}>{tx.seActualiza}</Text>
            </>
          ) : (
            <>
              <Text style={s.titulo} testID="p3-titulo">
                {situacao === "carregando" ? " " : tx.titulo(ativos)}
              </Text>
              <Text style={s.apoio}>{tx.apoio}</Text>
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
            {visiveis.map((c) =>
              c.tipo === "carro" ? (
                <CartaoCarro
                  key={c.carro.chofer_id}
                  carro={c.carro}
                  desligado={bloqueado}
                  onApartar={() => tocarApartar(c.carro)}
                />
              ) : (
                <CartaoCarro
                  key={c.carro.chofer_id}
                  carro={c.carro}
                  motivo={tx.motivo[c.motivo]}
                />
              ),
            )}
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
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#ECEDEC" },
  mapa: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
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
  vazia: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "700",
    letterSpacing: -0.65,
    color: cor.preto,
  },
  vaziaApoio: { ...texto.lead, color: cor.preto, marginTop: espaco.s3 },
  seActualiza: { ...texto.pequeno, color: cor.cinza500, marginTop: espaco.s2 },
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
