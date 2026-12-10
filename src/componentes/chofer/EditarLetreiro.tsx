// Folha escura da CH3 para trocar o letreiro (spec CH3; D-028: só com o carro parado).
// Mesma placa e mesmas frases de erro da CH1; o servidor confere parado e pontas.
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import type { SessaoEstado } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { cor, espaco } from "@/componentes/tema";
import { editarLetreiro, type ResultadoLetreiro } from "@/servicos/rodar";
import { t } from "@/textos/es";

import { type Campo, type ErroPonta, errosLocais, podeSair } from "./letreiro";
import { PlacaLetreiro } from "./PlacaLetreiro";

const tx1 = t.chofer.ch1;
const tx = t.chofer.ch3;
const FRASE_ERRO: Record<ErroPonta, string> = {
  iguais: tx1.iguais,
  longa: tx1.longa,
  bloqueado: tx1.bloqueado,
};

interface Props {
  sessao: Pick<SessaoEstado, "ponta_a" | "ponta_b">;
  /** fecha; com `emMovimento` a CH3 mostra "Con el carro parado…" */
  aoFechar: (r?: ResultadoLetreiro) => void;
}

/** Monte só quando abrir: os campos começam com o letreiro atual. */
export function EditarLetreiro({ sessao, aoFechar }: Props) {
  const [pontaA, setPontaA] = useState(sessao.ponta_a);
  const [pontaB, setPontaB] = useState(sessao.ponta_b);
  const [editando, setEditando] = useState<Campo | null>(null);
  const [erroServidor, setErroServidor] = useState<{
    campo: Campo;
    erro: ErroPonta;
  } | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  const erros = errosLocais({ pontaA, pontaB });
  if (erroServidor && !erros[erroServidor.campo])
    erros[erroServidor.campo] = erroServidor.erro;
  const frase = erros.a
    ? FRASE_ERRO[erros.a]
    : erros.b
      ? FRASE_ERRO[erros.b]
      : null;
  const igualAoAtual =
    pontaA.trim() === sessao.ponta_a && pontaB.trim() === sessao.ponta_b;

  function mudar(campo: Campo, texto: string) {
    if (campo === "a") setPontaA(texto);
    else setPontaB(texto);
    if (erroServidor?.campo === campo) setErroServidor(null);
    setFalha(null);
  }

  async function guardar() {
    setFalha(null);
    const r = await editarLetreiro(pontaA, pontaB);
    if (r.tipo === "ponta") setErroServidor({ campo: r.campo, erro: r.erro });
    else if (r.tipo === "semSinal") setFalha(t.geral.semSinal);
    else if (r.tipo === "erro") setFalha(t.geral.erroServidor);
    else aoFechar(r);
  }

  return (
    <Modal
      transparent
      visible
      animationType="slide"
      onRequestClose={() => aoFechar()}
    >
      <KeyboardAvoidingView
        style={s.fundo}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.folha} testID="ch3-editar-letreiro">
          <Text style={s.titulo}>{tx1.titulo}</Text>
          <PlacaLetreiro
            pontaA={pontaA}
            pontaB={pontaB}
            placeholderA={tx1.pontaA}
            placeholderB={tx1.pontaB}
            editando={editando}
            aoEditar={setEditando}
            aoMudar={mudar}
            aoSair={() => setEditando(null)}
          />
          {(frase ?? falha) && (
            <Text
              style={s.erro}
              accessibilityRole="alert"
              testID="ch3-letreiro-erro"
            >
              {frase ?? falha}
            </Text>
          )}
          <View style={s.botoes}>
            <BotaoAcao
              testID="ch3-guardar-letreiro"
              titulo={tx.guardarLetrero}
              variante="chofer"
              desligado={!podeSair({ pontaA, pontaB }, erros) || igualAoAtual}
              onPress={guardar}
            />
            <BotaoAcao
              testID="ch3-volver-letreiro"
              titulo={tx.volver}
              variante="secundarioChofer"
              local
              onPress={() => aoFechar()}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  fundo: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  folha: {
    backgroundColor: cor.noite2,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    padding: espaco.margem,
    paddingTop: espaco.s8,
  },
  titulo: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -1,
    color: cor.branco,
  },
  // mesmo vermelho claro da CH1 no fundo escuro
  erro: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: "#FF8A8F",
  },
  botoes: { gap: 12, marginTop: espaco.s6 },
});
