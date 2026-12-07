// P1 · ¿Para dónde vas? (spec P1; tela p1-para-donde.png; D-002, D-050, D-069).
// "¿Lo de siempre?" (PY-207): só no celular; toque cria a busca e vai à P3.
// E1 (PY-326; D-047): cartão de estrelas no rodapé, uma vez por viagem.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, useIsFocused, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient } from "@/api/consultas";
import { ErroSemSinal, ErroServidor } from "@/api/resposta";
import type { EstrelasPendente, PontaRodando } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { Dialogo } from "@/componentes/Dialogo";
import { Icone } from "@/componentes/Icone";
import { Logo } from "@/componentes/Logo";
import {
  estadoBusca,
  estadoGrade,
  limparTexto,
  type LoDeSiempre,
  MAX_TEXTO,
  type OrigemDestino,
  type Posicao,
} from "@/componentes/pasajero/p1";
import {
  CartaoEstrelas,
  type CartaoEstrelasRef,
} from "@/componentes/pasajero/CartaoEstrelas";
import { falhaCriarBusca } from "@/componentes/pasajero/p2";
import { usePosicao } from "@/componentes/pasajero/usePosicao";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { useLocal } from "@/estado/store";
import { useDestino } from "@/estado/useDestino";
import {
  CHAVE_LO_DE_SIEMPRE,
  lerLoDeSiempre,
  quitarDoLoDeSiempre,
  salvarUltimaEsquina,
} from "@/local/loDeSiempre";
import { registrarEvento } from "@/servicos/eventos";
import { abrirAjustesApp, pedirLocalizacao } from "@/servicos/permissoes";
import { t } from "@/textos/es";

const tx = t.pasajero.p1;

/** Spec "Pronto quando": a ponta de um chofer novo aparece em ≤ 40 s (ping 10 s + isto). */
const ATUALIZA_GRADE_MS = 15_000;
const ATUALIZA_POSICAO_MS = 60_000;
const ESPERA_DIGITAR_MS = 250;

/** ~11 m: a posição muda um pouco a cada leitura e não deve trocar a consulta à toa. */
function chave(p: Posicao | null): string | null {
  return p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : null;
}

function useAtrasado<T>(valor: T, ms: number): T {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const id = setTimeout(() => setAtrasado(valor), ms);
    return () => clearTimeout(id);
  }, [valor, ms]);
  return atrasado;
}

async function chamarRodandoAhora(p: Posicao): Promise<PontaRodando[]> {
  const { rpc } = await import("@/api/rpc");
  const r = await rpc.rodandoAhora(p);
  if (!r.ok) throw new ErroServidor(r.erro);
  return r.pontas;
}

async function chamarSugerir(
  textoBusca: string,
  p: Posicao | null,
): Promise<string[]> {
  const { rpc } = await import("@/api/rpc");
  // Sem posição, o servidor sugere as pontas da cidade toda.
  const r = await rpc.sugerirPontas({ texto: textoBusca, ...p });
  if (!r.ok) throw new ErroServidor(r.erro);
  return r.pontas;
}

