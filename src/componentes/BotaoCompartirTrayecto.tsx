// Compartir este trayecto (D-094 item 5; spec folha Seguir, C6 "Mis trayectos"; arq §9.9).
// Menu nativo do Android com "Sigue A ⇄ B en Puesto Ya" + o link da página `/t/<id>`.
// O link leva só o id (canônico) do trayecto: nada de quem compartilhou. Evento
// `link_trayecto_compartilhado` (o servidor grava sem usuario_id, PY-344).
import { Pressable, Share, StyleSheet, Text } from "react-native";

import type { Trayecto } from "@/api/tipos";
import { urlLinkTrayecto } from "@/config/linkTrayecto";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

import { Icone } from "./Icone";
import { cor } from "./tema";

type TrayectoCompartido = Pick<Trayecto, "id" | "ponta_a" | "ponta_b">;

/** O texto do menu (exportado para o teste e para quem não usa o botão). */
export function mensagemCompartir(x: TrayectoCompartido): string {
  return t.trayectos.mensagem(x.ponta_a, x.ponta_b, urlLinkTrayecto(x.id));
}

export async function compartirTrayecto(x: TrayectoCompartido): Promise<void> {
  try {
    const r = await Share.share({ message: mensagemCompartir(x) });
    // no Android sempre vem sharedAction; na web (react-native-web) vem undefined
    if (r?.action !== Share.dismissedAction)
      void registrarEvento("link_trayecto_compartilhado", {
        trayecto_id: x.id,
      });
  } catch {
    // sem menu de compartilhar (alguns navegadores): nada a fazer
  }
}

export function BotaoCompartirTrayecto({
  trayecto,
  titulo = t.trayectos.compartirEste,
  escuro,
  testID,
}: {
  trayecto: TrayectoCompartido;
  titulo?: string;
  escuro?: boolean;
  testID?: string;
}) {
  const c = escuro ? cor.amarelo : cor.azul;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={() => void compartirTrayecto(trayecto)}
      hitSlop={8}
      style={({ pressed }) => [s.botao, pressed && { opacity: 0.6 }]}
    >
      <Icone nome="compartir" tamanho={20} cor={c} />
      <Text style={[s.texto, { color: c }]}>{titulo}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  botao: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingVertical: 8,
  },
  texto: { fontSize: 16, fontWeight: "700" },
});
