const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// Storm Spirit — Edición Inmortales (The Lightning Orchid + Mandate of the Stormborn)
// 36 cols x 34 filas — Sprite elegante de alta definición con:
// - Cabeza: The Lightning Orchid (sombrero/pétalos de orquídea acero oscuro, filos dorados, gema carmesí y chispas rojas)
// - Hombros/Brazos: Mandate of the Stormborn (hombreras Shiva's Guard con picos celeste hielo, ribetes oro/acero y cristales neón)
// - Rostro: piel azul espíritu sombreada, ojos brillantes, bigote rizado elegante, sonrisa confiada y perilla
// - Base: botas con aura eléctrica flotante (Overload / Ball Lightning)
const COLORES_STORM = {
  '.': null,
  k: '#090d1a', // Contorno azul noche profundo
  // The Lightning Orchid (Head Immortal)
  V: '#312e81', // Acero índigo oscuro del sombrero
  v: '#1e1b4b', // Sombra índigo profunda
  R: '#ef4444', // Carmesí brillante Orchid
  r: '#b91c1c', // Carmesí profundo
  P: '#fca5a5', // Brillo rosado-rojo del cristal Orchid
  G: '#fbbf24', // Oro bruñido (filigrana del sombrero y hombreras)
  H: '#fef08a', // Brillo oro luz
  g: '#b45309', // Oro sombra
  // Piel azul espíritu
  L: '#bae6fd', // Brillo celeste piel / hielo
  S: '#38bdf8', // Piel azul espíritu
  s: '#0284c7', // Piel sombra
  M: '#0f172a', // Bigote, cejas, perilla (azul noche casi negro)
  // Mandate of the Stormborn (Shoulders / Arms Immortal — Shiva's Guard)
  C: '#67e8f9', // Cristal cian hielo brillante
  c: '#0891b2', // Cristal cian medio
  I: '#e2e8f0', // Acero plateado brillante
  i: '#64748b', // Acero plateado sombra
  // Túnica
  B: '#1d4ed8', // Túnica azul rey
  b: '#1e3a8a', // Túnica sombra
  W: '#ffffff', // Blanco puro (ojos, núcleo de rayos)
};

const STORM_IMMORTAL = [
  '.................kk.................', // 0: Punta orquídea
  '................kHHk................', // 1: Filo dorado superior
  '...............kGRRGk...............', // 2: Gema superior Orchid
  '..............kVGRRGVk..............', // 3: Corona cónica índigo-oro
  '............kkVVGPPGVVkk............', // 4: Pétalos cerrados
  '..........kkVVVGRRRRGVVVkk..........', // 5: Cresta carmesí brillante
  '........kkVVVVRGRPPGRGVVVVkk........', // 6: Cristal Orchid central
  '....kk.kVVVRRGGRRRRRRGGRRVVVk.kk....', // 7: Puntas laterales curvadas (pétalos de orquídea!)
  '..kkGGkVVRRRRGGGGGGGGGGGRRRRVkGGkk..', // 8: Filos dorados de los pétalos
  '.kHGGVVVvvvvvGGGRPPGRGGvvvvvVVVGGHk.', // 9: Ala estilizada + joya central
  '..kkkVVvvvvvvvGGGGGGGGvvvvvvvVVkkk..', // 10: Borde inferior del sombrero
  '.....kkkkkvvvvvvvvvvvvvvvvkkkkk.....', // 11: Sombra bajo el sombrero
  '.........kMssssssssssssssMk.........', // 12: Sombra en la frente
  '.........kSMMMSSSSSSSSMMMSk.........', // 13: Cejas arqueadas con actitud
  '.........kSsWWLsSSSSsLWWsSk.........', // 14: Ojos eléctricos brillantes
  '.........kSSSSsSMMMMSsSSSSk.........', // 15: Mejillas + tope del bigote
  '........kSSSMMMMWWWWMMMMSSSk........', // 16: Bigote elegante + sonrisa confiada
  '.........kSSMMMsSSSSsMMMSSk.........', // 17: Puntas del bigote + mentón
  '....kk....kkSSssMMMMssSSkk....kk....', // 18: Picos superiores de Mandate of the Stormborn + perilla
  '...kCCk.kkkGGkBBGGGGGBBkGGkkk.kCCk..', // 19: Hombreras Shiva's Guard (cristal cian + oro!)
  '..kCLCCkGGIIkBBSLLLLSBBkIIGGkCCLCk..', // 20: Placas hielo/acero + pecho abierto brillante
  '..kCCCckGICCkkBBBBSSBBkkCCIGkcCCCk..', // 21: Núcleo cian en hombreras + torso
  '...kGcckGIIkBBkBGGBBGkBBkIIGkccGk...', // 22: Armadura hombro-brazo + ribetes oro
  '...kIGk.kBkBBBkRRRRRRkBBBkBk.kGIk...', // 23: Brazaletes acero/oro + faja carmesí
  '..kCCk..kGkBBBkRGHGRRkBBBkGk..kCCk..', // 24: Guanteletes eléctricos + hebilla oro
  '..kSWk...kkbbbbBGGGGBbbbbkk...kWSk..', // 25: Manos canalizando energía + faldón
  '...kk.....kBBBkBGGGGBkBBBk.....kk...', // 26: Pantalones holgados + bordado central
  '..........kBBBkbbGGbbkBBBk..........', // 27: Pantalones
  '.........kBBbbk.kkkk.kbbBBk.........', // 28: Rodillas / caída
  '.........kGIGk........kGIGk.........', // 29: Grebas oro-acero
  '........kVVVVk........kVVVVk........', // 30: Botas índigo
  '........kkkkk..........kkkkk........', // 31: Base botas
  '....................................', // 32: Halo eléctrico inferior
  '....................................', // 33: Chispas base
];

