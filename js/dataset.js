// The dataset: a list of classes and a list of pictures (samples).
//   class  = { id, name, slot }            slot is its colour number
//   sample = { id, classId, src, addedAt } classId is null until it is labelled
import { CONFIG } from './config.js';
import * as db from './db.js';

export const data = { classes: [], samples: [] };
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

export async function loadDataset() {
  data.classes = (await db.getAll('classes')).sort((a, b) => a.slot - b.slot);
  data.samples = (await db.getAll('samples')).sort((a, b) => a.addedAt - b.addedAt);
  if (!data.classes.length && !data.samples.length) for (const name of CONFIG.firstClasses) await addClass(name);
}

export const classOf = (sample) => data.classes.find((c) => c.id === sample.classId);
export const samplesIn = (classId) => data.samples.filter((s) => s.classId === classId);

export async function addClass(name) {
  name = name.trim().slice(0, 30);
  if (!name) throw new Error('Type a name for the class first.');
  if (data.classes.some((c) => c.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a class called ${name}.`);
  const slot = [...Array(CONFIG.maxClasses).keys()].find((i) => !data.classes.some((c) => c.slot === i));
  if (slot === undefined) throw new Error(`You can have up to ${CONFIG.maxClasses} classes.`);
  const cls = { id: newId(), name, slot };
  await db.put('classes', [cls]);
  data.classes.push(cls);
  data.classes.sort((a, b) => a.slot - b.slot);
  return cls;
}

export async function renameClass(cls, name) {
  name = name.trim();
  if (!name || data.classes.some((c) => c !== cls && c.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Each class needs its own name.');
  }
  cls.name = name;
  await db.put('classes', [cls]);
}

// Deleting a class keeps its pictures: they go back to "Unlabelled".
export async function deleteClass(cls) {
  const samples = samplesIn(cls.id);
  await setLabel(samples, null);
  await db.remove('classes', [cls.id]);
  data.classes = data.classes.filter((c) => c !== cls);
  return async function undo() {
    if (data.classes.some((c) => c.slot === cls.slot || c.name === cls.name)) throw new Error('A new class has taken its place.');
    await db.put('classes', [cls]);
    data.classes.push(cls);
    data.classes.sort((a, b) => a.slot - b.slot);
    await setLabel(samples.filter((s) => data.samples.includes(s) && !s.classId), cls.id);
  };
}

export async function addSamples(sources, classId = null) {
  const samples = sources.map((src) => ({ id: newId(), classId, src, addedAt: Date.now() }));
  await db.put('samples', samples);
  data.samples.push(...samples);
}

export async function setLabel(samples, classId) {
  for (const s of samples) s.classId = classId;
  await db.put('samples', samples);
}

export async function deleteSamples(samples) {
  const gone = new Set(samples);
  await db.remove('samples', samples.map((s) => s.id));
  data.samples = data.samples.filter((s) => !gone.has(s));
  return async function undo() {
    for (const s of samples) if (!data.classes.some((c) => c.id === s.classId)) s.classId = null;
    await db.put('samples', samples);
    data.samples = [...data.samples, ...samples].sort((a, b) => a.addedAt - b.addedAt);
  };
}

export const exportDataset = () => ({
  format: 'ai101-dataset',
  classes: data.classes.map((c) => c.name),
  samples: data.samples.map((s) => ({ label: classOf(s)?.name ?? null, src: s.src })),
});

// Adds the file's pictures to what is already here. Classes match by name.
export async function importDataset(file) {
  const samples = (file.samples ?? []).filter((s) => typeof s?.src === 'string' && s.src.startsWith('data:image/'));
  const find = (name) => data.classes.find((c) => c.name.toLowerCase() === String(name).trim().slice(0, 30).toLowerCase());
  // Drop untouched starter classes so they don't sit empty beside the imported ones.
  if (!data.samples.length) {
    for (const c of data.classes.filter((c) => CONFIG.firstClasses.includes(c.name))) await deleteClass(c);
  }
  for (const name of file.classes ?? []) if (!find(name)) await addClass(String(name));
  const groups = new Map();
  for (const s of samples) {
    const id = s.label == null ? null : find(s.label)?.id ?? null;
    groups.set(id, [...(groups.get(id) ?? []), s.src]);
  }
  for (const [id, sources] of groups) await addSamples(sources, id);
  return samples.length;
}
