// CH3 · Rodando, sem ninguém esperando (spec CH3; ch3-rodando.png; D-051, D-053).
// O cartão "Te espera María" e o toque no Apartado entram no PY-117/PY-177.
import { useEffect, useState } from "react";
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useEstado } from "@/api/consultas";
import type { PedidoChofer } from "@/api/tipos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import { GradeAssentos } from "@/componentes/chofer/GradeAssentos";
import { type FimPedido, pedidoAberto } from "@/componentes/chofer/pedido";
import { PedidoCH2 } from "@/componentes/chofer/PedidoCH2";
import {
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
import {
  desfazerAssento,
  enviarAssentos,
  marcarLleno,
  marcarPedidoPerdido,
  pararRodar,
  type ResultadoAcao,
  tocarAssento,
  trocarSentido,
  useAssentoPendente,
  usePedidoPerdido,
  useVolviste,
} from "@/servicos/rodar";
import { useAvisos } from "@/servicos/caixaAvisos";
import { t } from "@/textos/es";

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
  const semSinal = useSemSinal();
  const [erro, setErro] = useState<string | null>(null);
  /** a última ordem dos assentos na tela, para o tocado ser o que muda */
  const [ordem, setOrdem] = useState<TipoAssento[]>([]);

  // Ir para o fundo manda o toque pendente na hora (o timer para em segundo plano).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") void enviarAssentos();
    });
    return () => sub.remove();
  }, []);

  if (!sessao || sessao.estado !== "rodando") return <View style={s.tela} />;

  const livres = livresNaTela(sessao, delta);
  const { origem } = origemDestino(sessao);
  const mostrarErro = (r: ResultadoAcao) => {
    if (r.tipo === "semSinal") setErro(t.geral.semSinal);
    else if (r.tipo === "erro") setErro(t.geral.erroServidor);
    else setErro(null);
  };
  const assentos = reconciliar(ordem, sessao, delta);
  const tocar = (i: number) => {
    const mov = movDoToque(assentos[i]);
    if (!mov) return;
    setErro(null);
    const nova = [...assentos];
    nova[i] = mov === "montou" ? "ocupado" : "livre";
    setOrdem(nova);
    tocarAssento(sessao, mov);
  };

  const avisoFalha =
    falha === "semSinal"
      ? t.geral.semSinal
      : falha === "erro"
        ? t.geral.erroServidor
        : null;

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <EtiquetaRodando sessao={sessao} />

        <BotaoSentido
          titulo={tx.cambiarA(origem)}
          desligado={semSinal}
          onPress={async () => mostrarErro(await trocarSentido())}
        />

        <View>
          <Text style={s.libres} testID="ch3-libres">
            {tx.libres(livres)}
          </Text>
          <Text style={s.toca}>{tx.toca}</Text>
        </View>

        <GradeAssentos
          assentos={assentos}
          desligado={semSinal || enviando}
          aoTocar={tocar}
        />

        <BotaoAcao
          testID="ch3-lleno"
          titulo={tx.lleno}
          variante="contorno"
          escuro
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
        {semSinal && <Faixa texto={tx.semSinal} tipo="aviso" />}
        {!semSinal && (avisoFalha ?? erro) && (
          <Faixa texto={(avisoFalha ?? erro) as string} tipo="erro" />
        )}
        {perdido && <Faixa texto={tx.perdido} tipo="escuro" />}
        {volviste && <Faixa texto={tx.volviste} tipo="escuro" />}
      </ScrollView>

      <BotaoAcao
        testID="ch3-dejar"
        titulo={t.chofer.dejarDeRodar}
        variante="contorno"
        escuro
        estilo={s.dejar}
        onPress={async () => {
          const r = await pararRodar(false);
          // alguém esperando: a pergunta entra com o PY-117
          if (r.tipo === "semSinal") setErro(t.geral.semSinal);
          else if (r.tipo === "erro") setErro(t.geral.erroServidor);
        }}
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

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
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
