const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// ============================================================================
// 1. MAPACHE CHIBI CON CORONA Y FRESITA (28 cols x 28 filas)
// ============================================================================
const COLORES_MAPACHE = {
  '.': null,
  k: '#292524', // Contorno carbón suave
  C: '#fbbf24', // Corona dorada
  c: '#f59e0b', // Corona sombra
  J: '#ef4444', // Joyita roja
  G: '#e7e5e4', // Pelaje gris crema muy suave y tierno
  g: '#a8a29e', // Sombra gris suave
  M: '#78716c', // Antifaz y oreja interior gris topo
  m: '#57534e', // Rayas cola oscuras
  N: '#0f172a', // Ojitos kawaii y naricita
  F: '#ef4444', // Fresa rojo brillante
  f: '#dc2626', // Fresa sombra
  s: '#7f1d1d', // Semillitas oscuras
  w: '#fca5a5', // Brillo fresa
  H: '#a3e635', // Hoja verde lima
  h: '#65a30d', // Tallo / sombra hoja
};

// Todas las filas exactamente de 28 caracteres:
const MAPACHE_V7 = [
  '.....k...k...k..............', // 0: Puntas corona (inclinada a la izq)
  '....kCk.kCk.kCk.............', // 1: Picos dorados
  '....kCCkCCCkCCk.............', // 2: Cuerpo corona
  '....kCcJcCcJcCk.............', // 3: Joyas rojas
  '...kkCCCCCCCCkk..kkk........', // 4: Base corona + oreja der
  '..kGMkCCCCCCkGGGkGMGk.......', // 5: Orejas redondas + cabeza
  '..kGGkGGGGGGGGGGkGGk........', // 6: Tope cabeza
  '..kGGGGGGGGGGGGGGGGGk.......', // 7: Frente redonda
  '.kGGGGGGGGGGGGGGGGGGGk......', // 8: Cabeza (col 1..21)
  '............................', // 9: (Antifaz y ojitos)
  '............................', // 10: (Antifaz, ojitos y nariz)
  '.kGGGGGGGGGGGGGGGGGGGk......', // 11: Cachetes + sonrisita (col 1..21)
  '.kGGGGGGGGggggGGGGGGGk......', // 12: Papada tierna en gris suave (col 1..21)
  '.kGGGGGGGGGGGGGGGGGGGk......', // 13: Cuello suave (col 1..21)
  '.kGGGGGGGGGGGGGGGhkGk.......', // 14: Tallo fresa
  '.kGGGGGGGGGGGGkkHHHkk.......', // 15: Hojitas verdes fresa
  '.kGGGGGGGGGGkkHHHHHHHk......', // 16: Corona de hojas
  '.kGGGGGGGGGkFFFFwwFFFFk.....', // 17: Tope fresa con brillo
  'kmmGGGGGGGGkFFsFFFFsFFk.....', // 18: Cola + fresa
  'kGGkGGGGkkkFFFFFFFFFFFFk.kk.', // 19: Cola + bracito abrazando + patita der
  'kmmkGGGkGGGGkFFsFFFsFFFkkGGk', // 20: Cola + bracito + fresa + patita der
  'kGGkGGGkGGGGkFFFFFFFFFFkkGGk', // 21: Cola + bracito + fresa + patita der
  '.kk.kGGGkkkkFFFFsFFsFFFkGGk.', // 22: Base brazo + fresa + patita der
  '....kGGkkGGGkFFFFFFFFFfkGGk.', // 23: Patita izq + fresa + patita der
  '....kGkGGkGGGkFFsFFsFfkGGk..', // 24: Patita izq + cuerpo + fresa
  '....kGkGGkGGGGkffffffkGGk...', // 25: Patita izq + punta fresa
  '.....kggggGGGGGGkkkkkkkk....', // 26: Base cuerpo
  '......kkkkkkkkkk............', // 27: Suelo
];

// Cols 1..21 exactas en fila 9 y 10 para contorno súper liso + ojitos negros redondos kawaii:
const MAPACHE_V7_OPEN = [
  { fila: 9,  mapa: '.kGGkMMMkGGGGGGkMMMkGk......' },
  { fila: 10, mapa: '.kGkMMNMMkGGNGGkMMNMMk......' },
];

const MAPACHE_V7_BLINK = [
  { fila: 9,  mapa: '.kGGkMMMkGGGGGGkMMMkGk......' },
  { fila: 10, mapa: '.kGkMkkkMkGGNGGkMkkkMk......' },
];

// ============================================================================
// 2. SQUIRTLE CON LENTES EN PUNTA (32 cols x 28 filas)
// ============================================================================
const COLORES_SQUIRTLE = {
  '.': null,
  k: '#090d16', // Contorno negro nítido
  A: '#54b8e0', // Azul celeste exacto
  a: '#3694ba', // Azul sombra
  L: '#a5e1f7', // Brillo celeste claro
  K: '#020617', // Lentes negros en punta
  W: '#ffffff', // Reflejo blanco en lentes / borde caparazón
  P: '#efe4b5', // Pecho amarillo crema suave
  p: '#c9bc8f', // Sombra suave pecho
  d: '#a89f78', // Líneas finas beige-oscuro del caparazón frontal
  B: '#a66846', // Caparazón marrón rojizo
  b: '#7c482b', // Caparazón sombra
};

