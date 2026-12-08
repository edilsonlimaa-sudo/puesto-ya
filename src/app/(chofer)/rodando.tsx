// CH3 · Rodando (spec CH3; ch3-rodando.png, ch3-te-espera.png, ch3-no-aparece.png,
// ch3-menu-apartado.png, ch3-se-monto-maria.png; D-044, D-048, D-051, D-053, D-056, D-060,
// D-076). Mapa na metade de cima com o carro e o pino de quem apartou; o resto rola embaixo.
// Com alguém esperando entra o cartão "Te espera María" com ⋮; A7 e A10 dentro do app.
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

import { useEstado } from "@/api/consultas";
import type { ApartadoChofer, PedidoChofer } from "@/api/tipos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import {
  CartaoApartado,
  CartaoCompacto,
} from "@/componentes/chofer/CartaoApartado";
import { EditarLetreiro } from "@/componentes/chofer/EditarLetreiro";
import { FolhaChofer } from "@/componentes/chofer/FolhaChofer";
import { MapaCH3 } from "@/componentes/chofer/MapaCH3";
import {
  a9Pendente,
  a10Pendente,
  mostrarPocos,
} from "@/componentes/chofer/avisosCH3";
import { GradeAssentos } from "@/componentes/chofer/GradeAssentos";
import { type FimPedido, pedidoAberto } from "@/componentes/chofer/pedido";
import { PedidoCH2 } from "@/componentes/chofer/PedidoCH2";
import {
  cartoes,
  emDestaque,
  modoCartao,
} from "@/componentes/chofer/regrasApartado";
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
  esperarMais,
  marcarLleno,
  marcarPedidoPerdido,
  mostrarFaixaCH3,
  pararRodar,
  responderSigues,
  type ResultadoAcao,
  tocarApartado,
  tocarAssento,
  trocarSentido,
  useRespondidos,
  useApartadoPendente,
  useAssentoPendente,
  useDistancias,
  useEsperando,
  useFaixaCH3,
  useLocalizacaoPerdida,
  usePedidoPerdido,
  useVolviste,
} from "@/servicos/rodar";
import { esperouMais } from "@/servicos/notificacoes";
import { useAvisos } from "@/servicos/caixaAvisos";
import { t } from "@/textos/es";
import { avisos } from "@/textos/es/avisos";

const tx = t.chofer.ch3;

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
  /** toque na etiqueta: troca o letreiro (só parado; o servidor confere) */
  const [letreiro, setLetreiro] = useState(false);
  const esperando = useEsperando();
  const faixa = useFaixaCH3((s) => s.texto);
  const semLocalizacao = useLocalizacaoPerdida((s) => s.perdida);
  // A10 "¿Se montó María?" e A9 "¿Sigues rodando?": avisos válidos não respondidos aqui
  const porEntidade = useAvisos((s) => s.porEntidade);
  const respondidos = useRespondidos();
  const dif = useLocal((s) => s.diferencaRelogioMs);
  const [agora, setAgora] = useState(() => Date.now());
  const { dejar: dejarParam } = useLocalSearchParams<{ dejar?: string }>();
  const { height: alturaTela } = useWindowDimensions();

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

  // A7 [Espero un poco más] tocado na notificação com o app fechado: a escolha ficou gravada
  const idsApartados = (estado?.apartados ?? []).map((a) => a.id).join(",");
  useEffect(() => {
    for (const id of idsApartados ? idsApartados.split(",") : [])
      void esperouMais(id).then((sim) => {
        if (sim) useEsperando.setState({ [id]: true });
      });
  }, [idsApartados]);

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
  const lista = emDestaque(
    cartoes(apartados, distancias, pend?.id ?? null),
    esperando,
  );
  const destaque = lista[0];
  const modo = destaque ? modoCartao(destaque, esperando) : "normal";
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
          <EtiquetaRodando
            compacta
            sessao={sessao}
            dica={tx.cambiarLetrero}
            aoTocar={() => setLetreiro(true)}
          />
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
              modo={modo}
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
        {destaque && modo === "naoAparece" && (
          <>
            {/* D-087: se ela aparecer agora, o "se montó" vem primeiro */}
            <BotaoAcao
              testID="ch3-se-monto"
              titulo={tx.seMonto(destaque.nome)}
              variante="chofer"
              onPress={() => seMontou(destaque)}
            />
            <View style={s.lado}>
              <BotaoAcao
                testID="ch3-espero"
                titulo={avisos.botoes.esperoUnPoco}
                variante="contornoNoite"
                local
                meio
                estilo={s.metade}
                onPress={() => esperarMais(destaque.id)}
              />
              <BotaoAcao
                testID="ch3-no-estaba"
                titulo={avisos.botoes.noEstaba}
                variante="contornoNoite"
                meio
                estilo={s.metade}
                onPress={async () =>
                  mostrarErro(await acaoChofer(destaque.id, "nao_estava"))
                }
              />
            </View>
          </>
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
      {letreiro && (
        <EditarLetreiro
          sessao={sessao}
          aoFechar={(r) => {
            setLetreiro(false);
            if (r?.tipo === "emMovimento") mostrarFaixaCH3(tx.letreroParado);
          }}
        />
      )}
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
  },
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
  lado: { flexDirection: "row", gap: 12 },
  metade: { flex: 1 },
  dejar: { marginHorizontal: espaco.margem, marginBottom: espaco.s4 },
});

/** Fora do componente: o useFocusEffect pede uma função estável. */
function aoFocar() {
  void conferirLocalizacao();
}
