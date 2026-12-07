// V2–V6 · câmera com moldura, prévia [Usar esta]/[Repetir] e o [Enviar] do último passo
// (spec V; D-080, D-081). Só câmera, nunca galeria. Uma tela para as cinco peças, para o
// reenvio da V7 e para as trocas de carro (V5) e de foto (V6) — componentes/cadastro/fotos.ts.
import { useQuery } from "@tanstack/react-query";
import { type Href, Redirect, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Image,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import { rpc } from "@/api/rpc";
import type { EstadoAtual, Papel, Peca, Verificacao } from "@/api/tipos";
import { ROTA_DA_PECA } from "@/estado/verificacao";
import { lerVerificacaoLocal } from "@/local/verificacao";
import {
  CameraView,
  cameraDisponivel,
  lerPermissaoCamera,
  type PermCamera,
  pedirPermissaoCamera,
  prepararFoto,
} from "@/servicos/camera";
import { registrarEvento } from "@/servicos/eventos";
import {
  enviarFotos,
  fotoLocal,
  guardarFoto,
} from "@/servicos/fotosVerificacao";
import { placa as placaExibida } from "@/textos/formato";
import { t } from "@/textos/es";

import { BotaoAcao } from "../BotaoAcao";
import { BotaoVoltar } from "../BotaoVoltar";
import { EstadoTela } from "../EstadoTela";
import { cor, espaco, raio, texto } from "../tema";
import { AvisoCamera } from "./AvisoCamera";
import {
  type ContextoFoto,
  contextoFoto,
  desfechoEnvio,
  destinoDepoisDoEnvio,
  ENVIADO_MS,
  type FalhaEnvio,
  textoFalha,
} from "./fotos";
import { MaoGesto } from "./MaoGesto";
import { Moldura } from "./Moldura";

type Fase =
  | { tipo: "camera" }
  | { tipo: "previa"; uri: string; salva: boolean }
  | { tipo: "enviando"; n: number; total: number }
  | { tipo: "enviado" };

const FRONTAL: Peca[] = ["selfie", "perfil"];
const TELA: Record<Peca, string> = {
  cedula: "V2",
  selfie: "V3",
  licencia: "V4",
  carro: "V5",
  perfil: "V6",
};

export function TelaFoto({ peca }: { peca: Peca }) {
  const estado = useEstado().data;
  const local = useQuery({
    queryKey: ["verificacaoLocal"],
    queryFn: lerVerificacaoLocal,
    staleTime: Infinity,
  }).data;
  // Enviando/enviado: o estado muda por baixo (en_revision), mas a tela fica até o fim.
  const [ocupado, setOcupado] = useState(false);
  const papel = estado?.usuario.papel ?? null;
  const ctx =
    estado && papel ? contextoFoto(estado.verificacao, papel, peca) : null;
  const v = ctx?.v ?? null;

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: TELA[peca], acao: "vista" });
  }, [peca]);

  // Troca de carro ou de foto: abre a verificação no servidor ao entrar (e uma nova tentativa
  // depois de recusada, pelo [Tomar otra foto]/[Tomar otra]).
  const precisaAbrir =
    !!ctx &&
    (ctx.modo === "trocaCarro" || ctx.modo === "trocaPerfil") &&
    !ocupado &&
    (!v || v.estado === "rechazada");
  const abertura = useQuery({
    queryKey: ["abrirVerificacao", ctx?.tipo, v?.id ?? null, v?.estado],
    enabled: precisaAbrir,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    queryFn: async () => {
      const r = await rpc.iniciarVerificacao(ctx!.tipo);
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      if (!r.ok) throw new Error(r.erro);
      return r.verificacao.id;
    },
  });

  if (!estado || !papel || !ctx) return <EstadoTela tipo="carregando" escuro />;
  if (precisaAbrir && abertura.isError)
    return (
      <EstadoTela
        tipo={abertura.error instanceof ErroSemSinal ? "semSinal" : "erro"}
        escuro
        acao={{
          titulo: t.verificacao.v1.reintentar,
          onPress: () => abertura.refetch(),
        }}
      />
    );
  if (precisaAbrir || !v) return <EstadoTela tipo="carregando" escuro />;
  // Já enviada ou decidida (outro aparelho, ou o estado mudou): a tela do estado real.
  if (v.estado !== "rascunho" && !ocupado) return <Redirect href="/" />;

  return (
    <Camera
      key={`${v.id}/${peca}`}
      peca={peca}
      ctx={ctx}
      v={v}
      estado={estado}
      papel={papel}
      envioPendente={local?.envioPendente === v.id}
      aoOcupar={setOcupado}
    />
  );
}

