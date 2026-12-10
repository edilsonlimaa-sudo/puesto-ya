// D-103 · P1: "¿No está tu ruta? Agrégala" (sem destaque). Duas pontas, como no
// letreiro; o servidor confere como as do chofer (vazia, longa, bloqueada, iguais) e,
// se a par já existe, devolve a que existe. Depois ela escolhe o sentido e vai à esquina.
import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ErroSemSinal } from "@/api/resposta";
import type { Ruta } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import {
  type Campo,
  errosLocais,
  type ErroPonta,
  falhaDoServidor,
  MAX_PONTA,
  podeSair,
} from "@/componentes/chofer/letreiro";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { t } from "@/textos/es";

import type { SentidoEscolhido } from "./RutasSemCarro";

const tx = t.pasajero.p1.nova;
const FRASE: Record<ErroPonta, string> = {
  iguais: tx.iguais,
  longa: tx.longa,
  bloqueado: tx.bloqueado,
};

export function NovaRuta({
  pontaInicial,
  posicao,
  aoVoltar,
  aoEscolher,
}: {
  pontaInicial: string;
  posicao: { lat: number; lng: number } | null;
  aoVoltar: () => void;
  aoEscolher: (s: SentidoEscolhido) => void;
}) {
  const [l, setL] = useState({ pontaA: pontaInicial, pontaB: "" });
  const [foco, setFoco] = useState<Campo | null>(null);
  const [erroServidor, setErroServidor] = useState<{
    campo: Campo;
    erro: ErroPonta;
  } | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [ruta, setRuta] = useState<Ruta | null>(null);

  const erros = useMemo(() => {
    const e = errosLocais(l);
    if (erroServidor && !e[erroServidor.campo])
      e[erroServidor.campo] = erroServidor.erro;
    return e;
  }, [l, erroServidor]);
  const frase = erros.a ? FRASE[erros.a] : erros.b ? FRASE[erros.b] : null;

  function mudar(campo: Campo, v: string) {
    setL((x) => (campo === "a" ? { ...x, pontaA: v } : { ...x, pontaB: v }));
    if (erroServidor?.campo === campo) setErroServidor(null);
    setErroGeral(null);
  }

  async function agregar() {
    setErroGeral(null);
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.criarRuta({
        pontaA: l.pontaA.trim(),
        pontaB: l.pontaB.trim(),
        lat: posicao?.lat,
        lng: posicao?.lng,
      });
    } catch (e) {
      setErroGeral(
        e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      );
      return;
    }
    if (r.ok) return setRuta(r.ruta);
    if (r.erro === "limite") return setErroGeral(tx.limite);
    const f = falhaDoServidor(r);
    if (f.tipo === "ponta") setErroServidor({ campo: f.campo, erro: f.erro });
    else setErroGeral(t.geral.erroServidor);
  }

  const campo = (c: Campo, valor: string, placeholder: string) => (
    <TextInput
      testID={`p1-nova-${c}`}
      style={[s.campo, foco === c && s.campoFoco, erros[c] && s.campoErro]}
      value={valor}
      onChangeText={(v) => mudar(c, v)}
      onFocus={() => setFoco(c)}
      onBlur={() => setFoco((f) => (f === c ? null : f))}
      placeholder={placeholder}
      placeholderTextColor={cor.cinza500}
      maxLength={MAX_PONTA + 5}
      autoCapitalize="words"
      autoCorrect={false}
      editable={!ruta}
    />
  );

  return (
    <View style={s.tela}>
      <ScrollView
        contentContainerStyle={s.rolagem}
        keyboardShouldPersistTaps="handled"
      >
        <BotaoVoltar onPress={aoVoltar} />
        <Text style={s.titulo} accessibilityRole="header">
          {tx.titulo}
        </Text>
        <Text style={s.apoio}>{tx.apoio}</Text>
        <View style={s.campos}>
          {campo("a", l.pontaA, tx.pontaA)}
          {campo("b", l.pontaB, tx.pontaB)}
        </View>
        {frase && (
          <Text style={s.erro} accessibilityRole="alert" testID="p1-nova-erro">
            {frase}
          </Text>
        )}

        {ruta && (
          <View testID="p1-nova-sentido">
            <Text style={s.hacia}>{tx.hacia}</Text>
            {[
              { origem: ruta.ponta_a, destino: ruta.ponta_b },
              { origem: ruta.ponta_b, destino: ruta.ponta_a },
            ].map((x) => (
              <Pressable
                key={x.destino}
                accessibilityRole="button"
                onPress={() => aoEscolher(x)}
                style={({ pressed }) => [
                  s.sentido,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={s.sentidoTexto} numberOfLines={1}>
                  {t.pasajero.p1.voyA(x.destino)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {!ruta && (
        <View style={s.acao}>
          {erroGeral && (
            <Text style={s.erroGeral} accessibilityRole="alert">
              {erroGeral}
            </Text>
          )}
          <BotaoAcao
            testID="p1-nova-agregar"
            titulo={tx.botao}
            tituloOcupado={tx.agregando}
            desligado={!podeSair(l, erros)}
            avisoSemSinal={tx.semSinal}
            onPress={agregar}
          />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1 },
  rolagem: {
    flexGrow: 1,
    paddingHorizontal: espaco.margem,
    paddingTop: 16,
    paddingBottom: 28,
  },
  titulo: { ...texto.h1, color: cor.preto, marginTop: 22 },
  apoio: { ...texto.corpo, color: cor.cinza500, marginTop: 8 },
  campos: { gap: 10, marginTop: 22 },
  campo: {
    height: 56,
    paddingHorizontal: 18,
    borderRadius: raio.md,
    backgroundColor: cor.cinza100,
    fontSize: 18,
    color: cor.preto,
    // web: sem o anel de foco do navegador (o foco já pinta a borda)
    outlineStyle: "solid",
    outlineWidth: 0,
  },
  campoFoco: {
    backgroundColor: cor.branco,
    borderWidth: 2,
    borderColor: cor.azul,
    paddingHorizontal: 16,
  },
  campoErro: { borderWidth: 2, borderColor: "#D92D20", paddingHorizontal: 16 },
  erro: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: "#B42318",
  },
  hacia: {
    fontSize: 17,
    fontWeight: "700",
    color: cor.preto,
    marginTop: 26,
    marginBottom: 10,
  },
  sentido: {
    height: 56,
    borderRadius: raio.md,
    backgroundColor: cor.azul,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    paddingHorizontal: 12,
  },
  sentidoTexto: { fontSize: 18, fontWeight: "700", color: cor.branco },
  acao: { paddingHorizontal: espaco.margem, paddingBottom: 12, paddingTop: 8 },
  erroGeral: {
    marginBottom: 10,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    color: "#B42318",
  },
});
