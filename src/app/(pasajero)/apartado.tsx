// P5 · Tu puesto está apartado (spec P5; telas p5-apartado.png e p5-buen-viaje.png;
// D-021, D-022, D-024, D-048, D-049, D-075, D-077). A distância chega pelo canal a cada
// ping do chofer (usePosicoes); a tela segura o fim do apartado (regra da base, 309298d).
// No embarque (D-077) a tela manda a posição dela ao chofer a cada 3 s (useEmbarque).
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import type { ApartadoPassageiro, BuscaEstado } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { CarroLado } from "@/componentes/CarroLado";
import {
  IconesViagem,
  PilulasViagem,
} from "@/componentes/pasajero/AcoesViagem";
import {
  FolhaCancelar,
  type MotivoCancelar,
} from "@/componentes/pasajero/FolhaCancelar";
import { Faixa } from "@/componentes/Faixa";
import { FotoPerfil } from "@/componentes/FotoPerfil";
import { Sinais } from "@/componentes/pasajero/CartaoCarro";
import { Icone } from "@/componentes/Icone";
import {
  lerApartadoCache,
  limparApartadoCache,
  salvarApartadoCache,
} from "@/componentes/pasajero/apartadoCache";
import { emEmbarque } from "@/componentes/pasajero/embarque";
import { useEmbarque } from "@/componentes/pasajero/useEmbarque";
import {
  type ApartadoCache,
  type MarcoQueda,
  agoraMs,
  apoioEspera,
  atualizarQueda,
  cacheUtil,
  contagem,
  distanciaAtual,
  estadoAtivo,
  faseP5,
  fotoChofer,
  fracaoBarra,
  mostrarDijoQueSi,
  mostrarReportado,
  msAteFimTolerancia,
  semAproximacao,
  subiPrincipal,
  textoFim,
  tipoFim,
  ultimoPingMs,
  zoomApartado,
  ZOOM_MAX_P5,
  deslocamentoFolha,
  folhaAberta,
  folhaDepoisDoArrasto,
  pontosDoMapa,
} from "@/componentes/pasajero/p5";
import { cor, espaco, raio } from "@/componentes/tema";
import { agoraServidor, segundosAte } from "@/estado/relogio";
import { useLocal } from "@/estado/store";
import { useAvisos } from "@/servicos/caixaAvisos";
import { Mapa, type MarcadorMapa } from "@/servicos/mapa";
import { usePosicoes } from "@/servicos/realtime";
import { CHAVE_LO_DE_SIEMPRE, salvarLoDeSiempre } from "@/local/loDeSiempre";
import { metros, placa } from "@/textos/formato";
import { t } from "@/textos/es";