function Camera({
  peca,
  ctx,
  v,
  estado,
  papel,
  envioPendente,
  aoOcupar,
}: {
  peca: Peca;
  ctx: ContextoFoto;
  v: Verificacao;
  estado: EstadoAtual;
  papel: Papel;
  envioPendente: boolean;
  aoOcupar: (ocupado: boolean) => void;
}) {
  const ultima = ctx.proxima === null;
  // Foto já tirada desta peça (voltou um passo, ou reabriu o app): começa na prévia.
  // Envio que não terminou (rotaPara → V6): prévia com "Sin señal…" e [Enviar].
  const [fase, setFaseLocal] = useState<Fase>(() => {
    const uri = fotoLocal(v.id, peca);
    return uri ? { tipo: "previa", uri, salva: true } : { tipo: "camera" };
  });
  const [falha, setFalha] = useState<FalhaEnvio | null>(
    envioPendente && ultima ? "semSinal" : null,
  );
  const [perm, setPerm] = useState<PermCamera | null>(null);
  const [naoAbre, setNaoAbre] = useState(!cameraDisponivel);
  const [tentativaCamera, setTentativaCamera] = useState(0);
  // Novas tentativas sozinhas depois de um erro ao abrir (zera no [Reintentar]).
  const [automaticas, setAutomaticas] = useState(0);
  const [pronta, setPronta] = useState(false);
  const [tirando, setTirando] = useState(false);
  const [quadro, setQuadro] = useState({ w: 0, h: 0 });
  const camera = useRef<CameraView>(null);
  const ocupado = fase.tipo === "enviando" || fase.tipo === "enviado";

  function setFase(f: Fase) {
    setFaseLocal(f);
    aoOcupar(f.tipo === "enviando" || f.tipo === "enviado");
  }

  // A permissão é relida ao voltar dos ajustes (spec V1).
  useEffect(() => {
    const ler = () => void lerPermissaoCamera().then(setPerm);
    ler();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") ler();
    });
    return () => sub.remove();
  }, []);

  const chofer = papel === "chofer";
  const variante = chofer ? "chofer" : "primario";

  function voltar() {
    if (router.canGoBack()) router.back();
    else router.replace(ctx.voltar as Href);
  }

  async function tomar() {
    if (!camera.current || tirando) return;
    setTirando(true);
    try {
      const foto = await camera.current.takePictureAsync({ quality: 0.9 });
      const uri = await prepararFoto(foto);
      setFalha(null);
      setFase({ tipo: "previa", uri, salva: false });
    } catch {
      setNaoAbre(true);
    } finally {
      setTirando(false);
    }
  }

  async function guardar(): Promise<boolean> {
    if (fase.tipo !== "previa") return false;
    if (!fase.salva) {
      const uri = await guardarFoto(v.id, peca, fase.uri);
      setFase({ tipo: "previa", uri, salva: true });
    }
    return true;
  }

  async function usarEsta() {
    if (!(await guardar()) || !ctx?.proxima) return;
    router.push(ROTA_DA_PECA[ctx.proxima] as Href);
  }

  async function enviar() {
    if (!(await guardar())) return;
    const previa = fase;
    setFalha(null);
    setFase({ tipo: "enviando", n: 0, total: 1 });
    const r = await enviarFotos(v, (n, total) =>
      setFase({ tipo: "enviando", n, total }),
    );
    const d = desfechoEnvio(r);
    if (d.tipo === "enviado") {
      setFase({ tipo: "enviado" });
      setTimeout(() => {
        // Trocas de carro e de foto voltam à C6 ou à CH1 de onde vieram.
        const troca = ctx.modo === "trocaCarro" || ctx.modo === "trocaPerfil";
        if (troca && router.canGoBack()) router.back();
        else router.replace(destinoDepoisDoEnvio(ctx.modo) as Href);
      }, ENVIADO_MS);
    } else if (d.tipo === "falhou") {
      setFase(previa);
      setFalha(d.falha);
    } else if (d.tipo === "refazer") {
      router.replace(ROTA_DA_PECA[d.peca] as Href);
    } else {
      router.replace("/");
    }
  }

  // ── Textos de cima ─────────────────────────────────────────────────────────
  const tv = t.verificacao;
  const placa =
    ctx.modo === "trocaCarro"
      ? estado.verificacao.carro_pendente?.placa
      : estado.carro?.placa;
  const titulo = {
    cedula: tv.v2.titulo,
    selfie: tv.v3.titulo,
    licencia: tv.v4.titulo,
    carro: tv.v5.titulo,
    perfil: tv.v6.titulo,
  }[peca];
  const instrucao = {
    cedula: tv.v2.instrucao,
    selfie: tv.v3.instrucao(v.gesto ?? "dos"),
    licencia: tv.v4.instrucao,
    carro: tv.v5.instrucao(placa ? placaExibida(placa) : ""),
    perfil: tv.v6.instrucao,
  }[peca];

  // ── Enviando / enviado ─────────────────────────────────────────────────────
  if (fase.tipo === "enviando" || fase.tipo === "enviado") {
    const enviado = fase.tipo === "enviado";
    return (
      <SafeAreaView style={[s.tela, s.centro]}>
        {enviado ? (
          <Text style={s.grande} accessibilityRole="alert">
            {tv.v6.enviado}
          </Text>
        ) : (
          <View style={s.envio}>
            <Text style={s.grande}>{tv.v6.enviando}</Text>
            <View style={s.barra}>
              <View
                style={[
                  s.barraCheia,
                  chofer && { backgroundColor: cor.amarelo },
                  { width: `${(100 * fase.n) / Math.max(1, fase.total)}%` },
                ]}
              />
            </View>
            <Text style={s.apoio}>{tv.v6.progresso(fase.n, fase.total)}</Text>
            <ActivityIndicator color={cor.branco} />
          </View>
        )}
      </SafeAreaView>
    );
  }

  const precisaPermissao = fase.tipo === "camera" && perm !== "concedida";

  return (
    <View style={s.tela}>
      {/* Câmera ou prévia, ocupando a tela */}
      <View
        style={StyleSheet.absoluteFill}
        onLayout={(e) =>
          setQuadro({
            w: e.nativeEvent.layout.width,
            h: e.nativeEvent.layout.height,
          })
        }
      >
        {fase.tipo === "previa" ? (
          <Image
            source={{ uri: fase.uri }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : perm === "concedida" && !naoAbre ? (
          <>
            <CameraView
              key={tentativaCamera}
              ref={camera}
              style={StyleSheet.absoluteFill}
              facing={FRONTAL.includes(peca) ? "front" : "back"}
              mirror={false}
              animateShutter={false}
              onCameraReady={() => setPronta(true)}
              onMountError={() => {
                // A câmera da tela anterior pode ainda estar sendo solta: duas novas
                // tentativas sozinhas antes do "No pudimos abrir la cámara".
                if (automaticas < 2)
                  setTimeout(() => {
                    setAutomaticas((n) => n + 1);
                    setTentativaCamera((n) => n + 1);
                  }, 800);
                else setNaoAbre(true);
              }}
            />
            <Moldura peca={peca} largura={quadro.w} altura={quadro.h} />
          </>
        ) : null}
      </View>

      <SafeAreaView style={s.camadas} pointerEvents="box-none">
        <View style={s.topo}>
          <View style={s.linhaTopo}>
            {!ocupado && <BotaoVoltar escuro onPress={voltar} />}
            {ctx.indicador && (
              <Text style={s.indicador} testID="v-indicador">
                {tv.indicador(ctx.indicador.n, ctx.indicador.total)}
              </Text>
            )}
          </View>
          <Text style={s.titulo}>{titulo}</Text>
          <View style={s.linhaInstrucao}>
            <Text style={s.instrucao}>{instrucao}</Text>
            {peca === "selfie" && v.gesto && (
              <View style={s.mao}>
                <MaoGesto gesto={v.gesto} tamanho={56} fundo={cor.noite3} />
              </View>
            )}
          </View>
          {peca === "perfil" && <Text style={s.apoio}>{tv.v6.apoio}</Text>}
          {peca === "carro" && ctx.modo !== "trocaCarro" && (
            <Text
              style={s.link}
              onPress={() => router.push("/carro")}
              testID="v5-corrigir"
            >
              {tv.v5.corrigirPlaca}
            </Text>
          )}
        </View>

        <View style={s.base}>
          {precisaPermissao || naoAbre ? (
            <View style={s.aviso}>
              <AvisoCamera
                tipo={
                  naoAbre ? "naoAbre" : perm === "negada" ? "negada" : "pedir"
                }
                escuro
                variante={variante}
                aoPermitir={async () => setPerm(await pedirPermissaoCamera())}
                aoReintentar={() => {
                  setNaoAbre(!cameraDisponivel);
                  setAutomaticas(0);
                  setPronta(false);
                  setTentativaCamera((n) => n + 1);
                }}
              />
            </View>
          ) : fase.tipo === "camera" ? (
            <BotaoAcao
              testID="v-tomar"
              titulo={tv.tomarFoto}
              variante={variante}
              local
              desligado={!pronta || tirando}
              onPress={tomar}
            />
          ) : (
            <View style={s.botoes}>
              {falha && (
                <Text style={s.falha} accessibilityRole="alert">
                  {textoFalha(falha)}
                </Text>
              )}
              {ultima ? (
                <BotaoAcao
                  testID="v-enviar"
                  titulo={tv.enviar}
                  variante={variante}
                  escuro
                  avisoSemSinal={tv.v6.semSinal}
                  onPress={enviar}
                />
              ) : (
                <BotaoAcao
                  testID="v-usar"
                  titulo={tv.usarEsta}
                  variante={variante}
                  local
                  onPress={usarEsta}
                />
              )}
              <BotaoAcao
                testID="v-repetir"
                titulo={tv.repetir}
                variante="secundarioChofer"
                local
                onPress={() => {
                  setFalha(null);
                  setPronta(false);
                  setFase({ tipo: "camera" });
                }}
              />
            </View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  centro: { alignItems: "center", justifyContent: "center", padding: 32 },
  camadas: { flex: 1, justifyContent: "space-between" },
  topo: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: espaco.s4,
    backgroundColor: "rgba(22,24,29,0.72)",
  },
  linhaTopo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  indicador: {
    ...texto.pequeno,
    color: cor.branco,
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: raio.pill,
    overflow: "hidden",
  },
  titulo: { ...texto.h3, color: cor.noiteTexto2, marginTop: espaco.s3 },
  linhaInstrucao: {
    flexDirection: "row",
    alignItems: "center",
    gap: espaco.s3,
    marginTop: espaco.s1,
  },
  instrucao: {
    flex: 1,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    color: cor.branco,
  },
  mao: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: cor.noite3,
    alignItems: "center",
    justifyContent: "center",
  },
  apoio: { ...texto.corpo, color: cor.noiteTexto2, marginTop: espaco.s2 },
  link: {
    ...texto.corpo,
    color: cor.amarelo,
    fontWeight: "600",
    textDecorationLine: "underline",
    marginTop: espaco.s3,
  },
  base: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s4,
    paddingBottom: 34,
    backgroundColor: "rgba(22,24,29,0.72)",
  },
  aviso: { paddingVertical: espaco.s2 },
  botoes: { gap: espaco.s3 },
  falha: {
    ...texto.corpo,
    color: cor.branco,
    fontWeight: "600",
    textAlign: "center",
  },
  grande: {
    ...texto.h2,
    color: cor.branco,
    textAlign: "center",
  },
  envio: { alignSelf: "stretch", gap: espaco.s4, alignItems: "center" },
  barra: {
    alignSelf: "stretch",
    height: 10,
    borderRadius: 5,
    backgroundColor: cor.noite3,
    overflow: "hidden",
  },
  barraCheia: { height: 10, backgroundColor: cor.azul },
});
