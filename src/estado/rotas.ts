// Uma função pura decide a tela (arq §9.2), na ordem da spec §1.4.
// Sem a linha da E1 (estrelas), que é v1.1.
import type { EstadoAtual } from "@/api/tipos";

export type Rota =
  | "/actualizar" // C8
  | "/suspendida" // C8
  | "/numero" // C1
  | "/codigo" // C2
  | "/datos" // C3
  | "/carro" // C4
  | "/prepara" // C5
  | "/destino" // P1
  | "/esquina" // P2
  | "/carros" // P3
  | "/preguntando" // P4
  | "/apartado" // P5
  | "/letrero" // CH1
  | "/rodando" // CH3
  | "/cuenta" // C6
  | "/cuenta/carro" // C4 editar
  | "/cuenta/reportar"; // C7

/** Faixa que a tela de destino mostra ao abrir (spec §1.4 item 6). */
export type FaixaRota = "volviste" | "perdimos_senal";

export interface EntradaRota {
  versaoApp: string;
  versaoMinima: string;
  temSessao: boolean;
  /** null enquanto não chegou; só é lido com sessão. */
  estado: EstadoAtual | null;
  /** C5 feita neste celular (arq §2.3: a C5 é do aparelho). */
  c5Ok: boolean;
}

export interface Destino {
  rota: Rota;
  faixa?: FaixaRota;
}

/** "1.2.10" < "1.10.0". Partes ausentes valem 0; lixo vale 0. */
export function compararVersao(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

export function rotaPara(e: EntradaRota): Destino {
  // 1. versão abaixo da mínima
  if (compararVersao(e.versaoApp, e.versaoMinima) < 0)
    return { rota: "/actualizar" };
  // 2. sem sessão
  if (!e.temSessao || !e.estado) return { rota: "/numero" };
  const { usuario, cadastro, sessao, pedido, apartado } = e.estado;
  // 3. suspenso
  if (usuario.suspenso) return { rota: "/suspendida" };
  // 4. cadastro incompleto: onde parou
  if (cadastro === "C3") return { rota: "/datos" };
  if (cadastro === "C4") return { rota: "/carro" };
  if (!e.c5Ok) return { rota: "/prepara" };

  if (usuario.papel === "passageiro") {
    // 5. pedido aberto → P4; apartado ativo → P5
    if (pedido) return { rota: "/preguntando" };
    if (apartado) return { rota: "/apartado" };
    // 7.
    return { rota: "/destino" };
  }

  // 6. chofer rodando no servidor (o servidor já pôs em fora quem passou de 30 min sem ping)
  if (sessao?.estado === "rodando")
    return { rota: "/rodando", faixa: "volviste" };
  if (sessao?.estado === "fora" && sessao.motivo_fim === "sem_ping") {
    return { rota: "/letrero", faixa: "perdimos_senal" };
  }
  // 7.
  return { rota: "/letrero" };
}

// Onde a pessoa pode estar enquanto a rotaPara aponta para `destino`.
// Telas "forçadas" (P4, P5, CH3, C8, cadastro) só valem elas mesmas; das telas
// raiz dá para andar pela pilha (P1 → P2 → P3) e abrir a conta (C6, C4, C7).
const CONTA: Rota[] = ["/cuenta", "/cuenta/carro", "/cuenta/reportar"];
const PERMITIDAS: Partial<Record<Rota, Rota[]>> = {
  "/numero": ["/numero", "/codigo"],
  // P4 e P5 também ficam quando o pedido/apartado acaba de fechar e a rotaPara volta à P1:
  // a tela mostra o fim (B3a/B3b com o próximo carro, "¡Buen viaje!", vencido…) e só sai
  // pelo toque da passageira. Sem nada para mostrar, a própria tela vai à /destino.
  "/destino": [
    "/destino",
    "/esquina",
    "/carros",
    "/preguntando",
    "/apartado",
    ...CONTA,
  ],
  // CH1 "Falta permissão" e CH3 "Perdimos tu ubicación" abrem a C5 (spec CH1, CH3).
  "/letrero": ["/letrero", "/prepara", ...CONTA],
  "/apartado": ["/apartado", "/cuenta/reportar"],
  "/rodando": ["/rodando", "/prepara", "/cuenta/reportar"],
};

export function podeFicar(atual: string, destino: Rota): boolean {
  return (PERMITIDAS[destino] ?? [destino]).includes(atual as Rota);
}
