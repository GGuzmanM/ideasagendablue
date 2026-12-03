const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// ============================================================================
// 1. MAPACHE CHIBI CON CORONA Y FRESITA (30 cols x 28 filas)
// ============================================================================
const COLORES_MAPACHE = {
  '.': null,
  k: '#292524', // Contorno carbón suave (como el sticker original)
  C: '#fbbf24', // Corona dorada cálida
  c: '#f59e0b', // Corona sombra
  J: '#ef4444', // Joyita roja
  G: '#d6d3d1', // Pelaje gris crema cálido
  g: '#a8a29e', // Sombra suave gris
  M: '#78716c', // Antifaz y orejas gris topo
  m: '#57534e', // Rayas cola oscuras
  N: '#1c1917', // Ojitos y nariz
  F: '#ef4444', // Fresa rojo brillante
  f: '#dc2626', // Fresa sombra
  s: '#7f1d1d', // Semillitas oscuras
  w: '#fca5a5', // Brillo fresa
  H: '#a3e635', // Hoja verde lima
  h: '#65a30d', // Tallo / sombra hoja
};

const MAPACHE_PRO = [
  '.....k...k...k................', // 0: Puntas corona (inclinada a la izq como en el sticker!)
  '....kCk.kCk.kCk...............', // 1: Picos dorados
  '....kCCkCCCkCCk...............', // 2: Cuerpo corona
  '....kCcJcCcJcCk...............', // 3: Joyas rojas de la corona
  '...kkCCCCCCCCkk..kkk..........', // 4: Base corona + oreja derecha redonda
  '..kGMkCCCCCCkGGGkGMGk.........', // 5: Oreja izq + cabeza + oreja der
  '..kGGkGGGGGGGGGGkGGk..........', // 6: Tope cabeza redondeado
  '..kGGGGGGGGGGGGGGGGGk.........', // 7: Frente suave
  '.kGGGGGGGGGGGGGGGGGGk.........', // 8: Cabeza ensanchándose
  '..............................', // 9: (Antifaz y ojitos)
  '..............................', // 10: (Antifaz, ojitos y nariz)
  '.kGGkMMMkGGGGGGkMMMkGk........', // 11: Base antifaz + boquita
  '.kGGGGGGGGkkkkGGGGGGk.........', // 12: Cachetes y papada tierna
  '.kGGGGGGGGGGGGGGGGGGk.........', // 13: Cuello suave
  '.kGGGGGGGGGGGGGGGhkGk.........', // 14: Tallo de la fresita
  '.kGGGGGGGGGGGGkkHHHkk.........', // 15: Hojitas verdes de fresa
  '.kGGGGGGGGGGkkHHHHHHHk........', // 16: Corona de hojas
  '.kGGGGGGGGGkFFFFwwFFFFk.......', // 17: Tope fresa con brillito
  'kmmGGGGGGGGkFFsFFFFsFFk.......', // 18: Cola asomando + fresa
  'kGGkGGGGkkkFFFFFFFFFFFFk..kk..', // 19: Cola + bracito abrazando + patita der
  'kmmkGGGkGGGGkFFsFFFsFFFk.kGGk.', // 20: Cola + bracito + fresa + patita der
  'kGGkGGGkGGGGkFFFFFFFFFFk.kGGk.', // 21: Cola + bracito + fresa + patita der
  '.kk.kGGGkkkkFFFFsFFsFFFkkGGk..', // 22: Base brazo + fresa + patita der
  '....kGGkkGGGkFFFFFFFFFfkGGk...', // 23: Patita izq + fresa + patita der
  '....kGkGGkGGGkFFsFFsFfkGGk....', // 24: Patita izq + cuerpo + fresa
  '....kGkGGkGGGGkffffffkGGk.....', // 25: Patita izq + punta fresa
  '.....kggggGGGGGGkkkkkkkk......', // 26: Base redondeada
  '......kkkkkkkkkk..............', // 27: Suelo
];

const MAPACHE_PRO_OPEN = [
  { fila: 9,  mapa: '.kGGkMMMkGGGGGGkMMMkGk........' },
  { fila: 10, mapa: '.kGkMNMMMkGGNGGkMMNMkGk.......' },
];

const MAPACHE_PRO_BLINK = [
  { fila: 9,  mapa: '.kGGkMMMkGGGGGGkMMMkGk........' },
  { fila: 10, mapa: '.kGkMkkkMkGGNGGkMkkkMkGk......' },
];

