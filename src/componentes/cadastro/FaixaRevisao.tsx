// Faixa no topo da P1 e da CH1 (spec "Estados da revisão" e C4; D-080): fica nos _layout.tsx
// de (pasajero) e (chofer), acima da pilha. O que mostrar vem de faixaDoTopo (revisao.ts).
import { type Href, router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConfig, useEstado } from "@/api/consultas";
import { linkWhatsApp } from "@/componentes/chofer/conta";
import { cor, espaco } from "@/componentes/tema";

import { faixaDoTopo } from "./revisao";

export function FaixaRevisao({ escuro }: { escuro?: boolean }) {
  const caminho = usePathname();
  const estado = useEstado().data;
  const whatsapp = linkWhatsApp(useConfig().data?.config.contato_suporte);
  const insets = useSafeAreaInsets();
  // "Estamos tardando…" depois de 24 h: relê a hora a cada minuto.
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const f = estado ? faixaDoTopo(estado, caminho, agora) : null;
  if (!f) return null;
  const { texto, apoio, acao, alerta } = f;
  const abreWhatsapp = acao?.tipo === "escribenos" || acao?.tipo === "whatsapp";
  const mostraAcao = acao && (!abreWhatsapp || whatsapp);
  const claro = escuro && !alerta;

  function tocar() {
    if (acao?.tipo === "verQue") router.push("/verifica/falta" as Href);
    else if (acao?.tipo === "fotoCarro") router.push("/verifica/carro" as Href);
    else if (whatsapp) void Linking.openURL(whatsapp);
  }

  return (
    <View
      style={[
        s.fora,
        { paddingTop: insets.top + espaco.s3 },
        { backgroundColor: escuro ? cor.noite : cor.branco },
      ]}
    >
      <View
        testID="faixa-revisao"
        accessibilityRole="alert"
        style={[
          s.caixa,
          {
            backgroundColor: alerta
              ? cor.faixaAviso
              : escuro
                ? cor.noite3
                : cor.azulClaro,
          },
        ]}
      >
        <View style={s.textos}>
          <Text style={[s.texto, claro && { color: cor.branco }]}>{texto}</Text>
          {apoio && (
            <Text style={[s.apoio, claro && { color: cor.noiteTexto2 }]}>
              {apoio}
            </Text>
          )}
        </View>
        {mostraAcao && (
          <Pressable
            testID="faixa-revisao-acao"
            accessibilityRole="button"
            onPress={tocar}
            hitSlop={8}
            style={({ pressed }) => [
              s.acao,
              claro && s.acaoEscura,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={[s.acaoTexto, claro && { color: cor.preto }]}>
              {acao.rotulo}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fora: { paddingHorizontal: espaco.margem, paddingBottom: espaco.s1 },
  caixa: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
  },
  textos: { flex: 1, minWidth: 180, gap: 4 },
  texto: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    color: cor.preto,
  },
  apoio: { fontSize: 14, lineHeight: 19, color: cor.cinza500 },
  acao: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: cor.preto,
    alignItems: "center",
    justifyContent: "center",
  },
  acaoEscura: { backgroundColor: cor.amarelo },
  acaoTexto: { fontSize: 15, fontWeight: "700", color: cor.branco },
});
