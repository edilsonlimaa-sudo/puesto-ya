// P1 · ¿Para dónde vas? (spec P1; D-002, D-050, D-069, D-101).
// D-101: a lista mostra os letreiros, com direção, que rodam a ~2 km; o campo só filtra.
// D-103: sem carro perto (ou buscando), as rutas do catálogo sem carro: ela escolhe o
// sentido e espera na P3, e os choferes veem a demanda. "Agrégala" sem destaque.
// Sem "¿Lo de siempre?" (D-099): volta quando houver uso real para desenhar.
// E1 (PY-326; D-047): cartão de estrelas no rodapé, uma vez por viagem.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, useIsFocused } from "expo-router";
import { useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ErroSemSinal, ErroServidor } from "@/api/resposta";
import type { EstrelasPendente, LetreiroRodando, Ruta } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { Icone } from "@/componentes/Icone";
import { Logo } from "@/componentes/Logo";
import { Pulso } from "@/componentes/Pulso";
import {
  estadoGrade,
  limparTexto,
  MAX_TEXTO,
  type OrigemDestino,
  type Posicao,
} from "@/componentes/pasajero/p1";
import { NovaRuta } from "@/componentes/pasajero/NovaRuta";
import {
  RutasSemCarro,
  type SentidoEscolhido,
} from "@/componentes/pasajero/RutasSemCarro";
import {
  CartaoEstrelas,
  type CartaoEstrelasRef,
} from "@/componentes/pasajero/CartaoEstrelas";
import { usePosicao } from "@/componentes/pasajero/usePosicao";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { useLocal } from "@/estado/store";
import { useDestino } from "@/estado/useDestino";
import { registrarEvento } from "@/servicos/eventos";
import { abrirAjustesApp, pedirLocalizacao } from "@/servicos/permissoes";
import { t } from "@/textos/es";

const tx = t.pasajero.p1;

/** Spec "Pronto quando": o letreiro de um chofer novo aparece em ≤ 40 s (ping 10 s + isto). */
const ATUALIZA_GRADE_MS = 15_000;
const ATUALIZA_POSICAO_MS = 60_000;

/** ~11 m: a posição muda um pouco a cada leitura e não deve trocar a consulta à toa. */
function chave(p: Posicao | null): string | null {
  return p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : null;
}

async function chamarRutas(): Promise<Ruta[]> {
  const { rpc } = await import("@/api/rpc");
  const r = await rpc.rutasCatalogo();
  if (!r.ok) throw new ErroServidor(r.erro);
  return r.rutas;
}

async function chamarLetreiros(p: Posicao): Promise<LetreiroRodando[]> {
  const { rpc } = await import("@/api/rpc");
  const r = await rpc.letreirosRodando(p);
  if (!r.ok) throw new ErroServidor(r.erro);
  return r.letreiros;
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
  const [nova, setNova] = useState<string | null>(null); // texto inicial da ruta nova

  const rutas = useQuery({
    queryKey: ["pasajero", "rutasCatalogo"],
    queryFn: chamarRutas,
    enabled: focada,
    staleTime: 60_000,
    refetchInterval: focada ? 120_000 : false,
  });

  const grade = useQuery({
    queryKey: ["pasajero", "letreirosRodando", chave(pos)],
    queryFn: () => chamarLetreiros(pos!),
    enabled: focada && pos !== null,
    refetchInterval: focada ? ATUALIZA_GRADE_MS : false,
    placeholderData: keepPreviousData,
  });

  const estado = estadoGrade({
    posicao,
    online,
    letreiros: grade.data,
    falha: grade.isError
      ? grade.error instanceof ErroSemSinal
        ? "semSinal"
        : "erro"
      : null,
    filtro: digitado,
    rutas: rutas.data,
  });

  // D-101: a escolha leva o letreiro inteiro (a P3 lista só carros com ele)
  function escolher(l: LetreiroRodando) {
    const origem: OrigemDestino = limparTexto(digitado) ? "texto" : "grade";
    void registrarEvento("destino_escolhido", { ponta: l.destino, origem });
    router.push({
      pathname: "/esquina",
      params: { ponta: l.destino, origem: l.origem },
    });
  }

  // D-103: ruta sem carro perto (ou agregada por ela): vai à esquina como um letreiro
  function escolherSentido(x: SentidoEscolhido, via: OrigemDestino) {
    void registrarEvento("destino_escolhido", {
      ponta: x.destino,
      origem: via,
    });
    setNova(null);
    router.push({
      pathname: "/esquina",
      params: { ponta: x.destino, origem: x.origem },
    });
  }

  if (nova !== null)
    return (
      <SafeAreaView style={s.tela}>
        <NovaRuta
          pontaInicial={nova}
          posicao={pos}
          aoVoltar={() => setNova(null)}
          aoEscolher={(x) => escolherSentido(x, "nova")}
        />
      </SafeAreaView>
    );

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
          />
        </View>

        <Text style={s.secao}>{tx.rodandoAhora}</Text>
        <Grade
          estado={estado}
          aoEscolher={escolher}
          aoEscolherSentido={(x) => escolherSentido(x, "ruta")}
          aoAgregar={() => setNova(limparTexto(digitado))}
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
    </SafeAreaView>
  );
}

// ── Grade "Rodando ahora" ─────────────────────────────────────────────────────