const SQUIRTLE_V7 = [
  '..........kkkkkkkk..............', // 0: Tope cabeza redonda
  '........kkLLAAAAAAkk............', // 1: Brillo en la frente
  '.......kLLLAAAAAAAAAAk..........', // 2: Cabeza
  '......kLLAAAAAAAAAAAAAk.........', // 3: Cabeza ancha
  'kk....kAAAAAAAAAAAAAAAk....kk...', // 4: Puntas afiladas de los lentes!
  '.kKKk.kAAAAAAAAAAAAAAAk.kkKKk...', // 5: Lentes subiendo en diagonal
  '..kKKKkAAAAAAAAAAAAAAAkKKKKk....', // 6: Marcos en punta
  '............................', // 7: (Lentes con reflejos blancos)
  '............................', // 8: (Lentes con reflejos + pico central)
  '.....kKKKKKKkAAkKKKKKKk.........', // 9: Puente de lentes bajando en V
  '......kAAAkAAAAAAkAAAk..........', // 10: Comisuras de sonrisa confiada
  '.......kAAAkkkkkkAAAk...........', // 11: Sonrisa limpia
  '.......kAAAAAAAAAAAAk...........', // 12: Mentón ancho conectado a brazos
  '.....kkkAAAAAAAAAAAAkkk.........', // 13: Hombros robustos + borde caparazón
  '....kLLAAAkkkkkkkAAAAkWk........', // 14: Brazos cruzados + borde blanco
  '...kAAAAAALLLAAAAkAAAAkWBk......', // 15: Brazo derecho sobre izquierdo + borde blanco
  '...kAAAAkAAAAAAAAkAAAAkWBBk.....', // 16: Brazos cruzados + borde blanco + caparazón
  '....kkkkPPPPPPPPPPkkkkWBBBk.kkk.', // 17: Pecho crema ancho + borde blanco + tope cola
  '.....kPPPPPPdPPPPPPkWWBBBBk.kAAAk', // 18: Caparazón frontal + cola celeste (33? ajustemos a 32!)
  '....kPPPPPPPdPPPPPPPkBBBBk..kALAk', // 19
  '....kPPdddddddddddPPkBBBk...kAkAk', // 20
  '....kPPkPPPPdPPPPkPPkBBk....kAAAk', // 21
  '...kAAkPPPPPdPPPPPkAAk......kAAk.', // 22
  '..kLAAkPPPPPdPPPPPkAAkk....kAAk..', // 23
  '..kAAAkpppppppppppkAAAkkkkkkk....', // 24
  '..kAAak..kkkkkkkk..kAAak.........', // 25
  '.kAAAk..............kAAAk........', // 26
  '.kkkk................kkkk........', // 27
];

const SQUIRTLE_LENTES_1 = [
  { fila: 7, mapa: '...kKKWWKKkAAAAAAkKKWWKKk.......' },
  { fila: 8, mapa: '....kKKWWKKKKKKKKKKWWKKk........' },
];
const SQUIRTLE_LENTES_2 = [
  { fila: 7, mapa: '...kKKKWWKkAAAAAAkKKKWWKk.......' },
  { fila: 8, mapa: '....kKKKWWKKKKKKKKKKWWKk........' },
];

const pad = (arr, n) => arr.map((r) => r.padEnd(n, '.').slice(0, n));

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
  const mBase = pad(MAPACHE_V7, 28);
  const mOpen = MAPACHE_V7_OPEN.map(o => ({ fila: o.fila, mapa: o.mapa.padEnd(28, '.').slice(0, 28) }));
  const mBlink = MAPACHE_V7_BLINK.map(o => ({ fila: o.fila, mapa: o.mapa.padEnd(28, '.').slice(0, 28) }));

  const sBase = pad(SQUIRTLE_V7, 33);
  const sOpen = SQUIRTLE_LENTES_1.map(o => ({ fila: o.fila, mapa: o.mapa.padEnd(33, '.').slice(0, 33) }));
  const sBlink = SQUIRTLE_LENTES_2.map(o => ({ fila: o.fila, mapa: o.mapa.padEnd(33, '.').slice(0, 33) }));

  await sharp(Buffer.from(renderSvg(mBase, mOpen, COLORES_MAPACHE))).png().toFile(path.join(artifactDir, 'mapache_final_open.png'));
  await sharp(Buffer.from(renderSvg(mBase, mBlink, COLORES_MAPACHE))).png().toFile(path.join(artifactDir, 'mapache_final_blink.png'));
  await sharp(Buffer.from(renderSvg(sBase, sOpen, COLORES_SQUIRTLE))).png().toFile(path.join(artifactDir, 'squirtle_final_1.png'));
  await sharp(Buffer.from(renderSvg(sBase, sBlink, COLORES_SQUIRTLE))).png().toFile(path.join(artifactDir, 'squirtle_final_2.png'));
  console.log('Saved v7 finals!');
}

run().catch(console.error);
