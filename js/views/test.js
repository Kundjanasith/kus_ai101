// Page 4: choose a model and use it on the live camera ("inference").
import { $, bar, percent, toast, filePicker } from '../ui.js';
import { CONFIG } from '../config.js';
import { models, openModel, summarise } from '../model.js';
import { Camera, hasTwoCameras } from '../camera.js';
import { toSquare, fileToSquare, toDataURL } from '../images.js';
import { select, selectedModel } from './results.js';

let camera;
let record;       // the chosen model's details
let model;        // the chosen model, ready to predict
let picture;      // the still picture being tested, if any
let last;         // the latest scores
let run = 0;      // goes up to cancel older work

export function setup() {
  camera = new Camera($('x-video'));
  $('x-threshold').value = CONFIG.threshold;
  $('x-threshold').oninput = draw;
  $('x-model').onchange = () => { select($('x-model').value); useModel(); };
  $('x-toggle').onclick = () => (camera.on ? closeCamera() : openCamera(() => camera.start()));
  $('x-flip').onclick = () => openCamera(() => camera.flip());
  filePicker($('x-pick'), $('x-file'), async (file) => {
    let square;
    try { square = await fileToSquare(file); } catch { throw new Error('That picture could not be read. Use JPG or PNG.'); }
    closeCamera();
    picture = square;
    $('x-image').src = toDataURL(square);
    $('x-image').hidden = false;
    $('x-idle').hidden = true;
    start();
  });
}

export function show() {
  $('x-empty').hidden = models.length > 0;
  $('x-main').hidden = !models.length;
  if (!models.length) return;
  $('x-model').replaceChildren(...models.map((m) => new Option(`${m.name} (${percent(summarise(m).accuracy)} right)`, m.id)));
  $('x-model').value = selectedModel().id;
  useModel();
}

export function hide() {
  closeCamera();
  model?.close();
  model = null;
}

async function useModel() {
  const mine = ++run;
  model?.close();
  model = last = null;
  record = selectedModel();
  $('x-speed').textContent = 'Loading the model';
  draw();
  try {
    const opened = await openModel(record);
    if (mine !== run || $('view-test').hidden) return opened.close();
    model = opened;
    $('x-speed').textContent = '';
    start();
  } catch (e) {
    console.error(e);
    if (mine === run) { $('x-speed').textContent = ''; toast('The model could not be loaded. Check your connection, then choose it again.'); }
  }
}

async function openCamera(begin) {
  picture = null;
  $('x-image').hidden = $('x-idle').hidden = true;
  $('x-video').hidden = false;
  $('x-toggle').textContent = 'Close camera';
  try {
    if (!(await begin())) return;
    start();
    $('x-flip').hidden = !(await hasTwoCameras());
  } catch (e) { closeCamera(); toast(e.message); }
}

function closeCamera() {
  camera.stop();
  picture = last = null;
  $('x-video').hidden = $('x-image').hidden = $('x-flip').hidden = true;
  $('x-idle').hidden = false;
  $('x-toggle').textContent = 'Open camera';
  $('x-speed').textContent = '';
  if (record) draw();
}

// The live loop: take a frame, ask the model, show the answer, repeat.
async function start() {
  if (!model || !(camera.on || picture)) return; // whichever is ready last calls start() again
  const mine = ++run;
  const using = model;
  try {
    do {
      const began = performance.now();
      const scores = await using.predict(picture ?? toSquare($('x-video')));
      if (mine !== run || using !== model || !(camera.on || picture)) return;
      last = scores;
      draw();
      $('x-speed').textContent = `One answer takes ${Math.max(1, Math.round(performance.now() - began))} ms on this device.`;
      await new Promise(requestAnimationFrame);
    } while (mine === run && camera.on);
  } catch (e) {
    if (mine === run) { console.error(e); toast('The model stopped. Choose it again to restart.'); }
  }
}

function draw() {
  const limit = $('x-threshold').value / 100;
  $('x-threshold-out').textContent = percent(limit);
  const best = last ? last.indexOf(Math.max(...last)) : -1;
  $('x-answer').textContent = best < 0 ? 'Waiting' : last[best] >= limit ? record.classes[best].name : 'Not sure';
  $('x-bars').replaceChildren(...record.classes.map((c, i) => bar(c, last?.[i] ?? 0, last ? percent(last[i]) : '')));
}
