// P4 · Preguntando a José (spec P4; telas p4-preguntando.png e p4-no-pasa.png;
// D-028, D-029, D-053, D-055, D-058). Sem contador: o servidor fecha o pedido.
// No / sem resposta / sem puestos / deixou de rodar → oferta do próximo carro
// (vienen_hacia_ti modo `proximo`), sempre com um toque; nunca pede sozinho.
import { useQuery } from "@tanstack/react-query";
import { router, useIsFocused, type Href } from "expo-router";
import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { ErroServidor } from "@/api/resposta";
import type { CarroLista, PedidoPassageiro } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { DialogoNaoAprovado } from "@/componentes/cadastro/DialogoNaoAprovado";
import { CarroLado } from "@/componentes/CarroLado";
import { Dialogo } from "@/componentes/Dialogo";
import { Simbolo } from "@/componentes/Logo";
import { LetreroPequeno, Sinais } from "@/componentes/pasajero/CartaoCarro";
import { nomeCarro } from "@/componentes/pasajero/p3";
import {
  faseP4,
  falhaProximo,
  pedidoAberto,
  type MotivoFim,
} from "@/componentes/pasajero/p4";
import { cor, espaco, raio } from "@/componentes/tema";
import { useAvisos } from "@/servicos/caixaAvisos";
import { registrarEvento } from "@/servicos/eventos";
import { metros } from "@/textos/formato";
import { t } from "@/textos/es";

const tx = t.pasajero.p4;

/** Para onde a P3 volta e com que faixa (spec P3, "Voltou de um No sem próximo carro"). */
export type VoltaP3 = MotivoFim | "limite" | "indisponivel";

function irParaP3(volta?: VoltaP3, nome?: string) {
  router.replace({
    pathname: "/carros",
    params: volta ? { volta, nome: nome ?? "" } : {},
  } as Href);
}

function AnelGirando() {
  const [giro] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.loop(
      Animated.timing(giro, {
        toValue: 1,
        duration: 1600,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== "web",
      }),
    );
    a.start();
    return () => a.stop();
  }, [giro]);
  const rotate = giro.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  return (
    <View style={s.anel}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}
      >
        <Svg width={220} height={220} viewBox="0 0 220 220">
          <Defs>
            <LinearGradient id="cauda" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor={cor.amarelo} stopOpacity={1} />
              <Stop offset="1" stopColor={cor.amarelo} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Circle
            cx={110}
            cy={110}
            r={104}
            stroke={cor.noite2}
            strokeWidth={11}
            fill="none"
          />
          <Circle
            cx={110}
            cy={110}
            r={104}
            stroke="url(#cauda)"
            strokeWidth={11}
            fill="none"
            strokeDasharray={`${Math.PI * 104} ${Math.PI * 104}`}
            strokeLinecap="butt"
          />
        </Svg>
      </Animated.View>
      <Simbolo altura={112} escuro />
    </View>
  );
}

