// Faixa da revisão no topo da P1 e da CH1 (spec "Estados da revisão"; D-080): fica nos
// _layout.tsx de (pasajero) e (chofer), acima da pilha, só em /destino e /letrero.
import { type Href, router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConfig, useEstado } from "@/api/consultas";
import { linkWhatsApp } from "@/componentes/chofer/conta";
import { cor, espaco } from "@/componentes/tema";
import { faixaVerificacao } from "@/estado/verificacao";

import { conteudoFaixa, mostraFaixa } from "./revisao";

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

  if (!estado || !mostraFaixa(caminho)) return null;
  const f = faixaVerificacao(estado.verificacao, agora);
  if (!f) return null;
  const { texto, acao } = conteudoFaixa(f);
  const alerta = f === "rechazada" || f === "bloqueada";
  const mostraAcao = acao && (acao.tipo === "verQue" || whatsapp);

  function tocar() {
    if (acao?.tipo === "verQue") router.push("/verifica/falta" as Href);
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
        <Text style={[s.texto, escuro && !alerta && { color: cor.branco }]}>
          {texto}
        </Text>
        {mostraAcao && (
          <Pressable
            testID="faixa-revisao-acao"
            accessibilityRole="button"
            onPress={tocar}
            hitSlop={8}
            style={({ pressed }) => [
              s.acao,
              escuro && !alerta && s.acaoEscura,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text
              style={[s.acaoTexto, escuro && !alerta && { color: cor.preto }]}
            >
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
  texto: {
    flex: 1,
    minWidth: 180,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    color: cor.preto,
  },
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
