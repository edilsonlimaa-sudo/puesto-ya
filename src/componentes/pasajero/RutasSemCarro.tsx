// D-103 · P1: rutas do catálogo sem carro perto. Placa tracejada (ainda não roda
// ninguém); tocar abre os dois sentidos, e o sentido leva à esquina como um letreiro.
// Lá ela espera na P3, e os choferes veem que há gente esperando nessa ruta.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Ruta } from "@/api/tipos";
import { cor } from "@/componentes/tema";
import { t } from "@/textos/es";

const tx = t.pasajero.p1;

export interface SentidoEscolhido {
  origem: string;
  destino: string;
}

export function RutasSemCarro({
  rutas,
  aoEscolher,
}: {
  rutas: Ruta[];
  aoEscolher: (s: SentidoEscolhido) => void;
}) {
  const [aberta, setAberta] = useState<string | null>(null);
  return (
    <View style={s.lista} testID="p1-sem-carro">
      {rutas.map((r) => {
        const on = aberta === r.id;
        return (
          <View key={r.id} style={[s.placa, on && s.placaAberta]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              accessibilityLabel={tx.rutaAcessivel(r.ponta_a, r.ponta_b)}
              onPress={() => setAberta(on ? null : r.id)}
              style={({ pressed }) => [s.topo, pressed && { opacity: 0.7 }]}
            >
              <Text style={s.nome} numberOfLines={2}>
                {r.ponta_a.toUpperCase()} ⇄ {r.ponta_b.toUpperCase()}
              </Text>
              {!on && <Text style={s.apoio}>{tx.tocaParaEsperar}</Text>}
            </Pressable>
            {on && (
              <View style={s.sentidos}>
                {[
                  { origem: r.ponta_a, destino: r.ponta_b },
                  { origem: r.ponta_b, destino: r.ponta_a },
                ].map((x) => (
                  <Pressable
                    key={x.destino}
                    testID={`p1-voy-${x.destino}`}
                    accessibilityRole="button"
                    onPress={() => aoEscolher(x)}
                    style={({ pressed }) => [
                      s.sentido,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Text style={s.sentidoTexto} numberOfLines={1}>
                      {tx.voyA(x.destino)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  lista: { gap: 10 },
  placa: {
    borderRadius: 18,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: cor.cinza300,
    backgroundColor: cor.branco,
  },
  placaAberta: { borderStyle: "solid", borderColor: cor.azul },
  topo: { minHeight: 74, paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  nome: {
    fontSize: 20,
    lineHeight: 23,
    fontWeight: "900",
    letterSpacing: -0.6,
    color: cor.cinza700,
  },
  apoio: { fontSize: 14, fontWeight: "600", color: cor.cinza500 },
  sentidos: { flexDirection: "row", gap: 8, padding: 10, paddingTop: 0 },
  sentido: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    backgroundColor: cor.azul,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  sentidoTexto: { fontSize: 16, fontWeight: "700", color: cor.branco },
});
