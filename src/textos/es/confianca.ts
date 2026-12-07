// Sinais de confiança (PY-316b; D-047, D-081, D-082, D-083; spec P3–P5, CH2, E1, C6, P5).
// Arquivo da base: a trilha Confiança só lê (chave nova, pede à base).

/** "Tu chofer" quando a conta sumiu no meio do caminho. */
const chofer = (nome: string | null) => nome ?? "tu chofer";
const Chofer = (nome: string | null) => nome ?? "Tu chofer";

/** 4.8 → "4,8" (vírgula decimal, como no resto do app) */
const decimal = (n: number) => n.toFixed(1).replace(".", ",");

export const confianca = {
  /** Contador (D-083): do chofer na P3/P4/P5 (com 0, nada); da passageira na CH2 (só com 3+). */
  viajes: (n: number) =>
    n === 1 ? "1 viaje en Puesto Ya" : `${n} viajes en Puesto Ya`,
  /** CH2: passageira com menos de 3 viagens */
  cuentaNueva: "Cuenta nueva",
  /** "★ 4,8" ao lado do carro (D-047): sem quantidade para o passageiro; sem nota, nada */
  estrellas: (media: number) => `★ ${decimal(media)}`,

  /** E1 · cartão no rodapé da P1 (nunca push) */
  e1: {
    pergunta: (nome: string | null) => `¿Qué tal el viaje con ${chofer(nome)}?`,
    anonimo: (nome: string | null) =>
      `${Chofer(nome)} no sabe quién lo calificó.`,
    /** leitor de tela de cada estrela */
    estrela: (n: number) => (n === 1 ? "1 estrella" : `${n} estrellas`),
    fechar: "Cerrar",
    /** 3–5 estrelas: some em 2 s */
    gracias: "¡Gracias!",
    /** 1–2 estrelas: some em 8 s */
    graciasReportar: "¡Gracias! ¿Pasó algo? Puedes reportarlo.",
    reportar: "Reportar",
    semSinal: "Sin señal. Intenta otra vez.",
  },

  /** C6 do chofer (D-047): sem detalhe de quem deu; sem aviso quando cai */
  c6: {
    calificacion: (media: number, n: number) =>
      `Tu calificación: ★ ${decimal(media)} · ${n} ${n === 1 ? "calificación" : "calificaciones"}`,
    semCalificacion:
      "Todavía no tienes calificación. Aparece después de 5 viajes calificados.",
  },

  /** P5 › Compartir mi viaje (D-082): "Viaje PY-4821" no fim do texto */
  codigo: (codigo: string) => `Viaje ${codigo}`,
};
