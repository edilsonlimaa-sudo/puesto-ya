// D-086/D-097: o mapa segue sozinho até o dedo mexer nele. Volta a seguir no botão
// de centrar, a cada mudança de estado da tela (`marcar`) e ao voltar ao app — quem
// guardou o celular e olha de novo quer o quadro certo. Sem temporizador: ela pode
// estar lendo o nome de uma rua.
import { useEffect, useState } from "react";
import { AppState } from "react-native";

export function useSeguirMapa(): {
  seguindo: boolean;
  pararDeSeguir: () => void;
  centrar: () => void;
  /** Chamar no render com o estado da tela: mudou, volta a seguir. */
  marcar: (marco: string) => void;
} {
  const [seguindo, setSeguindo] = useState(true);
  const [marcoVisto, setMarcoVisto] = useState<string | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") setSeguindo(true);
    });
    return () => sub.remove();
  }, []);
  return {
    seguindo,
    pararDeSeguir: () => setSeguindo(false),
    centrar: () => setSeguindo(true),
    marcar: (marco) => {
      if (marco === marcoVisto) return;
      setMarcoVisto(marco);
      if (marcoVisto !== null) setSeguindo(true);
    },
  };
}
