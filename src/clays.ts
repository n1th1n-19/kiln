type Colour = readonly [number, number, number];

export interface Clay {
  name: string;
  /** Shown on its button. */
  css: string;
  wet: Colour;
  fired: Colour;
  /** Recordings of real pots, by the MIDI note each one rings. */
  hits: readonly number[];
}

export interface Glaze {
  name: string;
  css: string;
  colour: Colour;
  /** What it turns where it runs thin, at the lip and on the ridges. */
  thin: Colour;
}

// A saved pot refers to its clay and glaze by their place in these lists, so only ever add to the end.
export const CLAYS: readonly Clay[] = [
  { name: 'Earthenware', css: '#b5623c', wet: [0.28, 0.15, 0.1], fired: [0.63, 0.29, 0.16], hits: [76, 90] },
  { name: 'Stoneware', css: '#a08b70', wet: [0.27, 0.235, 0.19], fired: [0.47, 0.38, 0.28], hits: [83, 95] },
  { name: 'Porcelain', css: '#efe9e0', wet: [0.52, 0.5, 0.47], fired: [0.83, 0.8, 0.75], hits: [80, 95] },
];

export const GLAZES: readonly Glaze[] = [
  { name: 'No glaze', css: '', colour: [0, 0, 0], thin: [0, 0, 0] },
  { name: 'Celadon', css: '#8fbfa6', colour: [0.4, 0.64, 0.52], thin: [0.62, 0.72, 0.62] },
  { name: 'Cobalt', css: '#1f3f9c', colour: [0.05, 0.13, 0.5], thin: [0.3, 0.2, 0.16] },
  { name: 'Oxblood', css: '#8c1420', colour: [0.34, 0.008, 0.018], thin: [0.55, 0.38, 0.28] },
  { name: 'Honey', css: '#d79a2b', colour: [0.7, 0.38, 0.05], thin: [0.45, 0.2, 0.07] },
  { name: 'Snow', css: '#f8f5ee', colour: [0.86, 0.84, 0.78], thin: [0.6, 0.42, 0.3] },
  { name: 'Tenmoku', css: '#2a1713', colour: [0.045, 0.022, 0.016], thin: [0.42, 0.15, 0.035] },
  { name: 'Turquoise', css: '#1f9e9b', colour: [0.03, 0.42, 0.42], thin: [0.2, 0.42, 0.36] },
];
