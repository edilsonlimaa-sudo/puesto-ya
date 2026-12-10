// CH2 dentro do app (spec CH2; ch2-pedido.png): cobre a CH3 enquanto o pedido está
// aberto. Texto grande; metade de baixo é botão: [No] ~1/3 e [Sí, paso] ~2/3.
// Toques ignorados nos primeiros 0,8 s. A barra vem do `expira_em` do servidor.
// Contador dela (D-083): "12 viajes en Puesto Ya" ou "Cuenta nueva"; sem nome e sem foto.
// Mapa em cima (D-087): o carro dele e o pino "Aquí" na esquina do pedido, sem toque;
// sem posição do carro ou sem esquina, só texto como antes.
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { PedidoChofer } from "@/api/tipos";
import { Icone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { agoraServidor } from "@/estado/relogio";
import { useLocal } from "@/estado/store";
import { Mapa } from "@/servicos/mapa";
import { responderPedido } from "@/servicos/rodar";
import { usePosicaoCarro } from "@/servicos/servicoRodando";
import { t } from "@/textos/es";
import { avisos } from "@/textos/es/avisos";
import { aDistancia } from "@/textos/formato";

import {
  contadorPassageira,
  fimSemResposta,
  type FimPedido,
  fracaoBarra,
  mapaDoPedido,
  MENSAGEM_MS,
  podeTocar,
  temMensagem,
  venceu,
} from "./pedido";

const tx = t.chofer.ch2;

/** Parte da tela com o mapa (D-087); os botões ficam com ~30%. */
const FRACAO_MAPA = 0.4;
// D-097: a barra em cima e o quadro "a 600 m" embaixo; os lados ficam livres (a conta
// do enquadramento já desconta o desenho e o rótulo de cada marcador)
const MARGEM_MAPA = { topo: 44, base: 84, esquerda: 0, direita: 0 };

interface Props {
  pedido: PedidoChofer;
  /** o pedido ainda está aberto no estado do servidor */
  aindaAberto: boolean;
  /** tipo do aviso mais novo deste pedido (A2, A3 vencido, A4 cancelado) */
  ultimoAviso: string | undefined;
  aoFechar: (fim: FimPedido) => void;
}

function mensagem(f: FimPedido): string {
  switch (f.tipo) {
    case "listo":
      return tx.listo(f.nome, f.esquina);
    case "cancelado":
      return tx.cancelado;
    case "semPuestos":
      return tx.semPuestos;
    case "vencidoResposta":
      return tx.vencido;
    case "semSinal":
      return tx.semSinal;
    case "erro":
      return t.geral.erroServidor;
    default:
      return "";
  }
}

export function PedidoCH2({
  pedido,
  aindaAberto,
  ultimoAviso,
  aoFechar,
}: Props) {
  const dif = useLocal((s) => s.diferencaRelogioMs);
  const carro = usePosicaoCarro((s) => s.pos);
  const { height: alturaTela } = useWindowDimensions();
  const [abertoEm] = useState(() => Date.now());
  const [agora, setAgora] = useState(() => Date.now());
  const [fim, setFim] = useState<FimPedido | null>(null);
  const respondendo = useRef(false);
  const ultimo = useRef({ pedido, aindaAberto, ultimoAviso, dif });
  useEffect(() => {
    ultimo.current = { pedido, aindaAberto, ultimoAviso, dif };
  });

  // Relógio da barra; o tempo acabado e o pedido que sumiu também se veem aqui.
  useEffect(() => {
    const id = setInterval(() => {
      const ms = Date.now();
      setAgora(ms);
      if (respondendo.current) return;
      const u = ultimo.current;
      const srv = agoraServidor(u.dif, ms);
      if (!u.aindaAberto)
        setFim((f) => f ?? fimSemResposta(u.ultimoAviso, u.pedido, srv));
      else if (venceu(u.pedido, srv)) setFim((f) => f ?? { tipo: "perdido" });
    }, 100);
    return () => clearInterval(id);
  }, []);

  // Mensagem de 2 s; sem mensagem, fecha logo.
  useEffect(() => {
    if (!fim) return;
    const id = setTimeout(
      () => aoFechar(fim),
      temMensagem(fim) ? MENSAGEM_MS : 0,
    );
    return () => clearTimeout(id);
  }, [fim, aoFechar]);

  const responder = async (r: "si" | "no") => {
    if (respondendo.current || fim || !podeTocar(abertoEm, Date.now())) return;
    respondendo.current = true;
    setFim(await responderPedido(pedido, r));
  };

  if (fim && temMensagem(fim)) {
    return (
      <SafeAreaView style={[s.tela, s.centro]} testID="ch2-mensagem">
        <Text style={s.mensagem}>{mensagem(fim)}</Text>
      </SafeAreaView>
    );
  }

  const fracao = fracaoBarra(pedido, agoraServidor(dif, agora));
  const contador = contadorPassageira(pedido);
  const mapa = mapaDoPedido(carro, pedido, tx.aqui, MARGEM_MAPA);
  const barra = (
    <View style={[s.barra, mapa && s.barraSobre]}>
      <View style={[s.barraCheia, { width: `${fracao * 100}%` }]} />
    </View>
  );
  return (
    <SafeAreaView style={s.tela} testID="ch2">
      {mapa ? (
        <View
          style={[
            s.mapaCaixa,
            { height: Math.round(alturaTela * FRACAO_MAPA) },
          ]}
          pointerEvents="none"
          testID="ch2-mapa"
        >
          <Mapa
            centro={mapa.marcadores[1].coord}
            zoom={16}
            marcadores={mapa.marcadores}
            enquadrar={mapa.enquadrar}
            style={StyleSheet.absoluteFill}
          />
          {barra}
          <View style={s.quadro} testID="ch2-distancia">
            <Text style={s.quadroDist}>{aDistancia(pedido.distancia_m)}</Text>
            <Text style={s.quadroSub}>{tx.enLineaRecta}</Text>
          </View>
        </View>
      ) : (
        barra
      )}
      <View style={[s.texto, mapa && s.textoComMapa]}>
        <Text style={[s.pregunta, mapa && s.preguntaComMapa]}>
          {tx.pregunta}
        </Text>
        {pedido.esquina_nome && (
          <Text
            style={[s.esquina, mapa && s.esquinaComMapa]}
            numberOfLines={mapa ? 2 : 3}
          >
            {pedido.esquina_nome}
          </Text>
        )}
        {pedido.referencia && (
          <View style={s.ref}>
            <Icone nome="pin" cor={cor.preto} tamanho={22} traco={2.4} />
            <Text style={s.refTexto} numberOfLines={2}>
              {pedido.referencia}
            </Text>
          </View>
        )}
        <Text style={[s.pessoas, mapa && s.pessoasComMapa]}>
          {mapa
            ? avisos.personas(pedido.cuantos)
            : `${avisos.personas(pedido.cuantos)}, ${aDistancia(pedido.distancia_m)}`}
        </Text>
        {contador && (
          <Text style={s.contador} testID="ch2-contador">
            {contador}
          </Text>
        )}
      </View>
      <View style={[s.botoes, mapa && s.botoesComMapa]}>
        <Pressable
          testID="ch2-no"
          accessibilityRole="button"
          accessibilityLabel={tx.no}
          onPress={() => void responder("no")}
          style={({ pressed }) => [s.botao, s.no, pressed && s.apertado]}
        >
          <Text style={s.xis}>✕</Text>
          <Text style={[s.botaoTexto, { color: cor.branco }]}>{tx.no}</Text>
        </Pressable>
        <Pressable
          testID="ch2-si"
          accessibilityRole="button"
          accessibilityLabel={tx.si}
          onPress={() => void responder("si")}
          style={({ pressed }) => [s.botao, s.si, pressed && s.apertado]}
        >
          <Icone nome="check" cor={cor.preto} tamanho={44} traco={3} />
          <Text style={[s.botaoTexto, { color: cor.preto }]}>{tx.si}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: cor.noite,
  },
  centro: {
    alignItems: "center",
    justifyContent: "center",
    padding: espaco.margem,
  },
  mensagem: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "700",
    color: cor.branco,
    textAlign: "center",
    letterSpacing: -0.8,
  },
  barra: {
    height: 10,
    borderRadius: 5,
    backgroundColor: cor.noite3,
    marginHorizontal: espaco.margem,
    marginTop: espaco.s6,
    overflow: "hidden",
  },
  barraCheia: { height: "100%", borderRadius: 5, backgroundColor: cor.branco },
  // D-087: a barra passa por cima do mapa, no topo
  barraSobre: {
    position: "absolute",
    top: 14,
    left: 0,
    right: 0,
    marginTop: 0,
    backgroundColor: "rgba(22,24,29,0.55)",
  },
  mapaCaixa: { overflow: "hidden", backgroundColor: cor.noite2 },
  quadro: {
    position: "absolute",
    right: 16,
    bottom: 16,
    backgroundColor: cor.noite,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  quadroDist: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -0.8,
    color: cor.branco,
  },
  quadroSub: { fontSize: 14, fontWeight: "600", color: cor.noiteTexto2 },
  textoComMapa: { paddingTop: espaco.s4, gap: 8 },
  preguntaComMapa: { fontSize: 36, lineHeight: 40, letterSpacing: -1.4 },
  esquinaComMapa: { fontSize: 26, lineHeight: 30 },
  pessoasComMapa: { fontSize: 20 },
  botoesComMapa: { height: "30%" },
  texto: {
    flex: 1,
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s8,
    gap: 14,
  },
  pregunta: {
    fontSize: 44,
    lineHeight: 48,
    fontWeight: "700",
    letterSpacing: -1.8,
    color: cor.branco,
  },
  esquina: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "800",
    color: cor.branco,
  },
  ref: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: cor.amarelo,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  refTexto: {
    flexShrink: 1,
    fontSize: 21,
    fontWeight: "800",
    color: cor.preto,
  },
  pessoas: { fontSize: 22, color: cor.noiteTexto2 },
  contador: { fontSize: 17, color: cor.noiteTexto2, marginTop: -6 },
  botoes: {
    height: "45%",
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  botao: {
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
  },
  no: { flex: 1, backgroundColor: cor.noite3 },
  si: { flex: 2, backgroundColor: cor.amarelo },
  xis: { fontSize: 40, lineHeight: 44, color: cor.branco, fontWeight: "300" },
  botaoTexto: { fontSize: 34, fontWeight: "700", letterSpacing: -1 },
  apertado: { opacity: 0.85 },
});
