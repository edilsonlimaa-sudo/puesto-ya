// Compartir e Reportar da P5 (D-020, D-053): sempre visíveis nos estados ativos
// (ícones, p5-llegando.png) e nos fins com subida (pílulas, p5-no-me-subi.png).
// Compartir abre o menu nativo com o texto da spec; Reportar abre a C7 do apartado.
import { router, type Href } from "expo-router";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";

import type { ApartadoPassageiro } from "@/api/tipos";
import { Icone } from "@/componentes/Icone";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

import { cor } from "../tema";
import { textoCompartir } from "./p5";

const tx = t.pasajero.p5;

async function compartir(ap: ApartadoPassageiro) {
  try {
    const r = await Share.share({ message: textoCompartir(ap) });
    // no Android sempre vem sharedAction; na web (react-native-web) vem undefined
    if (r?.action !== Share.dismissedAction)
      void registrarEvento("compartir_viaje", { apartado_id: ap.id });
  } catch {
    // sem menu de compartilhar (alguns navegadores): nada a fazer
  }
}

function reportar(ap: ApartadoPassageiro) {
  router.push({
    pathname: "/cuenta/reportar",
    params: { apartado: ap.id },
  } as Href);
}

function Quadrado({
  icone,
  rotulo,
  onPress,
  testID,
}: {
  icone: "compartir" | "bandeira";
  rotulo: string;
  onPress: () => unknown;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={onPress}
      style={s.quadradoCaixa}
    >
      <View style={s.quadrado}>
        <Icone nome={icone} tamanho={24} />
      </View>
      <Text style={s.quadradoRotulo}>{rotulo}</Text>
    </Pressable>
  );
}

/** Ícones ao lado do [Cancelar puesto] nos estados ativos. */
export function IconesViagem({ apartado }: { apartado: ApartadoPassageiro }) {
  return (
    <View style={s.icones}>
      <Quadrado
        testID="p5-compartir"
        icone="compartir"
        rotulo={tx.compartir}
        onPress={() => compartir(apartado)}
      />
      <Quadrado
        testID="p5-reportar"
        icone="bandeira"
        rotulo={tx.reportar}
        onPress={() => reportar(apartado)}
      />
    </View>
  );
}

function Pilula({
  icone,
  rotulo,
  onPress,
  testID,
  cresce,
}: {
  icone: "compartir" | "bandeira";
  rotulo: string;
  onPress: () => unknown;
  testID: string;
  cresce?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={[s.pilula, cresce && s.cresce]}
    >
      <Icone nome={icone} tamanho={20} />
      <Text style={s.pilulaTexto} numberOfLines={1}>
        {rotulo}
      </Text>
    </Pressable>
  );
}

/** Pílulas dos fins com subida ("¡Buen viaje!", "José marcó que te subiste.") e,
 *  `curtas`, da folha resumida da P5 (D-086: Compartir e Reportar sempre à vista, D-053). */
export function PilulasViagem({
  apartado,
  curtas,
}: {
  apartado: ApartadoPassageiro;
  curtas?: boolean;
}) {
  return (
    <View style={[s.pilulas, curtas && s.pilulasCurtas]}>
      <Pilula
        testID="p5-compartir"
        icone="compartir"
        rotulo={curtas ? tx.compartir : tx.compartirMiViaje}
        onPress={() => compartir(apartado)}
        cresce={!curtas}
      />
      <Pilula
        testID="p5-reportar"
        icone="bandeira"
        rotulo={tx.reportar}
        onPress={() => reportar(apartado)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  icones: { flexDirection: "row", gap: 8 },
  quadradoCaixa: { alignItems: "center", width: 64 },
  quadrado: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: cor.cinza100,
    alignItems: "center",
    justifyContent: "center",
  },
  quadradoRotulo: {
    fontSize: 13,
    fontWeight: "600",
    color: cor.cinza700,
    marginTop: 4,
  },
  pilulas: { flexDirection: "row", gap: 10, marginTop: 24 },
  pilulasCurtas: { marginTop: 14 },
  pilula: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: cor.cinza100,
  },
  cresce: { flexShrink: 1 },
  pilulaTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
});
