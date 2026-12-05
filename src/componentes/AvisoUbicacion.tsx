// Aviso destacado antes do pedido de localização (spec C5, §9; tela c5-aviso-ubicacion.png).
// Chofer: [Entendido] [Ahora no]. Passageiro: só [Entendido].
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";

import { t } from "@/textos/es";

import { BotaoAcao } from "./BotaoAcao";
import { Icone } from "./Icone";
import { cor, espaco } from "./tema";

export function AvisoUbicacion({
  visivel,
  chofer,
  onEntendido,
  onAhoraNo,
}: {
  visivel: boolean;
  chofer: boolean;
  onEntendido: () => unknown;
  onAhoraNo: () => void;
}) {
  return (
    <Modal
      visible={visivel}
      animationType="slide"
      onRequestClose={onAhoraNo}
      statusBarTranslucent
    >
      <View style={s.tela}>
        <MapaClaro />
        <SafeAreaView style={s.corpo} edges={["bottom"]}>
          <ScrollView contentContainerStyle={s.rolagem}>
            <View style={[s.rotulo, !chofer && s.rotuloPassageiro]}>
              <Icone
                nome="pin"
                tamanho={20}
                cor={chofer ? cor.preto : cor.azul}
              />
              <Text style={[s.rotuloTexto, !chofer && { color: cor.azul }]}>
                {t.c5.aviso.rotulo}
              </Text>
            </View>
            <Text style={s.aviso} testID="c5-aviso-texto">
              {chofer ? t.c5.aviso.chofer : t.c5.aviso.passageiro}
            </Text>
          </ScrollView>
          <View style={s.acao}>
            <BotaoAcao
              testID="c5-aviso-entendido"
              local
              variante={chofer ? "chofer" : "primario"}
              titulo={t.c5.aviso.entendido}
              onPress={onEntendido}
            />
            {chofer && (
              <Pressable
                testID="c5-aviso-ahora-no"
                accessibilityRole="button"
                onPress={onAhoraNo}
                style={({ pressed }) => [
                  s.ahoraNo,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={s.ahoraNoTexto}>{t.c5.ahoraNo}</Text>
              </Pressable>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/** Mapa ilustrativo (não é o MapLibre): quarteirões, a avenida e o pino. */
function MapaClaro() {
  const ruasV = [40, 130, 225, 330];
  const ruasH = [70, 150, 235];
  return (
    <Svg
      width="100%"
      height={300}
      viewBox="0 0 390 300"
      preserveAspectRatio="xMidYMid slice"
    >
      <Defs>
        <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.6" stopColor={cor.branco} stopOpacity="0" />
          <Stop offset="1" stopColor={cor.branco} stopOpacity="1" />
        </LinearGradient>
      </Defs>
      <Rect width="390" height="300" fill="#ECEDEF" />
      <G stroke={cor.branco} strokeWidth={9}>
        {ruasV.map((x) => (
          <Line key={`v${x}`} x1={x} y1={0} x2={x + 14} y2={300} />
        ))}
        {ruasH.map((y) => (
          <Line key={`h${y}`} x1={0} y1={y} x2={390} y2={y + 10} />
        ))}
      </G>
      <Line
        x1={175}
        y1={0}
        x2={155}
        y2={300}
        stroke={cor.branco}
        strokeWidth={16}
      />
      <Line
        x1={0}
        y1={128}
        x2={390}
        y2={168}
        stroke={cor.branco}
        strokeWidth={16}
      />
      <Line
        x1={0}
        y1={285}
        x2={390}
        y2={250}
        stroke="#D6E6F5"
        strokeWidth={10}
      />
      <Rect x={26} y={160} width={36} height={30} fill="#D9EAD9" />
      <SvgText x={238} y={160} fontSize={12} fill={cor.cinza500}>
        Av. Bolívar
      </SvgText>
      <SvgText x={50} y={276} fontSize={12} fill={cor.cinza500}>
        Av. Orinoco
      </SvgText>
      <Circle cx={160} cy={228} r={22} fill={cor.azul} opacity={0.18} />
      <Line
        x1={160}
        y1={232}
        x2={160}
        y2={256}
        stroke={cor.azul}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Circle cx={160} cy={228} r={15} fill={cor.azul} />
      <Circle cx={160} cy={228} r={5.5} fill={cor.branco} />
      <Rect width="390" height="300" fill="url(#fade)" />
    </Svg>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  corpo: { flex: 1 },
  rolagem: { paddingHorizontal: espaco.margem, paddingTop: 8 },
  rotulo: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    backgroundColor: cor.amarelo,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 999,
  },
  rotuloPassageiro: { backgroundColor: cor.azulClaro },
  rotuloTexto: { fontSize: 15, fontWeight: "700", color: cor.preto },
  aviso: {
    fontSize: 20,
    lineHeight: 29,
    fontWeight: "500",
    color: cor.preto,
    marginTop: 18,
  },
  acao: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: 30,
  },
  ahoraNo: {
    marginTop: 4,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  ahoraNoTexto: { fontSize: 19, fontWeight: "700", color: cor.preto },
});
