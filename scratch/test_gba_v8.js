const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// ============================================================================
// 1. MAPACHE KAWAII ESTILO SPRITE (30 cols x 28 filas)
//    - Conserva la corona dorada y la fresita que gustaron
//    - Carita de mapache real: antifaz clásico, hocico crema, ojitos con brillo,
//      cachetitos peludos, pancita clara y cola esponjosa rayada
// ============================================================================
const COLORES_MAPACHE = {
  '.': null,
  k: '#1f242d', // Contorno oscuro suave
  d: '#4b5563', // Contorno medio gris oscuro (sel-out)
  C: '#fbbf24', // Corona dorada
  c: '#d97706', // Corona sombra
  J: '#ef4444', // Joyita roja
  G: '#cbd5e1', // Pelaje gris plata suave
  g: '#94a3b8', // Pelaje gris medio (sombra)
  M: '#475569', // Antifaz y rayas cola gris oscuro
  m: '#334155', // Antifaz sombra profunda
  E: '#f8fafc', // Crema/blanco (hocico, borde oreja, pancita)
  e: '#e2e8f0', // Crema sombra
  N: '#0f172a', // Pupila y naricita
  W: '#ffffff', // Destello blanco en ojitos
  P: '#fda4af', // Rubor rosado tierno en mejillas
  F: '#ef4444', // Fresa rojo brillante
  f: '#dc2626', // Fresa sombra
  s: '#7f1d1d', // Semillitas
  w: '#fca5a5', // Brillo fresa
  H: '#a3e635', // Hoja verde lima
  h: '#65a30d', // Tallo / sombra hoja
};

const MAPACHE_GBA = [
  '.......k...k...k..............', // 0: Puntas corona
  '......kCk.kCk.kCk.............', // 1: Picos dorados
  '......kCCkCCCkCCk.............', // 2: Cuerpo corona
  '......kCcJcCcJcCk.............', // 3: Joyas rojas
  '...kkk.kCCCCCCCk.kkk..........', // 4: Orejitas triangulares de mapache + corona
  '..kEEk.kGGGGGGGk.kEEk.........', // 5: Borde interno claro de orejas
  '..kEMkGGGGGGGGGGGkMEk.........', // 6: Orejitas + tope cabeza redondeada
  '..kGGkGGGGGGGGGGGkGGk.........', // 7: Cabeza
  '.kGGGGGGGGgGgGGGGGGGGk........', // 8: Frente con rayita típica de mapache en el centro!
  '..............................', // 9: (Antifaz + ojitos con brillo)
  '..............................', // 10: (Antifaz + hocico crema + nariz)
  'kGGGGMMMMEEEEEEMMMMGGGGk......', // 11: Cachetes peludos + hocico crema + sonrisita
  '.kkGGGGGEEkkkEEGGGGGkk........', // 12: Barbilla crema con sonrisita
  '..kGGGGgEEEEEEEgGGGGk.........', // 13: Cuello y pancita crema
  '..kGGGGgEEEEEEgGGhkGk.........', // 14: Tallo de la fresita
  '..kGGGGgEEEEEkkHHHkk..........', // 15: Hojitas verdes de fresa
  '..kGGGGgEEEkkHHHHHHHk.........', // 16: Corona de hojas
  '.kGGGGGgEEkFFFFwwFFFFk........', // 17: Tope fresa con brillo
  'kMMkGGGkkkFFsFFFFFFsFFk.......', // 18: Cola esponjosa + bracito abrazando fresa
  'kGGkGGkGGGkFFFFFFFFFFFk.......', // 19: Cola rayada + brazo + fresa
  'kMMkGGkGGGkFFsFFFFFsFFk.......', // 20: Cola rayada + brazo + fresa
  'kGGkGGGkkkFFFFFFFFFFFFk.......', // 21: Cola + base brazo + fresa
  'kMMkGGGGGGkFFsFFFFsFFFk.......', // 22: Cola + fresa
  '.kk.kGGkkkGkFFFFFFFFfk........', // 23: Base cola + patita izq + fresa
  '....kEEkGGGgkFFsFFsFfk........', // 24: Patita izq crema + fresa
  '....kEEkGGGGgkffffffk.........', // 25: Patita + punta fresa
  '.....kk.kkkkk.kkkkkk..........', // 26: Base
  '..............................', // 27
];

const MAPACHE_OPEN = [
  { fila: 9,  mapa: '.kGGkMMMkGGgGGkMMMkGGk........' },
  { fila: 10, mapa: 'kGGkMMNWmkENEmkWNMMkGGk.......' },
];
// En fila 10:
// Ojo izq: N (pupila) + W (brillo) dentro de M (antifaz)
// Centro: E N E (hocico crema con naricita negra!)
// Ojo der: W + N dentro de M

const MAPACHE_BLINK = [
  { fila: 9,  mapa: '.kGGkMMMkGGgGGkMMMkGGk........' },
  { fila: 10, mapa: 'kGGkMMkkMkENEmkMkkMMkGGk......' },
];

