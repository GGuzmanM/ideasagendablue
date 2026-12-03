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
  g: '#a8a29e', // Sombra gris suave (para papada/contornos internos)
  M: '#78716c', // Antifaz y oreja interior gris topo
  m: '#57534e', // Rayas cola oscuras
  N: '#0f172a', // Ojitos y naricita
  W: '#ffffff', // Brillo ojito
  F: '#ef4444', // Fresa rojo brillante
  f: '#dc2626', // Fresa sombra
  s: '#7f1d1d', // Semillas oscuras
  w: '#fca5a5', // Brillo fresa
  H: '#a3e635', // Hoja verde lima
  h: '#65a30d', // Tallo / sombra hoja
};

// 28 columnas exactas en TODAS las filas
const MAPACHE_V6 = [
  '.....k...k...k..............', // 0: Puntas corona (inclinada a la izq)
  '....kCk.kCk.kCk.............', // 1: Picos dorados
  '....kCCkCCCkCCk.............', // 2: Cuerpo corona
  '....kCcJcCcJcCk.............', // 3: Joyas rojas
  '...kkCCCCCCCCkk..kkk........', // 4: Base corona + oreja der
  '..kGMkCCCCCCkGGGkGMGk.......', // 5: Orejas redondas + cabeza
  '..kGGkGGGGGGGGGGkGGk........', // 6: Tope cabeza
  '..kGGGGGGGGGGGGGGGGGk.......', // 7: Frente redonda
  '.kGGGGGGGGGGGGGGGGGGGk......', // 8: Cabeza ensanchándose
  '............................', // 9: (Antifaz y ojitos)
  '............................', // 10: (Antifaz, ojitos y nariz)
  '.kGGkMMMkGGGGGGkMMMkGk......', // 11: Base antifaz + boquita
  '.kGGGGGGGGggggGGGGGGk.......', // 12: Papada tierna en gris suave (no negro!)
  '.kGGGGGGGGGGGGGGGGGGk.......', // 13: Cuello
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

const MAPACHE_V6_OPEN = [
  { fila: 9,  mapa: '.kGGkMMMkGGGGGGkMMMkGk......' },
  { fila: 10, mapa: '.kGkMNMMMkGGNkGkMMNMkGk.....' },
];
// En fila 10, fijémonos en el contorno derecho: fila 8 tiene k en col 21, fila 11 tiene k en col 21!
// Así que en fila 9 y 10 la k derecha debe estar en col 21 o 22 para no dejar huecos!
const MAPACHE_V6_OPEN_FIXED = [
  { fila: 9,  mapa: '.kGGkMMMkGGGGGGGkMMMkGk.....' }, // k izq col 1, k der col 22
  { fila: 10, mapa: '.kGkMNWMkGGGNGGGkMWNMkGk....' }, // k izq col 1, k der col 23 -> ajustemos a col 22!
];

// Verifiquemos cols de filas 8..12:
// fila 8:  '.kGGGGGGGGGGGGGGGGGGGk......' -> col 1..21 (ancho 21)
// fila 9:  '.kGGkMMMkGGGGGGGkMMMkGk.....' -> col 1..22 (ancho 22)
// fila 10: '.kGkMNWMkGGGNGGGkMWNMkGk....' -> col 1..23 (ancho 23)
// fila 11: '.kGGkMMMkGGGGGGGkMMMkGk.....' -> col 1..22
// fila 12: '.kGGGGGGGGggggGGGGGGGk......' -> col 1..21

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

const SQUIRTLE_V6 = [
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
  '......kAAAAAAAAAAAAAAk..........', // 10: Hocico limpio (sin puntos feos!)
  '.......kAAAkkkkkkAAAk...........', // 11: Sonrisita confiada y limpia
  '.......kAAAAAAAAAAAAk...........', // 12: Mentón ancho conectado a brazos
  '.....kkkAAAAAAAAAAAAkkk.........', // 13: Hombros robustos + borde caparazón
  '....kLLAAAkkkkkkkAAAAkWk........', // 14: Brazos cruzados + borde blanco
  '...kAAAAAALLLAAAAkAAAAkBk.......', // 15: Brazo derecho sobre izquierdo
  '...kAAAAkAAAAAAAAkAAAAkBBk......', // 16: Brazos cruzados bien gorditos
  '....kkkkPPPPPPPPPPkkkkBBBk..kkk.', // 17: Pecho crema ancho + tope cola
  '.....kPPPPPPdPPPPPPkBBBBBk.kAAAk', // 18: Caparazón frontal + cola celeste
  '....kPPPPPPPdPPPPPPPkBBBBk.kALAk', // 19: Línea vertical limpia + espiral cola
  '....kPPdddddddddddPPkBBBk..kAkAk', // 20: Línea horizontal limpia (simétrica!) + cola
  '....kPPkPPPPdPPPPkPPkBBk...kAAAk', // 21: Piernas musculosas + cola
  '...kAAkPPPPPdPPPPPkAAk.....kAAk.', // 22: Piernas + cola enroscada
  '..kLAAkPPPPPdPPPPPkAAkk...kAAk..', // 23: Muslos + base cola
  '..kAAAkpppppppppppkAAAkkkkkk....', // 24: Base caparazón + unión cola
  '..kAAak..kkkkkkkk..kAAak........', // 25: Pies
  '.kAAAk..............kAAAk.......', // 26: Garras / pies
  '.kkkk................kkkk.......', // 27: Suelo
];

const SQUIRTLE_LENTES_1 = [
  { fila: 7, mapa: '...kKKWWKKkAAAAAAkKKWWKKk.......' },
  { fila: 8, mapa: '....kKKWWKKKKKKKKKKWWKKk........' },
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
  const outDir = path.resolve(__dirname, 'nuevos_preview');
  const mBase = pad(MAPACHE_V6, 28);
  mBase[11] = '.kGGkMMMkGGGGGGGkMMMkGk.....';
  mBase[12] = '.kGGGGGGGGggggGGGGGGGk......';
  const mOpen = [
    { fila: 9,  mapa: '.kGGkMMMkGGGGGGGkMMMkGk.....'.padEnd(28, '.') },
    { fila: 10, mapa: '.kGkMNWMkGGGNGGGkMWNMkGk....'.padEnd(28, '.') },
  ];
  await sharp(Buffer.from(renderSvg(mBase, mOpen, COLORES_MAPACHE))).png().toFile(path.join(outDir, 'mapache_v6.png'));
  await sharp(Buffer.from(renderSvg(pad(SQUIRTLE_V6, 32), pad(SQUIRTLE_LENTES_1.map(o => o.mapa), 32).map((m, idx) => ({ fila: SQUIRTLE_LENTES_1[idx].fila, mapa: m })), COLORES_SQUIRTLE))).png().toFile(path.join(outDir, 'squirtle_v6.png'));
  console.log('Saved v6 previews!');
}

run().catch(console.error);
