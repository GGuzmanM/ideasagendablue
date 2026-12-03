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
  P: '#fda4af',
  F: '#ef4444',
  f: '#dc2626',
  s: '#7f1d1d',
  w: '#fca5a5',
  H: '#a3e635',
  h: '#65a30d',
};

const MAPACHE_FINAL = [
  '.......k...k...k..............', // 0: Puntas corona
  '......kCk.kCk.kCk.............', // 1: Picos dorados
  '......kCCkCCCkCCk.............', // 2: Cuerpo corona
  '......kCcJcCcJcCk.............', // 3: Joyas rojas
  '...kkk.kCCCCCCCk.kkk..........', // 4: Orejitas triangulares + corona
  '..kEEk.kGGGGGGGk.kEEk.........', // 5: Borde interno claro orejas
  '..kEMkGGGGGGGGGGGkMEk.........', // 6: Orejitas + tope cabeza
  '..kGGkGGGGGGGGGGGkGGk.........', // 7: Cabeza
  '.kGGGGGGGGgGgGGGGGGGGk........', // 8: Frente con rayita típica
  '..............................', // 9: (Antifaz + ojitos)
  '..............................', // 10: (Antifaz + hocico crema + nariz)
  'kGGGGMMMMEEEEEEMMMMGGGk.......', // 11: Cachetes peludos + hocico crema
  '.kkGGGGGEEmmmEEGGGGGkk........', // 12: Sonrisita dulce suave
  '..kGGGGgEEEEEEEgGGGGk.........', // 13: Cuello y pancita crema
  '..kGGGGgEEEEEEgGGhkGk.........', // 14: Tallo fresa
  '..kGGGGgEEEEEkkHHHkk..........', // 15: Hojitas verdes
  '..kGGGGgEEEkkHHHHHHHk.........', // 16: Corona hojas
  '.kGGGGGgEEkFFFFwwFFFFk........', // 17: Tope fresa con brillo
  'kMMkGGGkkkFFsFFFFFFsFFk.......', // 18: Cola esponjosa + bracito abrazando
  'kGGkGGkGGGkFFFFFFFFFFFk.......', // 19: Cola rayada + brazo + fresa
  'kMMkGGkGGGkFFsFFFFFsFFk.......', // 20: Cola rayada + brazo + fresa
  'kGGkGGGkkkFFFFFFFFFFFFk.......', // 21: Cola + base brazo + fresa
  'kMMkGGGGGGkFFsFFFFsFFFk.......', // 22: Cola + fresa
  '.kk.kGGkkkGkFFFFFFFFfk........', // 23: Base cola + patita izq + fresa
  '....kEEkGGGgkFFsFFsFfk........', // 24: Patita izq crema + fresa
  '....kEEkGGGGgkffffffk.........', // 25: Patita + punta fresa
  '.....kk.kkkkk.kkkkkk..........', // 26: Base
];

const MAPACHE_OPEN = [
  { fila: 9,  mapa: '.kGGkMMMkGGgGGkMMMkGGk........' },
  { fila: 10, mapa: 'kGGkMMWNmkENEmkWNMMkGGk.......' },
];

const MAPACHE_BLINK = [
  { fila: 9,  mapa: '.kGGkMMMkGGgGGkMMMkGGk........' },
  { fila: 10, mapa: 'kGGkMMkkMkENEmkMkkMMkGGk......' },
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

const SQUIRTLE_FINAL = [
  '.........kkkkkkkk...............', // 0: Tope cabeza redonda GBA
  '.......kkLLAAAAAAkk.............', // 1: Brillo frente
  '......kLLLAAAAAAAAAk............', // 2: Frente amplia
  '.....kLLAAAAAAAAAAAAk...........', // 3: Cabeza
  'kk...kAAAAAAAAAAAAAAk.....kk....', // 4: Puntas afiladas de los lentes!
  '.kKKkAAAAAAAAAAAAAAAAk..kkKKk...', // 5: Lentes subiendo en diagonal
  '..kKKKkAAAAAAAAAAAAAAAkKKKKk....', // 6: Marcos en punta
  '................................', // 7: (Lentes con reflejos)
  '................................', // 8: (Lentes con reflejos + puente)
  '.....kKKKKKKkkKKKKKKk...........', // 9: Base lentes en V
  '.....kAAAAAAAAAAAAAAk...........', // 10: Mejillas
  '......kAAkkkkkkkkAAk............', // 11: Sonrisa clásica Squirtle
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

const SQUIRTLE_LENTES_1 = [
  { fila: 7, mapa: '...kKKWWKKkAAAAkKKWWKKk.........' },
  { fila: 8, mapa: '....kKKWWKKKKKKKKWWKKk..........' },
];

const SQUIRTLE_LENTES_2 = [
  { fila: 7, mapa: '...kKKKWWKkAAAAkKKKWWKk.........' },
  { fila: 8, mapa: '....kKKKWWKKKKKKWWKKk...........' },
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
  await sharp(Buffer.from(renderSvg(pad(MAPACHE_FINAL, 30), pad(MAPACHE_OPEN.map(o => o.mapa), 30).map((m, i) => ({ fila: MAPACHE_OPEN[i].fila, mapa: m })), COLORES_MAPACHE))).png().toFile(path.join(artifactDir, 'mapache_final_open.png'));
  await sharp(Buffer.from(renderSvg(pad(MAPACHE_FINAL, 30), pad(MAPACHE_BLINK.map(o => o.mapa), 30).map((m, i) => ({ fila: MAPACHE_BLINK[i].fila, mapa: m })), COLORES_MAPACHE))).png().toFile(path.join(artifactDir, 'mapache_final_blink.png'));
  await sharp(Buffer.from(renderSvg(pad(SQUIRTLE_FINAL, 32), pad(SQUIRTLE_LENTES_1.map(o => o.mapa), 32).map((m, i) => ({ fila: SQUIRTLE_LENTES_1[i].fila, mapa: m })), COLORES_SQUIRTLE))).png().toFile(path.join(artifactDir, 'squirtle_final_1.png'));
  await sharp(Buffer.from(renderSvg(pad(SQUIRTLE_FINAL, 32), pad(SQUIRTLE_LENTES_2.map(o => o.mapa), 32).map((m, i) => ({ fila: SQUIRTLE_LENTES_2[i].fila, mapa: m })), COLORES_SQUIRTLE))).png().toFile(path.join(artifactDir, 'squirtle_final_2.png'));
  console.log('Saved v9 finals!');
}

run().catch(console.error);