/** Uma placa amarela por letreiro: "ZONA INDUSTRIAL → CENTRO" · "2 carros". */
function Placas({
  letreiros,
  aoEscolher,
  testID,
}: {
  letreiros: LetreiroRodando[];
  aoEscolher: (l: LetreiroRodando) => void;
  testID?: string;
}) {
  return (
    <View style={s.grade} testID={testID}>
      {letreiros.map((l) => (
        <Pressable
          key={`${l.origem}→${l.destino}`}
          accessibilityRole="button"
          accessibilityLabel={tx.letreroAcessivel(
            l.origem,
            l.destino,
            tx.carros(l.carros),
          )}
          onPress={() => aoEscolher(l)}
          style={({ pressed }) => [s.placa, pressed && s.apertado]}
        >
          <View style={s.filete} pointerEvents="none" />
          <Text style={s.placaNome} numberOfLines={2}>
            {l.origem.toUpperCase()} → {l.destino.toUpperCase()}
          </Text>
          <Text style={s.placaN}>{tx.carros(l.carros)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Agregar({ aoAgregar }: { aoAgregar: () => void }) {
  return (
    <Pressable
      testID="p1-agregar"
      accessibilityRole="button"
      onPress={aoAgregar}
      hitSlop={8}
      style={({ pressed }) => [s.agregar, pressed && { opacity: 0.6 }]}
    >
      <Text style={s.agregarTexto}>{tx.agregarLink}</Text>
    </Pressable>
  );
}

function Grade({
  estado,
  aoEscolher,
  aoEscolherSentido,
  aoAgregar,
  aoActivar,
  aoReintentar,
}: {
  estado: ReturnType<typeof estadoGrade>;
  aoEscolher: (l: LetreiroRodando) => void;
  aoEscolherSentido: (x: SentidoEscolhido) => void;
  aoAgregar: () => void;
  aoActivar: () => unknown;
  aoReintentar: () => unknown;
}) {
  switch (estado.tipo) {
    case "carregando":
      return (
        <View style={s.grade} testID="p1-esqueleto">
          {[1, 2, 3, 4].map((i) => (
            <View key={i} style={[s.placa, s.esqueleto]} />
          ))}
        </View>
      );
    case "comCarros":
      return (
        <View>
          {estado.letreiros.length > 0 && (
            <Placas
              letreiros={estado.letreiros}
              aoEscolher={aoEscolher}
              testID="p1-grade"
            />
          )}
          {estado.semCarro.length > 0 && (
            <View>
              <Text
                style={[
                  s.semCarroTitulo,
                  estado.letreiros.length === 0 && { marginTop: 0 },
                ]}
              >
                {tx.semCarroTitulo}
              </Text>
              <Text style={s.outros}>{tx.semCarroApoio}</Text>
              <RutasSemCarro
                rutas={estado.semCarro}
                aoEscolher={aoEscolherSentido}
              />
            </View>
          )}
        </View>
      );
    case "semResultado":
      // nada casa, nem perto nem no catálogo: agregar e, se houver, os de perto
      return (
        <View testID="p1-sem-resultado">
          <Text style={s.semResultado}>{tx.semResultado(estado.texto)}</Text>
          <Agregar aoAgregar={aoAgregar} />
          {estado.letreiros.length > 0 && (
            <>
              <Text style={[s.outros, { marginTop: 18 }]}>
                {tx.outrosCerca}
              </Text>
              <Placas letreiros={estado.letreiros} aoEscolher={aoEscolher} />
            </>
          )}
        </View>
      );
    case "vazia":
      // D-103: sem carro perto, ela escolhe a ruta e espera; a lista se atualiza
      // sozinha (o pulso diz isso) e os choferes veem quem está esperando
      return (
        <View testID="p1-vazia">
          <View style={s.vaziaLinha}>
            <Pulso />
            <Text style={s.vazia}>{tx.vazia}</Text>
          </View>
          {estado.semCarro.length > 0 ? (
            <>
              <Text style={s.outros}>{tx.vaziaApoio}</Text>
              <RutasSemCarro
                rutas={estado.semCarro}
                aoEscolher={aoEscolherSentido}
              />
            </>
          ) : (
            <Text style={s.outros}>{tx.vaziaSemRutas}</Text>
          )}
          <Agregar aoAgregar={aoAgregar} />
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
  // D-101: uma placa por linha, o letreiro inteiro ("ZONA INDUSTRIAL → CENTRO")
  placa: {
    minHeight: 78,
    gap: 6,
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
    fontSize: 20,
    lineHeight: 23,
    fontWeight: "900",
    letterSpacing: -0.6,
    color: cor.preto,
  },
  placaN: { fontSize: 14, fontWeight: "600", color: "#4A3D00" },
  esqueleto: { backgroundColor: cor.cinza100 },
  vaziaLinha: { flexDirection: "row", alignItems: "center", gap: 14 },
  vazia: { ...texto.lead, fontWeight: "700", color: cor.preto, flex: 1 },
  semCarroTitulo: {
    fontSize: 17,
    lineHeight: 20,
    fontWeight: "700",
    color: cor.preto,
    marginTop: 26,
  },
  agregar: { alignSelf: "flex-start", marginTop: 14, paddingVertical: 4 },
  agregarTexto: {
    fontSize: 15,
    fontWeight: "600",
    color: cor.azul,
    textDecorationLine: "underline",
  },
  semResultado: { ...texto.lead, fontWeight: "700", color: cor.preto },
  outros: {
    ...texto.corpo,
    color: cor.cinza500,
    marginTop: 4,
    marginBottom: 12,
  },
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
