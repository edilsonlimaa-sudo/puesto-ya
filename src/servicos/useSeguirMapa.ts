// D-086/D-097: o mapa segue sozinho até o dedo mexer nele. Volta a seguir no botão
// de centrar, a cada mudança de estado da tela (`marcar`) e ao voltar ao app — quem
// guardou o celular e olha de novo quer o quadro certo. Sem temporizador: ela pode
// estar lendo o nome de uma rua.
// PY-360: cada vez que o dedo tira o mapa de seguir vira um `mapa_gesto` (tela e
// estado, sem coordenadas): a métrica do time de mapa é chegar perto de zero.
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { registrarEvento } from "./eventos";

export function useSeguirMapa(tela: "p3" | "p5"): {
  seguindo: boolean;
  pararDeSeguir: () => void;
  centrar: () => void;
  /** Chamar no render com o estado da tela (a-z e _): mudou, volta a seguir. */
  marcar: (estado: string, detalhe?: string) => void;
} {
  const [seguindo, setSeguindo] = useState(true);
  const [marcoVisto, setMarcoVisto] = useState<string | null>(null);
  const [estado, setEstado] = useState("");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") setSeguindo(true);
    });
    return () => sub.remove();
  }, []);
  return {
    seguindo,
    pararDeSeguir: () => {
      if (!seguindo) return;
      setSeguindo(false);
      void registrarEvento("mapa_gesto", { tela, estado });
    },
    centrar: () => setSeguindo(true),
    marcar: (e, detalhe = "") => {
      const marco = `${e}|${detalhe}`;
      if (marco === marcoVisto) return;
      setMarcoVisto(marco);
      setEstado(e);
      if (marcoVisto !== null) setSeguindo(true);
    },
  };
}
