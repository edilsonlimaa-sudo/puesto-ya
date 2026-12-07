// Textos da verificação (spec V1–V7, "Estados da revisão", D-080, D-081). Dono: a base;
// a trilha Cadastro só lê. Frases exatas da spec revisão 5.
import type { Gesto, MotivoRejeicao, Peca } from "@/api/tipos";

export const verificacao = {
  // ── Regras de todas as fotos ───────────────────────────────────────────────
  indicador: (n: number, total: number) => `Foto ${n} de ${total}`,
  tomarFoto: "Tomar foto",
  usarEsta: "Usar esta",
  repetir: "Repetir",
  enviar: "Enviar",

  // ── V1 ─────────────────────────────────────────────────────────────────────
  v1: {
    titulo: "Verifica tu identidad",
    porque:
      "Para que todos sepan que quien maneja y quien se monta son personas reales.",
    quantas: (total: number) =>
      `Te pedimos ${total} fotos. Las revisa una persona de nuestro equipo y las de tu cédula las borramos cuando te aprobamos.`,
    lista: {
      cedula: "Tu cédula",
      selfie: "Tú con tu cédula",
      licencia: "Tu licencia",
      carro: "Tu carro con la placa",
      perfil: "Tu cara",
    } satisfies Record<Peca, string>,
    wifi: "Usa wifi si puedes.",
    empezar: "Empezar",
    camaraAntes:
      "Para tomar las fotos necesitamos tu cámara. Solo la usamos en estos pasos.",
    permitir: "Permitir",
    camaraNegada: "Necesitamos la cámara para las fotos.",
    abrirAjustes: "Abrir ajustes",
    faltam: (n: number) =>
      n === 1 ? "Te falta 1 foto." : `Te faltan ${n} fotos.`,
    seguir: "Seguir",
    camaraNaoAbre: "No pudimos abrir la cámara. Intenta otra vez.",
    reintentar: "Reintentar",
  },

  // ── V2 a V6 (título e instrução de cada câmera) ────────────────────────────
  v2: { titulo: "Tu cédula", instrucao: "Que se lean tu nombre y tu número." },
  v3: {
    titulo: "Tú con tu cédula",
    instrucao: (gesto: Gesto) =>
      `Sostén tu cédula junto a tu cara y muestra ${gestoTexto[gesto]}.`,
  },
  v4: {
    titulo: "Tu licencia",
    instrucao: "Que se vean tu nombre, tu foto y la fecha de vencimiento.",
  },
  v5: {
    titulo: "Tu carro",
    /** placa já no formato exibido ("AB 123 CD", textos/formato.ts) */
    instrucao: (placaExibida: string) =>
      `De frente, que se lea la placa ${placaExibida}.`,
    corrigirPlaca: "¿Escribiste mal la placa? Corrígela",
  },
  v6: {
    titulo: "Tu foto de perfil",
    instrucao:
      "Esta foto la verá la otra persona cuando el viaje esté confirmado.",
    apoio: "Solo tu cara, de frente.",
    enviando: "Enviando tus fotos…",
    progresso: (n: number, total: number) => `${n} de ${total}`,
    enviado: "Recibimos tus fotos. Te avisamos en menos de 24 horas.",
    semSinal: "Sin señal. Tus fotos quedan guardadas; intenta otra vez.",
    erroServidor:
      "Algo falló de nuestro lado. Tus fotos quedan guardadas; intenta otra vez.",
    trocaEnviada:
      "Tu foto nueva está en revisión. Mientras tanto, sigue la anterior.",
  },

  // ── Estados da revisão (faixa da P1 e da CH1; diálogos do nao_aprovado) ────
  faixa: {
    enRevision:
      "Estamos revisando tus datos. Te avisamos en menos de 24 horas.",
    demorada: "Estamos tardando más de lo normal. Si quieres, escríbenos.",
    escribenos: "Escríbenos",
    rechazada: "Falta algo para aprobar tus datos.",
    verQue: "Ver qué",
    bloqueada: "No pudimos aprobar tus datos. Escríbenos.",
    escribirWhatsapp: "Escribir por WhatsApp",
  },
  dialogo: {
    apartarEnRevision: "Podrás apartar cuando aprobemos tus datos.",
    rodarEnRevision: "Podrás salir a rodar cuando aprobemos tus datos.",
    entendido: "Entendido",
    rechazada: "Falta algo para aprobar tus datos.",
    verQue: "Ver qué",
    ahoraNo: "Ahora no",
    bloqueada: "No pudimos aprobar tus datos. Escríbenos.",
    escribirWhatsapp: "Escribir por WhatsApp",
  },

  // ── V7 ─────────────────────────────────────────────────────────────────────
  v7: {
    titulo: "Falta algo para aprobar tus datos",
    resto: "Lo demás quedó bien: solo repite esto.",
    enviarDeNuevo: "Enviar de nuevo",
    escribenos: "Escríbenos",
    bloqueada: "No pudimos aprobar tus datos. Escríbenos.",
    escribirWhatsapp: "Escribir por WhatsApp",
  },
  motivos: {
    cedula: "La foto de la cédula no se lee.",
    selfie: "En tu foto no se ve tu cara, tu cédula o los dedos que pedimos.",
    datos: "Los datos no coinciden con tu cédula.",
    licencia: "La licencia no se lee, está vencida o no es tuya.",
    placa: "La placa no se ve o no coincide.",
    perfil: "Tu foto de perfil no muestra bien tu cara.",
  } satisfies Record<MotivoRejeicao, string>,

  // ── Troca de carro (C4 fora do cadastro) e de foto (C6) ────────────────────
  carroAnterior: "Mientras revisamos, sigues con tu carro anterior.",
  carroEmRevisao: (carro: string) => `Carro nuevo en revisión: ${carro}`,
  carroRecusado: (motivo: string) => `No aprobamos tu carro nuevo: ${motivo}`,
  tomarOtraFoto: "Tomar otra foto",
  fotoRecusada: (motivo: string) => `No aprobamos tu foto nueva: ${motivo}`,
  tomarOtra: "Tomar otra",
};

/** "…y muestra 3 dedos." (spec V3) */
export const gestoTexto: Record<Gesto, string> = {
  uno: "1 dedo",
  dos: "2 dedos",
  tres: "3 dedos",
  pulgar: "el pulgar arriba",
};
