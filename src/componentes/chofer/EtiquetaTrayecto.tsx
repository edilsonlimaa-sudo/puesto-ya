// Etiqueta amarela do trayecto ("ZONA INDUSTRIAL ⇄ CENTRO"), com o filete do letreiro
// do carro (kit v4 `.placa-y`), e o cartão escuro que a leva (CH1, CH1b, folha da CH3).
// O "Pasa por" vai pequeno embaixo. Nada de quem criou nem de quem roda nele (D-094).
import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";

import type { Trayecto } from "@/api/tipos";
import { Icone } from "@/componentes/Icone";
import { cor } from "@/componentes/tema";
import { t } from "@/textos/es";

type Pontas = Pick<Trayecto, "ponta_a" | "ponta_b">;

/** A placa amarela. `tamanho` pequeno para a C6 e a folha da CH3. */
export function EtiquetaTrayecto({
  trayecto,
  pequena,
  apagada,
  estilo,
}: {
  trayecto: Pontas;
  pequena?: boolean;
  /** cartão não marcado na CH1: a placa fica mais apagada */
  apagada?: boolean;
  estilo?: ViewStyle;
}) {
  return (
    <View
      style={[s.placa, pequena && s.placaPequena, apagada && s.apagada, estilo]}
    >
      <View
        style={[s.filete, pequena && s.filetePequeno]}
        pointerEvents="none"
      />
      <Text
        style={[s.texto, pequena && s.textoPequeno]}
        numberOfLines={2}
        accessibilityLabel={t.trayectos.nome(
          trayecto.ponta_a,
          trayecto.ponta_b,
        )}
      >
        {t.trayectos.etiqueta(trayecto.ponta_a, trayecto.ponta_b)}
      </Text>
    </View>
  );
}

/** "Pasa por Av. Bolívar" pequeno, se houver. */
export function LinhaPasaPor({
  pasaPor,
  claro,
}: {
  pasaPor: string | null;
  /** fundo branco (C6) */
  claro?: boolean;
}) {
  if (!pasaPor) return null;
  return (
    <Text
      style={[s.pasaPor, claro && { color: cor.cinza500 }]}
      numberOfLines={2}
    >
      {t.trayectos.pasaPor(pasaPor)}
    </Text>
  );
}

/**
 * Cartão escolhível da CH1 e da folha da CH3: marcado = contorno amarelo e o círculo
 * cheio. `aoSegurar` (toque longo) abre o "¿Dejar este trayecto?".
 */
export function CartaoTrayecto({
  trayecto,
  marcado,
  aoTocar,
  aoSegurar,
  desligado,
  pequena,
  fundo,
  testID,
  children,
}: {
  trayecto: Pontas & Pick<Trayecto, "pasa_por">;
  marcado: boolean;
  aoTocar: () => void;
  aoSegurar?: () => void;
  desligado?: boolean;
  pequena?: boolean;
  /** fundo do cartão (na folha da CH3, que já é noite2) */
  fundo?: string;
  testID?: string;
  /** embaixo do "Pasa por" (o [Compartir] do marcado) */
  children?: ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected: marcado, disabled: desligado }}
      onPress={aoTocar}
      onLongPress={desligado ? undefined : aoSegurar}
      delayLongPress={450}
      style={({ pressed }) => [
        s.cartao,
        fundo ? { backgroundColor: fundo, borderColor: fundo } : null,
        marcado && s.cartaoOn,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={s.linha}>
        <View style={s.corpo}>
          <EtiquetaTrayecto
            trayecto={trayecto}
            apagada={!marcado}
            pequena={pequena}
          />
          <LinhaPasaPor pasaPor={trayecto.pasa_por} />
        </View>
        <View style={[s.radio, marcado && s.radioOn]}>
          {marcado && (
            <Icone nome="check" cor={cor.preto} tamanho={18} traco={3} />
          )}
        </View>
      </View>
      {children}
    </Pressable>
  );
}

const s = StyleSheet.create({
  placa: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    backgroundColor: cor.amarelo,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  placaPequena: { borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  apagada: { opacity: 0.88 },
  filete: {
    position: "absolute",
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderWidth: 1.5,
    borderColor: "#9C7C00",
    borderRadius: 10,
  },
  filetePequeno: { top: 3, left: 3, right: 3, bottom: 3, borderRadius: 8 },
  texto: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "900",
    letterSpacing: -0.4,
    color: cor.preto,
  },
  textoPequeno: { fontSize: 17, lineHeight: 21, letterSpacing: -0.2 },
  pasaPor: { fontSize: 15, lineHeight: 20, color: cor.noiteTexto2 },
  cartao: {
    padding: 14,
    gap: 10,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: cor.noite2,
    backgroundColor: cor.noite2,
  },
  cartaoOn: { borderColor: cor.amarelo },
  linha: { flexDirection: "row", alignItems: "center", gap: 12 },
  corpo: { flex: 1, gap: 8 },
  radio: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: cor.noiteLinha,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { backgroundColor: cor.amarelo, borderColor: cor.amarelo },
});
