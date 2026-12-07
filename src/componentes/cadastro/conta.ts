// Regras puras da C6 nova (spec C6; D-080 a D-083) e da faixa de troca de carro na CH1.
import type { EstadoAtual, VerificacaoEstado } from "@/api/tipos";
import { formatarPlaca } from "@/estado/conta";
import { estadoTroca, motivoTexto } from "@/estado/verificacao";
import { t } from "@/textos/es";

export type EstadoDados = "aprobada" | "en_revision" | "rechazada";

/** O "· Datos aprobados ✓ / En revisión / Falta algo" da C6; null sem verificação ligada ou sem envio. */
export function estadoDados(
  v: Pick<VerificacaoEstado, "obrigatoria" | "estado">,
): EstadoDados | null {
  if (!v.obrigatoria) return null;
  switch (v.estado) {
    case "aprobada":
      return "aprobada";
    case "en_revision":
      return "en_revision";
    case "rechazada":
    case "bloqueada":
      return "rechazada";
    default:
      return null;
  }
}

/** "María González": nombres + apellidos da C3; conta antiga sem eles, o nome antigo. */
export function nomeDaConta(
  e: Pick<EstadoAtual, "identidade" | "usuario">,
): string {
  const { nombres, apellidos } = e.identidade ?? {};
  const completo = [nombres, apellidos].filter(Boolean).join(" ").trim();
  return completo || e.usuario.nome || "";
}

/** A linha de dados da C6: nome · cédula mascarada · estado (só o que existir). */
export function linhaDados(
  e: Pick<EstadoAtual, "identidade" | "usuario" | "verificacao">,
): string {
  const nome = nomeDaConta(e);
  const cedula = e.identidade?.cedula ?? null;
  const estado = estadoDados(e.verificacao);
  if (cedula && estado) return t.c6.dados(nome, cedula, estado);
  return [nome, cedula].filter(Boolean).join(" · ");
}

function carroTexto(c: { modelo: string; cor: string; placa: string }): string {
  return `${c.modelo} ${c.cor} · ${formatarPlaca(c.placa)}`;
}

export type TrocaCarro =
  | { tipo: "em_revisao"; texto: string; apoio: string }
  | { tipo: "recusada"; texto: string }
  | null;

/** "Carro nuevo en revisión: Aveo gris · AB 456 CD" ou "No aprobamos tu carro nuevo: …". */
export function trocaCarro(v: VerificacaoEstado): TrocaCarro {
  const estado = estadoTroca(v.carro);
  if (estado === "em_revisao" && v.carro_pendente)
    return {
      tipo: "em_revisao",
      texto: t.verificacao.carroEmRevisao(carroTexto(v.carro_pendente)),
      apoio: t.verificacao.carroAnterior,
    };
  if (estado === "recusada") {
    const motivo = motivoTexto(v.carro);
    if (motivo)
      return { tipo: "recusada", texto: t.verificacao.carroRecusado(motivo) };
  }
  return null;
}

export type TrocaFoto =
  | { tipo: "em_revisao"; texto: string }
  | { tipo: "recusada"; texto: string }
  | null;

/** Foto nova: em revisão ([Cambiar foto] desligado) ou recusada ([Tomar otra]). */
export function trocaFoto(v: VerificacaoEstado): TrocaFoto {
  const estado = estadoTroca(v.perfil);
  if (estado === "em_revisao")
    return { tipo: "em_revisao", texto: t.verificacao.v6.trocaEnviada };
  if (estado === "recusada") {
    const motivo = motivoTexto(v.perfil);
    if (motivo)
      return { tipo: "recusada", texto: t.verificacao.fotoRecusada(motivo) };
  }
  return null;
}

/** [Cambiar foto] só com a conta aprovada e sem outra foto em revisão (uma por vez). */
export function podeTrocarFoto(v: VerificacaoEstado): boolean {
  return v.estado === "aprobada" && estadoTroca(v.perfil) !== "em_revisao";
}
