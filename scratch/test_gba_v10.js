const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const COLORES_MAPACHE = {
  '.': null,
  k: '#1f242d',
  d: '#4b5563',
  C: '#fbbf24',
  c: '#d97706',
  J: '#ef4444',
  G: '#cbd5e1',
  g: '#94a3b8',
  M: '#475569',
  m: '#334155',
  E: '#f8fafc',
  e: '#e2e8f0',
  N: '#0f172a',
  W: '#ffffff',
  F: '#ef4444',
  f: '#dc2626',
  s: '#7f1d1d',
  w: '#fca5a5',
  H: '#a3e635',
  h: '#65a30d',
};

// 34 cols x 27 filas: espacio extra a la izquierda para una COLA DE MAPACHE esponjosa, curva y rayada!
const MAPACHE_V10 = [
  '...........k...k...k..............', // 0: Puntas corona
  '..........kCk.kCk.kCk.............', // 1: Picos dorados
  '..........kCCkCCCkCCk.............', // 2: Cuerpo corona
  '..........kCcJcCcJcCk.............', // 3: Joyas rojas
  '.......kkk.kCCCCCCCk.kkk..........', // 4: Orejitas triangulares + corona
  '......kEEk.kGGGGGGGk.kEEk.........', // 5: Borde interno claro orejas
  '......kEMkGGGGGGGGGGGkMEk.........', // 6: Orejitas + tope cabeza
  '......kGGkGGGGGGGGGGGkGGk.........', // 7: Cabeza
  '.....kGGGGGGGGgGgGGGGGGGGk........', // 8: Frente con rayita típica
  '..................................', // 9: (Antifaz + ojitos)
  '..................................', // 10: (Antifaz + hocico crema + nariz)
  '....kGGGGMMMMEEEEEEMMMMGGGk.......', // 11: Cachetes peludos + hocico crema
  '.....kkGGGGGEEmmmEEGGGGGkk........', // 12: Sonrisita dulce
  '......kGGGGgEEEEEEEgGGGGk.........', // 13: Cuello y pancita crema
  '..kkk.kGGGGgEEEEEEgGGhkGk.........', // 14: Punta cola izq! + tallo fresa
  '.kMMMkGGGGgEEEEEkkHHHkk...........', // 15: Cola esponjosa curva (anillo oscuro) + hojas
  'kGGGGkGGGGgEEEkkHHHHHHHk..........', // 16: Cola esponjosa (anillo claro) + hojas
  'kMMMMkGGGgEEkFFFFwwFFFFk..........', // 17: Cola esponjosa (anillo oscuro) + fresa
  'kGGGGkGGkkkFFsFFFFFFsFFk..........', // 18: Cola esponjosa (anillo claro) + bracito
  'kMMMMkGkGGGkFFFFFFFFFFFk..........', // 19: Cola esponjosa (anillo oscuro) + fresa
  '.kGGGkkGGGGkFFsFFFFFsFFk..........', // 20: Base cola curvándose hacia el cuerpo
  '..kMMGGGGGGkFFFFFFFFFFFk..........', // 21: Unión cola-cuerpo + fresa
  '...kkGGGGGGkFFsFFFFsFFFk..........', // 22: Cuerpo redondeado + fresa
  '.....kGGkkkGkFFFFFFFFfk...........', // 23: Patita izq + fresa
  '.....kEEkGGGgkFFsFFsFfk...........', // 24: Patita izq crema + fresa
  '.....kEEkGGGGgkffffffk............', // 25: Patita + punta fresa
  '......kk.kkkkk.kkkkkk.............', // 26: Suelo
];

const MAPACHE_V10_OPEN = [
  { fila: 9,  mapa: '.....kGGkMMMkGGgGGkMMMkGGk........' },
  { fila: 10, mapa: '....kGGkMMWNmkENEmkWNMMkGGk.......' },
];

const COLORES_SQUIRTLE = {
  '.': null,
  k: '#101c2e',
  K: '#020617',
  W: '#ffffff',
  w: '#cbd5e1',
  L: '#99e6ff',
  A: '#50b5e0',
  a: '#2b7a9e',
  P: '#f6e7a6',
  p: '#cfb86d',
  d: '#8a7335',
  B: '#b85c38',
  b: '#7a371c',
};