const tx = t.pasajero.p5;
const NATIVO = Platform.OS !== "web";
const VIGIAR_MS = 5000;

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
  const offline = useLocal((x) => x.online === false);
  const diferenca = useLocal((x) => x.diferencaRelogioMs);
  // Relógio da tela: 1 s na contagem da tolerância, 5 s no resto ("Sin señal de José").
  const [agora, setAgora] = useState(agoraMs);
  const [rapido, setRapido] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setAgora(agoraMs()), rapido ? 1000 : 5000);
    return () => clearInterval(id);
  }, [rapido]);

  // Sem estado do servidor (abriu sem rede): o apartado_cache (arq §9.6).
  const [cache, setCache] = useState<ApartadoCache | null>(null);
  const semEstado = !estado.data;
  useEffect(() => {
    if (!semEstado) return;
    let vivo = true;
    void lerApartadoCache().then((c) => {
      if (vivo) setCache(c);
    });
    return () => {
      vivo = false;
    };
  }, [semEstado]);
  const doCache = semEstado ? cacheUtil(cache, agora) : null;

  const aberto =
    estado.data?.apartado ??
    (doCache
      ? {
          ...doCache.apartado,
          distancia_m: doCache.distancia_m ?? doCache.apartado.distancia_m,
        }
      : null);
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
  const esquinaAgora = busca
    ? { lat: busca.lat, lng: busca.lng }
    : (doCache?.esquina ?? null);
  if (
    esquinaAgora &&
    (esquinaAgora.lat !== esquina?.lat || esquinaAgora.lng !== esquina?.lng)
  ) {
    setEsquina(esquinaAgora);
  }
  // E a busca inteira, para o "¿Lo de siempre?" de quem sobe (PY-207).
  const [buscaVista, setBuscaVista] = useState<BuscaEstado | null>(null);
  if (busca && busca.id !== buscaVista?.id) setBuscaVista(busca);

  const [fimLocal, setFimLocal] = useState<ApartadoPassageiro | null>(null);
  const aviso = useAvisos((x) =>
    ultimo ? x.porEntidade[ultimo.id] : undefined,
  );
  const f = faseP5({ aberto, ultimo, fimLocal, aviso });
  const apId = f.fase === "nenhum" ? null : f.apartado.id;
  const posicao = usePosicoes((x) => (apId ? x.porApartado[apId] : undefined));
  // Embarque (D-077): com a P5 aberta, a posição dela vai só para este chofer a cada 3 s;
  // o servidor só repassa a ≤ 150 m da esquina dela.
  const apEmbarque =
    !offline &&
    f.fase === "ativo" &&
    emEmbarque(f.apartado, agoraServidor(diferenca, agora))
      ? f.apartado.id
      : null;
  const embarque = useEmbarque(apEmbarque);

  // Volta da C7 depois de "No me he subido" (?apartado=&reportado=1, contrato C7).
  const params = useLocalSearchParams<{
    apartado?: string;
    reportado?: string;
  }>();
  const reportado = mostrarReportado({
    reportado: params.reportado,
    apartado: params.apartado,
    ativoId: f.fase === "ativo" ? f.apartado.id : null,
  });

  // Sem nada a mostrar (aberta à mão, ou fechou sem aviso): P1 (regra da base).
  const nenhum = f.fase === "nenhum" && !!estado.data && !reportado;
  useEffect(() => {
    if (nenhum) router.replace("/destino" as Href);
  }, [nenhum]);

  // O canal trouxe outro estado (chegou aos 150 m, tolerância): busca o estado real,
  // que traz o tolerancia_fim da contagem.
  const estadoCanal = posicao?.estado;
  const estadoTela = f.fase === "ativo" ? f.apartado.estado : null;
  useEffect(() => {
    if (estadoCanal && estadoTela && estadoCanal !== estadoTela)
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  }, [estadoCanal, estadoTela]);
  // chegando → tolerancia (recibo do B5 ou 30 s) e tolerancia → tolerancia_vencida vêm
  // do servidor sem aviso à passageira nem ping novo:
  // - em chegando (no máximo ~30 s), a tela busca o estado a cada 5 s;
  // - em tolerancia, uma busca só, 1 s depois do tolerancia_fim (relógio do servidor);
  //   se o cron ainda não virou, a resposta nova rearma e tenta em 5 s.
  const vigiarChegando = !offline && estadoTela === "chegando";
  useEffect(() => {
    if (!vigiarChegando) return;
    const id = setInterval(
      () => void queryClient.invalidateQueries({ queryKey: CHAVES.estado }),
      VIGIAR_MS,
    );
    return () => clearInterval(id);
  }, [vigiarChegando]);
  const fimTolerancia =
    !offline && f.fase === "ativo" && f.apartado.estado === "tolerancia"
      ? f.apartado.tolerancia_fim
      : null;
  useEffect(() => {
    if (!fimTolerancia) return;
    const id = setTimeout(
      () => void queryClient.invalidateQueries({ queryKey: CHAVES.estado }),
      msAteFimTolerancia(segundosAte(fimTolerancia, diferenca)),
    );
    return () => clearTimeout(id);
  }, [fimTolerancia, diferenca, estado.dataUpdatedAt]);

  // apartado_cache: guarda a cada ping com o apartado aberto; some no fim.
  const doServidor = estado.data?.apartado ?? null;
  const fim = f.fase === "fim";
  useEffect(() => {
    if (fim) void limparApartadoCache();
  }, [fim]);

  // Subiu (pelo toque de qualquer lado): o celular guarda o "¿Lo de siempre?".
  const subiuDe =
    f.fase === "fim" && f.resultado.startsWith("subiu_") ? f.apartado : null;
  const subiuId = subiuDe?.id ?? null;
  const salvoPara = useRef<string | null>(null);
  useEffect(() => {
    if (!subiuId || !subiuDe || !buscaVista || salvoPara.current === subiuId)
      return;
    if (buscaVista.id !== subiuDe.busca_id) return;
    salvoPara.current = subiuId;
    void salvarLoDeSiempre({
      ponta: buscaVista.ponta,
      lat: buscaVista.lat,
      lng: buscaVista.lng,
      esquina_nome: subiuDe.esquina_nome ?? buscaVista.esquina_nome,
      referencia: subiuDe.referencia ?? buscaVista.referencia,
    }).then(() =>
      queryClient.invalidateQueries({ queryKey: CHAVE_LO_DE_SIEMPRE }),
    );
  }, [subiuId, subiuDe, buscaVista]);
  useEffect(() => {
    if (!doServidor) return;
    void salvarApartadoCache({
      apartado: doServidor,
      esquina,
      carro: posicao ? { lat: posicao.lat, lng: posicao.lng } : null,
      distancia_m: distanciaAtual(doServidor, posicao),
      salvo_em: agoraMs(),
    });
  }, [doServidor, esquina, posicao]);

  const [maior, setMaior] = useState(0);
  // "José no se ha acercado" (D-075): marco local de aproximação e [Seguir esperando]
  const [marco, setMarco] = useState<{ id: string; m: MarcoQueda | null }>({
    id: "",
    m: null,
  });
  const [seguirDesde, setSeguirDesde] = useState<{
    id: string;
    em: number;
  } | null>(null);

  const [cancelar, setCancelar] = useState(false);
  const [erro, setErro] = useState(false);
  const [alturaFolha, setAlturaFolha] = useState(0);
  // D-086: folha de duas alturas (abre resumida) e mapa que segue Tú e o carro até
  // o dedo mexer nele; o botão de centrar volta a seguir.
  const [abertaEscolha, setAbertaEscolha] = useState(false);
  const [seguindo, setSeguindo] = useState(true);
  // Criado uma vez: o gesto guarda a escolha atual no próprio fechamento
  // (`atual`), lida e escrita só pelos handlers.
  const [folha] = useState(() => {
    const arrasto = new Animated.Value(0);
    const atual = { aberta: false };
    const trocar = (nova: boolean) => {
      if (nova !== atual.aberta)
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      atual.aberta = nova;
      setAbertaEscolha(nova);
      Animated.spring(arrasto, {
        toValue: 0,
        useNativeDriver: NATIVO,
        bounciness: 0,
      }).start();
    };
    // O arrasto vale em toda a folha: só vira gesto quando o dedo anda na
    // vertical, então os toques nos botões continuam sendo toques.
    const gesto = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
      onPanResponderMove: (_, g) =>
        arrasto.setValue(deslocamentoFolha(atual.aberta, g.dy)),
      onPanResponderRelease: (_, g) =>
        trocar(folhaDepoisDoArrasto(atual.aberta, g.dy, g.vy)),
      onPanResponderTerminate: () => trocar(atual.aberta),
      onPanResponderTerminationRequest: () => false,
    });
    return { arrasto, trocar, panHandlers: gesto.panHandlers };
  });

  function buscarOutroCarro() {
    void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    router.replace("/carros" as Href);
  }

  // "Recibimos tu reporte…": o apartado não reabre; [Buscar otro carro] (spec P5).
  if (reportado)
    return (
      <View
        style={[
          s.telaBranca,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={s.fimCentro}>
          <Text style={s.fimTitulo} testID="p5-fim">
            {tx.reporteRecibido}
          </Text>
        </View>
        <View style={s.fimAcoes}>
          <BotaoAcao
            testID="p5-buscar-otro"
            titulo={tx.buscarOtro}
            local
            onPress={buscarOutroCarro}
          />
        </View>
      </View>
    );

  if (f.fase === "nenhum") return <View style={s.telaBranca} />;
  const ap = f.apartado;
  const nome = ap.carro.nome_chofer || tx.oChofer;
  const carroNome = nomeCarro(ap);
  const placaTexto = ap.carro.placa ? placa(ap.carro.placa) : "";

  // [Buscar otro carro] do "no se ha acercado": o servidor confere os 4 min (D-075)
  async function semAproximacaoBuscar(agoraSrv: number) {
    setErro(false);
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.acaoApartado(ap.id, {
        acao: "cancelar",
        motivo: "sem_aproximacao",
      });
    } catch {
      setErro(true);
      return;
    }
    if (r.ok) {
      // Segura o fim aqui (sem ele, o estado novo, sem apartado, faz a P5 ir à P1) e só
      // navega com o estado novo: com o velho, a guarda devolve a P5 (o apartado aberto).
      setFimLocal(r.apartado as ApartadoPassageiro);
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      router.replace("/carros" as Href); // a busca continua aberta: volta à lista
    } else if (r.erro === "estado_mudou") {
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      // ele se aproximou (ou o apartado mudou): a conta recomeça
      setSeguirDesde({ id: ap.id, em: agoraSrv });
    } else {
      setErro(true);
    }
  }

  async function acao(
    a: { acao: "ja_subi" } | { acao: "cancelar"; motivo: MotivoCancelar },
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
          <View style={s.fimAcoes}>
            <BotaoAcao
              testID="p5-buscar-otro"
              titulo={tx.buscarOtro}
              local
              onPress={buscarOutroCarro}
            />
          </View>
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
          <PilulasViagem apartado={ap} />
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
  const agoraSrv = agoraServidor(diferenca, agora);
  const ultimoPing = ultimoPingMs(ap, posicao);
  const ea = estadoAtivo({
    estado: ap.estado,
    distancia,
    ultimoPing,
    agoraServidor: agoraSrv,
  });
  const marcoAqui = marco.id === ap.id ? marco.m : null;
  const novoMarco = atualizarQueda(marcoAqui, distancia, agoraSrv);
  if (marco.id !== ap.id || novoMarco !== marcoAqui)
    setMarco({ id: ap.id, m: novoMarco });
  const naoSeAcercou =
    !offline &&
    semAproximacao({
      estado: ap.estado,
      aceitoEm: ap.aceito_em,
      ultimaQuedaEm: ap.ultima_queda_em,
      quedaLocal: novoMarco?.em ?? null,
      ultimoPing,
      seguirDesde: seguirDesde?.id === ap.id ? seguirDesde.em : null,
      agoraServidor: agoraSrv,
    });
  if (rapido !== (ea === "llegando")) setRapido(ea === "llegando");
  const titulo = (() => {
    switch (ea) {
      case "llegando":
        return tx.llegando(nome);
      case "acabou":
        return tx.acabou;
      case "semSinal":
        return d
          ? tx.semSinalChofer(nome, d)
          : tx.semSinalChoferSemDistancia(nome);
      case "perto":
        return d ? tx.perto(nome, d) : tx.barraSemDistancia(nome);
      default:
        return d ? tx.longe(nome, d) : tx.barraSemDistancia(nome);
    }
  })();
  // 1:00 até o servidor marcar o início (recibo do B5 ou 30 s); depois, o tolerancia_fim.
  const relogio =
    ea !== "llegando"
      ? null
      : ap.tolerancia_fim
        ? contagem(segundosAte(ap.tolerancia_fim, diferenca, agora))
        : contagem(60);
  const semSinal = ea === "semSinal";
  const principal = subiPrincipal(ea);
  const fracao =
    ea === "llegando" || ea === "acabou" ? 1 : fracaoBarra(distancia, maior);

  const marcadores: MarcadorMapa[] = [];
  if (esquina)
    marcadores.push({ id: "tu", coord: esquina, tipo: "voce", rotulo: tx.tu });
  const coordCarro = posicao
    ? { lat: posicao.lat, lng: posicao.lng }
    : (doCache?.carro ?? null);
  if (coordCarro)
    marcadores.push({
      id: ap.id,
      coord: coordCarro,
      tipo: "carro",
      apagado: semSinal,
      rotulo: semSinal
        ? (d ?? undefined)
        : `${ap.carro.ponta_origem.toUpperCase()} → ${ap.carro.ponta_destino.toUpperCase()}`,
    });
  if (embarque.posicao)
    marcadores.push({ id: "minha", coord: embarque.posicao, tipo: "gps" });
  // D-086: o mapa ocupa a tela inteira e enquadra Tú, o carro e (embarque) ela,
  // na área que a folha deixa livre; para de seguir quando o dedo mexe no mapa.
  const enquadrar =
    seguindo && esquina
      ? {
          pontos: pontosDoMapa(esquina, coordCarro, embarque.posicao),
          margem: {
            topo: insets.top + 84,
            base: alturaFolha + 40,
            esquerda: 48,
            direita: 64,
          },
          // sem a posição do carro ainda: o zoom da distância, não o da rua
          zoomMax: coordCarro ? ZOOM_MAX_P5 : zoomApartado(distancia),
        }
      : null;
  const aberta = folhaAberta(abertaEscolha, naoSeAcercou);

  const acoesCompletas = principal ? (
    <>
      <BotaoAcao
        testID="p5-ya-me-subi"
        avisoSemSinal={null}
        titulo={tx.yaMeSubi}
        onPress={() => acao({ acao: "ja_subi" })}
        estilo={s.acaoPrincipal}
      />
      <View style={s.acoes}>
        <View style={s.acaoCancelar}>
          <BotaoAcao
            testID="p5-cancelar"
            titulo={tx.cancelarPuesto}
            variante="texto"
            onPress={() => setCancelar(true)}
          />
        </View>
        <IconesViagem apartado={ap} />
      </View>
    </>
  ) : (
    <>
      <View style={s.acoes}>
        <View style={s.acaoCancelar}>
          <BotaoAcao
            testID="p5-cancelar"
            avisoSemSinal={null}
            titulo={tx.cancelarPuesto}
            variante="contorno"
            onPress={() => setCancelar(true)}
          />
        </View>
        <IconesViagem apartado={ap} />
      </View>
      <BotaoAcao
        testID="p5-ya-me-subi"
        titulo={tx.yaMeSubi}
        variante="texto"
        onPress={() => acao({ acao: "ja_subi" })}
      />
    </>
  );

  return (
    <View style={s.tela}>
      <View style={StyleSheet.absoluteFill}>
        {esquina && (
          <Mapa
            centro={esquina}
            zoom={zoomApartado(distancia)}
            marcadores={marcadores}
            enquadrar={enquadrar}
            aoMoverInicio={() => setSeguindo(false)}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>

      {offline && (
        <Faixa
          texto={tx.semSinalPasajera}
          tipo="escuro"
          icone={<Icone nome="semSinal" cor={cor.branco} tamanho={20} />}
          estilo={{ ...s.faixaTopo, top: insets.top + 6 }}
        />
      )}
      {!offline && mostrarDijoQueSi(ap.aceito_em, agora) && (
        <View
          style={[s.toast, { top: insets.top + 6 }]}
          testID="p5-dijo-que-si"
        >
          <Icone nome="check" cor={cor.amarelo} tamanho={22} traco={2.6} />
          <Text style={s.toastTexto}>{tx.dijoQueSi(nome)}</Text>
        </View>
      )}

      {!seguindo && esquina && (
        <Pressable
          testID="p5-centrar"
          accessibilityRole="button"
          accessibilityLabel={tx.centrarMapa}
          onPress={() => setSeguindo(true)}
          style={[s.centrar, { bottom: alturaFolha + 14 }]}
        >
          <Icone nome="centrar" tamanho={24} />
        </Pressable>
      )}

      <Animated.View
        style={[s.folha, { transform: [{ translateY: folha.arrasto }] }]}
        onLayout={(e) => setAlturaFolha(e.nativeEvent.layout.height)}
        testID={aberta ? "p5-folha-aberta" : "p5-folha-resumida"}
        {...folha.panHandlers}
      >
        <View style={s.escura}>
          <Pressable
            testID="p5-alca"
            accessibilityRole="button"
            accessibilityLabel={aberta ? tx.verMenos : tx.verMas}
            onPress={() => folha.trocar(!aberta)}
            hitSlop={{ top: 12, bottom: 8, left: 60, right: 60 }}
            style={s.alcaToque}
          >
            <View style={s.alca} />
          </Pressable>
          <View style={s.tituloLinha}>
            {semSinal && (
              <View style={s.tituloIcone}>
                <Icone nome="semSinal" cor={cor.noiteTexto2} tamanho={26} />
              </View>
            )}
            <Text
              style={[s.titulo, relogio !== null && s.tituloLlegando]}
              testID="p5-titulo"
            >
              {titulo}
            </Text>
            {relogio !== null && (
              <Text
                style={[s.relogio, !aberta && s.relogioResumido]}
                testID="p5-contagem"
              >
                {relogio}
              </Text>
            )}
          </View>
          {aberta && (ea === "longe" || ea === "perto") && (
            <Text style={s.apoio} testID="p5-apoio">
              {apoioEspera(distancia) === "longe"
                ? tx.apoioLonge(nome)
                : tx.apoioEspera}
            </Text>
          )}
          <View style={s.barra}>
            <View style={s.trilho} />
            {!semSinal && (
              <View style={[s.feito, { width: `${fracao * 100}%` }]} />
            )}
            <View
              style={[
                s.bolaCarro,
                semSinal && s.bolaApagada,
                {
                  left: `${fracao * 100}%`,
                  // 0 → começo; 1 → encostado no Tú (como em p5-llegando.png)
                  marginLeft: -54 * fracao,
                },
              ]}
            />
            <View style={s.bolaTu}>
              <View style={s.bolaTuMiolo} />
            </View>
          </View>
          {aberta && (
            <View style={s.rotulos}>
              <Text style={[s.rotuloCarro, semSinal && s.rotuloApagado]}>
                {d && !semSinal
                  ? tx.barra(nome, d)
                  : tx.barraSemDistancia(nome)}
              </Text>
              <Text style={s.rotuloTu}>{tx.tu}</Text>
            </View>
          )}
        </View>

        <View style={[s.painel, { paddingBottom: insets.bottom + 18 }]}>
          {apEmbarque && (embarque.compartilhando || embarque.parou) && (
            <View style={s.embarque} testID="p5-embarque">
              {!embarque.parou && <View style={s.embarquePonto} />}
              <Text style={s.embarqueTexto}>
                {embarque.parou
                  ? tx.naoCompartindo(nome)
                  : tx.compartindo(nome)}
              </Text>
              <Pressable
                testID={
                  embarque.parou ? "p5-compartir" : "p5-dejar-de-compartir"
                }
                accessibilityRole="button"
                hitSlop={10}
                onPress={embarque.parou ? embarque.retomar : embarque.parar}
              >
                <Text style={s.embarqueLink}>
                  {embarque.parou ? tx.volverACompartir : tx.dejarDeCompartir}
                </Text>
              </Pressable>
            </View>
          )}
          {naoSeAcercou && (
            <View style={s.naoSeAcercou} testID="p5-no-se-ha-acercado">
              <Text style={s.naoSeAcercouTitulo}>
                {tx.semAproximacao(nome)}
              </Text>
              <Text style={s.naoSeAcercouApoio}>{tx.semAproximacaoApoio}</Text>
              <BotaoAcao
                testID="p5-sem-aproximacao-buscar"
                titulo={tx.buscarOtro}
                onPress={() => semAproximacaoBuscar(agoraSrv)}
                estilo={s.naoSeAcercouBotao}
              />
              <BotaoAcao
                testID="p5-seguir-esperando"
                titulo={tx.seguirEsperando}
                variante="texto"
                local
                onPress={() => setSeguirDesde({ id: ap.id, em: agoraSrv })}
              />
            </View>
          )}
          <View style={s.carroLinha}>
            <FotoPerfil
              caminho={fotoChofer(ap)}
              nome={ap.carro.nome_chofer ?? ""}
              tamanho={aberta ? 52 : 44}
            />
            <View style={[s.carroTextos, s.carroTextosFoto]}>
              <Text
                style={[s.carroNome, !aberta && s.carroNomeResumido]}
                numberOfLines={aberta ? undefined : 1}
              >
                {carroNome}
              </Text>
              <Text style={s.carroSub} numberOfLines={aberta ? undefined : 1}>
                {nome}
                {ap.puestos > 1 ? ` · ${tx.apartaste(ap.puestos)}` : ""}
              </Text>
            </View>
            {placaTexto ? <Placa texto={placaTexto} /> : null}
          </View>
          {aberta ? (
            <>
              <View style={s.sinais}>
                <Sinais carro={ap.carro} />
              </View>
              {placaTexto ? (
                <View style={s.mira}>
                  <Icone nome="search" tamanho={20} />
                  <Text style={s.miraTexto}>
                    {tx.miraPlaca} <Text style={s.miraPlaca}>{placaTexto}</Text>
                    .
                  </Text>
                </View>
              ) : null}
              <Text style={s.pago}>{t.pasajero.pago}</Text>
              {acoesCompletas}
            </>
          ) : (
            <>
              {principal && (
                <BotaoAcao
                  testID="p5-ya-me-subi"
                  avisoSemSinal={null}
                  titulo={tx.yaMeSubi}
                  onPress={() => acao({ acao: "ja_subi" })}
                  estilo={s.acaoPrincipal}
                />
              )}
              {/* Compartir e Reportar sempre à vista (D-053) */}
              <PilulasViagem apartado={ap} curtas />
            </>
          )}
          {erro && <Text style={s.erro}>{t.geral.erroServidor}</Text>}
        </View>
      </Animated.View>

      <FolhaCancelar
        visivel={cancelar}
        nome={nome}
        onEscolher={(motivo) => acao({ acao: "cancelar", motivo })}
        onFechar={() => setCancelar(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#ECEDEC" },
  embarque: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    backgroundColor: cor.preto,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  embarquePonto: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: cor.verde,
  },
  embarqueTexto: {
    flexShrink: 1,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    color: cor.branco,
  },
  embarqueLink: {
    fontSize: 16,
    fontWeight: "800",
    color: cor.amarelo,
    textDecorationLine: "underline",
  },
  naoSeAcercou: {
    backgroundColor: cor.faixaAviso,
    borderRadius: 18,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 4,
    marginBottom: 14,
  },
  naoSeAcercouTitulo: { fontSize: 20, fontWeight: "800", color: cor.preto },
  naoSeAcercouApoio: {
    fontSize: 16,
    lineHeight: 22,
    color: cor.preto,
    marginTop: 4,
  },
  naoSeAcercouBotao: { marginTop: 12 },
  telaBranca: {
    flex: 1,
    backgroundColor: cor.branco,
    paddingHorizontal: 0,
    justifyContent: "space-between",
  },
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
    paddingTop: 8,
    paddingHorizontal: espaco.margem,
    paddingBottom: 28 + 26,
  },
  alcaToque: { alignSelf: "center", paddingVertical: 4, marginBottom: 10 },
  alca: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: cor.noiteLinha,
  },
  faixaTopo: { position: "absolute", left: 16, right: 16 },
  tituloLinha: { flexDirection: "row", alignItems: "center", gap: 10 },
  tituloIcone: { alignSelf: "flex-start", paddingTop: 2 },
  titulo: {
    flex: 1,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: cor.branco,
  },
  tituloLlegando: { fontSize: 22, lineHeight: 27 },
  relogioResumido: { fontSize: 40, lineHeight: 46 },
  relogio: {
    fontSize: 58,
    lineHeight: 64,
    fontWeight: "700",
    letterSpacing: -2,
    color: cor.amarelo,
    fontVariant: ["tabular-nums"],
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
  bolaApagada: { backgroundColor: cor.cinza500 },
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
  rotuloApagado: { color: cor.noiteTexto2 },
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
  carroTextosFoto: { flex: 1 },
  // alinhado ao texto, depois da foto (52) e do espaço (12)
  sinais: { marginLeft: 64 },
  carroNome: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
    color: cor.preto,
  },
  carroNomeResumido: { fontSize: 20, lineHeight: 24 },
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
  acoes: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 14,
  },
  acaoCancelar: { flex: 1 },
  acaoPrincipal: { marginTop: 14 },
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
