// Cartão de carro da P3 (kit v4 `.pc`; p3-carros.png): letreiro → ponta, distância,
// carro, puestos desenhados e [Apartar]. Saindo: cinza, com o motivo no lugar do botão.
// Sinais de confiança: "★ 4,8" ao lado do carro (D-047, só com 5+ notas) e "32 viajes en
// Puesto Ya" embaixo (D-083); não mudam a ordem. Sem foto e sem
// nome do chofer (D-081).
// D-100: tocar no cartão (fora do [Apartar]) põe o carro em foco no mapa; o cartão em
// foco ganha borda preta e a distância numa pílula preta, igual à do mapa.
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { CarroLista } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { aDistancia, metros } from "@/textos/formato";
import { t } from "@/textos/es";

import { cor } from "../tema";
import { estrelasCarro, linhaSinais, linhaViagens } from "./confianca";
import { nomeCarro } from "./p3";

const tx = t.pasajero.p3;

export function LetreroPequeno({
  origem,
  destino,
  apagado,
}: {
  origem: string;
  destino: string;
  apagado?: boolean;
}) {
  return (
    <View style={[s.letrero, apagado && s.letreroApagado]}>
      <Text
        style={[s.letreroTexto, apagado && s.textoApagado]}
        numberOfLines={1}
      >
        {origem.toUpperCase()} → {destino.toUpperCase()}
      </Text>
    </View>
  );
}

function Puestos({ n, apagado }: { n: number; apagado?: boolean }) {
  return (
    <View style={s.puestos}>
      {Array.from({ length: Math.min(n, 6) }, (_, i) => (
        <View key={i} style={[s.assento, apagado && s.assentoApagado]} />
      ))}
      <Text style={[s.puestosTexto, n > 0 && s.puestosComAssento]}>
        {tx.puestos(n)}
      </Text>
    </View>
  );
}

/** P3: linha pequena "32 viajes en Puesto Ya" (D-083); com 0, nada. */
function Viagens({ carro }: { carro: Pick<CarroLista, "viagens"> }) {
  const texto = linhaViagens(carro);
  if (!texto) return null;
  return (
    <Text style={s.viagens} numberOfLines={1} testID="sinal-viagens">
      {texto}
    </Text>
  );
}

/**
 * P4 (próximo carro) e P5: "★ 4,8 · 32 viajes en Puesto Ya" (D-047, D-083). Sem nota e
 * com 0 viagens, nada.
 */
export function Sinais({
  carro,
  escuro,
}: {
  carro: Pick<CarroLista, "viagens" | "calificacao">;
  escuro?: boolean;
}) {
  const texto = linhaSinais(carro);
  if (!texto) return null;
  return (
    <Text
      style={[s.viagens, escuro && s.viagensEscuro]}
      numberOfLines={1}
      testID="sinal-viagens"
    >
      {texto}
    </Text>
  );
}

/** "Viene hacia ti" em verde; "Va en otra dirección" / "Está parado" em cinza (D-075). */
function Direcao({ direcao }: { direcao: CarroLista["direcao"] }) {
  const vem = direcao === "vem";
  return (
    <View style={s.direcao} testID={`p3-direcao-${direcao}`}>
      <View style={[s.direcaoPonto, vem && s.direcaoPontoVem]} />
      <Text style={[s.direcaoTexto, vem && s.direcaoTextoVem]}>
        {tx.direcao[direcao] ?? tx.direcao.outra}
      </Text>
    </View>
  );
}

export function CartaoCarro({
  carro,
  motivo,
  onApartar,
  desligado,
  focado,
  onFocar,
}: {
  carro: CarroLista;
  /** texto do cartão cinza; sem ele, o cartão tem [Apartar] */
  motivo?: string;
  onApartar?: () => unknown;
  desligado?: boolean;
  /** D-100: este carro está em foco no mapa */
  focado?: boolean;
  /** D-100: toque no cartão (o [Apartar] continua com o toque dele) */
  onFocar?: () => void;
}) {
  const saindo = motivo !== undefined;
  // a menos de 150 m não dá para apartar: ela sai a sacar la mano (D-030, D-075)
  const llegando = !saindo && carro.perto;
  const estrelas = estrelasCarro(carro);
  const emFoco = !!focado && !saindo;
  return (
    <Pressable
      // o cartão inteiro não vira um item só no TalkBack: o [Apartar] continua alcançável
      accessible={false}
      disabled={saindo || !onFocar}
      onPress={onFocar}
      style={[
        s.cartao,
        saindo && s.cartaoSaindo,
        llegando && s.cartaoLlegando,
        // só a cor e a espessura com o padding compensado: a altura não muda
        emFoco && s.cartaoFoco,
      ]}
      testID={`p3-carro-${carro.chofer_id}`}
    >
      <View style={[s.linha, saindo && s.apagado]}>
        <LetreroPequeno
          origem={carro.ponta_origem}
          destino={carro.ponta_destino}
          apagado={saindo}
        />
        {emFoco ? (
          <View style={s.distanciaFoco} testID={`p3-foco-${carro.chofer_id}`}>
            {/* o mesmo texto da pílula do mapa ("500 m") */}
            <Text style={s.distanciaFocoTexto}>
              {metros(carro.distancia_m)}
            </Text>
          </View>
        ) : (
          <Text style={s.distancia}>{aDistancia(carro.distancia_m)}</Text>
        )}
      </View>
      {!saindo && !llegando && (
        <View style={s.linhaDirecao}>
          <Direcao direcao={carro.direcao} />
        </View>
      )}
      <View style={[s.linha, s.linha2]}>
        <View style={[s.carro, saindo && s.apagado]}>
          <Text style={s.nome} numberOfLines={1}>
            {nomeCarro(carro)}
            {estrelas && (
              <Text style={s.estrelas} testID="sinal-estrelas">
                {"  "}
                {estrelas}
              </Text>
            )}
          </Text>
          <Viagens carro={carro} />
          <Puestos n={carro.livres} apagado={saindo} />
        </View>
        {saindo ? (
          <View style={s.motivo}>
            <Text style={s.motivoTexto}>{motivo}</Text>
          </View>
        ) : llegando ? null : (
          <BotaoAcao
            testID={`p3-apartar-${carro.chofer_id}`}
            titulo={tx.apartar}
            onPress={() => onApartar?.()}
            desligado={desligado}
            avisoSemSinal={null}
            estilo={s.apartar}
          />
        )}
      </View>
      {llegando && (
        <Text style={s.llegando} testID={`p3-llegando-${carro.chofer_id}`}>
          {tx.llegando}
        </Text>
      )}
    </Pressable>
  );
}

