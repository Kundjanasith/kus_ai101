// Turn any picture or video frame into the square the model expects.
import { CONFIG } from './config.js';

export function toSquare(source) {
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  const side = Math.min(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CONFIG.imageSize;
  canvas.getContext('2d').drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export const toDataURL = (canvas) => canvas.toDataURL('image/jpeg', 0.9);

export async function fileToSquare(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = toSquare(bitmap);
  bitmap.close();
  return canvas;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('A picture could not be read.'));
    img.src = src;
  });
}

// Sample data: circles, squares and triangles in random colours and places.
export function drawShape(kind) {
  const canvas = document.createElement('canvas');
  const size = (canvas.width = canvas.height = CONFIG.imageSize);
  const c = canvas.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const hue = rnd(0, 360);
  c.fillStyle = `hsl(${hue} 45% ${rnd(80, 94)}%)`;
  c.fillRect(0, 0, size, size);
  c.translate(rnd(0.4, 0.6) * size, rnd(0.4, 0.6) * size);
  c.rotate(rnd(-0.25, 0.25));
  c.fillStyle = `hsl(${hue + rnd(90, 270)} 70% ${rnd(28, 48)}%)`;
  const r = rnd(0.22, 0.36) * size;
  c.beginPath();
  if (kind === 'Circle') c.arc(0, 0, r, 0, 7);
  else if (kind === 'Square') c.rect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
  else { c.moveTo(0, -r); c.lineTo(r, r * 0.8); c.lineTo(-r, r * 0.8); }
  c.fill();
  return canvas;
}
