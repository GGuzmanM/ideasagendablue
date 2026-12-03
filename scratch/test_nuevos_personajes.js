const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const COLORES_MAPACHE = {
  '.': null,
  k: '#1e293b', // Contorno oscuro suave
  C: '#fbbf24', // Corona dorada
  c: '#d97706', // Corona sombra
  J: '#ef4444', // Joya roja corona
  G: '#d6d3d1', // Gris claro cálido (pelaje)
  g: '#a8a29e', // Gris sombra
  M: '#64748b', // Gris antifaz y orejas
  m: '#475569', // Gris oscuro rayas cola
  N: '#0f172a', // Ojitos y nariz negra
  W: '#ffffff', // Brillo
  F: '#ef4444', // Fresa rojo vivo
  f: '#b91c1c', // Fresa rojo sombra
  S: '#fef08a', // Semillas claras
  s: '#450a0a', // Semillas oscuras
  H: '#84cc16', // Hoja verde fresa
  h: '#4d7c0f', // Tallo / sombra verde
};

// 26 columnas x 26 filas
const MAPACHE_BASE = [
  '.......k.....k.....k......', // 0: Puntas de la corona
  '......kCk...kCk...kCk.....', // 1: Puntas doradas
  '......kCCkkkCCCkkkCCk.....', // 2: Cuerpo corona
  '......kCcJCCcJCCcJCCk.....', // 3: Joyitas rojas de la corona
  '....kkkCCCCCCCCCCCCCkkk...', // 4: Base corona y tope orejas
  '...kGMkGGGGGGGGGGGGGkMGk..', // 5: Orejas redondas
  '...kGGkGGGGGGGGGGGGGkGGk..', // 6: Cabeza redonda
  '..kGGGGGGGGGGGGGGGGGGGGk..', // 7: Frente gris claro
  '..........................', // 8: (Ojos y antifaz)
  '..........................', // 9: (Ojos y antifaz)
  '..........................', // 10: (Antifaz y nariz)
  '..kGGGGGGkGGGGGGkGGGGGGk..', // 11: Cachetes y boquita
  '...kGGGGGGkkkkkkGGGGGGk...', // 12: Barbilla sonriente
  '..kGGGGGGGGGGGGGGGGGGGGk..', // 13: Cuello y hombros
  '..kGGGGGGGGGGGGGGhGGGGk...', // 14: Tallo de la fresita
  '.kGGGGGGGGGGGGGkkHHkGGk...', // 15: Hojitas verdes de la fresa
  '.kGGGGGGGGGGGGkHHHHHkGk...', // 16: Corona de hojas de la fresa
  '.kGGGGGGGGGGkFFFsFFsFFk...', // 17: Cuerpo y tope fresa con semillitas
  'kmmGGGGGGkkkFFFFFFFFFFk...', // 18: Cola rayada y bracito abrazando fresa
  'kGGkGGGGkGGGGkFFsFFFFsFk..', // 19: Bracito sobre fresa + fresa jugosa
  'kmmkGGGGkGGGkFFFsFFsFFfk..', // 20: Rayas de cola + fresa
  'kGGkGGGGGGGGkFFFFFFFFFFk..', // 21: Base cola + fresa
  '.kk.kGGkGGGGkFFsFFFFsFfk..', // 22: Patita izq + fresa
  '....kGGkGGGGGkFFsFFsFfk...', // 23: Patitas y punta fresa
  '....kggkGGGGGGkffffffk....', // 24: Base patita y fresa
  '.....kk.kkkkkk..kkkk......', // 25: Suelo
];

const MAPACHE_OJOS_ABIERTOS = [
  { fila: 8,  mapa: '..kGGkMMMMkGGGGkMMMMkGGk..' },
  { fila: 9,  mapa: '..kGkMMNWMMkNNkMMNWMMkGk..' },
  { fila: 10, mapa: '..kGkMMMMMMkNNkMMMMMMkGk..' },
];

const MAPACHE_OJOS_CERRADOS = [
  { fila: 8,  mapa: '..kGGkMMMMkGGGGkMMMMkGGk..' },
  { fila: 9,  mapa: '..kGkMMkkMMkNNkMMkkMMkGk..' },
  { fila: 10, mapa: '..kGkMMMMMMkNNkMMMMMMkGk..' },
];

