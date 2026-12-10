// Folha Seguir (spec P1 "Folha Seguir"; D-093, D-094, D-095). Abre pelo ☆ de um cartão da P1
// ou pelo [Seguir] do cartão do link. Na v1, seguir é só favorito no celular: sem aviso, sem
// pedido de permissão de notificação e sem interruptor. Funciona sem internet (a lista é
// local; o `seguir_alterado` ±1 vai pela fila de eventos, dentro de seguirTrayecto).
import { router, type Href } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { queryClient } from "@/api/consultas";
import type { AlvoBusca } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoCompartirTrayecto } from "@/componentes/BotaoCompartirTrayecto";
import { Icone } from "@/componentes/Icone";
import {
  CHAVE_SEGUIDOS,
  deixarDeSeguir,
  segue,
  seguirTrayecto,
  type Seguido,
} from "@/local/trayectosSeguidos";
import { t } from "@/textos/es";

import { cor, espaco, raio } from "../tema";

import { DesenhoEstrela } from "./Estrela";
import { trayectoDoAlvo } from "./p1";

const tx = t.pasajero.seguir;
/** "Listo. Lo verás arriba…" fica 2 s e a folha fecha (spec). */
export const LISTO_MS = 2000;

export type PedidoFolha =
  /** ☆ de um cartão: o sentido já é o do cartão */
  | { tipo: "alvo"; alvo: AlvoBusca }
  /** [Seguir] do cartão do link: o link não leva sentido, a folha pergunta */
  | { tipo: "link"; sentidos: [AlvoBusca, AlvoBusca] };

