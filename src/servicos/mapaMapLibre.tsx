// Web: não há MapLibre nativo. Este arquivo existe só para a web (e o typecheck)
// não importarem @maplibre/maplibre-react-native; no Android/iOS o bundler usa
// mapaMapLibre.native.tsx. Na web `temNativo` é false e mapa.tsx nem chega aqui;
// se chegar, cai no mapa de reserva.
export { MapaReserva as MapaMapLibre } from "./mapaReserva";