export default function P1() {
  const focada = useIsFocused();
  const online = useLocal((s) => s.online);
  const { posicao, reler } = usePosicao({
    ativa: focada,
    intervaloMs: ATUALIZA_POSICAO_MS,
  });
  const pos = typeof posicao === "object" ? posicao : null;

  // ── E1 · Estrellas (PY-326): a rotaPara traz a viagem a avaliar uma vez; a tela a
  // segura até sumir (a marca no celular tira a E1 do destino logo que ela aparece).
  const destino = useDestino();
  const e1Destino =
    destino.status === "ok" ? (destino.destino.e1 ?? null) : null;
  const [e1Visto, setE1Visto] = useState<EstrelasPendente | null>(null);
  const [e1Fechado, setE1Fechado] = useState<string | null>(null);
  if (
    e1Destino &&
    e1Destino.apartado_id !== e1Visto?.apartado_id &&
    e1Destino.apartado_id !== e1Fechado
  )
    setE1Visto(e1Destino);
  const e1 = e1Visto && e1Visto.apartado_id !== e1Fechado ? e1Visto : null;
  const e1Ref = useRef<CartaoEstrelasRef>(null);
  const topoE1 = useRef(Number.POSITIVE_INFINITY);
  const [alturaE1, setAlturaE1] = useState(0);

  const [digitado, setDigitado] = useState("");
  const [focoCampo, setFocoCampo] = useState(false);
  const textoBusca = useAtrasado(limparTexto(digitado), ESPERA_DIGITAR_MS);

  const grade = useQuery({
    queryKey: ["pasajero", "rodandoAhora", chave(pos)],
    queryFn: () => chamarRodandoAhora(pos!),
    enabled: focada && pos !== null,
    refetchInterval: focada ? ATUALIZA_GRADE_MS : false,
    placeholderData: keepPreviousData,
  });

  const sugestoes = useQuery({
    queryKey: ["pasajero", "sugerirPontas", textoBusca, chave(pos)],
    queryFn: () => chamarSugerir(textoBusca, pos),
    enabled: focada && posicao !== "carregando" && textoBusca !== "",
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const estado = estadoGrade({
    posicao,
    online,
    pontas: grade.data,
    falha: grade.isError
      ? grade.error instanceof ErroSemSinal
        ? "semSinal"
        : "erro"
      : null,
  });
  const busca = estadoBusca({
    texto: digitado,
    pontas: sugestoes.isError ? undefined : sugestoes.data,
  });

  function escolher(ponta: string, origem: OrigemDestino) {
    const limpa = limparTexto(ponta);
    if (!limpa) return;
    void registrarEvento("destino_escolhido", { ponta: limpa, origem });
    router.push({ pathname: "/esquina", params: { ponta: limpa } });
  }

  // ── "¿Lo de siempre?" (PY-207): toque cria a busca e vai direto à P3 ──────
  const loDeSiempre = useQuery({
    queryKey: CHAVE_LO_DE_SIEMPRE,
    queryFn: lerLoDeSiempre,
    staleTime: Infinity,
  });
  const [quitando, setQuitando] = useState<LoDeSiempre | null>(null);
  const [falhaLds, setFalhaLds] = useState<
    "limite" | "semSinal" | "erro" | null
  >(null);

  async function usarLoDeSiempre(item: LoDeSiempre) {
    setFalhaLds(null);
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.criarBusca({
        ponta: item.ponta,
        lat: item.lat,
        lng: item.lng,
        esquinaNome: item.esquina_nome,
        referencia: item.referencia,
      });
    } catch (e) {
      setFalhaLds(e instanceof ErroSemSinal ? "semSinal" : "erro");
      return;
    }
    const f = falhaCriarBusca(r);
    if (f === "estadoMudou") {
      // Tem pedido ou apartado aberto: a guarda leva à tela certa.
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      return;
    }
    if (f) {
      setFalhaLds(f === "limite" ? "limite" : "erro");
      return;
    }
    void registrarEvento("destino_escolhido", {
      ponta: item.ponta,
      origem: "lo_de_siempre",
    });
    void salvarUltimaEsquina({
      lat: item.lat,
      lng: item.lng,
      nome: item.esquina_nome ?? t.pasajero.p2.semNome,
    });
    void queryClient.invalidateQueries({
      queryKey: ["pasajero", "ultimaEsquina"],
    });
    await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    router.push("/carros" as Href);
  }

  async function quitar(item: LoDeSiempre) {
    setQuitando(null);
    await quitarDoLoDeSiempre(item);
    await queryClient.invalidateQueries({ queryKey: CHAVE_LO_DE_SIEMPRE });
  }

  async function activarUbicacion() {
    const p = await pedirLocalizacao();
    if (p === "negada") await abrirAjustesApp();
    await reler();
  }

  return (
    <SafeAreaView
      style={s.tela}
      // E1: tocar em qualquer outra coisa da P1 fecha o cartão (spec E1, "Ignorado")
      onStartShouldSetResponderCapture={(ev) => {
        if (e1 && ev.nativeEvent.pageY < topoE1.current)
          e1Ref.current?.fecharPorFora();
        return false;
      }}
    >
      <ScrollView
        contentContainerStyle={[
          s.rolagem,
          e1 && { paddingBottom: alturaE1 + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.cabecalho}>
          <Logo />
          <Pressable
            testID="p1-conta"
            accessibilityRole="button"
            accessibilityLabel={tx.conta}
            onPress={() => router.push("/cuenta")}
            style={s.conta}
          >
            <Icone nome="user" />
          </Pressable>
        </View>

        <Text style={s.titulo}>{tx.titulo}</Text>

        <View style={[s.campo, focoCampo && s.campoFoco]}>
          <Icone nome="search" cor={cor.cinza500} />
          <TextInput
            testID="p1-campo"
            style={s.entrada}
            value={digitado}
            onChangeText={setDigitado}
            onFocus={() => setFocoCampo(true)}
            onBlur={() => setFocoCampo(false)}
            placeholder={tx.placeholder}
            placeholderTextColor={cor.cinza500}
            maxLength={MAX_TEXTO}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => escolher(digitado, "texto")}
          />
        </View>

        {busca.tipo === "inativa" && !!loDeSiempre.data?.length && (
          <>
            <Text style={s.secao}>{tx.loDeSiempre}</Text>
            <View style={s.linhaGrade} testID="p1-lo-de-siempre">
              {loDeSiempre.data.map((item) => (
                <CartaoLoDeSiempre
                  key={`${item.ponta}-${item.lat}-${item.lng}`}
                  item={item}
                  onPress={() => usarLoDeSiempre(item)}
                  onLongPress={() => setQuitando(item)}
                />
              ))}
              {loDeSiempre.data.length === 1 && <View style={s.vago} />}
            </View>
            {falhaLds && (
              <Text style={s.falhaLds} testID="p1-lds-falha">
                {falhaLds === "limite"
                  ? t.pasajero.p2.limite
                  : falhaLds === "semSinal"
                    ? t.geral.semSinal
                    : t.geral.erroServidor}
              </Text>
            )}
          </>
        )}

        {busca.tipo === "inativa" ? (
          <>
            <Text style={s.secao}>{tx.rodandoAhora}</Text>
            <Grade
              estado={estado}
              aoEscolher={(p) => escolher(p, "grade")}
              aoActivar={activarUbicacion}
              aoReintentar={() => grade.refetch()}
            />
          </>
        ) : (
          <Busca estado={busca} aoEscolher={(p) => escolher(p, "texto")} />
        )}

        <Text style={s.rodape}>{tx.rodape}</Text>
      </ScrollView>

      {e1 && (
        <View
          style={s.e1}
          onLayout={(ev) => {
            topoE1.current = ev.nativeEvent.layout.y;
            setAlturaE1(ev.nativeEvent.layout.height);
          }}
        >
          <CartaoEstrelas
            key={e1.apartado_id}
            ref={e1Ref}
            e1={e1}
            aoSumir={() => {
              setE1Fechado(e1.apartado_id);
              topoE1.current = Number.POSITIVE_INFINITY;
            }}
          />
        </View>
      )}

      <Dialogo
        visivel={quitando !== null}
        titulo={quitando ? quitando.ponta.toUpperCase() : ""}
        texto={
          quitando?.esquina_nome
            ? tx.enEsquina(quitando.esquina_nome)
            : undefined
        }
        onFechar={() => setQuitando(null)}
        botoes={[
          {
            titulo: tx.quitar,
            onPress: () => quitando && quitar(quitando),
            local: true,
          },
          { titulo: tx.volver, onPress: () => setQuitando(null), local: true },
        ]}
      />
    </SafeAreaView>
  );
}

// ── "¿Lo de siempre?" ─────────────────────────────────────────────────────────

function CartaoLoDeSiempre({
  item,
  onPress,
  onLongPress,
}: {
  item: LoDeSiempre;
  onPress: () => unknown;
  onLongPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        item.esquina_nome
          ? `${item.ponta}, ${tx.enEsquina(item.esquina_nome)}`
          : item.ponta
      }
      onPress={() => void onPress()}
      onLongPress={onLongPress}
      delayLongPress={450}
      style={({ pressed }) => [s.lds, pressed && s.apertado]}
    >
      <View style={s.ldsLetrero}>
        <Text style={s.ldsPonta} numberOfLines={2}>
          {item.ponta.toUpperCase()}
        </Text>
      </View>
      {item.esquina_nome ? (
        <Text style={s.ldsEsquina} numberOfLines={2}>
          {tx.enEsquina(item.esquina_nome)}
        </Text>
      ) : null}
    </Pressable>
  );
}

// ── Grade "Rodando ahora" ─────────────────────────────────────────────────────

function Grade({
  estado,
  aoEscolher,
  aoActivar,
  aoReintentar,
}: {
  estado: ReturnType<typeof estadoGrade>;
  aoEscolher: (ponta: string) => void;
  aoActivar: () => unknown;
  aoReintentar: () => unknown;
}) {
  switch (estado.tipo) {
    case "carregando":
      return (
        <Pares
          itens={[1, 2, 3, 4, 5, 6]}
          render={(i) => <View key={i} style={[s.placa, s.esqueleto]} />}
          testID="p1-esqueleto"
        />
      );
    case "comCarros":
      return (
        <Pares
          itens={estado.pontas}
          testID="p1-grade"
          render={(p) => (
            <Pressable
              key={p.ponta}
              accessibilityRole="button"
              accessibilityLabel={`${p.ponta}, ${tx.carros(p.carros)}`}
              onPress={() => aoEscolher(p.ponta)}
              style={({ pressed }) => [s.placa, pressed && s.apertado]}
            >
              <View style={s.filete} pointerEvents="none" />
              <Text style={s.placaNome} numberOfLines={2}>
                {p.ponta.toUpperCase()}
              </Text>
              <Text style={s.placaN}>{tx.carros(p.carros)}</Text>
            </Pressable>
          )}
        />
      );
    case "vazia":
      return (
        <View style={s.caixa} testID="p1-vazia">
          <Text style={s.caixaTexto}>{tx.vazia}</Text>
        </View>
      );
    case "semLocalizacao":
      return (
        <View style={s.caixa} testID="p1-sem-localizacao">
          <Text style={s.caixaTexto}>{tx.semLocalizacao}</Text>
          <BotaoAcao
            testID="p1-activar"
            titulo={tx.activarUbicacion}
            onPress={aoActivar}
            local
          />
        </View>
      );
    case "semSinal":
    case "erro":
      return (
        <View style={s.caixa} testID={`p1-${estado.tipo}`}>
          <Text style={s.caixaTexto}>
            {estado.tipo === "semSinal"
              ? t.geral.semSinal
              : t.geral.erroServidor}
          </Text>
          <BotaoAcao
            titulo={tx.reintentar}
            onPress={aoReintentar}
            variante="secundario"
            avisoSemSinal={null}
          />
        </View>
      );
  }
}

/** Duas colunas; a última fica sozinha à esquerda quando o número é ímpar. */
function Pares<T>({
  itens,
  render,
  testID,
}: {
  itens: T[];
  render: (item: T) => React.ReactNode;
  testID?: string;
}) {
  const linhas: T[][] = [];
  for (let i = 0; i < itens.length; i += 2) linhas.push(itens.slice(i, i + 2));
  return (
    <View style={s.grade} testID={testID}>
      {linhas.map((par, i) => (
        <View key={i} style={s.linhaGrade}>
          {par.map(render)}
          {par.length === 1 && <View style={s.vago} />}
        </View>
      ))}
    </View>
  );
}

// ── Autocompletar ─────────────────────────────────────────────────────────────

function Busca({
  estado,
  aoEscolher,
}: {
  estado: ReturnType<typeof estadoBusca>;
  aoEscolher: (ponta: string) => void;
}) {
  if (estado.tipo === "inativa") return null;
  if (estado.tipo === "sugestoes") {
    return (
      <View style={s.sugestoes} testID="p1-sugestoes">
        {estado.pontas.map((p) => (
          <Pressable
            key={p}
            accessibilityRole="button"
            onPress={() => aoEscolher(p)}
            style={({ pressed }) => [s.sugestao, pressed && s.apertado]}
          >
            <View style={s.letrero}>
              <Text style={s.letreroTexto}>{p.toUpperCase()}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <View style={s.semSugestao} testID={`p1-${estado.tipo}`}>
      {estado.tipo === "semSugestao" && (
        <Text style={s.caixaTexto}>{tx.semSugestao}</Text>
      )}
      <BotaoAcao
        testID="p1-buscar"
        titulo={tx.buscar(estado.texto)}
        onPress={() => aoEscolher(estado.texto)}
        local
      />
    </View>
  );
}

const s = StyleSheet.create({
  lds: {
    flex: 1,
    backgroundColor: cor.branco,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: cor.cinza200,
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 10,
  },
  ldsLetrero: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    backgroundColor: cor.amarelo,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#9C7C00", // --amarelo-linha do kit
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  ldsPonta: {
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.3,
    color: cor.preto,
  },
  ldsEsquina: { fontSize: 15, lineHeight: 20, color: cor.cinza500 },
  falhaLds: {
    fontSize: 15,
    color: cor.vermelho,
    marginTop: espaco.s2,
  },
  tela: { flex: 1, backgroundColor: cor.branco },
  e1: { position: "absolute", left: 12, right: 12, bottom: 12 },
  rolagem: {
    flexGrow: 1,
    paddingHorizontal: espaco.margem,
    paddingTop: 16,
    paddingBottom: 34,
  },
  cabecalho: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  conta: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cor.cinza100,
    alignItems: "center",
    justifyContent: "center",
  },
  titulo: { ...texto.h1, color: cor.preto, marginTop: 22 },
  campo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 56,
    marginTop: espaco.s4,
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
  entrada: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    fontSize: 18,
    color: cor.preto,
    outlineColor: "transparent", // web: o foco já pinta a borda azul do campo
  },
  secao: {
    fontSize: 17,
    lineHeight: 20,
    fontWeight: "700",
    color: cor.preto,
    marginTop: 22,
    marginBottom: 10,
  },
  grade: { gap: 10 },
  linhaGrade: { flexDirection: "row", gap: 10 },
  vago: { flex: 1 },
  placa: {
    flex: 1,
    height: 94,
    borderRadius: 18,
    backgroundColor: cor.amarelo,
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 14,
    justifyContent: "space-between",
  },
  filete: {
    position: "absolute",
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderWidth: 1.5,
    borderColor: "#9C7C00", // --amarelo-linha do kit
    borderRadius: 14,
  },
  placaNome: {
    fontSize: 24,
    lineHeight: 24,
    fontWeight: "900",
    letterSpacing: -0.6,
    color: cor.preto,
  },
  placaN: { fontSize: 14, fontWeight: "600", color: "#4A3D00" },
  esqueleto: { backgroundColor: cor.cinza100 },
  apertado: { opacity: 0.8 },
  caixa: {
    backgroundColor: cor.cinza100,
    borderRadius: 24,
    padding: espaco.s5,
    gap: espaco.s4,
  },
  caixaTexto: { ...texto.corpo, color: cor.cinza700 },
  sugestoes: { marginTop: espaco.s4 },
  sugestao: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: cor.cinza200,
    alignItems: "flex-start",
  },
  letrero: {
    backgroundColor: cor.amarelo,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#9C7C00",
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  letreroTexto: {
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.4,
    color: cor.preto,
  },
  semSugestao: { marginTop: espaco.s5, gap: espaco.s4 },
  rodape: {
    ...texto.pequeno,
    color: cor.cinza500,
    textAlign: "center",
    marginTop: "auto",
    paddingTop: espaco.s8,
    paddingHorizontal: 16,
  },
});
