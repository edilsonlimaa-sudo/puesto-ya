// C1 · Tu número (spec C1; tela c1-tu-numero.png).
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { pedirCodigo } from "@/api/codigo";
import { useConfig } from "@/api/consultas";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { Logo } from "@/componentes/Logo";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import {
  avisoNumero,
  digitosNacionais,
  formatarDigitando,
  mensagemPedido,
  normalizarTelefone,
  numeroPronto,
} from "@/estado/login";
import { useLocal } from "@/estado/store";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

export default function C1() {
  const config = useConfig();
  const canal = config.data?.config.otp_canal ?? "sms";
  const definirPedido = useLocal((s) => s.definirPedidoCodigo);
  const [digitos, setDigitos] = useState("");
  const [saiu, setSaiu] = useState(false);
  const [focado, setFocado] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: "C1", acao: "vista" });
  }, []);

  const aviso = erro ?? avisoNumero(digitos, saiu);

  async function pedir() {
    const tel = normalizarTelefone(digitos);
    if (!tel.ok) return;
    setErro(null);
    const r = await pedirCodigo(tel.e164);
    if (!r.ok) {
      setErro(mensagemPedido(r.erro));
      return;
    }
    definirPedido({ e164: tel.e164, canal: r.canal, em: Date.now() });
    void registrarEvento("cadastro_passo", { tela: "C1", acao: "completa" });
    router.push("/codigo");
  }

  return (
    <SafeAreaView style={s.tela}>
      <KeyboardAvoidingView
        style={s.corpo}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.topo}>
          <Logo />
          <Text style={s.titulo}>{t.c1.titulo}</Text>
          <Text style={s.subtitulo}>{t.c1.subtitulo(canal)}</Text>

          <View style={s.linha}>
            <View style={[s.campo, s.prefixo]}>
              <Text style={s.prefixoTexto}>{t.c1.prefixo}</Text>
            </View>
            <TextInput
              testID="c1-numero"
              style={[
                s.campo,
                s.numero,
                focado && s.campoFoco,
                aviso !== null && s.campoErro,
              ]}
              value={formatarDigitando(digitos)}
              onChangeText={(v) => {
                setDigitos(digitosNacionais(v));
                setErro(null);
              }}
              onFocus={() => setFocado(true)}
              onBlur={() => {
                setFocado(false);
                setSaiu(true);
              }}
              placeholder={t.c1.placeholder}
              placeholderTextColor={cor.cinza300}
              keyboardType="number-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              autoFocus
            />
          </View>
          {aviso && (
            <Text style={s.aviso} accessibilityRole="alert">
              {aviso}
            </Text>
          )}
        </View>

        <BotaoAcao
          testID="c1-recibir"
          titulo={t.c1.botao}
          tituloOcupado={t.c1.enviando}
          desligado={!numeroPronto(digitos)}
          onPress={pedir}
          estilo={s.acao}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  corpo: { flex: 1, paddingHorizontal: espaco.margem },
  topo: { flex: 1, paddingTop: 50 },
  titulo: { ...texto.h1, color: cor.preto, marginTop: 44 },
  subtitulo: { ...texto.lead, color: cor.cinza500, marginTop: espaco.s2 },
  linha: { flexDirection: "row", gap: 10, marginTop: espaco.s8 },
  campo: {
    height: 56,
    borderRadius: raio.md,
    backgroundColor: cor.cinza100,
    paddingHorizontal: 18,
  },
  prefixo: { width: 82, alignItems: "center", justifyContent: "center" },
  prefixoTexto: { fontSize: 22, fontWeight: "600", color: cor.preto },
  numero: { flex: 1, minWidth: 0, fontSize: 22, color: cor.preto },
  campoFoco: {
    backgroundColor: cor.branco,
    borderWidth: 2,
    borderColor: cor.azul,
  },
  campoErro: { borderWidth: 2, borderColor: cor.vermelho },
  aviso: {
    ...texto.corpo,
    color: cor.vermelho,
    fontWeight: "500",
    marginTop: espaco.s3,
  },
  acao: { paddingBottom: espaco.s6 },
});
