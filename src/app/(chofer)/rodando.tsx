// CH3 · Rodando (spec CH3; ch3-rodando.png, ch3-te-espera.png, ch3-menu-apartado.png,
// ch3-se-monto-maria.png; D-048, D-051, D-053, D-060, D-076, D-089). Mapa na metade de cima
// com o carro e o pino de quem apartou; o resto rola embaixo. Com alguém esperando entra o
// cartão "Te espera María" com ⋮ e [Llegué] (D-089); o A10 dentro do app.
// Tocar na etiqueta (ou no ⇄ ao lado), parado, troca de trayecto por outro da lista dele
// (D-094; PY-352): andando, a troca fica desligada.
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  CHAVES,
  queryClient,
  useConfig,
  useEstado,
  useMeusTrayectos,
} from "@/api/consultas";
import type { ApartadoChofer, PedidoChofer, Sentido } from "@/api/tipos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import {
  CartaoApartado,
  CartaoCompacto,
} from "@/componentes/chofer/CartaoApartado";
import { FolhaChofer } from "@/componentes/chofer/FolhaChofer";
import { FolhaTrocarTrayecto } from "@/componentes/chofer/FolhaTrocarTrayecto";
import {
  emMovimento,
  outrosTrayectos,
  toqueEtiqueta,
} from "@/componentes/chofer/trayectosChofer";
import { useVelocidadeKmh } from "@/componentes/chofer/useVelocidade";
import { MapaCH3 } from "@/componentes/chofer/MapaCH3";
import {
  a9Pendente,
  a10Pendente,
  mostrarPocos,
} from "@/componentes/chofer/avisosCH3";
import { GradeAssentos } from "@/componentes/chofer/GradeAssentos";
import { type FimPedido, pedidoAberto } from "@/componentes/chofer/pedido";
import { PedidoCH2 } from "@/componentes/chofer/PedidoCH2";
import { cartoes } from "@/componentes/chofer/regrasApartado";
import {
  comApartadoFechado,
  donosDosApartados,
  indiceEntreApartados,
  reconciliar,
  livresNaTela,
  movDoToque,
  type TipoAssento,
} from "@/componentes/chofer/assentos";
import {
  EtiquetaRodando,
  origemDestino,
} from "@/componentes/chofer/EtiquetaRodando";
import { cor, espaco, raio } from "@/componentes/tema";
import { agoraServidor } from "@/estado/relogio";
import { useLocal } from "@/estado/store";
import {
  acaoChofer,
  conferirLocalizacao,
  desfazerApartado,
  desfazerAssento,
  enviarApartado,
  enviarAssentos,
  marcarLleno,
  marcarPedidoPerdido,
  pararRodar,
  responderSigues,
  type ResultadoAcao,
  tocarApartado,
  tocarAssento,
  trocarSentido,
  trocarTrayecto,
  useRespondidos,
  useApartadoPendente,
  useAssentoPendente,
  useDistancias,
  useFaixaCH3,
  useLocalizacaoPerdida,
  usePedidoPerdido,
  useVolviste,
} from "@/servicos/rodar";
import { useAvisos } from "@/servicos/caixaAvisos";
import { t } from "@/textos/es";
import { avisos } from "@/textos/es/avisos";

const tx = t.chofer.ch3;
const tt = t.chofer.ch3.cambiarTrayecto;
/** "Con el carro parado puedes cambiar de trayecto." some sozinho */
const AVISO_PARADO_MS = 4_000;

