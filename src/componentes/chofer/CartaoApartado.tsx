// Cartão "Te espera María" da CH3, sem mapa na v1 (spec CH3; ch3-te-espera.png; D-060).
// O 1º (o mais perto) é grande; a partir do 2º, uma linha só.
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { ApartadoChofer } from "@/api/tipos";
import { Icone } from "@/componentes/Icone";
import { cor } from "@/componentes/tema";
import { repetirApartado } from "@/servicos/rodar";
import { t } from "@/textos/es";
import { aDistancia } from "@/textos/formato";

import { chegou } from "./regrasApartado";

const tx = t.chofer.ch3;

export function CartaoApartado({ a }: { a: ApartadoChofer }) {
  const perto = chegou(a);
  return (
    <View style={s.cartao} testID="ch3-cartao">
      <Text style={s.linha1} numberOfLines={1}>
        {perto ? tx.llegaste(a.nome) : tx.teEspera(a.nome, a.puestos)}
      </Text>
      {a.esquina_nome && (
        <Text style={s.esquina} numberOfLines={2}>
          {a.esquina_nome}
        </Text>
      )}
      {a.referencia && (
        <View style={s.ref}>
          <Icone nome="pin" cor={cor.preto} tamanho={20} traco={2.4} />
          <Text style={s.refTexto} numberOfLines={2}>
            {a.referencia}
          </Text>
        </View>
      )}
      <View style={s.rodape}>
        <Pressable
          testID="ch3-repetir"
          accessibilityRole="button"
          onPress={() => repetirApartado(a)}
          style={({ pressed }) => [s.repetir, pressed && { opacity: 0.8 }]}
        >
          <Icone nome="voz" cor={cor.amarelo} tamanho={22} traco={2.4} />
          <Text style={s.repetirTexto}>{tx.repetir}</Text>
        </Pressable>
        {!perto && a.distancia_m !== null && (
          <Text style={s.distancia} testID="ch3-distancia">
            {aDistancia(a.distancia_m)}
          </Text>
        )}
      </View>
    </View>
  );
}

/** "Ana · Cerca de Av. Bolívar · a 800 m" */
export function CartaoCompacto({ a }: { a: ApartadoChofer }) {
  const partes = [
    a.nome ?? tx.teEspera(null, a.puestos),
    a.esquina_nome,
    chegou(a) || a.distancia_m === null ? null : aDistancia(a.distancia_m),
  ].filter(Boolean);
  return (
    <View style={s.compacto} testID="ch3-cartao-compacto">
      <Text style={s.compactoTexto} numberOfLines={1}>
        {partes.join(" · ")}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  cartao: {
    backgroundColor: cor.branco,
    borderRadius: 28,
    padding: 18,
    gap: 10,
  },
  linha1: { fontSize: 16, fontWeight: "600", color: cor.cinza500 },
  esquina: {
    fontSize: 30,
    lineHeight: 33,
    fontWeight: "700",
    letterSpacing: -1,
    color: cor.preto,
  },
  ref: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: cor.amarelo,
    borderRadius: 14,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  refTexto: {
    flexShrink: 1,
    fontSize: 18,
    fontWeight: "800",
    color: cor.preto,
  },
  rodape: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  repetir: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: cor.preto,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  repetirTexto: { fontSize: 17, fontWeight: "800", color: cor.branco },
  distancia: {
    fontSize: 38,
    fontWeight: "700",
    letterSpacing: -1.4,
    color: cor.preto,
  },
  compacto: {
    backgroundColor: cor.branco,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  compactoTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
});
