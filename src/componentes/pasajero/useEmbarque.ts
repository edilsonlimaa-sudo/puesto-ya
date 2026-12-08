// Envio da posição dela no embarque (D-077): só com a P5 aberta e o app na frente, a cada
// 3 s, até o servidor dizer que acabou. [Dejar de compartir] para sem falta; a escolha
// vale para o apartado enquanto o app está aberto.
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { create } from "zustand";

import { rpc } from "@/api/rpc";
import { observarPosicao } from "@/servicos/localizacao";

import {
  embarqueAcabou,
  INTERVALO_EMBARQUE_MS,
  podeEnviarEmbarque,
} from "./embarque";

/** Apartados em que ela tocou [Dejar de compartir]. Só memória. */
const useParou = create<{ ids: Record<string, true> }>()(() => ({ ids: {} }));

export interface Embarque {
  /** ela está compartilhando: a última posição chegou ao chofer */
  compartilhando: boolean;
  /** tocou [Dejar de compartir] neste apartado */
  parou: boolean;
  parar: () => void;
  retomar: () => void;
  /** a última leitura do GPS dela enquanto compartilha: a bolinha no mapa (D-086) */
  posicao: { id: string; lat: number; lng: number } | null;
}

/** `apartadoId` só quando o apartado está no embarque (emEmbarque) e com rede. */
export function useEmbarque(apartadoId: string | null): Embarque {
  const parou = useParou((s) => (apartadoId ? !!s.ids[apartadoId] : false));
  const [appAtivo, setAppAtivo] = useState(
    Platform.OS === "web" || AppState.currentState === "active",
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) =>
      setAppAtivo(Platform.OS === "web" || s === "active"),
    );
    return () => sub.remove();
  }, []);
  // última resposta do servidor, por apartado
  const [ultima, setUltima] = useState<{
    id: string;
    enviado: boolean;
    fim: boolean;
  } | null>(null);
  const [posicao, setPosicao] = useState<Embarque["posicao"]>(null);
  const acabou = !!apartadoId && ultima?.id === apartadoId && ultima.fim;
  const ligar = !!apartadoId && !parou && appAtivo && !acabou;

  useEffect(() => {
    if (!ligar || !apartadoId) return;
    let vivo = true;
    let ocupado = false;
    let ultimoEnvio: number | null = null;
    const desligar = observarPosicao((l) => {
      if (vivo) setPosicao({ id: apartadoId, lat: l.lat, lng: l.lng });
      const agora = Date.now();
      if (ocupado || !podeEnviarEmbarque(ultimoEnvio, agora)) return;
      ocupado = true;
      ultimoEnvio = agora;
      rpc
        .posicaoEmbarque(apartadoId, {
          lat: l.lat,
          lng: l.lng,
          precisaoM: l.precisaoM,
        })
        .then((r) => {
          if (vivo && r.ok)
            setUltima({
              id: apartadoId,
              enviado: r.enviado,
              fim: embarqueAcabou(r),
            });
        })
        .catch(() => {
          // sem sinal: a próxima leitura tenta de novo
        })
        .finally(() => {
          ocupado = false;
        });
    }, INTERVALO_EMBARQUE_MS);
    return () => {
      vivo = false;
      desligar();
    };
  }, [ligar, apartadoId]);

  return {
    posicao: ligar && posicao?.id === apartadoId ? posicao : null,
    compartilhando:
      ligar && ultima?.id === apartadoId && ultima.enviado === true,
    parou,
    parar: () => {
      if (!apartadoId) return;
      useParou.setState((s) => ({ ids: { ...s.ids, [apartadoId]: true } }));
      setUltima(null);
      void rpc.posicaoEmbarque(apartadoId, null).catch(() => {});
    },
    retomar: () => {
      if (!apartadoId) return;
      useParou.setState((s) => {
        const ids = { ...s.ids };
        delete ids[apartadoId];
        return { ids };
      });
    },
  };
}
