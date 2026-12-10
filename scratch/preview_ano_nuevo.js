const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// Sprite Pixel Art de Año Nuevo: Fuegos artificiales estallando + Copa Dorada de Brindis con burbujas (17 cols x 21 filas)
const COLORES_ANO_NUEVO = {
  '.': null,
  Y: '#fbbf24', // Oro vivo
  y: '#d97706', // Oro sombra
  W: '#fef08a', // Champán brillante / luz
  w: '#ffffff', // Blanco destello
  B: '#38bdf8', // Fuego artificial celeste
  M: '#f472b6', // Fuego artificial magenta
  k: '#1e293b', // Contorno suave
};

const ANO_NUEVO_PIXEL = [
  '..B.....W.....M..', // 0: Chispas de fuegos artificiales
  '.B.B...W.W...M.M.', // 1: Estallido superior
  '..B..w..W..w..M..', // 2: Destellos
  '....w.......w....', // 3: Burbujas subiendo
  '......W...W......', // 4: Burbujas champán
  '....kkkkkkkkk....', // 5: Borde copa dorada
  '....kYYYYYYyk....', // 6: Champán dorado en copa
  '....kYWWWWwyk....', // 7: Brillo líquido dorado
  '.....kYYYYyk.....', // 8: Copa afinándose
  '.....kYYYyyk.....', // 9: Base copa
  '......kYYyk......', // 10: Tallo copa
  '.......kYk.......', // 11: Tallo fino
  '.......kYk.......', // 12: Tallo fino
  '......kYYYk......', // 13: Pie copa
  '.....kYYYYYk.....', // 14: Base copa dorada
  '....kkkkkkkkk....', // 15: Suelo base
  '..Y.W..2027..W.Y.', // (Los números 2027 se ven mejor en píxeles reales!)
];

// Hagamos un diseño de 17x20 con "2027" o Fuegos Artificiales + Copa Dorada súper nítidos!
const COPA_Y_FUEGOS = [
  '..B.....w.....M..', // 0: Fuegos artificiales arriba
  '.B.B...w.w...M.M.', // 1: Estallidos color
  '..B...Y...Y...M..', // 2: Destellos dorados
  '.......W.W.......', // 3: Burbujas subiendo
  '....kkkkkkkkk....', // 4: Borde superior copa
  '....kWWWWWWyk....', // 5: Espuma champán
  '....kYYYYYYyk....', // 6: Copa llena dorada
  '....kYYWWYYyk....', // 7: Brillo en copa
  '.....kYYYYyk.....', // 8: Curva copa
  '......kYYyk......', // 9: Base cáliz
  '.......kYk.......', // 10: Tallo
  '.......kYk.......', // 11: Tallo
  '......kYYYk......', // 12: Base pie
  '....kkkkkkkkk....', // 13: Pie copa
  '.................', // 14
  'kYYk.kYYk.kYYk.kY', // 15: "2027" en pixel art mini? 17 cols -> 3x5 por dígito = 4*3 + 3 = 15 cols! Cabe exacto!
  '...k.k..k....k..k', // 16
  'kYYk.k..k.kYYk..k', // 17
  'k....k..k.k.....k', // 18
  'kYYk.kYYk.kYYk..k', // 19
];

// Revisemos el 2027 en 17 cols (indices 0..16):
// '2': cols 1..3 (3 cols)
// gap: col 4
// '0': cols 5..7 (3 cols)
// gap: col 8
// '2': cols 9..11 (3 cols)
// gap: col 12
// '7': cols 13..15 (3 cols)
// margen der: col 16
// Total = 17 cols exactas!
const ANO_NUEVO_PERFECT = [
  '..B.....w.....M..', // 0: Fuegos artificiales (celeste, blanco, magenta)
  '.B.B...Y.Y...M.M.', // 1: Estallidos
  '..B...w...w...M..', // 2: Chispas
  '.......W.W.......', // 3: Burbujas champán
  '....kkkkkkkkk....', // 4: Borde copa
  '....kWWWWWWwk....', // 5: Espuma champán
  '....kYYYYYYyk....', // 6: Copa dorada
  '....kYYWWYYyk....', // 7: Brillo
  '.....kYYYYyk.....', // 8: Copa
  '......kYYyk......', // 9: Base cáliz
  '.......kYk.......', // 10: Tallo
  '......kYYYk......', // 11: Pie copa
  '....kYYYYYYYk....', // 12: Base dorada
  '.................', // 13: Espacio
  '.YYY.YYY.YYY.YYY.', // 14: 2 0 2 7
  '...Y.Y.Y...Y...Y.', // 15: 2 0 2 7
  '.YYY.Y.Y.YYY...Y.', // 16: 2 0 2 7
  '.Y...Y.Y.Y.....Y.', // 17: 2 0 2 7
  '.YYY.YYY.YYY...Y.', // 18: 2 0 2 7
];

function renderSvg(mapa, colores, scale = 12) {
  const width = mapa[0].length;
  const height = mapa.length;
  let rects = '';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = mapa[y][x];
      if (c && c !== '.') {
        rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${colores[c]}" />`;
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
  await sharp(Buffer.from(renderSvg(ANO_NUEVO_PERFECT, COLORES_ANO_NUEVO))).png().toFile(path.join(artifactDir, 'ano_nuevo_copa_2027.png'));
  console.log('Saved ano_nuevo_copa_2027.png');
}

run().catch(console.error);