export function FolhaSeguir({
  pedido,
  seguidos,
  onFechar,
}: {
  pedido: PedidoFolha | null;
  seguidos: Seguido[];
  onFechar: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      visible={pedido !== null}
      animationType="slide"
      onRequestClose={onFechar}
    >
      <Pressable style={s.fundo} onPress={onFechar} accessibilityLabel="Cerrar">
        <Pressable
          style={[s.folha, { paddingBottom: insets.bottom + 18 }]}
          accessibilityRole="none"
          onPress={() => {}}
          testID="folha-seguir"
        >
          <View style={s.alca} />
          {pedido && (
            // a chave faz cada abertura começar do zero
            <Conteudo
              key={chaveDoPedido(pedido)}
              pedido={pedido}
              seguidos={seguidos}
              onFechar={onFechar}
            />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function chaveDoPedido(p: PedidoFolha): string {
  return p.tipo === "alvo"
    ? `alvo-${p.alvo.trayecto_id}-${p.alvo.sentido}`
    : `link-${p.sentidos[0].trayecto_id}`;
}

function Conteudo({
  pedido,
  seguidos,
  onFechar,
}: {
  pedido: PedidoFolha;
  seguidos: Seguido[];
  onFechar: () => void;
}) {
  const [escolhido, setEscolhido] = useState<AlvoBusca | null>(
    pedido.tipo === "alvo" ? pedido.alvo : null,
  );
  const [fase, setFase] = useState<"normal" | "listo" | "limite">("normal");

  const fechar = useEffectEvent(onFechar);
  useEffect(() => {
    if (fase !== "listo") return;
    const id = setTimeout(fechar, LISTO_MS);
    return () => clearTimeout(id);
  }, [fase]);

  async function seguir(a: AlvoBusca) {
    const r = await seguirTrayecto(a);
    await queryClient.invalidateQueries({ queryKey: CHAVE_SEGUIDOS });
    setFase(r === "limite" ? "limite" : r === "ok" ? "listo" : "normal");
  }

  async function dejar(a: AlvoBusca) {
    await deixarDeSeguir(a);
    await queryClient.invalidateQueries({ queryKey: CHAVE_SEGUIDOS });
    onFechar();
  }

  const base =
    escolhido ?? (pedido.tipo === "link" ? pedido.sentidos[0] : null);
  const trayecto = base ? trayectoDoAlvo(base) : null;
  const jaSegue = escolhido ? segue(seguidos, escolhido) : false;
  if (!trayecto) return null;

  return (
    <>
      <Text style={s.titulo} testID="folha-seguir-titulo">
        {escolhido
          ? t.trayectos.sentido(escolhido.ponta_origem, escolhido.ponta_destino)
          : t.trayectos.nome(trayecto.ponta_a, trayecto.ponta_b)}
      </Text>
      {trayecto.pasa_por ? (
        <Text style={s.pasaPor}>{t.trayectos.pasaPor(trayecto.pasa_por)}</Text>
      ) : null}

      {!escolhido && pedido.tipo === "link" ? (
        <>
          <Text style={s.pergunta}>{tx.haciaDonde}</Text>
          <View style={s.sentidos}>
            {pedido.sentidos.map((a) => (
              <Pressable
                key={a.sentido}
                testID={`folha-seguir-sentido-${a.sentido}`}
                accessibilityRole="button"
                onPress={() => setEscolhido(a)}
                style={({ pressed }) => [
                  s.sentido,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={s.sentidoTexto} numberOfLines={1}>
                  {t.trayectos.destino(a.ponta_destino)}
                </Text>
                {segue(seguidos, a) && <DesenhoEstrela cheia tamanho={22} />}
              </Pressable>
            ))}
          </View>
        </>
      ) : fase === "listo" && escolhido ? (
        <View style={s.listo} testID="folha-seguir-listo">
          <View style={s.listoIcone}>
            <Icone nome="check" cor={cor.branco} tamanho={22} />
          </View>
          <Text style={s.listoTexto}>{tx.listo}</Text>
        </View>
      ) : fase === "limite" ? (
        <>
          <Text style={s.texto} testID="folha-seguir-limite">
            {tx.limite}
          </Text>
          <BotaoAcao
            testID="folha-seguir-ver-mis"
            titulo={tx.verMisTrayectos}
            variante="secundario"
            local
            onPress={() => {
              onFechar();
              router.push("/cuenta/trayectos-que-sigo" as Href);
            }}
            estilo={s.botao}
          />
        </>
      ) : jaSegue && escolhido ? (
        <>
          <View style={s.jaSegue}>
            <DesenhoEstrela cheia tamanho={22} />
            <Text style={s.jaSegueTexto} testID="folha-seguir-ya">
              {tx.yaSigues}
            </Text>
          </View>
          <BotaoAcao
            testID="folha-seguir-dejar"
            titulo={tx.dejarDeSeguir}
            variante="contorno"
            local
            onPress={() => dejar(escolhido)}
            estilo={s.botao}
          />
        </>
      ) : escolhido ? (
        <>
          <Text style={s.texto}>{tx.apoio}</Text>
          <BotaoAcao
            testID="folha-seguir-seguir"
            titulo={tx.seguir}
            local
            onPress={() => seguir(escolhido)}
            estilo={s.botao}
          />
        </>
      ) : null}

      {fase !== "listo" && (
        <View style={s.compartir}>
          <BotaoCompartirTrayecto
            trayecto={trayecto}
            testID="folha-seguir-compartir"
          />
        </View>
      )}
    </>
  );
}

const s = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  folha: {
    backgroundColor: cor.branco,
    borderTopLeftRadius: raio.lg,
    borderTopRightRadius: raio.lg,
    paddingHorizontal: espaco.margem,
    paddingTop: 8,
  },
  alca: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: cor.cinza200,
  },
  titulo: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: "800",
    letterSpacing: -0.8,
    color: cor.preto,
    marginTop: 22,
  },
  pasaPor: { fontSize: 15, color: cor.cinza500, marginTop: 4 },
  texto: {
    fontSize: 17,
    lineHeight: 24,
    color: cor.cinza700,
    marginTop: 14,
  },
  pergunta: {
    fontSize: 19,
    fontWeight: "700",
    color: cor.preto,
    marginTop: 20,
  },
  sentidos: { gap: 10, marginTop: 12 },
  sentido: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: 60,
    borderRadius: 18,
    backgroundColor: cor.amarelo,
    paddingHorizontal: 16,
  },
  sentidoTexto: {
    flexShrink: 1,
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.5,
    color: cor.preto,
  },
  botao: { marginTop: 20 },
  jaSegue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },
  jaSegueTexto: { fontSize: 18, fontWeight: "700", color: cor.preto },
  listo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: cor.azulClaro,
  },
  listoIcone: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: cor.azul,
    alignItems: "center",
    justifyContent: "center",
  },
  listoTexto: {
    flex: 1,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "600",
    color: cor.preto,
  },
  compartir: { marginTop: 10, alignItems: "center" },
});