// Frame 1: Chispas carmesí (Orchid) alrededor del sombrero + rayos cian/blancos (Shiva/Overload) en hombros, manos y pies!
const STORM_FX_1 = [
  { fila: 5,  mapa: '......P......................R......' },
  { fila: 6,  mapa: '.....R........................P.....' },
  { fila: 17, mapa: '..C..............................C..' },
  { fila: 18, mapa: '.W................................W.' },
  { fila: 24, mapa: 'WC................................CW' },
  { fila: 25, mapa: '.C................................C.' },
  { fila: 26, mapa: '..W..............................W..' },
  { fila: 32, mapa: '......C..W...C........C...W..C......' },
  { fila: 33, mapa: '..........C....W....W....C..........' },
];

// Frame 2: Alternancia viva de rayos rojos del sombrero y rayos celestes de hombros/manos
const STORM_FX_2 = [
  { fila: 4,  mapa: '........R..................P........' },
  { fila: 5,  mapa: '.......P....................R.......' },
  { fila: 18, mapa: '..W..............................W..' },
  { fila: 19, mapa: '.C................................C.' },
  { fila: 23, mapa: '.W................................W.' },
  { fila: 24, mapa: 'CW................................WC' },
  { fila: 25, mapa: '.W................................W.' },
  { fila: 26, mapa: 'C.C..............................C.C' },
  { fila: 32, mapa: '........W..C....W..W....C..W........' },
  { fila: 33, mapa: '.......C......C......C......C.......' },
];

STORM_IMMORTAL.forEach((r, i) => {
  if (r.length !== 36) throw new Error(`Row ${i} len=${r.length}`);
});
STORM_FX_1.forEach((o, i) => {
  if (o.mapa.length !== 36) throw new Error(`FX1 ${i} len=${o.mapa.length}`);
});
STORM_FX_2.forEach((o, i) => {
  if (o.mapa.length !== 36) throw new Error(`FX2 ${i} len=${o.mapa.length}`);
});

function renderSvg(base, extra, colores, scale = 12) {
  const width = base[0].length;
  const height = base.length;
  let rects = '';

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = base[y][x];
      if (c && c !== '.') {
        rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${colores[c]}" />`;
      }
    }
  }
  for (const { fila, mapa } of extra) {
    for (let x = 0; x < mapa.length; x++) {
      const c = mapa[x];
      if (c && c !== '.') {
        rects += `<rect x="${x}" y="${fila}" width="1" height="1" fill="${colores[c]}" />`;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">
    <rect width="${width}" height="${height}" fill="#0e4f9f" />
    ${rects}
  </svg>`;
}

async function run() {
  const outDir = path.resolve(__dirname, 'storm_preview');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  await sharp(Buffer.from(renderSvg(STORM_IMMORTAL, STORM_FX_1, COLORES_STORM))).png().toFile(path.join(outDir, 'storm_immortal_1.png'));
  await sharp(Buffer.from(renderSvg(STORM_IMMORTAL, STORM_FX_2, COLORES_STORM))).png().toFile(path.join(outDir, 'storm_immortal_2.png'));
  console.log('Saved Storm Immortal v1 previews!');
}

run().catch(console.error);
