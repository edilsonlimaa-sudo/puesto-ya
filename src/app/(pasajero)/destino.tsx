// P1 · ¿Cuál te sirve? (spec P1; D-050, D-069, D-090, D-091, D-093, D-094, D-095).
// PROVISÓRIA DO R12 (PY-347): lista o rodando_ahora (trayecto + sentido), filtra no
// celular e cria a busca com `alvos`. "Tus trayectos" junta seguidos e "Lo de siempre"
// sem o desenho final. A trilha Passageiro refaz no PY-353/PY-354 (☆ e folha Seguir,
// [Ver los N…], cartões cinza "Sin carros ahora"). Link aberto (PY-348): cartão provisório
// do trayecto no topo, com os dois sentidos, [Seguir] e Compartir.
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
import type {
  AlvoBusca,
  EstrelasPendente,
  TrayectoPublico,
  OrigemEscolha,
  RespostaRodandoAhora,
  TrayectoRodando,
} from "@/api/tipos";
import { buscarTrayectoPublico } from "@/api/trayectoPublico";
import { alvoDe, alvosParaParam, mesmoAlvo } from "@/api/trayectos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoCompartirTrayecto } from "@/componentes/BotaoCompartirTrayecto";
import { Dialogo } from "@/componentes/Dialogo";
import { Icone } from "@/componentes/Icone";
import { Logo } from "@/componentes/Logo";
import {
  CartaoEstrelas,
  type CartaoEstrelasRef,
} from "@/componentes/pasajero/CartaoEstrelas";
import {
  estadoGrade,
  filtrarTrayectos,
  limparTexto,
  MAX_CARTOES,
  MAX_TEXTO,
  type Posicao,
} from "@/componentes/pasajero/p1";
import { falhaCriarBusca } from "@/componentes/pasajero/p2";
import { usePosicao } from "@/componentes/pasajero/usePosicao";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { useLocal } from "@/estado/store";
import { useDestino } from "@/estado/useDestino";
import {
  CHAVE_LO_DE_SIEMPRE,
  type LoDeSiempre,
  lerLoDeSiempre,
  quitarDoLoDeSiempre,
  salvarUltimaEsquina,
} from "@/local/loDeSiempre";
import { apagarLinkPendente, lerLinkPendente } from "@/local/linkPendente";
import {
  CHAVE_SEGUIDOS,
  conferirFusoes,
  lerSeguidos,
  segue,
  seguirTrayecto,
} from "@/local/trayectosSeguidos";
import { registrarEvento } from "@/servicos/eventos";
import { abrirAjustesApp, pedirLocalizacao } from "@/servicos/permissoes";
import { t } from "@/textos/es";

const tx = t.pasajero.p1;

/** Spec: a lista se atualiza ao abrir e a cada 30 s com a tela visível. */
const ATUALIZA_GRADE_MS = 30_000;
const ATUALIZA_POSICAO_MS = 60_000;

/** ~11 m: a posição muda um pouco a cada leitura e não deve trocar a consulta à toa. */
function chave(p: Posicao | null): string | null {
  return p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : null;
}

