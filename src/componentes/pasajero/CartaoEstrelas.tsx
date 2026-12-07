// E1 · Estrellas: cartão baixo no rodapé da P1 (spec E1; e1-estrellas.png; D-047, D-083).
// Uma vez por viagem: ao aparecer grava a marca no celular (local/estrelas.ts) e manda
// `estrelas_pedidas`; sumindo sem nota, `estrelas_puladas`. Tocar uma estrela já envia.
// A P1 fecha o cartão quando ela toca em qualquer outra coisa (`fecharPorFora`).
import { useQueryClient } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { ErroSemSinal } from "@/api/resposta";
import type { EstrelasPendente } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { Icone } from "@/componentes/Icone";
import { cor } from "@/componentes/tema";
import { useLocal } from "@/estado/store";
import { marcarE1Vista } from "@/local/estrelas";
import { registrarEvento } from "@/servicos/eventos";
import { confianca } from "@/textos/es/confianca";
import { t } from "@/textos/es";

import {
  contaComoPulada,
  depoisDeAvaliar,
  duracaoMs,
  type FaseE1,
  fechaAoTocarFora,
  type Nota,
} from "./e1";

const tx = confianca.e1;
const NOTAS: readonly Nota[] = [1, 2, 3, 4, 5];

function Estrela({ cheia }: { cheia: boolean }) {
  return (
    <Svg width={44} height={44} viewBox="0 0 24 24">
      <Path
        d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
        fill={cheia ? cor.amarelo : "none"}
        stroke={cheia ? "#B08A00" : cor.cinza300}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export interface CartaoEstrelasRef {
  /** A P1 chama ao toque em qualquer outra coisa dela. */
  fecharPorFora: () => void;
}

export const CartaoEstrelas = forwardRef<
  CartaoEstrelasRef,
  { e1: EstrelasPendente; aoSumir: () => void }
>(function CartaoEstrelas({ e1, aoSumir }, ref) {
  const qc = useQueryClient();
  const online = useLocal((s) => s.online);
  const [fase, setFase] = useState<FaseE1>("aberto");
  const [nota, setNota] = useState<Nota | null>(null);
  const id = e1.apartado_id;
  // A fase mais nova para o toque de fora e para a saída; `encerrado` evita o evento dobrado.
  const faseRef = useRef<FaseE1>("aberto");
  const encerrado = useRef(false);
  useEffect(() => {
    faseRef.current = fase;
  }, [fase]);

  // Mostrou: marca no celular (não volta) e conta como pedida. Saiu de cena sem nota
  // (a P1 foi para outra tela): pulada.
  useEffect(() => {
    encerrado.current = false;
    void marcarE1Vista(id).then(() =>
      qc.invalidateQueries({ queryKey: ["e1Vistas"] }),
    );
    void registrarEvento("estrelas_pedidas", { apartado_id: id });
    return () => {
      if (!encerrado.current && contaComoPulada(faseRef.current))
        void registrarEvento("estrelas_puladas", { apartado_id: id });
      encerrado.current = true;
    };
  }, [id, qc]);

  function sumir(f: FaseE1) {
    if (encerrado.current) return;
    encerrado.current = true;
    if (contaComoPulada(f))
      void registrarEvento("estrelas_puladas", { apartado_id: id });
    setFase("fechado");
    aoSumir();
  }

  useImperativeHandle(ref, () => ({
    fecharPorFora: () => {
      if (fechaAoTocarFora(faseRef.current)) sumir(faseRef.current);
    },
  }));

  // Some sozinho: 20 s sem nota, 2 s depois de 3–5 ★, 8 s depois de 1–2 ★.
  useEffect(() => {
    const ms = duracaoMs(fase);
    if (ms === null) return;
    const t = setTimeout(() => sumir(fase), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só a fase reinicia o prazo
  }, [fase]);

  async function tocar(n: Nota) {
    if (fase === "enviando") return;
    if (online === false) {
      setFase("semSinal");
      return;
    }
    setNota(n);
    setFase("enviando");
    const { rpc } = await import("@/api/rpc");
    try {
      const r = await rpc.avaliar({ apartado: id, nota: n });
      const prox = depoisDeAvaliar(n, r);
      if (prox === "fechado") sumir("fechado");
      else setFase(prox);
    } catch (e) {
      setNota(null);
      setFase(e instanceof ErroSemSinal ? "semSinal" : "erro");
    }
  }

  if (fase === "fechado") return null;
  const agradece = fase === "gracias" || fase === "graciasReportar";
  return (
    <View style={s.cartao} testID="e1">
      {agradece ? (
        <View style={s.gracias}>
          <Text style={s.titulo} testID="e1-gracias">
            {fase === "gracias" ? tx.gracias : tx.graciasReportar}
          </Text>
          {fase === "graciasReportar" && (
            <BotaoAcao
              testID="e1-reportar"
              titulo={tx.reportar}
              variante="contorno"
              local
              onPress={() => {
                sumir(fase);
                router.push({
                  pathname: "/cuenta/reportar",
                  params: { apartado: id },
                } as Href);
              }}
            />
          )}
        </View>
      ) : (
        <>
          <View style={s.topo}>
            <Text style={[s.titulo, s.flex]}>
              {tx.pergunta(e1.nome_chofer)}
            </Text>
            <Pressable
              testID="e1-fechar"
              accessibilityRole="button"
              accessibilityLabel={tx.fechar}
              hitSlop={12}
              onPress={() => sumir(fase)}
            >
              <Icone nome="close" cor={cor.cinza700} tamanho={28} />
            </Pressable>
          </View>
          <View style={s.estrelas}>
            {NOTAS.map((n) => (
              <Pressable
                key={n}
                testID={`e1-estrela-${n}`}
                accessibilityRole="button"
                accessibilityLabel={tx.estrela(n)}
                disabled={fase === "enviando"}
                hitSlop={4}
                onPress={() => void tocar(n)}
                style={({ pressed }) => pressed && { opacity: 0.7 }}
              >
                <Estrela cheia={nota !== null && n <= nota} />
              </Pressable>
            ))}
          </View>
          {fase === "semSinal" || fase === "erro" ? (
            <Text style={s.aviso} testID="e1-aviso">
              {fase === "semSinal" ? tx.semSinal : t.geral.erroServidor}
            </Text>
          ) : (
            <Text style={s.anonimo}>{tx.anonimo(e1.nome_chofer)}</Text>
          )}
        </>
      )}
    </View>
  );
});

const s = StyleSheet.create({
  flex: { flex: 1 },
  cartao: {
    backgroundColor: cor.branco,
    borderRadius: 28,
    paddingVertical: 18,
    paddingHorizontal: 20,
    gap: 12,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  topo: { flexDirection: "row", alignItems: "center", gap: 12 },
  titulo: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: cor.preto,
  },
  estrelas: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  anonimo: { fontSize: 14, color: cor.cinza500 },
  aviso: { fontSize: 14, fontWeight: "600", color: cor.vermelho },
  gracias: { gap: 12, paddingVertical: 4 },
});
