// P1 · ¿Cuál te sirve? (spec P1; D-050, D-069, D-090, D-091, D-093, D-094, D-095).
// A passageira nunca digita destino: o campo só filtra, no celular, o que está rodando.
// "Tus trayectos" (seguidos ☆ e "Lo de siempre", até 4; sem carro, cinza) + "Rodando cerca"
// (um cartão por trayecto e sentido, até 8). Com o filtro, [Ver los N trayectos que van a …]
// junta até 3 alvos na mesma busca (D-094 item 4). O ☆ abre a folha Seguir (só favorito
// local na v1, D-095). Link aberto (arq §9.9): cartão do trayecto no topo com [Seguir].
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
  OrigemEscolha,
  RespostaRodandoAhora,
  TrayectoPublico,
  TrayectoRodando,
} from "@/api/tipos";
import { buscarTrayectoPublico } from "@/api/trayectoPublico";
import { alvosParaParam } from "@/api/trayectos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { Dialogo } from "@/componentes/Dialogo";
import { Icone } from "@/componentes/Icone";
import { Logo } from "@/componentes/Logo";
import {
  CartaoEstrelas,
  type CartaoEstrelasRef,
} from "@/componentes/pasajero/CartaoEstrelas";
import { BotaoEstrela, DesenhoEstrela } from "@/componentes/pasajero/Estrela";
import {
  FolhaSeguir,
  type PedidoFolha,
} from "@/componentes/pasajero/FolhaSeguir";
import {
  carrosDoAlvo,
  type CartaoTus,
  estadoGrade,
  filtrarTrayectos,
  filtrarTus,
  gruposVerLosN,
  limparTexto,
  MAX_TEXTO,
  montarRodandoCerca,
  montarTusTrayectos,
  type Posicao,
  sentidosDoLink,
  tocavel,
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
  const filtrando = filtroLimpo !== "";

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
  /** com quantos carros cada alvo roda agora; null = sem contagem (sem GPS, sem sinal…) */
  const rodando: TrayectoRodando[] | null =
    estado.tipo === "comCarros" || estado.tipo === "vazia" ? todos : null;
  const filtrados = filtrarTrayectos(todos, filtroLimpo);

  // ── "Tus trayectos": seguidos + "Lo de siempre" (só no celular) ──────────
  const seguidos = useQuery({
    queryKey: CHAVE_SEGUIDOS,
    queryFn: lerSeguidos,
    staleTime: Infinity,
  });
  const listaSeguidos = seguidos.data ?? [];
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

  const tusTodos = montarTusTrayectos({
    seguidos: listaSeguidos,
    loDeSiempre: loDeSiempre.data ?? [],
    rodando,
  });
  const tus = filtrarTus(tusTodos, filtroLimpo);
  const rodandoCerca = montarRodandoCerca(
    filtrados,
    tusTodos.map((c) => c.alvo),
  );
  const grupos = gruposVerLosN(filtrados, filtroLimpo);
  const filtroSemResultado =
    estado.tipo === "comCarros" && filtrando && filtrados.length === 0;

  // ── Folha Seguir ─────────────────────────────────────────────────────────
  const [folha, setFolha] = useState<PedidoFolha | null>(null);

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
        if (r.tipo === "ok") {
          setLink(r.trayecto);
          setAvisoLink(null);
        } else setAvisoLink(t.trayectos.yaNoEsta);
      } catch {
        // sem sinal: fica pendente para a próxima vez que a P1 abrir
      }
    })();
    return () => {
      viva = false;
    };
  }, [focada]);

  // `oferta_vazia` uma vez por abertura, só com a célula (nunca o texto do filtro)
  const ofertaVaziaEnviada = useRef(false);
  useEffect(() => {
    if (!focada) ofertaVaziaEnviada.current = false;
  }, [focada]);
  const semOferta = estado.tipo === "vazia" || filtroSemResultado;
  const celula = grade.data?.celula ?? null;
  useEffect(() => {
    if (!semOferta || !celula || ofertaVaziaEnviada.current) return;
    ofertaVaziaEnviada.current = true;
    void registrarEvento("oferta_vazia", { celula });
  }, [semOferta, celula]);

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

  function tocarTus(c: CartaoTus) {
    if (!tocavel(c.carros)) return;
    if (c.tipo === "lds") void usarLoDeSiempre(c.alvo);
    else escolher([c.alvo], "tus_trayectos");
  }

  const mostrarRodando = !(
    filtrando &&
    estado.tipo === "comCarros" &&
    rodandoCerca.length === 0 &&
    !filtroSemResultado
  );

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

        {link && (
          <CartaoLink
            trayecto={link}
            rodando={rodando}
            seguidos={listaSeguidos}
            aoEscolher={(a) => escolher([a], "link")}
            aoSeguir={() =>
              setFolha({ tipo: "link", sentidos: sentidosDoLink(link) })
            }
            aoVerSeguido={(a) => setFolha({ tipo: "alvo", alvo: a })}
            aoFechar={() => setLink(null)}
          />
        )}
        {avisoLink && (
          <View style={s.avisoLink} testID="p1-link-aviso">
            <Text style={s.avisoLinkTexto}>{avisoLink}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tx.volver}
              onPress={() => setAvisoLink(null)}
              hitSlop={8}
            >
              <Icone nome="close" cor={cor.cinza500} />
            </Pressable>
          </View>
        )}

        <Text style={s.titulo}>{tx.titulo}</Text>
        <Text style={s.subtitulo}>{tx.subtitulo}</Text>

        <View
          style={[
            s.campo,
            focoCampo && s.campoFoco,
            estado.tipo !== "comCarros" && s.campoDesligado,
          ]}
        >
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
              testID="p1-campo-limpar"
              accessibilityRole="button"
              accessibilityLabel={tx.limparFiltro}
              onPress={() => setFiltro("")}
              hitSlop={8}
            >
              <Icone nome="close" cor={cor.cinza500} />
            </Pressable>
          )}
        </View>

        {grupos.length > 0 && (
          <View style={s.grupos}>
            {grupos.map((g) => (
              <Pressable
                key={g.destino}
                testID="p1-ver-los-n"
                accessibilityRole="button"
                onPress={() => escolher(g.alvos, "filtro")}
                style={({ pressed }) => [s.verLosN, pressed && s.apertado]}
              >
                <Text style={s.verLosNTexto}>
                  {tx.verLosN(g.alvos.length, g.destino)}
                </Text>
                <Icone nome="seguir" cor={cor.branco} />
              </Pressable>
            ))}
          </View>
        )}

        {tus.length > 0 && (
          <>
            <Text style={s.secao}>{tx.tusTrayectos}</Text>
            <View style={s.lista} testID="p1-tus-trayectos">
              {tus.map((c) => {
                const lds = c.tipo === "lds" ? c.alvo : null;
                return (
                  <Cartao
                    key={`${c.tipo}-${c.alvo.trayecto_id}-${c.alvo.sentido}-${lds?.lat ?? ""}`}
                    testID={`p1-tus-${c.tipo}-${c.alvo.trayecto_id}-${c.alvo.sentido}`}
                    alvo={c.alvo}
                    carros={c.carros}
                    seguido={
                      c.tipo === "seguido" ? true : segue(listaSeguidos, c.alvo)
                    }
                    esquina={lds?.esquina_nome ?? undefined}
                    onPress={() => tocarTus(c)}
                    onLongPress={lds ? () => setQuitando(lds) : undefined}
                    onEstrela={() => setFolha({ tipo: "alvo", alvo: c.alvo })}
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

        {mostrarRodando && (
          <>
            <Text style={s.secao}>{tx.rodandoCerca}</Text>
            <Grade
              estado={estado}
              lista={rodandoCerca}
              filtroSemResultado={filtroSemResultado ? filtroLimpo : null}
              seguido={(a) => segue(listaSeguidos, a)}
              aoEscolher={(x) => escolher([x], filtrando ? "filtro" : "lista")}
              aoEstrela={(x) => setFolha({ tipo: "alvo", alvo: x })}
              aoActivar={activarUbicacion}
              aoReintentar={() => grade.refetch()}
            />
          </>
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

      <FolhaSeguir
        pedido={folha}
        seguidos={listaSeguidos}
        onFechar={() => setFolha(null)}
      />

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

// ── Cartão do link aberto (spec P1, "Link do trayecto aberto") ───────────────

function CartaoLink({
  trayecto,
  rodando,
  seguidos,
  aoEscolher,
  aoSeguir,
  aoVerSeguido,
  aoFechar,
}: {
  trayecto: TrayectoPublico;
  rodando: TrayectoRodando[] | null;
  seguidos: Parameters<typeof segue>[0];
  aoEscolher: (a: AlvoBusca) => void;
  aoSeguir: () => void;
  aoVerSeguido: (a: AlvoBusca) => void;
  aoFechar: () => void;
}) {
  const sentidos = sentidosDoLink(trayecto);
  const seguido = sentidos.find((a) => segue(seguidos, a)) ?? null;
  return (
    <View style={s.link} testID="p1-link">
      <View style={s.linkTopo}>
        <View style={s.etiqueta}>
          <Text style={s.etiquetaTexto}>
            {t.trayectos.etiqueta(trayecto.ponta_a, trayecto.ponta_b)}
          </Text>
        </View>
        <Pressable
          testID="p1-link-fechar"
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
      <View style={s.linkSentidos}>
        {sentidos.map((a) => {
          const n = carrosDoAlvo(rodando, a);
          return (
            <Pressable
              key={a.sentido}
              testID={`p1-link-${a.sentido}`}
              accessibilityRole="button"
              disabled={!tocavel(n)}
              onPress={() => aoEscolher(a)}
              style={({ pressed }) => [
                s.linkSentido,
                !tocavel(n) && s.cartaoCinza,
                pressed && s.apertado,
              ]}
            >
              <Text style={s.linkDestino} numberOfLines={1}>
                {t.trayectos.destino(a.ponta_destino)}
              </Text>
              {n !== null && (
                <Text style={[s.carros, n === 0 && s.carrosCinza]}>
                  {n > 0 ? t.trayectos.carros(n) : t.trayectos.sinCarros}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
      {seguido ? (
        <Pressable
          testID="p1-link-ya-sigues"
          accessibilityRole="button"
          onPress={() => aoVerSeguido(seguido)}
          style={s.linkYa}
        >
          <DesenhoEstrela cheia tamanho={20} />
          <Text style={s.linkYaTexto}>{t.pasajero.seguir.yaSigues}</Text>
        </Pressable>
      ) : (
        <BotaoAcao
          testID="p1-link-seguir"
          titulo={t.pasajero.seguir.seguir}
          local
          onPress={aoSeguir}
        />
      )}
    </View>
  );
}

// ── Cartão de um (trayecto, sentido) ──────────────────────────────────────────

function Cartao({
  alvo,
  carros,
  seguido,
  esquina,
  onPress,
  onLongPress,
  onEstrela,
  testID,
}: {
  alvo: AlvoBusca;
  /** null = sem contagem: o cartão não mostra número */
  carros: number | null;
  seguido: boolean;
  /** "Lo de siempre": "en Av. Orinoco con Av. Juncal" */
  esquina?: string;
  onPress: () => unknown;
  onLongPress?: () => void;
  onEstrela: () => void;
  testID?: string;
}) {
  const cinza = carros === 0;
  // o ☆ fica ao lado (não dentro) do toque do cartão: botão dentro de botão não vale na web
  return (
    <View style={[s.cartao, cinza && s.cartaoCinza]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${t.trayectos.destino(alvo.ponta_destino)}, ${tx.desde(alvo.ponta_origem, alvo.pasa_por)}`}
        accessibilityState={{ disabled: cinza }}
        onPress={() => void onPress()}
        onLongPress={onLongPress}
        delayLongPress={450}
        style={({ pressed }) => [
          s.cartaoTexto,
          pressed && !cinza && s.apertado,
        ]}
      >
        <Text style={[s.destino, cinza && s.destinoCinza]} numberOfLines={1}>
          {t.trayectos.destino(alvo.ponta_destino)}
        </Text>
        <Text style={[s.desde, cinza && s.desdeCinza]} numberOfLines={2}>
          {tx.desde(alvo.ponta_origem, alvo.pasa_por)}
        </Text>
        {esquina ? (
          <View style={s.esquina}>
            <Icone
              nome="pin"
              tamanho={16}
              cor={cinza ? cor.cinza500 : "#4A3D00"}
            />
            <Text
              style={[s.desde, cinza && s.desdeCinza, s.esquinaTexto]}
              numberOfLines={1}
            >
              {tx.enEsquina(esquina)}
            </Text>
          </View>
        ) : null}
        {carros !== null && (
          <Text style={[s.carros, cinza && s.carrosCinza]}>
            {carros > 0 ? t.trayectos.carros(carros) : t.trayectos.sinCarros}
          </Text>
        )}
      </Pressable>
      <BotaoEstrela
        testID={`${testID ?? "p1-cartao"}-estrela`}
        cheia={seguido}
        onPress={onEstrela}
        corLinha={cinza ? cor.cinza500 : cor.preto}
      />
    </View>
  );
}

// ── "Rodando cerca" ───────────────────────────────────────────────────────────

function Grade({
  estado,
  lista,
  filtroSemResultado,
  seguido,
  aoEscolher,
  aoEstrela,
  aoActivar,
  aoReintentar,
}: {
  estado: ReturnType<typeof estadoGrade>;
  lista: TrayectoRodando[];
  /** o texto do filtro quando ele não acha nada (só para a tela, nunca a evento) */
  filtroSemResultado: string | null;
  seguido: (a: AlvoBusca) => boolean;
  aoEscolher: (x: TrayectoRodando) => void;
  aoEstrela: (x: TrayectoRodando) => void;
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
      if (filtroSemResultado !== null)
        return (
          <View style={s.caixa} testID="p1-filtro-vazio">
            <Text style={s.caixaTexto}>
              {tx.filtroVazio(filtroSemResultado)}
            </Text>
          </View>
        );
      return (
        <View style={s.lista} testID="p1-grade">
          {lista.map((x) => (
            <Cartao
              key={`${x.trayecto_id}-${x.sentido}`}
              testID={`p1-cartao-${x.trayecto_id}-${x.sentido}`}
              alvo={x}
              carros={x.carros}
              seguido={seguido(x)}
              onPress={() => aoEscolher(x)}
              onEstrela={() => aoEstrela(x)}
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

const MARROM = "#4A3D00"; // texto secundário no amarelo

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
  campoDesligado: { opacity: 0.55 },
  entrada: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    fontSize: 18,
    color: cor.preto,
    outlineColor: "transparent", // web: o foco já pinta a borda azul do campo
  },
  grupos: { gap: 10, marginTop: espaco.s4 },
  verLosN: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    borderRadius: 18,
    backgroundColor: cor.azul,
    paddingVertical: 10,
    paddingLeft: 18,
    paddingRight: 14,
  },
  verLosNTexto: {
    flex: 1,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    color: cor.branco,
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
    flexDirection: "row",
    alignItems: "center",
    minHeight: 84,
    borderRadius: 18,
    backgroundColor: cor.amarelo,
    paddingRight: 10,
    gap: 6,
  },
  cartaoTexto: {
    flex: 1,
    minWidth: 0,
    alignSelf: "stretch",
    justifyContent: "center",
    gap: 2,
    paddingVertical: 12,
    paddingLeft: 16,
  },
  cartaoCinza: { backgroundColor: cor.cinza100 },
  destino: {
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.6,
    color: cor.preto,
  },
  destinoCinza: { color: cor.cinza500 },
  desde: { fontSize: 15, color: MARROM },
  desdeCinza: { color: cor.cinza500 },
  esquina: { flexDirection: "row", alignItems: "center", gap: 4 },
  esquinaTexto: { flexShrink: 1 },
  carros: { fontSize: 14, fontWeight: "700", color: MARROM, marginTop: 2 },
  carrosCinza: { color: cor.cinza500 },
  link: {
    marginTop: espaco.s4,
    padding: 14,
    gap: 10,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: cor.amarelo,
    backgroundColor: "#FFFBEA",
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
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#9C7C00",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  etiquetaTexto: { fontSize: 18, fontWeight: "900", color: cor.preto },
  linkPasa: { fontSize: 15, color: cor.cinza700 },
  linkSentidos: { gap: 8 },
  linkSentido: {
    borderRadius: 16,
    backgroundColor: cor.amarelo,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  linkDestino: {
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.5,
    color: cor.preto,
  },
  linkYa: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  linkYaTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
  avisoLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: espaco.s4,
    padding: 14,
    borderRadius: 16,
    backgroundColor: cor.faixaAviso,
  },
  avisoLinkTexto: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: cor.preto,
  },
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
