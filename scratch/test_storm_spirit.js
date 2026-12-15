const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// Storm Spirit — Sprite Pixel Art 32 cols x 30 filas
// Rasgos icónicos:
// - Sombrero cónico ancho dorado/paja con punta metálica y banda azul
// - Piel azul espíritu con brillo eléctrico
// - Ojos brillantes blanco-celeste, cejas pobladas, bigote y perilla azul oscuro con sonrisa confiada
// - Túnica azul marino/rey con hombreras y ribetes dorados, cinturón rojo/oro
// - Manos canalizando orbes y rayos eléctricos animados
const COLORES_STORM = {
  '.': null,
  k: '#0b1324', // Contorno azul noche muy oscuro (GBA sel-out)
  // Sombrero cónico (kasa)
  H: '#fde047', // Paja luz / oro claro
  h: '#eab308', // Paja base
  d: '#a16207', // Paja sombra / líneas del sombrero
  G: '#fbbf24', // Oro vivo (punta sombrero, ribetes, cuentas, hebilla)
  g: '#b45309', // Oro sombra
  // Piel azul espíritu
  L: '#bae6fd', // Brillo celeste piel / energía
  S: '#38bdf8', // Piel azul espíritu principal
  s: '#0284c7', // Piel sombra
  // Pelo, bigote, perilla
  M: '#172554', // Azul marino profundo (bigote, cejas, pelo)
  // Ropa / túnica
  B: '#2563eb', // Túnica azul rey
  b: '#1e3a8a', // Túnica azul oscuro sombra
  R: '#dc2626', // Faja / acento carmesí de la cintura
  r: '#991b1b', // Carmesí sombra
  // Electricidad / ojos
  W: '#ffffff', // Rayo blanco puro / ojos brillantes
  E: '#7dd3fc', // Aura eléctrica celeste brillante
  e: '#0ea5e9', // Aura eléctrica media
};

const STORM_V1 = [
  '...............kk...............', // 0: Punta del sombrero cónico
  '..............kGGk..............', // 1: Remate dorado de la punta
  '.............kHhhdk.............', // 2: Cono superior
  '...........kkHHhhddkk...........', // 3: Cono
  '.........kkHHHhhhddddkk.........', // 4: Cono ensanchándose
  '.......kkHHHhhdhhddhhddkk.......', // 5: Textura de bambú/paja
  '.....kkHHhhBBBBBBBBBBhhddkk.....', // 6: Banda azul del sombrero + ornamento
  '...kkHHhhBBBBBGGGGGBBBBhhddkk...', // 7: Banda azul con insignia dorada central
  '.kkHHHhhhhhhhhhhhhhhhhhhhhhddkk.', // 8: Ala ancha icónica del sombrero!
  'kdddHHHHHHHHhhhhhhhhhhhhhhhddddk', // 9: Borde del ala ancha
  '.kkkkkkddddddddddddddddddkkkkkk.', // 10: Sombra bajo el ala del sombrero
  '.......kMkkSSSSSSSSSSkkMk.......', // 11: Cejas oscuras y frente azul
  '.......kSkMMkSSkkSSkMMkSk.......', // 12: Cejas arqueadas
  '.......kSkWWkSSSSSSkWWkSk.......', // 13: Ojos brillantes blanco-eléctrico!
  '.......kSSkkSSMMMMSSkkSSk.......', // 14: Bigote icónico empezando bajo nariz
  '......kSSSMMMMWWWWMMMMSSSk......', // 15: Bigote curvo + sonrisa confiada blanca!
  '.......kSSSMMMSSSSMMMSSSk.......', // 16: Puntas del bigote + mentón
  '........kkSSSSMMMMSSSSkk........', // 17: Perilla / chivita característica
  '.....kkkGGkBBBGGGGGBBBkGGkkk....', // 18: Hombreras doradas + collar/escote dorado
  '....kBBkGGkBBBSLLLSBBBkGGkBBk...', // 19: Pecho espíritu abierto con brillo + mangas
  '...kBBBkBBkBBBBSSBBBBkBBkBBBk...', // 20: Torso robusto + brazos alzados
  '..kSSkBkBBkBBGGBBGGkBBkBBkBkSSk.', // 21: Puños azules canalizando rayos + ribete oro
  '..kSSk.kGGkRRRRGGRRRRkGGk.kSSk..', // 22: Faja carmesí con hebilla dorada + brazaletes oro
  '...kk..kbbbBBBBBBBBBBbbbk..kk...', // 23: Faldón de la túnica azul
  '.......kBBkBBBBGGGBBBkBBk.......', // 24: Pantalones holgados + adorno dorado
  '......kBBBkbbbGGGGbbbkBBBk......', // 25: Pantalones anchos
  '......kbbbk..kkkkkk..kbbbk......', // 26: Base pantalones
  '......kGGk............kGGk......', // 27: Tobilleras / botas doradas
  '.....kMMMk............kMMMk.....', // 28: Botas oscuras
  '.....kkkk..............kkkk.....', // 29: Suelo
];

// Frame 1 de electricidad alrededor de las manos y sombrero
const STORM_RAYOS_1 = [
  { fila: 19, mapa: '..E..........................W..' },
  { fila: 20, mapa: '.W............................E.' },
  { fila: 21, mapa: 'E.W..........................W.E' },
  { fila: 22, mapa: '.E............................W.' },
  { fila: 23, mapa: '..W..........................E..' },
];

// Frame 2 de electricidad (alternando chispas para efecto de rayo vivo!)
const STORM_RAYOS_2 = [
  { fila: 18, mapa: '..W..........................E..' },
  { fila: 19, mapa: '.E............................W.' },
  { fila: 20, mapa: 'W.E..........................E.W' },
  { fila: 21, mapa: '.W............................E.' },
  { fila: 22, mapa: 'E.W..........................W.E' },
  { fila: 23, mapa: '.E............................W.' },
];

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

  await sharp(Buffer.from(renderSvg(STORM_V1, STORM_RAYOS_1, COLORES_STORM))).png().toFile(path.join(outDir, 'storm_v1_1.png'));
  await sharp(Buffer.from(renderSvg(STORM_V1, STORM_RAYOS_2, COLORES_STORM))).png().toFile(path.join(outDir, 'storm_v1_2.png'));
  console.log('Saved Storm v1 previews!');
}

run().catch(console.error);
