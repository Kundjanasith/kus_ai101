// The AI part. It uses "transfer learning":
//
//   picture -> MobileNet (already trained, frozen) -> 256 numbers -> our small network -> class
//
// MobileNet turns a picture into numbers that describe it. We only train the
// small network at the end, which is why a few pictures and seconds are enough.
import { CONFIG } from './config.js';
import { loadImage } from './images.js';
import * as db from './db.js';

/* global tf */
export const models = []; // saved models, newest first
const features = new Map(); // sample id -> its 256 numbers, so we compute them once

let loadingBase;
export function loadBase() {
  loadingBase ??= (async () => {
    await tf.ready();
    const full = await tf.loadLayersModel(CONFIG.baseModel);
    return tf.model({ inputs: full.inputs, outputs: full.getLayer(CONFIG.featureLayer).output });
  })().catch((e) => { loadingBase = null; throw e; });
  return loadingBase;
}

// Picture (canvas, image or video) -> tensor of shape [1, 256]
function describe(base, picture) {
  return tf.tidy(() => {
    const pixels = tf.browser.fromPixels(picture).toFloat().div(127.5).sub(1); // 0…255 becomes -1…1
    return base.predict(pixels.expandDims(0)).reshape([1, -1]);
  });
}

// ---- 1. The network we train. Try adding a layer or changing hiddenUnits! ----
function buildNetwork(inputSize, classCount, learningRate) {
  const network = tf.sequential({
    layers: [
      tf.layers.dense({ inputShape: [inputSize], units: CONFIG.hiddenUnits, activation: 'relu' }),
      tf.layers.dense({ units: classCount, activation: 'softmax' }), // one score per class, adding up to 1
    ],
  });
  network.compile({ optimizer: tf.train.adam(learningRate), loss: 'categoricalCrossentropy', metrics: ['accuracy'] });
  return network;
}

// ---- 2. Keep some pictures of every class for checking ----
export const checkCount = (n, split) => Math.max(1, Math.round(n * split));

function splitSamples(samples, classes, split) {
  const study = [], check = [];
  for (const cls of classes) {
    const mine = samples.filter((s) => s.classId === cls.id);
    tf.util.shuffle(mine);
    const n = checkCount(mine.length, split);
    check.push(...mine.slice(0, n));
    study.push(...mine.slice(n));
  }
  tf.util.shuffle(study);
  return { study, check };
}

// ---- 3. Train ----
export async function trainModel({ name, classes, samples, settings, onStatus, onEpoch, shouldStop }) {
  onStatus('Loading MobileNet', 0);
  const base = await loadBase();

  for (const [i, s] of samples.entries()) {
    if (shouldStop()) return null;
    if (!features.has(s.id)) {
      const t = describe(base, await loadImage(s.src));
      features.set(s.id, await t.data());
      t.dispose();
    }
    onStatus(`Looking at picture ${i + 1} of ${samples.length}`, (i + 1) / samples.length);
  }

  const { study, check } = splitSamples(samples, classes, settings.split);
  const label = (s) => classes.findIndex((c) => c.id === s.classId);
  const toX = (list) => tf.tensor2d(list.map((s) => features.get(s.id)));
  const toY = (list) => tf.tidy(() => tf.oneHot(tf.tensor1d(list.map(label), 'int32'), classes.length).toFloat());

  const [x, y, checkX, checkY] = [toX(study), toY(study), toX(check), toY(check)];
  const network = buildNetwork(x.shape[1], classes.length, settings.learningRate);
  const history = [];
  try {
    await network.fit(x, y, {
      epochs: settings.epochs,
      batchSize: settings.batchSize,
      shuffle: true,
      validationData: [checkX, checkY],
      callbacks: {
        onEpochEnd: async (epoch, logs) => {
          history.push({ loss: logs.loss, acc: logs.acc, checkLoss: logs.val_loss, checkAcc: logs.val_acc });
          onEpoch(history);
          if (shouldStop()) network.stopTraining = true;
          await tf.nextFrame();
        },
      },
    });

    // ---- 4. Check it on pictures it has never studied ----
    const output = network.predict(checkX);
    const scores = await output.array();
    output.dispose();
    const confusion = classes.map(() => classes.map(() => 0)); // [real class][model's answer]
    const mistakes = [];
    scores.forEach((row, i) => {
      const actual = label(check[i]);
      const guess = row.indexOf(Math.max(...row));
      confusion[actual][guess]++;
      if (guess !== actual) mistakes.push({ src: check[i].src, actual, guess, sure: row[guess] });
    });

    const record = {
      id: `m${Date.now()}`,
      name,
      createdAt: Date.now(),
      classes: classes.map(({ name, slot }) => ({ name, slot })),
      settings,
      studied: study.length,
      history,
      confusion,
      mistakes: mistakes.sort((a, b) => b.sure - a.sure).slice(0, 24),
      network: await pack(network),
    };
    await db.put('models', [record]);
    models.unshift(record);
    return record;
  } finally {
    network.dispose();
    tf.dispose([x, y, checkX, checkY]);
  }
}

