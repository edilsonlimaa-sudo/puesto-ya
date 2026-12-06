// Sons PROVISÓRIOS dos canais (spec §3, T-4; arq §7.3): gerados aqui, sem baixar nada.
// Trocar pelos definitivos antes do teste fechado ("fechar som e importância").
// Uso: node ferramentas/sons/gerar.mjs
import { writeFileSync } from "node:fs";

const TAXA = 22050;

function wav(amostras) {
  const dados = Buffer.alloc(amostras.length * 2);
  amostras.forEach((v, i) =>
    dados.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767 | 0, i * 2),
  );
  const cab = Buffer.alloc(44);
  cab.write("RIFF", 0);
  cab.writeUInt32LE(36 + dados.length, 4);
  cab.write("WAVEfmt ", 8);
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20); // PCM
  cab.writeUInt16LE(1, 22); // mono
  cab.writeUInt32LE(TAXA, 24);
  cab.writeUInt32LE(TAXA * 2, 28);
  cab.writeUInt16LE(2, 32);
  cab.writeUInt16LE(16, 34);
  cab.write("data", 36);
  cab.writeUInt32LE(dados.length, 40);
  return Buffer.concat([cab, dados]);
}

/** Trilha de `segundos` com tons {inicio, dur, freq} (envelope curto contra estalo). */
function trilha(segundos, tons, volume = 0.6) {
  const s = new Float32Array(Math.round(segundos * TAXA));
  for (const { inicio, dur, freq } of tons) {
    const a = Math.round(inicio * TAXA);
    const n = Math.round(dur * TAXA);
    const borda = Math.round(0.01 * TAXA);
    for (let i = 0; i < n && a + i < s.length; i++) {
      const env = Math.min(1, i / borda, (n - i) / borda);
      s[a + i] += volume * env * Math.sin((2 * Math.PI * freq * i) / TAXA);
    }
  }
  return Array.from(s);
}

// pedido: ~10 s — bipes 0–2 s, silêncio enquanto a voz fala, bipes 6–10 s
const bipes = (de, ate) => {
  const t = [];
  for (let x = de; x + 0.18 <= ate; x += 0.4) {
    t.push({ inicio: x, dur: 0.18, freq: t.length % 2 ? 1320 : 880 });
  }
  return t;
};
writeFileSync("assets/sons/pedido.wav", wav(trilha(10, [...bipes(0, 2), ...bipes(6, 10)])));

// llegando: três notas subindo, ~1,5 s
writeFileSync(
  "assets/sons/llegando.wav",
  wav(trilha(1.5, [
    { inicio: 0, dur: 0.3, freq: 660 },
    { inicio: 0.4, dur: 0.3, freq: 880 },
    { inicio: 0.8, dur: 0.55, freq: 1100 },
  ])),
);
console.log("✔ assets/sons/pedido.wav e llegando.wav (provisórios)");
