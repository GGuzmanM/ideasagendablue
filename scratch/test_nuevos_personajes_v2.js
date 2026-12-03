const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const COLORES_MAPACHE = {
  '.': null,
  k: '#1c1917', // Contorno oscuro nítido
  C: '#fbbf24', // Corona dorada
  c: '#f59e0b', // Corona tono medio
  J: '#ef4444', // Joya roja corona
  G: '#d6d3d1', // Gris claro cálido (pelaje)
  g: '#a8a29e', // Gris sombra
  M: '#78716c', // Gris antifaz y oreja interior
  m: '#57534e', // Gris oscuro rayas cola
  N: '#0f172a', // Ojitos y nariz negra
  W: '#ffffff', // Brillo
  F: '#ef4444', // Fresa rojo vivo
  f: '#dc2626', // Fresa rojo sombra
  s: '#450a0a', // Semillas oscuras fresa
  H: '#84cc16', // Hoja verde fresa
  h: '#4d7c0f', // Tallo / sombra verde
};

// Mapache v2 (27 cols x 26 filas): corona centrada entre orejitas redondas, antifaz separado, fresa en forma de corazón/gota
const MAPACHE_V2 = [
  '.......k....k....k........', // 0: Puntas de corona
  '......kCk..kCk..kCk.......', // 1: Puntas doradas
  '......kCCkkCCCkkCCk.......', // 2: Cuerpo corona
  '....kkkCcJCCcCCJcckkk.....', // 3: Orejitas + joya corona
  '...kGMkCCCCCCCCCCCkMGk....', // 4: Orejitas con interior gris + base corona
  '...kGGkGGGGGGGGGGGkGGk....', // 5: Tope cabeza redondeada
  '..kGGGGGGGGGGGGGGGGGGGk...', // 6: Frente
  '..........................', // 7: (Ojos y antifaz separado)
  '..........................', // 8: (Ojos y antifaz + nariz)
  '..........................', // 9: (Base antifaz y boquita)
  '..kGGGGGGGkkkkkGGGGGGGk...', // 10: Sonrisita / cuello
  '..kGGGGGGGGGGGGGGGGGGGk...', // 11: Hombros
  '.kGGGGGGGGGGGGGGGhGGGGk...', // 12: Tallo de la fresa
  '.kGGGGGGGGGGGGkkHHHkGGk...', // 13: Hojitas verdes de fresa
  '.kGGGGGGGGGGkHHHHHHHkGk...', // 14: Corona de hojas
  '.kGGGGGGGGGkFFFFFFFFFk....', // 15: Tope de fresa grande
  '.kGGGGGGkkkFFsFFFFsFFFk...', // 16: Bracito abrazando fresa
  'kmmGGGGkGGGGkFFFFFFFFFk.kk', // 17: Cola rayada + brazo + fresa + patita der
  'kGGkGGGkGGGGkFFsFFFsFFkkGk', // 18: Cola + brazo + fresa + patita der
  'kmmkGGGGkkkkFFFFFFFFFFkGGk', // 19: Cola + base brazo + fresa + patita der
  'kGGkGGGGGGGGkFFsFFsFFfkGGk', // 20: Cola + fresa con semillas
  '.kk.kGGkkkGGGkFFFFFFfkGGk.', // 21: Patita izq + fresa + patita der
  '....kGkGGkGGGGkFFFFfkGGk..', // 22: Patita izq + cuerpo + punta fresa
  '....kGkGGkGGGGgkfffkkGk...', // 23: Base patita izq + punta fresa
  '.....kggggGGGGGGkkkkk.....', // 24: Base cuerpo
  '......kkkkkkkkkk..........', // 25: Suelo
];

const MAPACHE_V2_OPEN = [
  { fila: 7, mapa: '..kGkMMMkGGGGGGGkMMMkGk...' },
  { fila: 8, mapa: '..kGkMNMMkGGNGGkMMNMkGk...' },
  { fila: 9, mapa: '..kGGkMMkGGkkkGGkMMkGGk...' },
];

const MAPACHE_V2_BLINK = [
  { fila: 7, mapa: '..kGkMMMkGGGGGGGkMMMkGk...' },
  { fila: 8, mapa: '..kGkMkkMkGGNGGkMkkMkGk...' },
  { fila: 9, mapa: '..kGGkMMkGGkkkGGkMMkGGk...' },
];

