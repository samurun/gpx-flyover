/** Map styles and video layouts to choose from. */

const esri = (service: string) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`;

export const MAP_STYLES = [
  {
    id: "satellite",
    tiles: esri("World_Imagery"),
    maxzoom: 17,
    route: "#ffffff",
    credit: "Imagery © Esri, Maxar, Earthstar Geographics",
  },
  {
    id: "topo",
    tiles: esri("World_Topo_Map"),
    maxzoom: 17,
    route: "#3a3a3c",
    credit: "Map © Esri and contributors",
  },
  {
    id: "dark",
    tiles: esri("Canvas/World_Dark_Gray_Base"),
    maxzoom: 16,
    route: "#ffffff",
    credit: "Map © Esri and contributors",
  },
  {
    id: "light",
    tiles: esri("Canvas/World_Light_Gray_Base"),
    maxzoom: 16,
    route: "#3a3a3c",
    credit: "Map © Esri and contributors",
  },
] as const;

export const FRAMES = ["full", "split", "card"] as const;

export type MapStyle = (typeof MAP_STYLES)[number]["id"];
export type Frame = (typeof FRAMES)[number];