export default function P4() {
  const focada = useIsFocused();
  const insets = useSafeAreaInsets();
  const estado = useEstado();
  const aberto = pedidoAberto(estado.data?.pedido ?? null);

  // O último pedido visto aqui: quando fecha, o estado_atual já não o traz.
  const [ultimo, setUltimo] = useState<PedidoPassageiro | null>(null);
  if (aberto && (aberto.id !== ultimo?.id || aberto.seq !== ultimo.seq)) {
    setUltimo(aberto);
  }
  const aviso = useAvisos((x) =>
    ultimo ? x.porEntidade[ultimo.id] : undefined,
  );
  const [cancelou, setCancelou] = useState(false);
  const f = faseP4({ aberto, ultimo: cancelou ? null : ultimo, aviso });
  const pedido = f.fase === "nenhum" ? null : f.pedido;
  const nome = pedido?.chofer.nome || tx.oChofer;

  // Oferta do próximo carro, calculada no servidor ao mostrar (D-029).
  const proximo = useQuery({
    queryKey: [
      "pasajero",
      "proximo",
      f.fase === "resultado" ? pedido!.id : null,
    ],
    enabled: focada && f.fase === "resultado",
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
    queryFn: async (): Promise<CarroLista | null> => {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.vienenHaciaTi({
        busca: pedido!.busca_id,
        cuantos: pedido!.cuantos,
        exibidos: [],
        modo: "proximo",
        pedidoAnterior: pedido!.id,
      });
      if (!r.ok) throw new ErroServidor(r.erro);
      return r.carros[0] ?? null;
    },
  });

  // Sem próximo carro: volta à P3 com a faixa do motivo. Nada aberto: volta à P3.
  const semProximo = f.fase === "resultado" && proximo.data === null;
  const motivo = f.fase === "resultado" ? f.motivo : null;
  useEffect(() => {
    if (semProximo && motivo) irParaP3(motivo, nome);
  }, [semProximo, motivo, nome]);
  const nenhum = f.fase === "nenhum" && !!estado.data && !cancelou;
  // Aberta sem pedido que esta tela tenha visto: nada a mostrar (regra da base).
  useEffect(() => {
    if (nenhum) router.replace("/destino" as Href);
  }, [nenhum]);

  const [dialogo, setDialogo] = useState(false);
  const [erro, setErro] = useState(false);

  async function cancelar() {
    if (!pedido) return;
    const { rpc } = await import("@/api/rpc");
    setErro(false);
    let r;
    try {
      r = await rpc.cancelarPedido(pedido.id);
    } catch {
      setDialogo(false);
      setErro(true);
      return;
    }
    setDialogo(false);
    if (r.ok) {
      // Cancelado: volta à lista (sem mostrar "resultado" nem pedir o próximo).
      setCancelou(true);
      irParaP3();
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      return;
    }
    // Já aceito (estado_mudou): a guarda abre a P5.
    await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    if (r.erro !== "estado_mudou") setErro(true);
  }

  const [naoAprovado, setNaoAprovado] = useState(false);

  async function siApartar() {
    const c = proximo.data;
    if (!pedido || !c) return;
    setErro(false);
    void registrarEvento("proximo_aceito", {
      pedido_anterior_id: pedido.id,
      chofer_id: c.chofer_id,
      distancia_m: c.distancia_m,
    });
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.apartar({
        busca: pedido.busca_id,
        chofer: c.chofer_id,
        cuantos: pedido.cuantos,
        origem: "proximo",
        pedidoAnterior: pedido.id,
      });
    } catch {
      setErro(true);
      return;
    }
    if (!r.ok && r.erro === "nao_aprovado") {
      // D-080: a conta deixou de valer no meio do caminho; o servidor manda (R7).
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      setNaoAprovado(true);
      return;
    }
    const falha = falhaProximo(r);
    if (falha === "limite" || falha === "indisponivel") {
      irParaP3(falha);
      return;
    }
    if (falha === "erro") {
      setErro(true);
      return;
    }
    // Novo pedido (esta tela volta a "esperando") ou já há outro: a guarda decide.
    await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  }

  function verLista() {
    const c = proximo.data;
    if (pedido && c) {
      void registrarEvento("proximo_ver_lista", {
        pedido_anterior_id: pedido.id,
        chofer_id: c.chofer_id,
        distancia_m: c.distancia_m,
      });
    }
    irParaP3();
  }

  const fundo = [
    s.tela,
    { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
  ];

  if (f.fase === "resultado" && motivo) {
    const c = proximo.data;
    return (
      <View style={fundo}>
        <View style={s.resultado}>
          <View style={s.simboloApagado}>
            <Simbolo altura={48} escuro />
          </View>
          <Text style={s.tituloResultado} testID="p4-motivo">
            {tx.motivo[motivo](nome)}
          </Text>
        </View>
        {c ? (
          <View>
            <View style={s.cartao} testID="p4-proximo">
              <LetreroPequeno
                origem={c.ponta_origem}
                destino={c.ponta_destino}
              />
              <View style={s.carroDesenho}>
                <CarroLado largura={200} />
              </View>
              <Text style={s.viene}>
                {tx.viene(nomeCarro(c), metros(c.distancia_m))}
              </Text>
              <Text style={s.puestos}>{t.pasajero.p3.puestos(c.livres)}</Text>
              <Sinais carro={c} escuro />
            </View>
            <Text style={s.pergunta}>{tx.loApartamos}</Text>
            <View style={s.botoes}>
              <BotaoAcao
                testID="p4-ver-lista"
                titulo={tx.verLista}
                variante="secundarioChofer"
                local
                onPress={verLista}
                estilo={s.botaoMenor}
              />
              <BotaoAcao
                testID="p4-si-apartar"
                titulo={tx.siApartar}
                onPress={siApartar}
                estilo={s.botaoMaior}
              />
            </View>
            {erro && <Text style={s.erro}>{t.geral.erroServidor}</Text>}
          </View>
        ) : (
          <View style={s.cartaoVazio} />
        )}
        {estado.data && (
          <DialogoNaoAprovado
            visivel={naoAprovado}
            verificacao={estado.data.verificacao}
            acao="apartar"
            onFechar={() => setNaoAprovado(false)}
          />
        )}
      </View>
    );
  }

  return (
    <View style={fundo}>
      <View style={s.centro}>
        <AnelGirando />
        <Text style={s.titulo} testID="p4-titulo">
          {tx.titulo(nome)}
        </Text>
        <Text style={s.apoio}>{tx.apoio(nome)}</Text>
      </View>
      <BotaoAcao
        testID="p4-cancelar"
        titulo={tx.cancelar}
        variante="contornoNoite"
        escuro
        onPress={() => setDialogo(true)}
        desligado={!pedido}
        avisoSemSinal={tx.semSinal(nome)}
      />
      {erro && <Text style={s.erro}>{t.geral.erroServidor}</Text>}
      <Dialogo
        visivel={dialogo}
        titulo={tx.dialogoTitulo}
        onFechar={() => setDialogo(false)}
        botoes={[
          { titulo: tx.siCancelar, onPress: cancelar, variante: "perigo" },
          {
            titulo: tx.seguirEsperando,
            onPress: () => setDialogo(false),
            local: true,
          },
        ]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.noite,
    paddingHorizontal: espaco.margem,
    justifyContent: "space-between",
  },
  centro: { flex: 1, alignItems: "center", justifyContent: "center" },
  anel: {
    width: 220,
    height: 220,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 64,
  },
  titulo: {
    fontSize: 32,
    lineHeight: 37,
    fontWeight: "700",
    letterSpacing: -1,
    color: cor.branco,
    textAlign: "center",
  },
  apoio: {
    fontSize: 17,
    lineHeight: 24,
    color: cor.noiteTexto2,
    textAlign: "center",
    marginTop: espaco.s4,
  },
  resultado: { flex: 1, justifyContent: "center" },
  simboloApagado: { opacity: 0.45, marginBottom: espaco.s6 },
  tituloResultado: {
    fontSize: 38,
    lineHeight: 42,
    fontWeight: "700",
    letterSpacing: -1.3,
    color: cor.branco,
  },
  cartao: {
    backgroundColor: cor.noite2,
    borderRadius: raio.lg,
    padding: 20,
  },
  cartaoVazio: { height: 1 },
  carroDesenho: { marginVertical: espaco.s4 },
  viene: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: cor.branco,
  },
  puestos: { fontSize: 18, color: cor.noiteTexto2, marginTop: 6 },
  pergunta: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "700",
    letterSpacing: -0.7,
    color: cor.branco,
    marginTop: espaco.s6,
    marginBottom: espaco.s4,
  },
  botoes: { flexDirection: "row", gap: 12 },
  botaoMenor: { flex: 0.78 },
  botaoMaior: { flex: 1 },
  erro: {
    fontSize: 14,
    color: cor.noiteTexto2,
    textAlign: "center",
    marginTop: espaco.s2,
  },
});