async function chamarRodandoAhora(p: Posicao): Promise<RespostaRodandoAhora> {
  const { rpc } = await import("@/api/rpc");
  const r = await rpc.rodandoAhora(p);
  if (!r.ok) throw new ErroServidor(r.erro);
  return { celula: r.celula, trayectos: r.trayectos };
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

  const [filtro, setFiltro] = useState("");
  const [focoCampo, setFocoCampo] = useState(false);
  const filtroLimpo = limparTexto(filtro);

  const grade = useQuery({
    queryKey: ["pasajero", "rodandoAhora", chave(pos)],
    queryFn: () => chamarRodandoAhora(pos!),
    enabled: focada && pos !== null,
    refetchInterval: focada ? ATUALIZA_GRADE_MS : false,
    placeholderData: keepPreviousData,
  });

  const estado = estadoGrade({
    posicao,
    online,
    trayectos: grade.data?.trayectos,
    falha: grade.isError
      ? grade.error instanceof ErroSemSinal
        ? "semSinal"
        : "erro"
      : null,
  });
  const todos = estado.tipo === "comCarros" ? estado.trayectos : [];
  const filtrados = filtrarTrayectos(todos, filtroLimpo);

  // ── "Tus trayectos": seguidos + "Lo de siempre" (só no celular) ──────────
  const seguidos = useQuery({
    queryKey: CHAVE_SEGUIDOS,
    queryFn: lerSeguidos,
    staleTime: Infinity,
  });
  const loDeSiempre = useQuery({
    queryKey: CHAVE_LO_DE_SIEMPRE,
    queryFn: lerLoDeSiempre,
    staleTime: Infinity,
  });
  // Conferência diária de fusão (arq §9.9): sem sessão, uma vez por dia.
  useEffect(() => {
    void conferirFusoes().then((r) => {
      if (!r.mudou) return;
      void queryClient.invalidateQueries({ queryKey: CHAVE_SEGUIDOS });
      void queryClient.invalidateQueries({ queryKey: CHAVE_LO_DE_SIEMPRE });
    });
  }, []);

  // ── Link do trayecto (arq §9.9): consome o `link_pendente` gravado pela rota /t/[id] ──
  const [link, setLink] = useState<TrayectoPublico | null>(null);
  const [avisoLink, setAvisoLink] = useState<string | null>(null);
  useEffect(() => {
    if (!focada) return;
    let viva = true;
    void (async () => {
      const id = await lerLinkPendente();
      if (!id) return;
      try {
        const r = await buscarTrayectoPublico(id);
        await apagarLinkPendente();
        if (!viva) return;
        // juntado a outro: o servidor já devolve o canônico
        if (r.tipo === "ok") setLink(r.trayecto);
        else setAvisoLink(t.trayectos.yaNoEsta);
      } catch {
        // sem sinal: fica pendente para a próxima vez que a P1 abrir
      }
    })();
    return () => {
      viva = false;
    };
  }, [focada]);

  async function seguirDoLink(a: AlvoBusca) {
    const r = await seguirTrayecto(a);
    setAvisoLink(
      r === "ok"
        ? t.pasajero.seguir.listo
        : r === "ja_segue"
          ? t.pasajero.seguir.yaSigues
          : t.pasajero.seguir.limite,
    );
    await queryClient.invalidateQueries({ queryKey: CHAVE_SEGUIDOS });
  }

  // `oferta_vazia` uma vez por abertura, só com a célula (nunca o texto do filtro)
  const ofertaVaziaEnviada = useRef(false);
  const semOferta =
    estado.tipo === "vazia" ||
    (estado.tipo === "comCarros" &&
      filtroLimpo !== "" &&
      filtrados.length === 0);
  const celula = grade.data?.celula ?? null;
  useEffect(() => {
    if (!semOferta || !celula || ofertaVaziaEnviada.current) return;
    ofertaVaziaEnviada.current = true;
    void registrarEvento("oferta_vazia", { celula });
  }, [semOferta, celula]);

  function carrosDe(a: AlvoBusca): number {
    return todos.find((x) => mesmoAlvo(x, a))?.carros ?? 0;
  }

  function escolher(alvos: AlvoBusca[], origem: OrigemEscolha) {
    if (alvos.length === 0) return;
    void registrarEvento("trayecto_escolhido", {
      n_alvos: alvos.length,
      origem,
    });
    router.push({
      pathname: "/esquina",
      params: { alvos: alvosParaParam(alvos) },
    } as Href);
  }

  // ── "Lo de siempre": toque cria a busca com 1 alvo e vai direto à P3 ──────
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
        alvos: [item],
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
    void registrarEvento("trayecto_escolhido", {
      n_alvos: 1,
      origem: "tus_trayectos",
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

  const tus = [
    ...(seguidos.data ?? []).map((x) => ({ tipo: "seguido" as const, x })),
    ...(loDeSiempre.data ?? []).map((x) => ({ tipo: "lds" as const, x })),
  ].slice(0, 4);
  const rodandoCerca = filtrados
    .filter((x) => !(seguidos.data ?? []).some((s) => mesmoAlvo(s, x)))
    .slice(0, MAX_CARTOES);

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
        <Text style={s.subtitulo}>{tx.subtitulo}</Text>

        <View style={[s.campo, focoCampo && s.campoFoco]}>
          <Icone nome="search" cor={cor.cinza500} />
          <TextInput
            testID="p1-campo"
            style={s.entrada}
            value={filtro}
            onChangeText={setFiltro}
            onFocus={() => setFocoCampo(true)}
            onBlur={() => setFocoCampo(false)}
            placeholder={tx.placeholder}
            placeholderTextColor={cor.cinza500}
            maxLength={MAX_TEXTO}
            autoCorrect={false}
            editable={estado.tipo === "comCarros"}
          />
          {filtro !== "" && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tx.limparFiltro}
              onPress={() => setFiltro("")}
              hitSlop={8}
            >
              <Icone nome="close" cor={cor.cinza500} />
            </Pressable>
          )}
        </View>

        {link && (
          <CartaoLink
            trayecto={link}
            carrosDe={carrosDe}
            seguido={(a) => segue(seguidos.data ?? [], a)}
            aoEscolher={(a) => escolher([a], "link")}
            aoSeguir={seguirDoLink}
            aoFechar={() => {
              setLink(null);
              setAvisoLink(null);
            }}
          />
        )}
        {avisoLink && (
          <Text style={s.avisoLink} testID="p1-link-aviso">
            {avisoLink}
          </Text>
        )}

        {tus.length > 0 && filtroLimpo === "" && (
          <>
            <Text style={s.secao}>{tx.tusTrayectos}</Text>
            <View style={s.lista} testID="p1-tus-trayectos">
              {tus.map((c) => {
                const n = carrosDe(c.x);
                const lds = c.tipo === "lds" ? c.x : null;
                return (
                  <Cartao
                    key={`${c.tipo}-${c.x.trayecto_id}-${c.x.sentido}-${lds?.lat ?? ""}`}
                    alvo={c.x}
                    carros={n}
                    cinza={n === 0}
                    extra={
                      lds?.esquina_nome
                        ? tx.enEsquina(lds.esquina_nome)
                        : undefined
                    }
                    onPress={() =>
                      lds
                        ? usarLoDeSiempre(lds)
                        : n > 0 && escolher([c.x], "tus_trayectos")
                    }
                    onLongPress={lds ? () => setQuitando(lds) : undefined}
                  />
                );
              })}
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

        <Text style={s.secao}>{tx.rodandoCerca}</Text>
        <Grade
          estado={estado}
          lista={rodandoCerca}
          filtro={filtroLimpo}
          aoEscolher={(x) =>
            escolher([x], filtroLimpo !== "" ? "filtro" : "lista")
          }
          aoActivar={activarUbicacion}
          aoReintentar={() => grade.refetch()}
        />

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
        titulo={quitando ? t.trayectos.destino(quitando.ponta_destino) : ""}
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

// ── Cartão do link (provisório; a trilha Passageiro refaz no PY-354) ──────────

function CartaoLink({
  trayecto,
  carrosDe,
  seguido,
  aoEscolher,
  aoSeguir,
  aoFechar,
}: {
  trayecto: TrayectoPublico;
  carrosDe: (a: AlvoBusca) => number;
  seguido: (a: AlvoBusca) => boolean;
  aoEscolher: (a: AlvoBusca) => void;
  aoSeguir: (a: AlvoBusca) => unknown;
  aoFechar: () => void;
}) {
  return (
    <View style={s.link} testID="p1-link">
      <View style={s.linkTopo}>
        <View style={s.etiqueta}>
          <Text style={s.etiquetaTexto}>
            {t.trayectos.etiqueta(trayecto.ponta_a, trayecto.ponta_b)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tx.volver}
          onPress={aoFechar}
          hitSlop={8}
        >
          <Icone nome="close" cor={cor.cinza500} />
        </Pressable>
      </View>
      {trayecto.pasa_por ? (
        <Text style={s.linkPasa}>{t.trayectos.pasaPor(trayecto.pasa_por)}</Text>
      ) : null}
      <Text style={s.linkPergunta}>{t.pasajero.seguir.haciaDonde}</Text>
      {(["b", "a"] as const).map((sn) => {
        const a = alvoDe(trayecto, sn);
        const n = carrosDe(a);
        return (
          <View key={sn} style={s.linkLinha}>
            <Pressable
              testID={`p1-link-${sn}`}
              accessibilityRole="button"
              disabled={n === 0}
              onPress={() => aoEscolher(a)}
              style={({ pressed }) => [
                s.linkSentido,
                n === 0 && s.cartaoCinza,
                pressed && s.apertado,
              ]}
            >
              <Text style={s.linkDestino} numberOfLines={1}>
                {t.trayectos.destino(a.ponta_destino)}
              </Text>
              <Text style={s.carros}>
                {n > 0 ? t.trayectos.carros(n) : t.trayectos.sinCarros}
              </Text>
            </Pressable>
            <Pressable
              testID={`p1-link-seguir-${sn}`}
              accessibilityRole="button"
              accessibilityLabel={t.pasajero.seguir.seguir}
              onPress={() => void aoSeguir(a)}
              hitSlop={6}
              style={s.estrela}
            >
              <Text style={s.estrelaTexto}>{seguido(a) ? "★" : "☆"}</Text>
            </Pressable>
          </View>
        );
      })}
      <BotaoCompartirTrayecto trayecto={trayecto} />
    </View>
  );
}

// ── Cartão de um (trayecto, sentido) ──────────────────────────────────────────

function Cartao({
  alvo,
  carros,
  cinza,
  extra,
  onPress,
  onLongPress,
}: {
  alvo: AlvoBusca;
  carros: number | null;
  cinza?: boolean;
  extra?: string;
  onPress: () => unknown;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.trayectos.destino(alvo.ponta_destino)}, ${tx.desde(alvo.ponta_origem, alvo.pasa_por)}`}
      onPress={() => void onPress()}
      onLongPress={onLongPress}
      delayLongPress={450}
      style={({ pressed }) => [
        s.cartao,
        cinza && s.cartaoCinza,
        pressed && s.apertado,
      ]}
    >
      <Text style={s.destino} numberOfLines={1}>
        {t.trayectos.destino(alvo.ponta_destino)}
      </Text>
      <Text style={s.desde} numberOfLines={2}>
        {tx.desde(alvo.ponta_origem, alvo.pasa_por)}
      </Text>
      {extra ? <Text style={s.desde}>{extra}</Text> : null}
      {carros !== null && (
        <Text style={s.carros}>
          {carros > 0 ? t.trayectos.carros(carros) : t.trayectos.sinCarros}
        </Text>
      )}
    </Pressable>
  );
}

// ── "Rodando cerca" ───────────────────────────────────────────────────────────

function Grade({
  estado,
  lista,
  filtro,
  aoEscolher,
  aoActivar,
  aoReintentar,
}: {
  estado: ReturnType<typeof estadoGrade>;
  lista: TrayectoRodando[];
  filtro: string;
  aoEscolher: (x: TrayectoRodando) => void;
  aoActivar: () => unknown;
  aoReintentar: () => unknown;
}) {
  switch (estado.tipo) {
    case "carregando":
      return (
        <View style={s.lista} testID="p1-esqueleto">
          {[1, 2, 3].map((i) => (
            <View key={i} style={[s.cartao, s.esqueleto]} />
          ))}
        </View>
      );
    case "comCarros":
      if (lista.length === 0 && filtro !== "")
        return (
          <View style={s.caixa} testID="p1-filtro-vazio">
            <Text style={s.caixaTexto}>{tx.filtroVazio(filtro)}</Text>
          </View>
        );
      return (
        <View style={s.lista} testID="p1-grade">
          {lista.map((x) => (
            <Cartao
              key={`${x.trayecto_id}-${x.sentido}`}
              alvo={x}
              carros={x.carros}
              onPress={() => aoEscolher(x)}
            />
          ))}
        </View>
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

const s = StyleSheet.create({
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
  subtitulo: { ...texto.corpo, color: cor.cinza500, marginTop: 4 },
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
  lista: { gap: 10 },
  cartao: {
    minHeight: 84,
    borderRadius: 18,
    backgroundColor: cor.amarelo,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 2,
  },
  cartaoCinza: { backgroundColor: cor.cinza100 },
  link: {
    marginTop: espaco.s4,
    padding: 14,
    gap: 8,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: cor.amarelo,
  },
  linkTopo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  etiqueta: {
    flexShrink: 1,
    backgroundColor: cor.amarelo,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  etiquetaTexto: { fontSize: 18, fontWeight: "900", color: cor.preto },
  linkPasa: { fontSize: 14, color: cor.cinza500 },
  linkPergunta: { fontSize: 15, fontWeight: "700", color: cor.preto },
  linkLinha: { flexDirection: "row", alignItems: "center", gap: 10 },
  linkSentido: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: cor.amarelo,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  linkDestino: { fontSize: 20, fontWeight: "900", color: cor.preto },
  estrela: { padding: 6 },
  estrelaTexto: { fontSize: 28, color: cor.preto },
  avisoLink: {
    fontSize: 15,
    fontWeight: "600",
    color: cor.preto,
    marginTop: 10,
  },
  destino: {
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.6,
    color: cor.preto,
  },
  desde: { fontSize: 15, color: "#4A3D00" },
  carros: { fontSize: 14, fontWeight: "700", color: "#4A3D00" },
  falhaLds: {
    fontSize: 15,
    color: cor.vermelho,
    marginTop: espaco.s2,
  },
  esqueleto: { backgroundColor: cor.cinza100 },
  apertado: { opacity: 0.8 },
  caixa: {
    backgroundColor: cor.cinza100,
    borderRadius: 24,
    padding: espaco.s5,
    gap: espaco.s4,
  },
  caixaTexto: { ...texto.corpo, color: cor.cinza700 },
  rodape: {
    ...texto.pequeno,
    color: cor.cinza500,
    textAlign: "center",
    marginTop: "auto",
    paddingTop: espaco.s8,
    paddingHorizontal: 16,
  },
});
