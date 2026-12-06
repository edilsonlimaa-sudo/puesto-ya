// CH3 · Rodando (spec CH3; ch3-rodando.png, ch3-te-espera.png; D-044, D-051, D-053, D-060).
// Com alguém esperando entra o cartão "Te espera María"; o menu ⋮ entra no PY-177.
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
import { Dialogo } from "@/componentes/Dialogo";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import {
  CartaoApartado,
  CartaoCompacto,
} from "@/componentes/chofer/CartaoApartado";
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
import {
  desfazerApartado,
  desfazerAssento,
  enviarApartado,
  enviarAssentos,
  marcarLleno,
  marcarPedidoPerdido,
  pararRodar,
  type ResultadoAcao,
  tocarApartado,
  tocarAssento,
  trocarSentido,
  useApartadoPendente,
  useAssentoPendente,
  useDistancias,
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

  // Ir para o fundo manda os toques pendentes na hora (o timer para em segundo plano).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") return;
      void enviarAssentos();
      void enviarApartado();
    });
    return () => sub.remove();
  }, []);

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
  const quemEspera = lista[0]?.nome ?? null;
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
  const tocar = (i: number) => {
    setErro(null);
    if (assentos[i] === "apartado") {
      const dono = donos[indiceEntreApartados(assentos, i)];
      const a = apartados.find((x) => x.id === dono?.apartadoId);
      if (!a) return;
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
      <ScrollView contentContainerStyle={s.conteudo}>
        <EtiquetaRodando sessao={sessao} />

        <BotaoSentido
          titulo={tx.cambiarA(origem)}
          desligado={semSinal}
          onPress={() => sentido(false)}
        />

        {lista.map((a, i) =>
          i === 0 ? (
            <CartaoApartado key={a.id} a={a} />
          ) : (
            <CartaoCompacto key={a.id} a={a} />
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
        onPress={() => dejar(false)}
      />
      <Dialogo
        visivel={pergunta === "sentido"}
        titulo={tx.cambiarComApartado(quemEspera)}
        botoes={[
          {
            titulo: tx.siCambiar,
            onPress: async () => {
              setPergunta(null);
              await sentido(true);
            },
          },
          { titulo: tx.no, local: true, onPress: () => setPergunta(null) },
        ]}
        onFechar={() => setPergunta(null)}
      />
      <Dialogo
        visivel={pergunta === "dejar"}
        titulo={tx.dejarComApartado(quemEspera)}
        botoes={[
          {
            titulo: tx.siDejar,
            onPress: async () => {
              setPergunta(null);
              await dejar(true);
            },
          },
          { titulo: tx.seguir, local: true, onPress: () => setPergunta(null) },
        ]}
        onFechar={() => setPergunta(null)}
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
