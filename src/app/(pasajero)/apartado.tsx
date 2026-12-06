// P5 · Tu puesto está apartado (spec P5; telas p5-apartado.png e p5-buen-viaje.png;
// D-021, D-022, D-024, D-048, D-049). A distância chega pelo canal a cada ping do
// chofer (usePosicoes); a tela segura o fim do apartado (regra da base, 309298d).
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import type { ApartadoPassageiro } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { CarroLado } from "@/componentes/CarroLado";
import { Dialogo } from "@/componentes/Dialogo";
import { Icone } from "@/componentes/Icone";
import {
  agoraMs,
  DIJO_QUE_SI_MS,
  distanciaAtual,
  faseP5,
  fracaoBarra,
  mostrarDijoQueSi,
  textoFim,
  tipoFim,
  tituloAtivo,
  zoomApartado,
} from "@/componentes/pasajero/p5";
import { cor, espaco, raio } from "@/componentes/tema";
import { useAvisos } from "@/servicos/caixaAvisos";
import { Mapa, type MarcadorMapa } from "@/servicos/mapa";
import { usePosicoes } from "@/servicos/realtime";
import { metros, placa } from "@/textos/formato";
import { t } from "@/textos/es";

const tx = t.pasajero.p5;
const SOBREPOSICAO_FOLHA = 28;

function nomeCarro(ap: ApartadoPassageiro): string {
  return [ap.carro.modelo, ap.carro.cor].filter(Boolean).join(" ");
}

function Placa({ texto }: { texto: string }) {
  return (
    <View style={s.placa}>
      <Text style={s.placaTexto} numberOfLines={1}>
        {texto}
      </Text>
    </View>
  );
}