// Numbers for the Results page, worked out from the confusion table.
export function summarise({ confusion }) {
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const perClass = confusion.map(sum);
  const checked = sum(perClass);
  const right = sum(confusion.map((row, i) => row[i]));
  return { checked, right, accuracy: right / checked, guessing: Math.max(...perClass) / checked };
}

// ---- 5. Use a saved model ----
export async function openModel(record) {
  const base = await loadBase();
  const { topology, specs, weights } = record.network;
  const network = await tf.loadLayersModel(tf.io.fromMemory({ modelTopology: topology, weightSpecs: specs, weightData: weights }));
  if (network.outputs[0].shape[1] !== record.classes.length) throw new Error('This model does not match its classes.');
  return {
    async predict(picture) { // -> one score per class
      const out = tf.tidy(() => network.predict(describe(base, picture)));
      const scores = await out.data();
      out.dispose();
      return [...scores];
    },
    close: () => network.dispose(),
  };
}

// ---- Saving, downloading and opening models ----
async function pack(network) {
  let packed;
  await network.save(tf.io.withSaveHandler(async (a) => {
    packed = { topology: a.modelTopology, specs: a.weightSpecs, weights: tf.io.CompositeArrayBuffer.join(a.weightData) };
    return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
  }));
  return packed;
}

export async function loadModels() {
  models.push(...(await db.getAll('models')).sort((a, b) => b.createdAt - a.createdAt));
}

export async function deleteModel(record) {
  await db.remove('models', [record.id]);
  models.splice(models.indexOf(record), 1);
  return async function undo() {
    await db.put('models', [record]);
    models.push(record);
    models.sort((a, b) => b.createdAt - a.createdAt);
  };
}

export function exportModel(record) {
  let binary = '';
  for (const byte of new Uint8Array(record.network.weights)) binary += String.fromCharCode(byte);
  return { format: 'ai101-model', ...record, network: { ...record.network, weights: btoa(binary) } };
}

export async function importModel(file) {
  const bad = () => new Error('This model file is damaged or incomplete.');
  let record;
  try {
    const n = file.classes.length;
    const count = (x) => Number.isInteger(x) && x >= 0;
    if (n < 2 || n > CONFIG.maxClasses || !file.history.length) throw bad();
    if (file.confusion.length !== n || !file.confusion.every((r) => r.length === n && r.every(count))) throw bad();
    record = {
      id: `m${Date.now()}`,
      name: String(file.name).slice(0, 40),
      createdAt: Date.now(),
      classes: file.classes.map((c, i) => ({ name: String(c.name).slice(0, 30), slot: count(c.slot) && c.slot < CONFIG.maxClasses ? c.slot : i })),
      settings: Object.fromEntries(['epochs', 'learningRate', 'batchSize', 'split'].map((k) => [k, Number(file.settings[k])])),
      studied: Number(file.studied),
      history: file.history.map((e) => ({ loss: +e.loss, acc: +e.acc, checkLoss: +e.checkLoss, checkAcc: +e.checkAcc })),
      confusion: file.confusion,
      mistakes: file.mistakes.filter((m) => String(m.src).startsWith('data:image/') && m.actual in file.classes && m.guess in file.classes)
        .map((m) => ({ src: m.src, actual: +m.actual, guess: +m.guess, sure: +m.sure })),
      network: { ...file.network, weights: Uint8Array.from(atob(file.network.weights), (c) => c.charCodeAt(0)).buffer },
    };
    (await openModel(record)).close(); // make sure it really loads
  } catch (e) { console.error(e); throw bad(); }
  await db.put('models', [record]);
  models.unshift(record);
  return record;
}