// ============================================================================
// 2. SQUIRTLE ESTILO POKÉMON VERDE HOJA / GBA (32 cols x 30 filas)
//    - Pose 3/4 icónica de GBA con sombreado de 3 tonos de celeste
//    - Lentes en punta negros estilo Escuadrón Squirtle
// ============================================================================
const COLORES_SQUIRTLE = {
  '.': null,
  k: '#101c2e', // Contorno oscuro azulado (técnico de GBA, más armónico que negro puro)
  K: '#020617', // Lentes negros en punta
  W: '#ffffff', // Reflejo blanco en lentes y borde caparazón
  w: '#cbd5e1', // Sombra borde caparazón
  L: '#99e6ff', // Brillo celeste claro
  A: '#50b5e0', // Celeste principal Squirtle GBA
  a: '#2b7a9e', // Celeste sombra
  P: '#f6e7a6', // Pecho amarillo crema GBA
  p: '#cfb86d', // Pecho sombra
  d: '#8a7335', // Líneas del caparazón frontal
  B: '#b85c38', // Caparazón trasero marrón rojizo GBA
  b: '#7a371c', // Caparazón trasero sombra
};

const SQUIRTLE_GBA = [
  '.........kkkkkkkk...............', // 0: Tope cabeza redonda GBA
  '.......kkLLAAAAAAkk.............', // 1: Brillo en la frente
  '......kLLLAAAAAAAAAk............', // 2: Frente amplia
  '.....kLLAAAAAAAAAAAAk...........', // 3: Cabeza
  'kk...kAAAAAAAAAAAAAAk.....kk....', // 4: Puntas afiladas de los lentes!
  '.kKKkAAAAAAAAAAAAAAAAk..kkKKk...', // 5: Lentes subiendo en diagonal
  '..kKKKkAAAAAAAAAAAAAAAkKKKKk....', // 6: Marcos en punta
  '................................', // 7: (Lentes con reflejos diagonales)
  '................................', // 8: (Lentes con reflejos + puente V)
  '.....kKKKKKKkkKKKKKKk...........', // 9: Base lentes en V
  '.....kAAAAAAAAAAAAAAk...........', // 10: Mejillas
  '......kAAkkkkkkkkAAk............', // 11: Sonrisa clásica de Squirtle
  '.......kAAAAAAAAaak.............', // 12: Mentón con sombra celeste
  '......kkAAAAAAAaakWk............', // 13: Cuello + borde blanco caparazón
  '....kkLLAAkkkkkAAkWBk...........', // 14: Brazo izq adelante + borde blanco + marrón
  '...kLLAAAAkAAAkAAkWBBk..........', // 15: Brazo izq + pecho + caparazón
  '...kAAaaaakPPPkkWkWBBBk.........', // 16: Mano con deditos + caparazón frontal + marrón
  '....kkPPPPPPPPPPkWWBBBk...kkk...', // 17: Pecho crema + caparazón + tope cola
  '.....kPPPPdPPPPPPkWBBBBk.kLLAk..', // 18: Placas pecho + espiral cola
  '.....kPPPPdPPPPPPkWBBBBk.kLAaAk.', // 19: Placas pecho + cola
  '....kPPdddddddddPkWWBBBk.kAkAAk.', // 20: Línea horizontal limpia + cola
  '....kPPPPPdPPPPPPkWBBBBk.kAAAAk.', // 21: Placas inferiores + cola
  '...kAAkPPPdPPPPPkAAkBBk..kAAaak.', // 22: Pierna izq + pierna der + cola
  '..kLAAkPPpdpppppkAAkBk..kAAaak..', // 23: Muslos + sombra caparazón + cola
  '..kAAAkpppppppppkAAakk.kAAaak...', // 24: Piernas + unión cola
  '..kAAaak.kkkkkkk.kAAakkkAAak....', // 25: Pies y cola conectada
  '.kLAAak...........kAAaakkak.....', // 26: Garras / pies
  '.kAAak............kAAak.........', // 27: Base pies
  '..kkk..............kkk..........', // 28: Suelo
  '................................', // 29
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
  const outDir = path.resolve(__dirname, 'nuevos_preview');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  await sharp(Buffer.from(renderSvg(pad(MAPACHE_GBA, 30), pad(MAPACHE_OPEN.map(o => o.mapa), 30).map((m, i) => ({ fila: MAPACHE_OPEN[i].fila, mapa: m })), COLORES_MAPACHE))).png().toFile(path.join(outDir, 'mapache_gba_v8.png'));
  await sharp(Buffer.from(renderSvg(pad(SQUIRTLE_GBA, 32), pad(SQUIRTLE_LENTES_1.map(o => o.mapa), 32).map((m, i) => ({ fila: SQUIRTLE_LENTES_1[i].fila, mapa: m })), COLORES_SQUIRTLE))).png().toFile(path.join(outDir, 'squirtle_gba_v8.png'));
  console.log('Saved v8 GBA previews!');
}

run().catch(console.error);