export function CartaoEsqueleto() {
  return (
    <View style={[s.cartao, s.esqueleto]}>
      <View style={s.linha}>
        <View style={[s.barra, { width: 170, height: 26 }]} />
        <View style={[s.barra, { width: 70, height: 20 }]} />
      </View>
      <View style={[s.linha, s.linha2]}>
        <View>
          <View style={[s.barra, { width: 120, height: 20 }]} />
          <View style={[s.barra, { width: 90, height: 14, marginTop: 8 }]} />
        </View>
        <View style={[s.barra, { width: 112, height: 50, borderRadius: 16 }]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cartao: {
    backgroundColor: cor.branco,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: cor.cinza200,
    paddingVertical: 11,
    paddingLeft: 14,
    paddingRight: 12,
  },
  cartaoSaindo: { backgroundColor: cor.cinza100, borderColor: cor.cinza100 },
  cartaoLlegando: { borderColor: cor.verde },
  // D-100: borda de 3 px com o padding 1,5 px menor; a folha não muda de altura
  cartaoFoco: {
    borderColor: cor.preto,
    borderWidth: 3,
    paddingVertical: 9.5,
    paddingLeft: 12.5,
    paddingRight: 10.5,
  },
  distanciaFoco: {
    backgroundColor: cor.preto,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  distanciaFocoTexto: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    color: cor.branco,
  },
  linhaDirecao: { marginTop: 6 },
  direcao: { flexDirection: "row", alignItems: "center", gap: 6 },
  direcaoPonto: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: cor.cinza300,
  },
  direcaoPontoVem: { backgroundColor: cor.verde },
  direcaoTexto: { fontSize: 15, fontWeight: "600", color: cor.cinza500 },
  direcaoTextoVem: { color: cor.verde, fontWeight: "700" },
  llegando: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
    color: cor.verde,
  },
  esqueleto: { borderColor: cor.cinza100 },
  barra: { backgroundColor: cor.cinza100, borderRadius: 8 },
  linha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  linha2: { marginTop: 7 },
  apagado: { opacity: 0.45 },
  letrero: {
    flexShrink: 1,
    backgroundColor: cor.amarelo,
    borderRadius: 7,
    borderWidth: 1.2,
    borderColor: "#9C7C00", // --amarelo-linha do kit
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  letreroApagado: { backgroundColor: cor.cinza200, borderColor: cor.cinza500 },
  letreroTexto: {
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.3,
    color: cor.preto,
  },
  textoApagado: { color: cor.cinza700 },
  distancia: {
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: -0.2,
    color: cor.preto,
  },
  carro: { flexShrink: 1 },
  nome: { fontSize: 18, lineHeight: 22, fontWeight: "700", color: cor.preto },
  viagens: { fontSize: 14, color: cor.cinza500, marginTop: 2 },
  viagensEscuro: { fontSize: 16, color: cor.noiteTexto2, marginTop: 4 },
  estrelas: { fontSize: 16, fontWeight: "700", color: cor.preto },
  puestos: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  assento: {
    width: 12,
    height: 14,
    borderRadius: 3.5,
    backgroundColor: cor.azul,
  },
  assentoApagado: { backgroundColor: cor.cinza500 },
  puestosTexto: { fontSize: 15, fontWeight: "500", color: cor.cinza500 },
  puestosComAssento: { marginLeft: 6 },
  apartar: { width: 120 },
  motivo: {
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: cor.cinza200,
    justifyContent: "center",
  },
  motivoTexto: { fontSize: 16, fontWeight: "700", color: cor.cinza700 },
});
