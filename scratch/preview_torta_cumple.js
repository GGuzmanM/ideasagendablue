const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// Torta elegante de cumpleaños en pixel art (22 cols x 22 filas)
// Paleta: oro champán, crema marfil, rose-gold y llama cálida titilante
const COLORES = {
  '.': null,
  k: '#292524', // Contorno carbón suave
  L: '#fef08a', // Llama interior brillante
  O: '#f59e0b', // Llama exterior cálida / oro
  Y: '#fbbf24', // Oro vivo (cinta, plato, chispas)
  y: '#d97706', // Oro sombra
  W: '#fffbeb', // Glaseado crema marfil
  w: '#fde68a', // Crema champán sombra
  R: '#fb7185', // Rose-gold / fresa elegante
  r: '#e11d48', // Rose-gold sombra
  C: '#f5d0fe', // Destello lila perla / velita
  B: '#fed7aa', // Bizcocho vainilla dorado
  b: '#fdba74', // Bizcocho sombra
  S: '#ffffff', // Brillo perla
};

const TORTA = [
  '..........L...........', // 0: Punta llama
  '.........OLO..........', // 1: Llama cálida
  '..Y......OLO......Y...', // 2: Destellos dorados + base llama
  '..........k...........', // 3: Pabilo
  '.........kSk..........', // 4: Velita perla
  '.........kRk..........', // 5: Raya rose-gold velita
  '.........kSk..........', // 6: Velita perla
  '......kkRkkkRkk.......', // 7: Perlas/fresitas piso superior
  '.....kWWWWWWWWWk......', // 8: Glaseado crema piso superior
  '.....kWBBWWBBWWk......', // 9: Glaseado cayendo suave
  '.....kBBBBBBBBbk......', // 10: Bizcocho piso superior
  '.....kYYYYYYYYyk......', // 11: Cinta dorada piso superior
  '...kkRWWWWWWWWWRkk....', // 12: Perlas rose-gold + tope piso inferior
  '..kWWWWWWWWWWWWWWWk...', // 13: Glaseado crema piso inferior
  '..kWWBBWWBBWWBBWWBk...', // 14: Glaseado ondulado
  '..kBBBBBBBBBBBBBBbk...', // 15: Bizcocho piso inferior
  '..kRRRRRRRRRRRRRRrk...', // 16: Relleno rose-gold
  '..kBBBBBBBBBBBBBBbk...', // 17: Bizcocho base
  '..kYYYYYYYYYYYYYYyk...', // 18: Cinta dorada base
  '.kYYYYYYYYYYYYYYYYyk..', // 19: Plato dorado elegante
  '..kkkkkkkkkkkkkkkkk...', // 20: Base plato
  '......kYYYYYYyk.......', // 21: Pedestal dorado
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
    <rect width="${width}" height="${height}" fill="#0f172a" />
    ${rects}
  </svg>`;
}

async function run() {
  const artifactDir = 'C:/Users/User/.gemini/antigravity/brain/253ec110-f104-4fe8-8489-5cbe266f4a3c';
  await sharp(Buffer.from(renderSvg(TORTA, COLORES, 12))).png().toFile(path.join(artifactDir, 'torta_cumple_pixel.png'));
  console.log('Saved torta_cumple_pixel.png');
}

run().catch(console.error);
