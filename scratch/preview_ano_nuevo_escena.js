const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// Renderizar una vista previa completa de la escena de Año Nuevo (Copa 2027 + Mascota + Fuegos artificiales)
const COLORES_ANO_NUEVO = {
  Y: '#fbbf24',
  y: '#d97706',
  W: '#fef08a',
  w: '#ffffff',
  B: '#38bdf8',
  M: '#f472b6',
  k: '#1e293b',
};

const COPA_ANO_NUEVO = [
  '..B.....w.....M..',
  '.B.B...Y.Y...M.M.',
  '..B...w...w...M..',
  '.......W.W.......',
  '....kkkkkkkkk....',
  '....kWWWWWWwk....',
  '....kYYYYYYyk....',
  '....kYYWWYYyk....',
  '.....kYYYYyk.....',
  '......kYYyk......',
  '.......kYk.......',
  '......kYYYk......',
  '....kYYYYYYYk....',
  '.................',
  '.YYY.YYY.YYY.YYY.',
  '...Y.Y.Y...Y...Y.',
  '.YYY.Y.Y.YYY...Y.',
  '.Y...Y.Y.Y.....Y.',
  '.YYY.YYY.YYY...Y.',
];

// Escuero (Squirtle) al lado de la copa para mostrar cómo convive con las mascotas!
const COLORES_SQUIRTLE = {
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

const SQUIRTLE = [
  '.........kkkkkkkk...............',
  '.......kkLLAAAAAAkk.............',
  '......kLLLAAAAAAAAAk............',
  'kk...kLLAAAAAAAAAAAAk......kk...',
  'kKKk.kAAAAAAAAAAAAAAk...kkKKk...',
  '.kKKKkAAAAAAAAAAAAAAAk.kKKKk....',
  '..kKKKKWWKKkAAAAkKKWWKKKKk......',
  '...kKKKWWKKKkkkkKKKWWKKKk.......',
  '....kKKWWKKKKKKKKKKWWKKk........',
  '.....kKKKKKKKkkKKKKKKKk.........',
  '.....kAAAAAAAAAAAAAAAk..........',
  '......kAAkkkkkkkkAAk............',
  '.......kAAAAAAAAaak.............',
  '......kkAAAAAAAaakWk............',
  '....kkLLAAkkkkkAAkWBk...........',
  '...kLLAAAAkAAAkAAkWBBk..........',
  '...kAAaaaakPPPkkWkWBBBk.........',
  '....kkPPPPPPPPPPkWWBBBk...kkk...',
  '.....kPPPPdPPPPPPkWBBBBk.kLLAk..',
  '.....kPPPPdPPPPPPkWBBBBk.kLAaAk.',
  '....kPPdddddddddPkWWBBBk.kAkAAk.',
  '....kPPPPPdPPPPPPkWBBBBk.kAAAAk.',
  '...kAAkPPPdPPPPPkAAkBBk..kAAaak.',
  '..kLAAkPPpdpppppkAAkBk..kAAaak..',
  '..kAAAkpppppppppkAAakk.kAAaak...',
  '..kAAaak.kkkkkkk.kAAakkkAAak....',
  '.kLAAak...........kAAaakkak.....',
  '.kAAak............kAAak.........',
  '..kkk..............kkk..........',
];

async function run() {
  // SVG completo simulando la parte superior e inferior del menú lateral en Año Nuevo
  const scale = 6;
  const copaW = 17 * 1.5; // proporcional a lado=3 vs lado=2 de la mascota
  const totalW = 72;
  const totalH = 44;

  let rects = '';

  // Fuegos artificiales de fondo en el cielo del menú
  const fuegos = [
    { cx: 10, cy: 8, c: '#fbbf24' },
    { cx: 60, cy: 10, c: '#f472b6' },
    { cx: 38, cy: 6, c: '#38bdf8' },
  ];
  for (const f of fuegos) {
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      const px = (f.cx + Math.cos(ang) * 3.5).toFixed(1);
      const py = (f.cy + Math.sin(ang) * 3.5).toFixed(1);
      rects += `<circle cx="${px}" cy="${py}" r="0.6" fill="${f.c}" opacity="0.85" />`;
    }
    rects += `<circle cx="${f.cx}" cy="${f.cy}" r="0.8" fill="#ffffff" />`;
  }

  // Copa 2027 (escala 1.35x respecto a la mascota para simular lado=3 vs lado=2)
  const copaScale = 1.35;
  const copaX = 6;
  const copaY = 40 - 19 * copaScale;
  for (let y = 0; y < COPA_ANO_NUEVO.length; y++) {
    for (let x = 0; x < COPA_ANO_NUEVO[y].length; x++) {
      const c = COPA_ANO_NUEVO[y][x];
      if (c && c !== '.') {
        rects += `<rect x="${(copaX + x * copaScale).toFixed(2)}" y="${(copaY + y * copaScale).toFixed(2)}" width="${copaScale}" height="${copaScale}" fill="${COLORES_ANO_NUEVO[c]}" />`;
      }
    }
  }

  // Escuero al lado derecho
  const masX = 34;
  const masY = 40 - 29;
  for (let y = 0; y < SQUIRTLE.length; y++) {
    for (let x = 0; x < SQUIRTLE[y].length; x++) {
      const c = SQUIRTLE[y][x];
      if (c && c !== '.') {
        rects += `<rect x="${masX + x}" y="${masY + y}" width="1" height="1" fill="${COLORES_SQUIRTLE[c]}" />`;
      }
    }
  }

  // Base dorada festiva
  rects += `<rect x="8" y="40" width="56" height="1.5" rx="0.75" fill="#fde68a" opacity="0.9" />`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW * scale}" height="${totalH * scale}" viewBox="0 0 ${totalW} ${totalH}" shape-rendering="crispEdges">
    <rect width="${totalW}" height="${totalH}" fill="#0e4f9f" />
    ${rects}
  </svg>`;

  const artifactDir = 'C:/Users/User/.gemini/antigravity/brain/253ec110-f104-4fe8-8489-5cbe266f4a3c';
  await sharp(Buffer.from(svg)).png().toFile(path.join(artifactDir, 'ano_nuevo_escena_completa.png'));
  console.log('Saved ano_nuevo_escena_completa.png');
}

run().catch(console.error);