export default function P5() {
  const insets = useSafeAreaInsets();
  const estado = useEstado();
  const aberto = estado.data?.apartado ?? null;
  const busca = estado.data?.busca ?? null;

  // O último apartado visto aqui: quando fecha, o estado_atual já não o traz.
  const [ultimo, setUltimo] = useState<ApartadoPassageiro | null>(null);
  if (aberto && (aberto.id !== ultimo?.id || aberto.seq !== ultimo.seq)) {
    setUltimo(aberto);
  }
  // A esquina também: a busca acaba quando sobe (spec P5) e o mapa ainda a usa.
  const [esquina, setEsquina] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  if (busca && (busca.lat !== esquina?.lat || busca.lng !== esquina?.lng)) {
    setEsquina({ lat: busca.lat, lng: busca.lng });
  }

  const [fimLocal, setFimLocal] = useState<ApartadoPassageiro | null>(null);
  const aviso = useAvisos((x) =>
    ultimo ? x.porEntidade[ultimo.id] : undefined,
  );
  const f = faseP5({ aberto, ultimo, fimLocal, aviso });
  const apId = f.fase === "nenhum" ? null : f.apartado.id;
  const posicao = usePosicoes((x) => (apId ? x.porApartado[apId] : undefined));

  // Sem nada a mostrar (aberta à mão, ou fechou sem aviso): P1 (regra da base).
  const nenhum = f.fase === "nenhum" && !!estado.data;
  useEffect(() => {
    if (nenhum) router.replace("/destino" as Href);
  }, [nenhum]);

  // "¡José dijo que sí!" no primeiro minuto do apartado.
  const [agora] = useState(agoraMs);
  const [toastVisto, setToastVisto] = useState(false);
  const aceitoEm = f.fase === "nenhum" ? null : f.apartado.aceito_em;
  useEffect(() => {
    if (!aceitoEm) return;
    const falta = Date.parse(aceitoEm) + DIJO_QUE_SI_MS - agoraMs();
    const id = setTimeout(() => setToastVisto(true), Math.max(0, falta));
    return () => clearTimeout(id);
  }, [aceitoEm]);
  const [maior, setMaior] = useState(0);

  const [cancelar, setCancelar] = useState(false);
  const [erro, setErro] = useState(false);
  const [tela, setTela] = useState({ largura: 0, altura: 0 });
  const [alturaFolha, setAlturaFolha] = useState(0);

  if (f.fase === "nenhum") return <View style={s.telaBranca} />;
  const ap = f.apartado;
  const nome = ap.carro.nome_chofer || tx.oChofer;
  const carroNome = nomeCarro(ap);
  const placaTexto = ap.carro.placa ? placa(ap.carro.placa) : "";

  async function acao(
    a: { acao: "ja_subi" } | { acao: "cancelar"; motivo: "nao_preciso" },
  ) {
    setErro(false);
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.acaoApartado(ap.id, a);
    } catch {
      setErro(true);
      return;
    }
    setCancelar(false);
    if (r.ok) {
      setFimLocal(r.apartado as ApartadoPassageiro);
    } else if (r.erro !== "estado_mudou") {
      setErro(true);
    }
    void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  }

  function listo() {
    void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    router.replace("/destino" as Href);
  }
  function buscarOtro() {
    void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    router.replace("/carros" as Href);
  }

  // ── Fins ──────────────────────────────────────────────────────────────────
  if (f.fase === "fim") {
    const tipo = tipoFim(f.resultado);
    if (tipo === "buscarOtro") {
      const chave = textoFim(f.resultado);
      const titulo = chave === "cancelado" ? tx.cancelado : tx[chave](nome);
      return (
        <View
          style={[
            s.telaBranca,
            { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
          ]}
        >
          <View style={s.fimCentro}>
            <Text style={s.fimTitulo} testID="p5-fim">
              {titulo}
            </Text>
          </View>
          <BotaoAcao
            testID="p5-buscar-otro"
            titulo={tx.buscarOtro}
            local
            onPress={buscarOtro}
          />
        </View>
      );
    }
    return (
      <View style={[s.telaBranca, { paddingBottom: insets.bottom + 24 }]}>
        <View style={[s.heroi, { paddingTop: insets.top + 64 }]}>
          <View style={s.check}>
            <Icone nome="check" cor={cor.amarelo} tamanho={40} traco={3} />
          </View>
          <View style={s.heroiCarro}>
            <CarroLado largura={256} />
          </View>
          <View style={s.estrada}>
            <View style={s.faixas} />
          </View>
        </View>
        <View style={s.fimCorpo}>
          <Text style={s.buenViaje} testID="p5-fim">
            {tipo === "buenViaje" ? tx.buenViaje : tx.marcoQueSubiste(nome)}
          </Text>
          {tipo === "marcoQueSubiste" && (
            <Text style={s.buenViajeApoio}>{tx.buenViaje}</Text>
          )}
          <View style={s.carroLinha}>
            <View style={s.carroTextos}>
              <Text style={s.carroNome}>{carroNome}</Text>
              <Text style={s.carroSub}>{nome}</Text>
            </View>
            {placaTexto ? <Placa texto={placaTexto} /> : null}
          </View>
        </View>
        <View style={s.fimAcoes}>
          <BotaoAcao
            testID="p5-listo"
            titulo={tx.listo}
            local
            onPress={listo}
          />
          {tipo === "marcoQueSubiste" && (
            <Pressable
              testID="p5-no-me-subi"
              accessibilityRole="link"
              onPress={() =>
                router.push({
                  pathname: "/cuenta/reportar",
                  params: { apartado: ap.id, motivo: "marcou_que_subi" },
                } as Href)
              }
              style={s.link}
            >
              <Text style={s.linkTexto}>{tx.noMeHeSubido}</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  // ── Ativo ─────────────────────────────────────────────────────────────────
  const distancia = distanciaAtual(ap, posicao);
  if (distancia !== null && distancia > maior) setMaior(distancia);
  const d = distancia !== null ? metros(distancia) : null;
  const titulo =
    d === null
      ? tx.barraSemDistancia(nome)
      : tituloAtivo(distancia) === "perto"
        ? tx.perto(nome, d)
        : tx.longe(nome, d);
  const fracao = fracaoBarra(distancia, maior);

  const marcadores: MarcadorMapa[] = [];
  if (esquina)
    marcadores.push({ id: "tu", coord: esquina, tipo: "voce", rotulo: tx.tu });
  if (posicao)
    marcadores.push({
      id: ap.id,
      coord: { lat: posicao.lat, lng: posicao.lng },
      tipo: "carro",
      rotulo: `${ap.carro.ponta_origem.toUpperCase()} → ${ap.carro.ponta_destino.toUpperCase()}`,
    });
  const zoom = zoomApartado(distancia);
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
        {esquina && alturaMapa > 0 && (
          <Mapa
            key={zoom}
            centro={esquina}
            zoom={zoom}
            marcadores={marcadores}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>

      {!toastVisto && mostrarDijoQueSi(ap.aceito_em, agora) && (
        <View
          style={[s.toast, { top: insets.top + 6 }]}
          testID="p5-dijo-que-si"
        >
          <Icone nome="check" cor={cor.amarelo} tamanho={22} traco={2.6} />
          <Text style={s.toastTexto}>{tx.dijoQueSi(nome)}</Text>
        </View>
      )}

      <View
        style={s.folha}
        onLayout={(e) => setAlturaFolha(e.nativeEvent.layout.height)}
      >
        <View style={s.escura}>
          <Text style={s.titulo} testID="p5-titulo">
            {titulo}
          </Text>
          <Text style={s.apoio}>{tx.apoioEspera}</Text>
          <View style={s.barra}>
            <View style={s.trilho} />
            <View style={[s.feito, { width: `${fracao * 100}%` }]} />
            <View style={[s.bolaCarro, { left: `${fracao * 100}%` }]} />
            <View style={s.bolaTu}>
              <View style={s.bolaTuMiolo} />
            </View>
          </View>
          <View style={s.rotulos}>
            <Text style={s.rotuloCarro}>
              {d ? tx.barra(nome, d) : tx.barraSemDistancia(nome)}
            </Text>
            <Text style={s.rotuloTu}>{tx.tu}</Text>
          </View>
        </View>

        <View style={[s.painel, { paddingBottom: insets.bottom + 18 }]}>
          <View style={s.carroLinha}>
            <View style={s.carroTextos}>
              <Text style={s.carroNome}>{carroNome}</Text>
              <Text style={s.carroSub}>
                {nome}
                {ap.puestos > 1 ? ` · ${tx.apartaste(ap.puestos)}` : ""}
              </Text>
            </View>
            {placaTexto ? <Placa texto={placaTexto} /> : null}
          </View>
          {placaTexto ? (
            <View style={s.mira}>
              <Icone nome="search" tamanho={20} />
              <Text style={s.miraTexto}>
                {tx.miraPlaca} <Text style={s.miraPlaca}>{placaTexto}</Text>.
              </Text>
            </View>
          ) : null}
          <Text style={s.pago}>{t.pasajero.pago}</Text>

          <View style={s.acoes}>
            <BotaoAcao
              testID="p5-cancelar"
              titulo={tx.cancelarPuesto}
              variante="contorno"
              onPress={() => setCancelar(true)}
              estilo={s.acaoCancelar}
            />
          </View>
          <BotaoAcao
            testID="p5-ya-me-subi"
            titulo={tx.yaMeSubi}
            variante="texto"
            onPress={() => acao({ acao: "ja_subi" })}
          />
          {erro && <Text style={s.erro}>{t.geral.erroServidor}</Text>}
        </View>
      </View>

      <Dialogo
        visivel={cancelar}
        titulo={tx.porQueCancelas}
        onFechar={() => setCancelar(false)}
        botoes={[
          {
            titulo: tx.yaNoLoNecesito,
            variante: "secundario",
            onPress: () => acao({ acao: "cancelar", motivo: "nao_preciso" }),
          },
          { titulo: tx.volver, onPress: () => setCancelar(false), local: true },
        ]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#ECEDEC" },
  telaBranca: {
    flex: 1,
    backgroundColor: cor.branco,
    paddingHorizontal: 0,
    justifyContent: "space-between",
  },
  mapa: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: cor.preto,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastTexto: {
    flex: 1,
    color: cor.branco,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
  },
  folha: { position: "absolute", left: 0, right: 0, bottom: 0 },
  escura: {
    backgroundColor: cor.noite,
    borderTopLeftRadius: raio.lg,
    borderTopRightRadius: raio.lg,
    paddingTop: 20,
    paddingHorizontal: espaco.margem,
    paddingBottom: 28 + 26,
  },
  titulo: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: cor.branco,
  },
  apoio: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    color: cor.noiteTexto2,
    marginTop: 6,
  },
  barra: { height: 30, marginTop: 14, justifyContent: "center" },
  trilho: {
    position: "absolute",
    left: 12,
    right: 12,
    height: 8,
    borderRadius: 4,
    backgroundColor: cor.noite3,
  },
  feito: {
    position: "absolute",
    left: 12,
    height: 8,
    borderRadius: 4,
    backgroundColor: cor.branco,
    maxWidth: "90%",
  },
  bolaCarro: {
    position: "absolute",
    marginLeft: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: cor.amarelo,
    borderWidth: 4,
    borderColor: cor.noite,
  },
  bolaTu: {
    position: "absolute",
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: cor.azul,
    alignItems: "center",
    justifyContent: "center",
  },
  bolaTuMiolo: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: cor.branco,
  },
  rotulos: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  rotuloCarro: { fontSize: 15, fontWeight: "700", color: cor.branco },
  rotuloTu: { fontSize: 15, fontWeight: "700", color: cor.noiteTexto2 },
  painel: {
    marginTop: -26,
    backgroundColor: cor.branco,
    borderTopLeftRadius: raio.lg,
    borderTopRightRadius: raio.lg,
    paddingTop: 18,
    paddingHorizontal: espaco.margem,
  },
  carroLinha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  carroTextos: { flexShrink: 1 },
  carroNome: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
    color: cor.preto,
  },
  carroSub: { fontSize: 16, color: cor.cinza500, marginTop: 4 },
  placa: {
    borderWidth: 2,
    borderColor: cor.preto,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  placaTexto: {
    fontSize: 22,
    fontWeight: "500",
    letterSpacing: 0.5,
    color: cor.preto,
  },
  mira: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: cor.faixaAviso,
  },
  miraTexto: { flex: 1, fontSize: 15, lineHeight: 20, color: cor.preto },
  miraPlaca: { fontWeight: "700" },
  pago: { fontSize: 14, color: cor.cinza500, marginTop: 8 },
  acoes: { flexDirection: "row", gap: 8, marginTop: 14 },
  acaoCancelar: { flex: 1 },
  erro: { fontSize: 14, color: cor.vermelho, textAlign: "center" },
  // fins
  fimCentro: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: espaco.margem,
  },
  fimTitulo: {
    fontSize: 32,
    lineHeight: 37,
    fontWeight: "700",
    letterSpacing: -1,
    color: cor.preto,
  },
  heroi: { backgroundColor: cor.amarelo, alignItems: "center" },
  check: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: cor.preto,
    alignItems: "center",
    justifyContent: "center",
  },
  heroiCarro: { marginTop: 56, marginBottom: -6 },
  estrada: {
    alignSelf: "stretch",
    height: 120,
    backgroundColor: "#EBBE0A",
    paddingTop: 24,
  },
  faixas: {
    height: 3,
    marginHorizontal: 9,
    borderTopWidth: 3,
    borderStyle: "dashed",
    borderColor: "#A88A10",
  },
  fimCorpo: { flex: 1, paddingHorizontal: espaco.margem, paddingTop: 28 },
  buenViaje: {
    fontSize: 46,
    lineHeight: 50,
    fontWeight: "700",
    letterSpacing: -1.4,
    color: cor.preto,
    marginBottom: espaco.s5,
  },
  buenViajeApoio: {
    fontSize: 20,
    color: cor.cinza500,
    marginTop: -12,
    marginBottom: espaco.s5,
  },
  fimAcoes: { paddingHorizontal: espaco.margem, gap: espaco.s2 },
  link: { alignSelf: "center", paddingVertical: 10 },
  linkTexto: {
    fontSize: 17,
    fontWeight: "600",
    color: cor.azul,
    textDecorationLine: "underline",
  },
});
