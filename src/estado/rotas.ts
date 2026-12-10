// Uma função pura decide a tela (arq §9.2), na ordem da spec §1.4.
// A E1 (estrelas, D-083) não é rota: vai junto da P1 em `Destino.e1`.
import type { EstadoAtual, EstrelasPendente } from "@/api/tipos";

import { chaveV7 } from "./verificacao";

export type Rota =
  | "/actualizar" // C8
  | "/suspendida" // C8
  | "/numero" // C1
  | "/codigo" // C2
  | "/datos" // C3
  | "/carro" // C4
  | "/prepara" // C5
  | "/verifica" // V1
  | "/verifica/cedula" // V2
  | "/verifica/selfie" // V3
  | "/verifica/licencia" // V4
  | "/verifica/carro" // V5 (também a troca de carro)
  | "/verifica/perfil" // V6 (também a troca de foto)
  | "/verifica/falta" // V7
  | "/destino" // P1
  | "/esquina" // P2
  | "/carros" // P3
  | "/preguntando" // P4
  | "/apartado" // P5
  | "/letrero" // CH1
  | "/trayecto-nuevo" // CH1a (R12)
  | "/trayecto-parecidos" // CH1b (R12)
  | "/rodando" // CH3
  | "/cuenta" // C6
  | "/cuenta/carro" // C4 editar
  | "/cuenta/reportar" // C7
  | "/cuenta/mis-trayectos" // C6 › Mis trayectos (chofer, R12)
  | "/cuenta/trayectos-que-sigo"; // C6 › Trayectos que sigo (passageira, R12)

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
  /** Marcas da verificação guardadas no celular (local/verificacao.ts). */
  verificacaoLocal?: { envioPendente: string | null; v7Vista: string | null };
  /** Apartados cuja E1 já apareceu neste celular (local/estrelas.ts). */
  e1Vistas?: readonly string[];
}

export interface Destino {
  rota: Rota;
  faixa?: FaixaRota;
  /** P1 com o cartão de estrelas no rodapé (spec §1.4 item 7, E1). */
  e1?: EstrelasPendente;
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
  // 5. verificação (D-080), só com o parâmetro ligado (APK com câmera, PY-330)
  const v = e.estado.verificacao;
  if (v?.obrigatoria) {
    const local = e.verificacaoLocal;
    const naoEnviada = v.estado === "sem_enviar" || v.estado === "rechazada";
    if (naoEnviada && local?.envioPendente) return { rota: "/verifica/perfil" };
    if (v.estado === "sem_enviar") {
      // conta antiga (antes da D-080): primeiro os dados novos da C3
      if (!e.estado.identidade?.nombres) return { rota: "/datos" };
      return { rota: "/verifica" };
    }
    if (
      v.estado === "rechazada" &&
      v.conta &&
      local?.v7Vista !== chaveV7(v.conta)
    )
      return { rota: "/verifica/falta" };
    // en_revision, rechazada já vista e bloqueada seguem, com a faixa na P1/CH1
  }
  // 6.
  if (!e.c5Ok) return { rota: "/prepara" };

  if (usuario.papel === "passageiro") {
    // 5. pedido aberto → P4; apartado ativo → P5
    if (pedido) return { rota: "/preguntando" };
    if (apartado) return { rota: "/apartado" };
    // 7. viagem recente sem estrelas → P1 + E1 (uma vez por viagem; o servidor já
    // confere 10 min–24 h depois de subir, sem "No me he subido" e sem nota)
    const e1 = e.estado.estrelas_pendente;
    if (e1 && !e.e1Vistas?.includes(e1.apartado_id))
      return { rota: "/destino", e1 };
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
const CONTA: Rota[] = [
  "/cuenta",
  "/cuenta/carro",
  "/cuenta/reportar",
  "/cuenta/mis-trayectos",
  "/cuenta/trayectos-que-sigo",
];
// CH1a e CH1b: da CH1 ("Agregar…") e da C6 "Mis trayectos" ([Agregar mi trayecto]).
const NOVO_TRAYECTO: Rota[] = ["/trayecto-nuevo", "/trayecto-parecidos"];
// V1–V7: da faixa ([Ver qué] → V7 → [Enviar de nuevo]) e da conta (troca de carro e de foto).
const VERIFICA: Rota[] = [
  "/verifica",
  "/verifica/cedula",
  "/verifica/selfie",
  "/verifica/licencia",
  "/verifica/carro",
  "/verifica/perfil",
  "/verifica/falta",
];
const PERMITIDAS: Partial<Record<Rota, Rota[]>> = {
  "/numero": ["/numero", "/codigo"],
  // Antes do primeiro envio dá para voltar e corrigir a C3 e a placa da C4 (spec C3, V5).
  "/verifica": [...VERIFICA, "/datos", "/carro"],
  "/verifica/perfil": [...VERIFICA],
  "/verifica/falta": [...VERIFICA, "/datos", "/carro"],
  // A V6 mostra "Recibimos tus fotos…" por 2 s antes de seguir para a C5. Quem perdeu a C5
  // (aparelho novo, reinstalou) depois de uma rejeição vê a V7, que a marca como vista e a
  // rotaPara passa a dar /prepara: a V7 e o reenvio (C3, V2–V6) continuam valendo.
  "/prepara": ["/prepara", ...VERIFICA, "/datos", "/carro"],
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
    ...VERIFICA,
    "/datos",
  ],
  // CH1 "Falta permissão" e CH3 "Perdimos tu ubicación" abrem a C5 (spec CH1, CH3).
  "/letrero": [
    "/letrero",
    ...NOVO_TRAYECTO,
    "/prepara",
    ...CONTA,
    ...VERIFICA,
    "/datos",
    "/carro",
  ],
  "/apartado": ["/apartado", "/cuenta/reportar"],
  "/rodando": ["/rodando", "/prepara", "/cuenta/reportar"],
};

export function podeFicar(atual: string, destino: Rota): boolean {
  return (PERMITIDAS[destino] ?? [destino]).includes(atual as Rota);
}