// ============================================================================
// 2. SQUIRTLE CON LENTES EN PUNTA (32 cols x 28 filas)
// ============================================================================
const COLORES_SQUIRTLE = {
  '.': null,
  k: '#090d16', // Contorno negro nítido
  A: '#54b8e0', // Azul celeste exacto del dibujo
  a: '#3694ba', // Azul sombra
  L: '#a5e1f7', // Brillo celeste claro
  K: '#0f172a', // Lentes negros
  W: '#ffffff', // Reflejo blanco en lentes / borde caparazón
  P: '#efe4b5', // Pecho amarillo crema suave (exacto de la foto)
  p: '#c9bc8f', // Sombra suave pecho
  d: '#57534e', // Líneas finas del caparazón frontal
  B: '#a66846', // Caparazón marrón rojizo
  b: '#7c482b', // Caparazón sombra
};

const SQUIRTLE_PRO = [
  '..........kkkkkkkk..............', // 0: Tope cabeza redonda
  '........kkLLAAAAAAkk............', // 1: Brillo en la frente
  '.......kLLLAAAAAAAAAAk..........', // 2: Cabeza
  '......kLLAAAAAAAAAAAAAk.........', // 3: Cabeza ancha
  'kk....kAAAAAAAAAAAAAAAk....kk...', // 4: Puntas afiladas de los lentes!
  '.kKKk.kAAAAAAAAAAAAAAAk.kkKKk...', // 5: Lentes subiendo en diagonal
  '..kKKKkAAAAAAAAAAAAAAAkKKKKk....', // 6: Marcos en punta
  '............................', // 7: (Lentes con reflejos diagonales)
  '............................', // 8: (Lentes con reflejos + pico central)
  '.....kKKKKKKkAAkKKKKKKk.........', // 9: Puente de lentes bajando sobre nariz
  '......kAAAAkAAAAkAAAAk..........', // 10: Hocico con puntito nasal
  '......kAAkkkkkkkkkkAAk..........', // 11: Sonrisa confiada ancha
  '.......kAAAAAAAAAAAAk...........', // 12: Mentón ancho conectado a brazos
  '.....kkkAAAAAAAAAAAAkkk.........', // 13: Hombros robustos + borde caparazón
  '....kLLAAAkkkkkkkAAAAkWk........', // 14: Brazos cruzados + borde blanco
  '...kAAAAAALLLAAAAkAAAAkBk.......', // 15: Brazo derecho sobre izquierdo
  '...kAAAAkAAAAAAAAkAAAAkBBk......', // 16: Brazos cruzados bien gorditos
  '....kkkkPPPPPPPPPPkkkkBBBk..kkk.', // 17: Pecho crema ancho + tope cola
  '.....kPPPPPPdPPPPPPkBBBBBk.kAAAk', // 18: Caparazón frontal + cola celeste
  '....kPPPPPPPdPPPPPPPkBBBBk.kALAk', // 19: Línea vertical limpia + espiral cola
  '....kPPdddddddddPPPPkBBBk..kAkAk', // 20: Línea horizontal limpia + cola
  '....kPPkPPPPdPPPPkPPkBBk...kAAAk', // 21: Piernas musculosas + cola
  '...kAAkPPPPPdPPPPPkAAk.....kAAk.', // 22: Piernas + cola enroscada
  '..kLAAkPPPPPdPPPPPkAAkk...kAAk..', // 23: Muslos + base cola
  '..kAAAkpppppppppppkAAAkkkkkk....', // 24: Base caparazón + unión cola
  '..kAAak..kkkkkkkk..kAAak........', // 25: Pies
  '.kAAAk..............kAAAk.......', // 26: Garras / pies
  '.kkkk................kkkk.......', // 27: Suelo
];

// Ojo: SQUIRTLE_PRO tiene 32 cols:
const SQUIRTLE_LENTES_1 = [
  { fila: 7, mapa: '...kKKWWKKkAAAAAAkKKWWKKk.......' },
  { fila: 8, mapa: '....kKKWWKKKKKKKKKKWWKKk........' },
];
const SQUIRTLE_LENTES_2 = [
  { fila: 7, mapa: '...kKKKWWKkAAAAAAkKKKWWKk.......' },
  { fila: 8, mapa: '....kKKKWWKKKKKKKKKKWWKk........' },
];

// Asegurar que todas las filas tengan 32 chars
const pad32 = (arr) => arr.map((r) => r.padEnd(32, '.').slice(0, 32));
const pad30 = (arr) => arr.map((r) => r.padEnd(30, '.').slice(0, 30));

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
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  await sharp(Buffer.from(renderSvg(pad30(MAPACHE_PRO), MAPACHE_PRO_OPEN.map(o => ({...o, mapa: o.mapa.padEnd(30, '.')})), COLORES_MAPACHE))).png().toFile(path.join(outDir, 'mapache_v5.png'));
  await sharp(Buffer.from(renderSvg(pad32(SQUIRTLE_PRO), SQUIRTLE_LENTES_1.map(o => ({...o, mapa: o.mapa.padEnd(32, '.')})), COLORES_SQUIRTLE))).png().toFile(path.join(outDir, 'squirtle_v5.png'));
  console.log('Saved v5 previews!');
}

run().catch(console.error);