// 32 cols x 29 filas: lentes más ALTOS y ANCHOS (filas 3..9), puntas gruesas y 2 franjas blancas nítidas!
const SQUIRTLE_V10 = [
  '.........kkkkkkkk...............', // 0: Tope cabeza redonda GBA
  '.......kkLLAAAAAAkk.............', // 1: Brillo frente
  '......kLLLAAAAAAAAAk............', // 2: Frente
  'kk...kLLAAAAAAAAAAAAk......kk...', // 3: Puntas superiores de los lentes!
  'kKKk.kAAAAAAAAAAAAAAk...kkKKk...', // 4: Puntas gruesas subiendo
  '.kKKKkAAAAAAAAAAAAAAAk.kKKKk....', // 5: Lentes altos angulados
  '................................', // 6: (Lentes altos parte sup con reflejos)
  '................................', // 7: (Lentes altos parte med con reflejos)
  '................................', // 8: (Lentes altos parte inf + puente V)
  '.....kKKKKKKKkkKKKKKKKk.........', // 9: Base gruesa de lentes en V
  '.....kAAAAAAAAAAAAAAAk..........', // 10: Mejillas
  '......kAAkkkkkkkkAAk............', // 11: Sonrisa clásica
  '.......kAAAAAAAAaak.............', // 12: Mentón con sombra
  '......kkAAAAAAAaakWk............', // 13: Cuello + borde blanco caparazón
  '....kkLLAAkkkkkAAkWBk...........', // 14: Brazo izq adelante + borde blanco + marrón
  '...kLLAAAAkAAAkAAkWBBk..........', // 15: Brazo izq + pecho + caparazón
  '...kAAaaaakPPPkkWkWBBBk.........', // 16: Mano + caparazón frontal + marrón
  '....kkPPPPPPPPPPkWWBBBk...kkk...', // 17: Pecho crema + tope cola
  '.....kPPPPdPPPPPPkWBBBBk.kLLAk..', // 18: Placas pecho + espiral cola
  '.....kPPPPdPPPPPPkWBBBBk.kLAaAk.', // 19: Placas pecho + cola
  '....kPPdddddddddPkWWBBBk.kAkAAk.', // 20: Línea horizontal limpia + cola
  '....kPPPPPdPPPPPPkWBBBBk.kAAAAk.', // 21: Placas inferiores + cola
  '...kAAkPPPdPPPPPkAAkBBk..kAAaak.', // 22: Piernas + cola
  '..kLAAkPPpdpppppkAAkBk..kAAaak..', // 23: Muslos + sombra caparazón + cola
  '..kAAAkpppppppppkAAakk.kAAaak...', // 24: Piernas + unión cola
  '..kAAaak.kkkkkkk.kAAakkkAAak....', // 25: Pies y cola conectada
  '.kLAAak...........kAAaakkak.....', // 26: Garras / pies
  '.kAAak............kAAak.........', // 27: Base pies
  '..kkk..............kkk..........', // 28: Suelo
];

// Lentes altos (3 filas de cuerpo + puntas en filas 3..5 + base en fila 9)
const SQUIRTLE_V10_LENTES_1 = [
  { fila: 6, mapa: '..kKKKKWWKKkAAAAkKKWWKKKKk......' },
  { fila: 7, mapa: '...kKKKWWKKKkkkkKKKWWKKKk.......' },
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
  const artifactDir = 'C:/Users/User/.gemini/antigravity/brain/253ec110-f104-4fe8-8489-5cbe266f4a3c';
  await sharp(Buffer.from(renderSvg(pad(MAPACHE_V10, 34), pad(MAPACHE_V10_OPEN.map(o => o.mapa), 34).map((m, i) => ({ fila: MAPACHE_V10_OPEN[i].fila, mapa: m })), COLORES_MAPACHE))).png().toFile(path.join(artifactDir, 'mapache_final_open.png'));
  await sharp(Buffer.from(renderSvg(pad(SQUIRTLE_V10, 32), pad(SQUIRTLE_V10_LENTES_1.map(o => o.mapa), 32).map((m, i) => ({ fila: SQUIRTLE_V10_LENTES_1[i].fila, mapa: m })), COLORES_SQUIRTLE))).png().toFile(path.join(artifactDir, 'squirtle_final_1.png'));
  console.log('Saved v10 finals!');
}

run().catch(console.error);