export default function CH3() {
  const estado = useEstado().data;
  const sessao = estado?.sessao;
  const volviste = useVolviste((s) => s.volviste);
  const perdido = usePedidoPerdido((s) => s.visivel);

  // CH2: o pedido aberto cobre a CH3 até a resposta (ou a mensagem de 2 s) terminar.
  const aberto = pedidoAberto(estado);
  const [naTela, setNaTela] = useState<PedidoChofer | null>(null);
  const [fechados, setFechados] = useState<string[]>([]);
  if (aberto && aberto.id !== naTela?.id && !fechados.includes(aberto.id)) {
    setNaTela(aberto); // ajuste durante o render (pedido novo no estado)
  }
  const ultimoAviso = useAvisos((s) =>
    naTela ? s.porEntidade[naTela.id]?.tipo : undefined,
  );
  const fecharPedido = (fim: FimPedido) => {
    if (naTela) setFechados((f) => [...f.slice(-20), naTela.id]);
    setNaTela(null);
    if (fim.tipo === "perdido") marcarPedidoPerdido();
  };
  const { delta, enviando, falha } = useAssentoPendente();
  const pendente = useApartadoPendente();
  const distancias = useDistancias();
  const semSinal = useSemSinal();
  const [erro, setErro] = useState<string | null>(null);
  /** a última ordem dos assentos na tela, para o tocado ser o que muda */
  const [ordem, setOrdem] = useState<TipoAssento[]>([]);
  /** a ordem antes do toque no Apartado, para o Deshacer devolver os mesmos assentos */
  const [antesApartado, setAntesApartado] = useState<TipoAssento[]>([]);
  /** "Todavía te espera María…" antes de trocar o sentido ou deixar de rodar */
  const [pergunta, setPergunta] = useState<"sentido" | "dejar" | null>(null);
  /** ⋮ [No voy a poder pasar]: "¿Le avisamos a María…?" */
  const [naoVou, setNaoVou] = useState<ApartadoChofer | null>(null);
  const faixa = useFaixaCH3((s) => s.texto);
  const semLocalizacao = useLocalizacaoPerdida((s) => s.perdida);
  // A10 "¿Se montó María?" e A9 "¿Sigues rodando?": avisos válidos não respondidos aqui
  const porEntidade = useAvisos((s) => s.porEntidade);
  const respondidos = useRespondidos();
  const dif = useLocal((s) => s.diferencaRelogioMs);
  const [agora, setAgora] = useState(() => Date.now());
  const { dejar: dejarParam } = useLocalSearchParams<{ dejar?: string }>();
  const { height: alturaTela } = useWindowDimensions();
  // troca de trayecto (spec CH3; D-094)
  const meus = useMeusTrayectos();
  const vel = useVelocidadeKmh(sessao?.estado === "rodando");
  const paradoKmh = useConfig().data?.parametros.velocidade_parado_kmh;
  const andando = emMovimento(vel, paradoKmh);
  const [trocando, setTrocando] = useState(false);
  /** "Solo tienes este trayecto…" / "Todavía te espera María…" com [Entendido] */
  const [recusaTroca, setRecusaTroca] = useState<string | null>(null);
  const [avisoParado, setAvisoParado] = useState(false);
  useEffect(() => {
    if (!avisoParado) return;
    const id = setTimeout(() => setAvisoParado(false), AVISO_PARADO_MS);
    return () => clearTimeout(id);
  }, [avisoParado]);
  // andou com a folha aberta: fecha e explica (ajuste durante o render)
  if (andando === true && trocando) {
    setTrocando(false);
    setAvisoParado(true);
  }

  // Ir para o fundo manda os toques pendentes na hora (o timer para em segundo plano).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") return;
      void enviarAssentos();
      void enviarApartado();
    });
    return () => sub.remove();
  }, []);

  // Voltou da C5 ("Perdimos tu ubicación"): relê a permissão e religa o envio.
  useFocusEffect(aoFocar);

  // A9 (10 min), A10 (30 min) e "Todavía somos pocos" (30 min): relógio lento basta
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // [Dejar de rodar] da notificação fixa abre `/rodando?dejar=1` (notificacoes.ts)
  useEffect(() => {
    if (dejarParam !== "1") return;
    router.setParams({ dejar: undefined });
    void pararRodar(false).then((r) => {
      if (r.tipo === "temApartados") setPergunta("dejar");
      else if (r.tipo === "semSinal") setErro(t.geral.semSinal);
      else if (r.tipo === "erro") setErro(t.geral.erroServidor);
    });
  }, [dejarParam]);

  if (!sessao || sessao.estado !== "rodando") return <View style={s.tela} />;

  const apartados = estado?.apartados ?? [];
  // o apartado fechado aqui só conta enquanto ainda está aberto no servidor
  const pend = apartados.some(
    (a) => a.id === pendente.apartado?.id && a.estado !== "fechado",
  )
    ? pendente.apartado
    : null;
  const contagem = comApartadoFechado(sessao, pend?.puestos ?? 0);
  const lista = cartoes(apartados, distancias, pend?.id ?? null);
  const destaque = lista[0];
  const quemEspera = destaque?.nome ?? null;
  const agoraSrv = agoraServidor(dif, agora);
  // com a CH2 na frente não se pergunta nada; o A10 vem antes do A9
  const a10 = naTela ? null : a10Pendente(porEntidade, respondidos, agoraSrv);
  const a9 =
    naTela || a10 ? null : a9Pendente(porEntidade, respondidos, agoraSrv);
  const pocos = mostrarPocos(sessao, agoraSrv);
  const donos = donosDosApartados(apartados, pend?.id ?? null);

  const livres = livresNaTela(contagem, delta);
  const { origem } = origemDestino(sessao);
  const mostrarErro = (r: ResultadoAcao) => {
    if (r.tipo === "semSinal") setErro(t.geral.semSinal);
    else if (r.tipo === "erro") setErro(t.geral.erroServidor);
    else setErro(null);
  };
  const assentos = reconciliar(ordem, contagem, delta);
  const nomes = assentos.map((a, i) =>
    a === "apartado"
      ? (donos[indiceEntreApartados(assentos, i)]?.nome ?? null)
      : null,
  );
  /** María se montó: toque no assento Apartado ou o botão do cartão (D-087) */
  const seMontou = (a: ApartadoChofer) => {
    setErro(null);
    // os N assentos de María viram Ocupado juntos
    const nova = assentos.map((x, j) =>
      x === "apartado" &&
      donos[indiceEntreApartados(assentos, j)]?.apartadoId === a.id
        ? "ocupado"
        : x,
    );
    setAntesApartado(assentos);
    setOrdem(nova);
    tocarApartado(a);
  };
  const tocar = (i: number) => {
    setErro(null);
    if (assentos[i] === "apartado") {
      const dono = donos[indiceEntreApartados(assentos, i)];
      const a = apartados.find((x) => x.id === dono?.apartadoId);
      if (a) seMontou(a);
      return;
    }
    const mov = movDoToque(assentos[i]);
    if (!mov) return;
    const nova = [...assentos];
    nova[i] = mov === "montou" ? "ocupado" : "livre";
    setOrdem(nova);
    tocarAssento(sessao, mov);
  };
  const desfazerToqueApartado = () => {
    desfazerApartado();
    setOrdem(antesApartado);
  };

  const sentido = async (confirmado: boolean) => {
    const r = await trocarSentido(confirmado);
    if (r.tipo === "temApartados") setPergunta("sentido");
    else mostrarErro(r);
  };
  const dejar = async (confirmado: boolean) => {
    const r = await pararRodar(confirmado);
    if (r.tipo === "temApartados") setPergunta("dejar");
    else if (r.tipo === "semSinal") setErro(t.geral.semSinal);
    else if (r.tipo === "erro") setErro(t.geral.erroServidor);
  };

  const outros = outrosTrayectos(meus.data ?? [], sessao.trayecto_id);
  const tocarEtiqueta = () => {
    const d = toqueEtiqueta({
      andando,
      apartados: apartados.filter((a) => a.estado !== "fechado"),
      nTrayectos: outros.length + 1,
    });
    if (d.tipo === "andando") return setAvisoParado(true);
    setAvisoParado(false);
    if (d.tipo === "comApartado") return setRecusaTroca(tt.conApartado(d.nome));
    if (d.tipo === "soUm") return setRecusaTroca(tt.soloUno);
    setTrocando(true);
  };
  /** [Rodar con este letrero]: null = trocou (a folha fecha); senão a frase da folha */
  const rodarCom = async (id: string, sn: Sentido): Promise<string | null> => {
    const r = await trocarTrayecto(id, sn);
    if (r.tipo === "ok") {
      setTrocando(false);
      void queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
      return null;
    }
    if (r.tipo === "semSinal") return t.geral.semSinal;
    if (r.tipo !== "recusa") return t.geral.erroServidor;
    const f = r.falha;
    if (f.tipo === "em_movimento") {
      setTrocando(false);
      setAvisoParado(true);
      return null;
    }
    if (f.tipo === "tem_apartados") {
      setTrocando(false);
      setRecusaTroca(tt.conApartado(quemEspera));
      return null;
    }
    if (f.tipo === "indisponivel") {
      void queryClient.invalidateQueries({ queryKey: CHAVES.meusTrayectos });
      return t.trayectos.yaNoEsta;
    }
    return t.geral.erroServidor;
  };

  const textoFalha = (f: "semSinal" | "erro" | null) =>
    f === "semSinal"
      ? t.geral.semSinal
      : f === "erro"
        ? t.geral.erroServidor
        : null;
  const avisoFalha = textoFalha(falha) ?? textoFalha(pendente.falha);

  return (
    <SafeAreaView style={s.tela}>
      <View
        style={[s.mapaCaixa, { height: Math.round(alturaTela * FRACAO_MAPA) }]}
      >
        <MapaCH3 apartados={lista} estilo={StyleSheet.absoluteFill} />
        <View style={s.etiquetaSobre}>
          <View style={s.etiquetaLinha}>
            <View style={s.etiquetaEncolhe}>
              <EtiquetaRodando
                compacta
                sessao={sessao}
                aoTocar={tocarEtiqueta}
                dica={tt.titulo}
              />
            </View>
            {/* ⇄: a mesma troca, mais fácil de achar; andando fica apagado */}
            <Pressable
              testID="ch3-trocar-trayecto"
              accessibilityRole="button"
              accessibilityLabel={tt.titulo}
              accessibilityState={{ disabled: andando === true }}
              onPress={tocarEtiqueta}
              hitSlop={6}
              style={({ pressed }) => [
                s.trocarTrayecto,
                andando === true && s.trocarDesligado,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={s.trocarTexto}>⇄</Text>
            </Pressable>
          </View>
          {avisoParado && (
            <View
              style={s.avisoParado}
              accessibilityRole="alert"
              testID="ch3-aviso-parado"
            >
              <Text style={s.avisoParadoTexto}>{tt.parado}</Text>
            </View>
          )}
        </View>
      </View>
      <ScrollView contentContainerStyle={s.conteudo}>
        <BotaoSentido
          titulo={tx.cambiarA(origem)}
          desligado={semSinal}
          onPress={() => sentido(false)}
        />

        {lista.map((a, i) =>
          i === 0 ? (
            <CartaoApartado
              key={a.id}
              a={a}
              aoNaoVouPoder={() => setNaoVou(a)}
              aoNoEstaba={async () =>
                mostrarErro(await acaoChofer(a.id, "nao_estava"))
              }
              aoSeMonto={() => seMontou(a)}
            />
          ) : (
            <CartaoCompacto
              key={a.id}
              a={a}
              aoNaoVouPoder={() => setNaoVou(a)}
            />
          ),
        )}
        <View>
          <Text style={s.libres} testID="ch3-libres">
            {tx.libres(livres)}
          </Text>
          <Text style={s.toca}>{tx.toca}</Text>
        </View>

        <GradeAssentos
          assentos={assentos}
          nomes={nomes}
          desligado={semSinal || enviando || pendente.enviando}
          aoTocar={tocar}
        />

        <BotaoAcao
          testID="ch3-lleno"
          titulo={tx.lleno}
          variante="contornoChofer"
          desligado={livres === 0}
          avisoSemSinal={null}
          onPress={async () => mostrarErro(await marcarLleno())}
        />

        {delta !== 0 && (
          <View style={s.deshacer} testID="ch3-deshacer">
            <Text style={s.deshacerTexto}>
              {delta > 0 ? tx.montouUno : tx.baixouUno}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={desfazerAssento}
              hitSlop={12}
              disabled={enviando}
            >
              <Text style={s.deshacerBotao}>{tx.deshacer}</Text>
            </Pressable>
          </View>
        )}
        {pend && (
          <View style={s.deshacer} testID="ch3-deshacer-apartado">
            <Text style={s.deshacerTexto}>{tx.seMonto(pend.nome)}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={desfazerToqueApartado}
              hitSlop={12}
              disabled={pendente.enviando}
            >
              <Text style={s.deshacerBotao}>{tx.deshacer}</Text>
            </Pressable>
          </View>
        )}
        {semLocalizacao && (
          <Pressable
            testID="ch3-sem-localizacao"
            accessibilityRole="button"
            onPress={() => router.push("/prepara")}
          >
            <Faixa texto={tx.semLocalizacao} tipo="aviso" />
          </Pressable>
        )}
        {semSinal && <Faixa texto={tx.semSinal} tipo="aviso" />}
        {!semSinal && (avisoFalha ?? erro) && (
          <Faixa texto={(avisoFalha ?? erro) as string} tipo="erro" />
        )}
        {faixa && <Faixa texto={faixa} tipo="escuro" />}
        {perdido && <Faixa texto={tx.perdido} tipo="escuro" />}
        {volviste && <Faixa texto={tx.volviste} tipo="escuro" />}
        {pocos && <Faixa texto={tx.pocos} tipo="escuro" />}
      </ScrollView>

      <BotaoAcao
        testID="ch3-dejar"
        titulo={t.chofer.dejarDeRodar}
        variante="contorno"
        escuro
        estilo={s.dejar}
        onPress={() => dejar(false)}
      />
      <FolhaChofer
        visivel={pergunta === "sentido"}
        titulo={tx.cambiarComApartado(quemEspera)}
        botoes={[
          {
            titulo: tx.siCambiar,
            principal: true,
            onPress: async () => {
              await sentido(true);
              setPergunta(null);
            },
          },
          { titulo: tx.no, local: true, onPress: () => setPergunta(null) },
        ]}
        onFechar={() => setPergunta(null)}
      />
      <FolhaChofer
        visivel={pergunta === "dejar"}
        titulo={tx.dejarComApartado(quemEspera)}
        botoes={[
          {
            titulo: tx.siDejar,
            principal: true,
            onPress: async () => {
              await dejar(true);
              setPergunta(null);
            },
          },
          { titulo: tx.seguir, local: true, onPress: () => setPergunta(null) },
        ]}
        onFechar={() => setPergunta(null)}
      />
      <FolhaChofer
        visivel={naoVou !== null}
        titulo={tx.leAvisamos(naoVou?.nome ?? null)}
        botoes={[
          {
            titulo: tx.siAvisar,
            principal: true,
            testID: "ch3-si-avisar",
            onPress: async () => {
              if (naoVou)
                mostrarErro(
                  await acaoChofer(naoVou.id, "nao_vou_poder_passar"),
                );
              setNaoVou(null);
            },
          },
          { titulo: tx.volver, local: true, onPress: () => setNaoVou(null) },
        ]}
        onFechar={() => setNaoVou(null)}
      />
      <FolhaChofer
        visivel={a10 !== null}
        apoio={tx.cerroApartado(a10?.nome ?? null)}
        titulo={tx.seMontoPregunta(a10?.nome ?? null)}
        ladoALado
        botoes={[
          {
            titulo: avisos.botoes.si,
            principal: true,
            testID: "ch3-a10-si",
            onPress: async () => {
              if (a10)
                mostrarErro(
                  await acaoChofer(a10.apartadoId, "vencido_si", a10.avisoId),
                );
            },
          },
          {
            titulo: avisos.botoes.no,
            testID: "ch3-a10-no",
            onPress: async () => {
              if (a10)
                mostrarErro(
                  await acaoChofer(a10.apartadoId, "vencido_no", a10.avisoId),
                );
            },
          },
        ]}
        // o A10 só sai com [Sí] ou [No] (o Voltar do Android não responde por ele)
        onFechar={() => {}}
      />
      <FolhaChofer
        visivel={a9 !== null}
        titulo={avisos.a9}
        botoes={[
          {
            titulo: avisos.botoes.si,
            principal: true,
            testID: "ch3-a9-si",
            onPress: async () => {
              if (a9) mostrarErro(await responderSigues(a9, "si"));
            },
          },
          {
            titulo: avisos.botoes.dejarDeRodar,
            testID: "ch3-a9-dejar",
            onPress: async () => {
              if (a9) mostrarErro(await responderSigues(a9, "dejar"));
            },
          },
        ]}
        // sem resposta, nada acontece (spec §6.3): Voltar só não responde
        onFechar={() => {}}
      />
      <FolhaTrocarTrayecto
        visivel={trocando}
        trayectos={outros}
        aoTrocar={rodarCom}
        onFechar={() => setTrocando(false)}
      />
      <FolhaChofer
        visivel={recusaTroca !== null}
        titulo={recusaTroca ?? ""}
        botoes={[
          {
            titulo: tt.entendido,
            principal: true,
            testID: "ch3-troca-entendido",
            onPress: () => setRecusaTroca(null),
          },
        ]}
        onFechar={() => setRecusaTroca(null)}
      />
      {naTela && (
        <PedidoCH2
          key={naTela.id}
          pedido={aberto?.id === naTela.id ? aberto : naTela}
          aindaAberto={aberto?.id === naTela.id}
          ultimoAviso={ultimoAviso}
          aoFechar={fecharPedido}
        />
      )}
    </SafeAreaView>
  );
}

/** [⇅ Cambiar a Zona Industrial]: chama o servidor, então desliga enquanto corre. */
function BotaoSentido({
  titulo,
  desligado,
  onPress,
}: {
  titulo: string;
  desligado: boolean;
  onPress: () => Promise<void>;
}) {
  const [ocupado, setOcupado] = useState(false);
  const ativo = !desligado && !ocupado;
  return (
    <Pressable
      testID="ch3-sentido"
      accessibilityRole="button"
      accessibilityState={{ disabled: !ativo, busy: ocupado }}
      disabled={!ativo}
      onPress={async () => {
        setOcupado(true);
        try {
          await onPress();
        } finally {
          setOcupado(false);
        }
      }}
      style={({ pressed }) => [
        s.sentido,
        !ativo && s.desligado,
        pressed && { opacity: 0.8 },
      ]}
    >
      <Icone nome="trocar" cor={cor.amarelo} tamanho={26} traco={2.6} />
      <Text style={s.sentidoTexto} numberOfLines={1}>
        {titulo}
      </Text>
    </Pressable>
  );
}

/** O mapa ocupa ~42% da tela (D-076, "metade de cima"); o resto rola embaixo. */
const FRACAO_MAPA = 0.42;

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  mapaCaixa: { overflow: "hidden", backgroundColor: cor.noite2 },
  etiquetaSobre: {
    position: "absolute",
    top: espaco.s3,
    left: espaco.s4,
    right: espaco.s4,
    alignItems: "flex-start",
    gap: 8,
  },
  etiquetaLinha: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "100%",
  },
  etiquetaEncolhe: { flexShrink: 1 },
  trocarTrayecto: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: cor.noite,
    borderWidth: 2,
    borderColor: cor.amarelo,
    alignItems: "center",
    justifyContent: "center",
  },
  trocarDesligado: { opacity: 0.4, borderColor: cor.noiteLinha },
  trocarTexto: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "800",
    color: cor.amarelo,
  },
  avisoParado: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: cor.faixaAviso,
  },
  avisoParadoTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
  conteudo: {
    padding: espaco.margem,
    paddingTop: espaco.s4,
    gap: espaco.s4,
  },
  sentido: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 52,
    borderRadius: raio.md,
    backgroundColor: cor.noite3,
    paddingHorizontal: 18,
  },
  sentidoTexto: { flex: 1, fontSize: 18, fontWeight: "800", color: cor.branco },
  desligado: { opacity: 0.45 },
  libres: {
    fontSize: 40,
    lineHeight: 44,
    fontWeight: "700",
    letterSpacing: -1.6,
    color: cor.branco,
  },
  toca: { fontSize: 16, color: cor.noiteTexto2, marginTop: 2 },
  deshacer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: cor.noite3,
  },
  deshacerTexto: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: cor.branco,
  },
  deshacerBotao: { fontSize: 16, fontWeight: "800", color: cor.amarelo },
  dejar: { marginHorizontal: espaco.margem, marginBottom: espaco.s4 },
});

/** Fora do componente: o useFocusEffect pede uma função estável. */
function aoFocar() {
  void conferirLocalizacao();
}
