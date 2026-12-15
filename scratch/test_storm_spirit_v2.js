const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const COLORES_STORM = {
  '.': null,
  k: '#0b1324', // Contorno azul noche profundo
  // Sombrero cónico (kasa)
  H: '#fde047', // Paja luz / oro claro
  h: '#eab308', // Paja base
  d: '#a16207', // Paja sombra / nervaduras
  G: '#fbbf24', // Oro vivo (punta, ribetes, hebilla)
  g: '#b45309', // Oro sombra
  // Piel azul espíritu
  L: '#bae6fd', // Brillo celeste piel
  S: '#38bdf8', // Piel azul espíritu principal
  s: '#0284c7', // Piel sombra
  // Pelo, bigote, perilla
  M: '#172554', // Azul marino profundo (bigote, cejas, perilla)
  // Túnica
  B: '#2563eb', // Túnica azul rey
  b: '#1e3a8a', // Túnica sombra
  R: '#dc2626', // Faja carmesí cintura
  r: '#991b1b', // Carmesí sombra
  // Electricidad / ojos
  W: '#ffffff', // Rayo blanco puro / ojos brillantes
  E: '#7dd3fc', // Aura eléctrica celeste
};

// 32 columnas exactas x 30 filas (simetría en eje 15.5)
const STORM_V2 = [
  '...............kk...............', // 0: Punta sombrero
  '..............kGGk..............', // 1: Remate dorado
  '.............kHhhdk.............', // 2: Cono sup
  '...........kkHHhhddkk...........', // 3: Cono
  '.........kkHHHhhhddddkk.........', // 4: Cono
  '.......kkHHHhhdhhddhhddkk.......', // 5: Textura paja
  '.....kkHHhhBBBBBBBBBBhhddkk.....', // 6: Banda azul
  '...kkHHhhBBBBBGGGGGBBBBhhddkk...', // 7: Insignia dorada central
  '.kkHHHhhhhhhhhhhhhhhhhhhhhhddkk.', // 8: Ala ancha del sombrero
  'kdddHHHHHHHHhhhhhhhhhhhhhhhddddk', // 9: Borde ala ancha
  '.kkkkkkddddddddddddddddddkkkkkk.', // 10: Sombra bajo ala
  '.......kMssssssssssssssMk.......', // 11: Sombra del ala sobre frente
  '.......kSMMMSSSSSSSSMMMSk.......', // 12: Cejas pobladas azul marino
  '.......kSsWWLsSSSSsLWWsSk.......', // 13: Ojos brillantes blanco-eléctrico!
  '.......kSSSSsSMMMMSsSSSSk.......', // 14: Mejillas + tope del bigote
  '......kSSSMMMMWWWWMMMMSSSk......', // 15: Bigote curvo + gran sonrisa blanca!
  '.......kSSMMMsSSSSsMMMSSk.......', // 16: Comisuras del bigote + mentón
  '........kkSSssMMMMssSSkk........', // 17: Perilla / chivita icónica
  '.....kkkGGkBBBGGGGGBBBkGGkkk....', // 18: Hombreras doradas + cuello oro
  '....kBBkGGkBBBSLLLSBBBkGGkBBk...', // 19: Pecho espíritu abierto con brillo
  '...kBBBkBBkBBBBSSBBBBkBBkBBBk...', // 20: Brazos extendidos + torso
  '..kSSkBkBBkBGGGBBGGGBkBBkBkSSk..', // 21: Puños azules + ribetes dorados (simétrico!)
  '..kSSk.kGGkRRRRGGRRRRkGGk.kSSk..', // 22: Faja carmesí con hebilla oro + brazaletes
  '...kk..kbbbBBBBGGBBBBbbbk..kk...', // 23: Faldón de la túnica con bordado central
  '.......kBBkBBBBGGBBBBkBBk.......', // 24: Pantalones holgados + faldón dorado
  '......kBBBkbbbGGGGbbbkBBBk......', // 25: Pantalones anchos
  '......kbbbk..kkkkkk..kbbbk......', // 26: Base pantalones
  '......kGGk............kGGk......', // 27: Tobilleras doradas
  '.....kMMMk............kMMMk.....', // 28: Botas azul marino
  '.....kkkk..............kkkk.....', // 29: Suelo
];

// Frame 1: rayos eléctricos saltando desde ambas manos y una chispita arriba
const STORM_RAYOS_1 = [
  { fila: 3,  mapa: '........E.......................' },
  { fila: 4,  mapa: '.......W........................' },
  { fila: 17, mapa: '..E..........................E..' },
  { fila: 18, mapa: '.W............................W.' },
  { fila: 19, mapa: '..E..........................E..' },
  { fila: 20, mapa: '.W............................W.' },
  { fila: 21, mapa: 'EW............................WE' },
  { fila: 22, mapa: '.E............................E.' },
  { fila: 23, mapa: '..W..........................W..' },
];

// Frame 2: rayos eléctricos alternando para sensación de voltaje vivo!
const STORM_RAYOS_2 = [
  { fila: 2,  mapa: '.......................E........' },
  { fila: 3,  mapa: '........................W.......' },
  { fila: 18, mapa: '..W..........................W..' },
  { fila: 19, mapa: '.E............................E.' },
  { fila: 20, mapa: 'WE............................EW' },
  { fila: 21, mapa: '.W............................W.' },
  { fila: 22, mapa: 'EW............................WE' },
  { fila: 23, mapa: '.E............................E.' },
];

STORM_V2.forEach((r, i) => {
  if (r.length !== 32) throw new Error(`STORM_V2 row ${i} len=${r.length}`);
});
STORM_RAYOS_1.forEach((o, i) => {
  if (o.mapa.length !== 32) throw new Error(`RAYOS_1 ${i} len=${o.mapa.length}`);
});
STORM_RAYOS_2.forEach((o, i) => {
  if (o.mapa.length !== 32) throw new Error(`RAYOS_2 ${i} len=${o.mapa.length}`);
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
  const artifactDir = 'C:/Users/User/.gemini/antigravity/brain/253ec110-f104-4fe8-8489-5cbe266f4a3c';
  await sharp(Buffer.from(renderSvg(STORM_V2, STORM_RAYOS_1, COLORES_STORM))).png().toFile(path.join(artifactDir, 'storm_spirit_1.png'));
  await sharp(Buffer.from(renderSvg(STORM_V2, STORM_RAYOS_2, COLORES_STORM))).png().toFile(path.join(artifactDir, 'storm_spirit_2.png'));
  console.log('Saved Storm v2 finals to artifactDir!');
}

run().catch(console.error);
