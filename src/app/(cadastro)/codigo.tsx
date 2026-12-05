// C2 · El código (spec C2; tela c2-el-codigo.png).
// Ao verificar, a sessão nasce e a GuardaRota leva à tela certa (C3, C4, C5, P1, CH1, C8).
import * as Device from "expo-device";
import { Redirect, router } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { pedirCodigo, verificarCodigo } from "@/api/codigo";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { cor, espaco, texto } from "@/componentes/tema";
import {
  type Canal,
  linkReenvio,
  MAX_ERROS,
  mensagemPedido,
  motivoFalha,
} from "@/estado/login";
import { useLocal } from "@/estado/store";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

const CAIXAS = 6;

function useSegundosDesde(em: number | undefined): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return em ? Math.max(0, Math.floor((agora - em) / 1000)) : 0;
}

export default function C2() {
  const pedido = useLocal((s) => s.pedidoCodigo);
  const definirPedido = useLocal((s) => s.definirPedidoCodigo);
  const segundos = useSegundosDesde(pedido?.em);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const [codigo, setCodigo] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [erros, setErros] = useState(0);
  const [mensagem, setMensagem] = useState<string | null>(null);

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: "C2", acao: "vista" });
  }, []);

  // App reaberto na C2 sem o pedido em memória: volta à C1.
  if (!pedido) return <Redirect href="/numero" />;
  const { e164, canal } = pedido;
  const link = linkReenvio(canal, segundos, erros);
  const bloqueado = erros >= MAX_ERROS;

  async function reenviar(novoCanal: Canal, aviso: string | null = null) {
    setReenviando(true);
    const r = await pedirCodigo(e164, novoCanal);
    setReenviando(false);
    if (!r.ok) {
      setMensagem(mensagemPedido(r.erro));
      return;
    }
    definirPedido({ e164, canal: r.canal, em: Date.now() });
    setErros(0);
    setCodigo("");
    setMensagem(aviso);
    campo.current?.focus();
  }

  async function verificar(digitado: string) {
    setVerificando(true);
    setMensagem(null);
    const r = await verificarCodigo(e164, digitado);
    const base = { canal, segundos_desde_pedido: segundos };
    if (r.ok) {
      void registrarEvento("otp_verificado", { ...base, ok: true });
      void registrarEvento("cadastro_passo", { tela: "C2", acao: "completa" });
      void registrarEvento("modelo_celular", {
        fabricante: Device.manufacturer,
        modelo: Device.modelName,
        android: Device.osVersion,
      });
      // Sem limpar o pedido: a C2 ficaria sem ele e voltaria à C1 antes da GuardaRota.
      return; // a GuardaRota troca de tela quando a sessão chega
    }
    setVerificando(false);
    setCodigo("");
    if (r.erro === "semSinal") {
      setMensagem(t.geral.semSinal);
      return;
    }
    if (r.erro === "servidor") {
      setMensagem(t.geral.erroServidor);
      return;
    }
    const motivo = motivoFalha(segundos);
    void registrarEvento("otp_verificado", {
      ...base,
      ok: false,
      motivo_erro: motivo,
    });
    if (motivo === "vencido") {
      setMensagem(t.c2.vencido);
      await reenviar(canal, t.c2.vencido);
      return;
    }
    const n = erros + 1;
    setErros(n);
    setMensagem(n >= MAX_ERROS ? t.c2.tentativas : t.c2.errado);
  }

  function digitar(v: string) {
    const d = v.replace(/\D/g, "").slice(0, CAIXAS);
    setCodigo(d);
    if (d.length > 0) setMensagem(null);
    if (d.length === CAIXAS) void verificar(d);
  }

  const ocupado = verificando || reenviando;

  return (
    <SafeAreaView style={s.tela}>
      <View style={s.corpo}>
        <BotaoVoltar onPress={() => router.replace("/numero")} />
        <Text style={s.titulo}>{t.c2.titulo}</Text>
        <Text style={s.subtitulo}>{t.c2.subtitulo(canal, e164)}</Text>

        <Pressable
          style={s.caixas}
          onPress={() => campo.current?.focus()}
          accessibilityLabel={t.c2.titulo}
        >
          {Array.from({ length: CAIXAS }, (_, i) => {
            const atual = !ocupado && !bloqueado && i === codigo.length;
            return (
              <View key={i} style={[s.caixa, atual && s.caixaAtual]}>
                <Text style={s.digito}>{codigo[i] ?? ""}</Text>
              </View>
            );
          })}
          {/* Campo de verdade, invisível: recebe o teclado e o preenchimento automático. */}
          <TextInput
            ref={campo}
            testID="c2-codigo"
            style={s.campoInvisivel}
            value={codigo}
            onChangeText={digitar}
            editable={!ocupado && !bloqueado}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            maxLength={CAIXAS}
            autoFocus
            caretHidden
          />
        </Pressable>

        {verificando && (
          <View style={s.estado}>
            <ActivityIndicator color={cor.azul} />
            <Text style={s.estadoTexto}>{t.c2.verificando}</Text>
          </View>
        )}
        {mensagem && !verificando && (
          <Text style={s.mensagem} accessibilityRole="alert">
            {mensagem}
          </Text>
        )}

        <View style={s.links}>
          {link && (
            <Pressable
              testID="c2-reenviar"
              disabled={ocupado}
              onPress={() => reenviar(link === "porSms" ? "sms" : canal)}
              style={({ pressed }) => [
                s.link,
                (pressed || ocupado) && s.apertado,
              ]}
            >
              <Text style={s.linkTexto}>
                {link === "porSms" ? t.c2.reenviarPorSms : t.c2.reenviar}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => router.replace("/numero")}
            style={({ pressed }) => [s.link, pressed && s.apertado]}
          >
            <Text style={[s.linkTexto, s.linkCinza]}>{t.c2.cambiarNumero}</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  corpo: { flex: 1, paddingHorizontal: espaco.margem, paddingTop: 32 },
  titulo: { ...texto.h1, color: cor.preto, marginTop: 28 },
  subtitulo: { ...texto.lead, color: cor.cinza500, marginTop: espaco.s2 },
  caixas: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: espaco.s8,
  },
  caixa: {
    width: 50,
    height: 64,
    borderRadius: 14,
    backgroundColor: cor.cinza100,
    alignItems: "center",
    justifyContent: "center",
  },
  caixaAtual: {
    backgroundColor: cor.branco,
    borderWidth: 2,
    borderColor: cor.azul,
  },
  digito: { fontSize: 28, fontWeight: "600", color: cor.preto },
  campoInvisivel: {
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
    opacity: 0.01,
    color: "transparent",
  },
  estado: {
    flexDirection: "row",
    alignItems: "center",
    gap: espaco.s2,
    marginTop: espaco.s4,
  },
  estadoTexto: { ...texto.corpo, color: cor.cinza500 },
  mensagem: {
    ...texto.corpo,
    color: cor.vermelho,
    fontWeight: "500",
    marginTop: espaco.s4,
  },
  links: { marginTop: espaco.s6, gap: espaco.s1 },
  link: { minHeight: 48, justifyContent: "center" },
  linkTexto: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: "700",
    color: cor.azul,
  },
  linkCinza: { color: cor.preto, fontWeight: "600" },
  apertado: { opacity: 0.6 },
});