const COLORES_SQUIRTLE = {
  '.': null,
  k: '#1e293b', // Contorno
  A: '#38bdf8', // Celeste principal
  a: '#0284c7', // Celeste sombra
  L: '#bae6fd', // Brillo celeste
  K: '#0f172a', // Lentes negros en punta
  W: '#ffffff', // Reflejo blanco en lentes / borde caparazón
  w: '#e2e8f0', // Borde caparazón sombra
  P: '#fef08a', // Pecho amarillo crema
  p: '#eab308', // Pecho sombra / líneas
  B: '#a16207', // Caparazón marrón
  b: '#78350f', // Caparazón marrón sombra
};

// 28 columnas x 26 filas
const SQUIRTLE_BASE = [
  '.........kkkkkkk............', // 0: Tope cabeza
  '.......kkLLAAAAAkk..........', // 1: Brillo en la frente
  '......kLLAAAAAAAAAk.........', // 2: Cabeza redonda
  '.....kAAAAAAAAAAAAAk........', // 3: Frente
  '.kk..kAAAAAAAAAAAAAk..kk....', // 4: Puntas extremas de lentes
  '..kKKkAAAAAAAAAAAAkKKk......', // 5: Marcos en punta hacia arriba
  '...kKKKkAAAAAAAAkKKKk.......', // 6: Lentes angulados
  '....kKWKKkAAAAkKKWKk........', // 7: Reflejos en lentes
  '.....kKWKKkkkkKKWKk.........', // 8: Puente de lentes sobre nariz
  '......kKKKKkkKKKKk..........', // 9: Base de lentes + hocico
  '......kAAkkkkkkAAk..........', // 10: Sonrisita confiada
  '.......kAAAAAAAAk...........', // 11: Mentón
  '.....kkkAAAAAAAAkkk.........', // 12: Hombros y borde caparazón
  '....kLLAAAAAAAAAAkWk........', // 13: Brazos cruzados + borde blanco
  '...kAAAkkkAAAkkkAAkBk.......', // 14: Brazos cruzados + caparazón marrón
  '...kAAkAAAAAAAAkAAkBBk......', // 15: Antebrazos cruzados
  '....kkkPPPPPPPPkkkBBBk..kkk.', // 16: Caparazón frontal crema + tope cola
  '.....kPPPPkPPPPkBBBBk.kkAAAk', // 17: Placas caparazón + cola celeste
  '....kPPPPPkPPPPPkBBk.kALAAAk', // 18: Caparazón + espiral cola
  '....kPPkPPkPPkPPkBk..kAAkAAk', // 19: Caparazón + cola
  '...kAAkPPPPPPPPkAAk..kAAAAk.', // 20: Piernas + cola enroscada
  '..kLAAkPPPPPPPPkAAkk.kAAkk..', // 21: Muslos + base cola
  '..kAAAk.kkkkkk.kAAakkkk.....', // 22: Piernas + unión cola
  '..kAAak........kAAak........', // 23: Pies
  '.kAAAk..........kAAAk.......', // 24: Garras/dedos
  '.kkkk............kkkk.......', // 25: Suelo
];

// Destello animado para Squirtle (en vez de cerrar ojos, destella el reflejo en los lentes)
const SQUIRTLE_BRILLO_1 = [
  { fila: 6, mapa: '...kKWKkAAAAAAAAkKWKk.......' },
  { fila: 7, mapa: '....kKWKKkAAAAkKKWKk........' },
];
const SQUIRTLE_BRILLO_2 = [
  { fila: 6, mapa: '...kKKWKAAAAAAAAKKWKk.......' },
  { fila: 7, mapa: '....kKKWKkAAAAkKKKWk........' },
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
    <rect width="${width}" height="${height}" fill="#0f172a" />
    ${rects}
  </svg>`;
}

async function run() {
  const outDir = path.resolve(__dirname, 'nuevos_preview');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  await sharp(Buffer.from(renderSvg(MAPACHE_BASE, MAPACHE_OJOS_ABIERTOS, COLORES_MAPACHE))).png().toFile(path.join(outDir, 'mapache_open.png'));
  await sharp(Buffer.from(renderSvg(MAPACHE_BASE, MAPACHE_OJOS_CERRADOS, COLORES_MAPACHE))).png().toFile(path.join(outDir, 'mapache_blink.png'));
  await sharp(Buffer.from(renderSvg(SQUIRTLE_BASE, SQUIRTLE_BRILLO_1, COLORES_SQUIRTLE))).png().toFile(path.join(outDir, 'squirtle_1.png'));
  await sharp(Buffer.from(renderSvg(SQUIRTLE_BASE, SQUIRTLE_BRILLO_2, COLORES_SQUIRTLE))).png().toFile(path.join(outDir, 'squirtle_2.png'));

  console.log('Saved previews to', outDir);
}

run().catch(console.error);
