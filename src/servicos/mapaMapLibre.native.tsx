// Mapa de verdade (PY-086): MapLibre + estilo vetorial do OpenFreeMap, sem chave.
// Só no dev build / loja Android (`temNativo`); mapa.tsx carrega este arquivo com
// require preguiçoso, então o Expo Go nunca avalia o módulo nativo. Na web o
// bundler pega mapaMapLibre.tsx (que não importa o MapLibre).
// Cache: só o automático do MapLibre; nada é baixado de propósito (D-058).
import {
  Camera,
  Map as MapLibreMap,
  Marker,
  type CameraRef,
  type ViewStateChangeEvent,
} from "@maplibre/maplibre-react-native";
import { useEffect, useRef } from "react";
import { StyleSheet, View, type NativeSyntheticEvent } from "react-native";

import { cor } from "@/componentes/tema";

import type { PropsMapa } from "./mapa";
import {
  deLngLat,
  ESTILO_OPENFREEMAP,
  mesmoCentro,
  ordenarMarcadores,
  paraLngLat,
} from "./mapaLogica";
import { ZOOM_MAX, ZOOM_MIN, type Coordenada } from "./mapaTiles";
import { AtribuicaoOsm, MarcadorVisual } from "./mapaVisuais";

export function MapaMapLibre({
  centro,
  zoom = 16,
  marcadores = [],
  aoMoverInicio,
  aoMoverFim,
  aoFalhar,
  style,
}: PropsMapa) {
  const camera = useRef<CameraRef>(null);
  // Onde o mapa está agora (atualizado a cada parada). Se a tela devolver esse
  // mesmo centro em `centro`, a câmera não se mexe.
  const atual = useRef<Coordenada>(centro);
  const dedo = useRef(false);
  const avisouFalha = useRef(false);

  // A tela manda o mapa para outro lugar (ex.: voltar ao GPS) mudando `centro`.
  useEffect(() => {
    const alvo = { lat: centro.lat, lng: centro.lng };
    if (mesmoCentro(alvo, atual.current)) return;
    atual.current = alvo;
    camera.current?.easeTo({ center: paraLngLat(alvo), duration: 400 });
  }, [centro.lat, centro.lng]);

  const aoComecar = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    if (!e.nativeEvent.userInteraction) return;
    dedo.current = true;
    aoMoverInicio?.();
  };

  const aoParar = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    atual.current = deLngLat(e.nativeEvent.center);
    // só avisa a tela quando foi o dedo (inclui o deslize que continua sozinho)
    if (!dedo.current && !e.nativeEvent.userInteraction) return;
    dedo.current = false;
    aoMoverFim?.(atual.current);
  };

  const aoErro = () => {
    if (avisouFalha.current) return;
    avisouFalha.current = true;
    aoFalhar?.();
  };

  return (
    <View style={[estilos.caixa, style]}>
      <MapLibreMap
        style={StyleSheet.absoluteFill}
        mapStyle={ESTILO_OPENFREEMAP}
        // A atribuição completa do estilo (OpenFreeMap, OpenMapTiles) fica no "i";
        // o "© OpenStreetMap contributors" fica sempre à vista (AtribuicaoOsm).
        attribution
        attributionPosition={{ bottom: 4, left: 4 }}
        logo={false}
        compass={false}
        scaleBar={false}
        touchRotate={false}
        touchPitch={false}
        onRegionWillChange={aoComecar}
        onRegionDidChange={aoParar}
        onDidFailLoadingMap={aoErro}
      >
        <Camera
          ref={camera}
          initialViewState={{ center: paraLngLat(centro), zoom }}
          minZoom={ZOOM_MIN}
          maxZoom={ZOOM_MAX}
        />
        {ordenarMarcadores(marcadores).map((m) => (
          <Marker
            key={m.id}
            id={m.id}
            lngLat={paraLngLat(m.coord)}
            anchor="center"
          >
            <MarcadorVisual m={m} />
          </Marker>
        ))}
      </MapLibreMap>
      <AtribuicaoOsm />
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { overflow: "hidden", backgroundColor: cor.cinza100 },
});
