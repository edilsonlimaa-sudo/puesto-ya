// O diretor de câmera (D-097) ligado ao React: as duas implementações do mapa
// chamam este hook com o enquadramento da tela e recebem `mover` quando a câmera
// tem de se mexer. A decisão é a lógica pura de mapaCamera.ts.
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState } from "react-native";

import type { Enquadramento, MarcadorMapa } from "./mapa";
import {
  chaveQuadro,
  decidirMovimento,
  enquadrarCaixas,
  itensDoQuadro,
  MEMORIA_INICIAL,
  RITMO_PASSAGEIRA_MS,
  type AcaoCamera,
  type MemoriaCamera,
  type Tela,
  type Vista,
} from "./mapaCamera";
import { ZOOM_MIN } from "./mapaTiles";

export interface MovimentoCamera {
  vista: Vista;
  duracao: number;
  acao: AcaoCamera;
}

export function useDiretorCamera({
  enquadrar,
  marcadores,
  tela,
  vistaAtual,
  mover,
  deslocamentoZoom = 0,
}: {
  enquadrar: Enquadramento | null | undefined;
  marcadores: MarcadorMapa[];
  tela: Tela;
  /** onde a câmera está ou para onde já está indo (null antes do 1º quadro) */
  vistaAtual: () => Vista | null;
  mover: (m: MovimentoCamera) => void;
  /** zoom da conta (256 px) = zoom do mapa + isto; MapLibre: 1 (mapaCamera) */
  deslocamentoZoom?: number;
}): void {
  const memoria = useRef<MemoriaCamera>(MEMORIA_INICIAL);
  // `corte`: o próximo quadro nasce certo, sem animação (montou, voltou ao app);
  // `voltas` muda a chave para o efeito rodar de novo na volta ao app.
  const [voltas, setVoltas] = useState(0);
  const corte = useRef(true);
  const seguia = useRef(false);

  // Voltou do segundo plano: o quadro nasce certo, sem animar o que passou.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        corte.current = true;
        setVoltas((v) => v + 1);
      }
    });
    return () => sub.remove();
  }, []);

  const ids = enquadrar ? (enquadrar.ids ?? marcadores.map((m) => m.id)) : [];
  const { itens, ancora } = itensDoQuadro(marcadores, ids, enquadrar?.ancora);
  const chave = enquadrar
    ? chaveQuadro(
        itens,
        ancora,
        tela,
        enquadrar.margem,
        `${enquadrar.zoomMax}|${enquadrar.zoomMin ?? ""}|${enquadrar.marco ?? ""}|${voltas}`,
      )
    : "";

  // A conta e o movimento rodam só quando a chave muda (nunca por re-render).
  const decidir = useEffectEvent(() => {
    if (!enquadrar) {
      // o dedo assumiu: quando voltar a seguir, é um marco (desliza 1 s)
      seguia.current = false;
      return;
    }
    const alvo = enquadrarCaixas(
      itens,
      ancora,
      tela,
      enquadrar.margem,
      enquadrar.zoomMax + deslocamentoZoom,
      (enquadrar.zoomMin ?? ZOOM_MIN) + deslocamentoZoom,
    );
    if (!alvo) return;
    const voltouASeguir = !seguia.current;
    seguia.current = true;
    const marcoBase = enquadrar.marco ?? "";
    // a conta é na escala de 256 px; o mapa pode estar noutra (MapLibre: 512 px)
    const doMapa = vistaAtual();
    const atual = doMapa
      ? { ...doMapa, zoom: doMapa.zoom + deslocamentoZoom }
      : null;
    const d = decidirMovimento({
      atual,
      alvo,
      itens: ancora ? [ancora, ...itens] : itens,
      tela,
      margem: enquadrar.margem,
      agora: Date.now(),
      memoria:
        voltouASeguir && atual
          ? { ...memoria.current, marco: `${marcoBase}·parado` }
          : memoria.current,
      ritmoMs: enquadrar.ritmoMs ?? RITMO_PASSAGEIRA_MS,
      marco: marcoBase,
      forcarCorte: corte.current,
      soAfastar: enquadrar.soAfastar === true,
    });
    corte.current = false;
    memoria.current = d.memoria;
    if (d.vista)
      mover({
        vista: { ...d.vista, zoom: d.vista.zoom - deslocamentoZoom },
        duracao: d.duracao,
        acao: d.acao,
      });
  });

  useEffect(() => {
    decidir();
  }, [chave]);
}
