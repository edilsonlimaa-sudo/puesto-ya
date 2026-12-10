// Recados entre as telas do trayecto do chofer (só memória; a tela de destino lê ao
// ganhar o foco e apaga):
// - CH1a/CH1b → CH1: o trayecto que ele acabou de criar ou escolher volta marcado, com
//   "Listo. Ya puedes rodar con este letrero." por 2 s (spec CH1a, CH1b).
// - CH1b → CH1a: [No, el mío es otro] recusado pelo texto (texto_bloqueado, pontas
//   iguais, comprido), pela posição ou com o carro andando: a frase é da CH1a, com os
//   campos ainda escritos para corrigir.
import { create } from "zustand";

import type { FalhaTrayecto } from "@/api/resposta";

interface Recados {
  novo: string | null;
  falhaCH1a: FalhaTrayecto | null;
}

const useRecados = create<Recados>()(() => ({ novo: null, falhaCH1a: null }));

export function avisarTrayectoNovo(id: string | null): void {
  useRecados.setState({ novo: id });
}

/** A CH1 pega o id (uma vez só). */
export function consumirTrayectoNovo(): string | null {
  const id = useRecados.getState().novo;
  if (id) useRecados.setState({ novo: null });
  return id;
}

export function devolverFalhaCH1a(f: FalhaTrayecto): void {
  useRecados.setState({ falhaCH1a: f });
}

/** A CH1a pega a recusa que veio da CH1b (uma vez só). */
export function consumirFalhaCH1a(): FalhaTrayecto | null {
  const f = useRecados.getState().falhaCH1a;
  if (f) useRecados.setState({ falhaCH1a: null });
  return f;
}

/** Recusas do criar_trayecto que se corrigem na CH1a (o resto fica na CH1b). */
export function falhaEhDaCH1a(f: FalhaTrayecto): boolean {
  return (
    f.tipo === "texto_bloqueado" ||
    f.tipo === "iguais" ||
    f.tipo === "longa" ||
    f.tipo === "vazia" ||
    f.tipo === "em_movimento" ||
    f.tipo === "sem_posicao"
  );
}