const COLORES_SQUIRTLE = {
  '.': null,
  k: '#090d16', // Contorno negro nítido (contrasta perfecto con el azul del sidebar)
  A: '#38bdf8', // Celeste principal
  a: '#0284c7', // Celeste sombra
  L: '#bae6fd', // Brillo celeste
  K: '#020617', // Lentes negros en punta
  W: '#ffffff', // Reflejo blanco brillante
  w: '#e2e8f0', // Borde caparazón claro
  P: '#fef08a', // Pecho amarillo crema
  p: '#d9b99b', // Sombra pecho
  B: '#a16207', // Caparazón marrón
  b: '#78350f', // Caparazón marrón sombra
};

// Squirtle v2 (28 cols x 26 filas)
const SQUIRTLE_V2 = [
  '.........kkkkkkk............', // 0: Tope cabeza
  '.......kkLLAAAAAkk..........', // 1: Brillo en la frente
  '......kLLAAAAAAAAAk.........', // 2: Cabeza redonda
  '.....kAAAAAAAAAAAAAk........', // 3: Frente
  'kk...kAAAAAAAAAAAAAk...kk...', // 4: Puntas afiladas de lentes
  '.kKKkAAAAAAAAAAAAAAkKKk.....', // 5: Lentes en punta hacia arriba
  '..kKKKkAAAAAAAAAAkKKKk......', // 6: Lentes angulados
  '............................', // 7: (Reflejos en lentes)
  '............................', // 8: (Reflejos y puente en V)
  '.....kKKKKkAAkKKKKk.........', // 9: Base lentes y naricita
  '......kAAkkkkkkAAk..........', // 10: Sonrisita confiada
  '.......kAAAAAAAAk...........', // 11: Mentón
  '.....kkkAAAAAAAAkkk.........', // 12: Hombros + borde caparazón
  '....kLLAAkkkkkAAAAkWk.......', // 13: Brazos cruzados + borde blanco
  '...kAAAAkLLAAkAAAAkBBk......', // 14: Brazo izq sobre der + caparazón marrón
  '...kAAAkAAAAkAAAAkBBBk..kkk.', // 15: Antebrazos cruzados + tope cola
  '....kkkPPPPPPPPkkkBBBk.kAAAk', // 16: Pecho crema + cola celeste
  '....kPPPPPkPPPPPkBBBBk.kALAk', // 17: Placas pecho + espiral cola
  '....kPPPPPkPPPPPkBBBk..kAkAk', // 18: Placas pecho + cola
  '....kPPkkkkkppppkBBk...kAAAk', // 19: Línea horizontal placas pecho + cola
  '...kAAkPPPPkPPPPkAAk...kAAk.', // 20: Piernas + cola
  '..kLAAkPPPPkPPPPkAAkk.kAAk..', // 21: Muslos + unión cola
  '..kAAAkkppppppppkAAakkkk....', // 22: Piernas + base cola
  '..kAAak..kkkkkk..kAAak......', // 23: Pies
  '.kAAAk............kAAAk.....', // 24: Garras
  '.kkkk..............kkkk.....', // 25: Suelo
];

const SQUIRTLE_V2_BRILLO_1 = [
  { fila: 7, mapa: '...kKWKKkAAAAAAkKKWKk.......' },
  { fila: 8, mapa: '....kKWKKkkkkkkKKWKk........' },
];
const SQUIRTLE_V2_BRILLO_2 = [
  { fila: 7, mapa: '...kKKWKkAAAAAAkKWKKk.......' },
  { fila: 8, mapa: '....kKKWKkkkkkkKWKKk........' },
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

  // Fondo #0e4f9f (el azul real del menú lateral de Limablue)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">
    <rect width="${width}" height="${height}" fill="#0e4f9f" />
    ${rects}
  </svg>`;
}

async function run() {
  const outDir = path.resolve(__dirname, 'nuevos_preview');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  await sharp(Buffer.from(renderSvg(MAPACHE_V2, MAPACHE_V2_OPEN, COLORES_MAPACHE))).png().toFile(path.join(outDir, 'mapache_v2_open.png'));
  await sharp(Buffer.from(renderSvg(MAPACHE_V2, MAPACHE_V2_BLINK, COLORES_MAPACHE))).png().toFile(path.join(outDir, 'mapache_v2_blink.png'));
  await sharp(Buffer.from(renderSvg(SQUIRTLE_V2, SQUIRTLE_V2_BRILLO_1, COLORES_SQUIRTLE))).png().toFile(path.join(outDir, 'squirtle_v2_1.png'));
  await sharp(Buffer.from(renderSvg(SQUIRTLE_V2, SQUIRTLE_V2_BRILLO_2, COLORES_SQUIRTLE))).png().toFile(path.join(outDir, 'squirtle_v2_2.png'));

  console.log('Saved v2 previews!');
}

run().catch(console.error);
