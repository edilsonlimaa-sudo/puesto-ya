// C3 · Tus datos (spec C3; tela c3-tus-datos.png).
// Ao salvar, o estado muda e a GuardaRota leva à C4 (chofer) ou à C5 (passageiro).
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import { rpc } from "@/api/rpc";
import type { Papel } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { CaixaMarcar } from "@/componentes/CaixaMarcar";
import { CarroLado } from "@/componentes/CarroLado";
import { Icone } from "@/componentes/Icone";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { avisoNome, erroDoServidor, nomeValido } from "@/estado/cadastro";
import { registrarEvento } from "@/servicos/eventos";
import { abrirWeb } from "@/servicos/web";
import { t } from "@/textos/es";

export default function C3() {
  const [nome, setNome] = useState("");
  const [papel, setPapel] = useState<Papel | null>(null);
  const [aceito, setAceito] = useState(false);
  const [focado, setFocado] = useState(false);
  const [erroNome, setErroNome] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: "C3", acao: "vista" });
  }, []);

  const aviso = erroNome ?? avisoNome(nome);
  const pronto = nomeValido(nome) && papel !== null && aceito;

  async function seguir() {
    if (!papel) return;
    setErroGeral(null);
    try {
      const r = await rpc.salvarPerfil({ nome: nome.trim(), papel, aceito });
      if (!r.ok) {
        const e = erroDoServidor(r);
        if (e.campo === "nome") setErroNome(e.texto);
        else setErroGeral(e.texto);
        return;
      }
      void registrarEvento("cadastro_passo", { tela: "C3", acao: "completa" });
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    } catch (e) {
      setErroGeral(
        e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor,
      );
    }
  }

  return (
    <SafeAreaView style={s.tela}>
      <KeyboardAvoidingView
        style={s.tela}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={s.conteudo}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.titulo}>{t.c3.titulo}</Text>

          <Text style={[s.pergunta, s.bloco]}>{t.c3.nomePergunta}</Text>
          <TextInput
            testID="c3-nome"
            style={[
              s.campo,
              focado && s.campoFoco,
              aviso !== null && s.campoErro,
            ]}
            value={nome}
            onChangeText={(v) => {
              setNome(v);
              setErroNome(null);
            }}
            onFocus={() => setFocado(true)}
            onBlur={() => setFocado(false)}
            placeholder={t.c3.nomePlaceholder}
            placeholderTextColor={cor.cinza300}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            maxLength={30}
          />
          <Text style={[s.apoio, aviso !== null && s.erro]}>
            {aviso ?? t.c3.nomeApoio}
          </Text>

          <Text style={[s.pergunta, s.bloco]}>{t.c3.papelPergunta}</Text>
          <View style={s.papeis}>
            <CartaoPapel
              testID="c3-passageiro"
              ligado={papel === "passageiro"}
              onPress={() => setPapel("passageiro")}
              icone={
                <Icone
                  nome="pin"
                  tamanho={34}
                  cor={papel === "passageiro" ? cor.azul : cor.preto}
                />
              }
              titulo={t.c3.passageiro.titulo}
              apoio={t.c3.passageiro.apoio}
            />
            <CartaoPapel
              testID="c3-chofer"
              ligado={papel === "chofer"}
              onPress={() => setPapel("chofer")}
              icone={<CarroLado largura={64} />}
              titulo={t.c3.chofer.titulo}
              apoio={t.c3.chofer.apoio}
            />
          </View>
          <Text style={[s.apoio, { marginTop: espaco.s3 }]}>
            {t.c3.papelAviso}
          </Text>

          <View style={s.bloco}>
            <CaixaMarcar
              testID="c3-aceito"
              marcada={aceito}
              onChange={setAceito}
            >
              <Text style={s.termos}>
                {t.c3.termos[0]}
                <Text style={s.link} onPress={() => abrirWeb("terminos")}>
                  {t.c3.termos[1]}
                </Text>
                {t.c3.termos[2]}
                <Text style={s.link} onPress={() => abrirWeb("privacidad")}>
                  {t.c3.termos[3]}
                </Text>
                {t.c3.termos[4]}
              </Text>
            </CaixaMarcar>
          </View>
        </ScrollView>

        <View style={s.acao}>
          {erroGeral && (
            <Text style={[s.erro, s.erroGeral]} accessibilityRole="alert">
              {erroGeral}
            </Text>
          )}
          <BotaoAcao
            testID="c3-seguir"
            titulo={t.c3.botao}
            desligado={!pronto}
            onPress={seguir}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function CartaoPapel({
  ligado,
  onPress,
  icone,
  titulo,
  apoio,
  testID,
}: {
  ligado: boolean;
  onPress: () => void;
  icone: React.ReactNode;
  titulo: string;
  apoio: string;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: ligado }}
      onPress={onPress}
      style={[s.papel, ligado && s.papelLigado]}
    >
      <View style={s.papelIcone}>{icone}</View>
      <View style={s.papelTexto}>
        <Text style={s.papelTitulo}>{titulo}</Text>
        <Text style={s.papelApoio}>{apoio}</Text>
      </View>
      <View style={[s.marca, ligado && s.marcaLigada]}>
        {ligado && (
          <Icone nome="check" tamanho={17} cor={cor.branco} traco={2.6} />
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 70 },
  titulo: { ...texto.h1, color: cor.preto },
  bloco: { marginTop: 26 },
  pergunta: {
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    color: cor.preto,
    marginBottom: 10,
  },
  campo: {
    height: 56,
    borderRadius: raio.md,
    backgroundColor: cor.cinza100,
    paddingHorizontal: 18,
    fontSize: 18,
    color: cor.preto,
  },
  campoFoco: {
    backgroundColor: cor.branco,
    borderWidth: 2,
    borderColor: cor.azul,
  },
  campoErro: { borderWidth: 2, borderColor: cor.vermelho },
  apoio: {
    ...texto.pequeno,
    fontWeight: "400",
    color: cor.cinza500,
    marginTop: 8,
  },
  erro: { color: cor.vermelho, fontWeight: "500" },
  erroGeral: { ...texto.corpo, textAlign: "center", marginBottom: espaco.s3 },
  papeis: { gap: 12 },
  papel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    height: 84,
    borderRadius: 22,
    backgroundColor: cor.cinza100,
    paddingLeft: 12,
    paddingRight: 18,
  },
  papelLigado: {
    backgroundColor: cor.azulClaro,
    borderWidth: 2.5,
    borderColor: cor.azul,
  },
  papelIcone: { width: 64, alignItems: "center", justifyContent: "center" },
  papelTexto: { flex: 1, minWidth: 0 },
  papelTitulo: {
    fontSize: 19,
    lineHeight: 23,
    fontWeight: "700",
    color: cor.preto,
  },
  papelApoio: {
    fontSize: 15,
    lineHeight: 20,
    color: cor.cinza500,
    marginTop: 3,
  },
  marca: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: cor.cinza300,
    alignItems: "center",
    justifyContent: "center",
  },
  marcaLigada: { backgroundColor: cor.azul, borderWidth: 0 },
  termos: { fontSize: 16, lineHeight: 22, color: cor.preto },
  link: { color: cor.azul, fontWeight: "700", textDecorationLine: "underline" },
  acao: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: 34,
  },
});
