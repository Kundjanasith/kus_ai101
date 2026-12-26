// Page 1: add pictures and label them.
import { $, h, colour, plural, toast, download, filePicker, readJSON } from '../ui.js';
import { CONFIG } from '../config.js';
import { fileToSquare, toSquare, toDataURL, drawShape } from '../images.js';
import { Camera, hasTwoCameras } from '../camera.js';
import * as ds from '../dataset.js';

const { data } = ds;
const selected = new Set();   // selected sample ids
const nodes = new Map();      // sample id -> its button, reused so big datasets stay fast
let filter = 'all';           // 'all', 'none' (unlabelled) or a class id
let camera;

const attempt = async (work) => {
  try { await work(); } catch (e) { console.error(e); toast(e.message); }
  render();
};
const target = () => $('add-to').value || null;
const visible = () => data.samples.filter((s) => filter === 'all' || (filter === 'none' ? !s.classId : s.classId === filter));
const chosen = () => data.samples.filter((s) => selected.has(s.id));

export function setup() {
  camera = new Camera($('cap-video'));

  $('files').onchange = async (e) => { const files = [...e.target.files]; e.target.value = ''; await upload(files); };
  const drop = $('drop');
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); upload([...e.dataTransfer.files]); };

  $('class-form').onsubmit = (e) => {
    e.preventDefault();
    attempt(async () => { await ds.addClass($('class-name').value); $('class-name').value = ''; });
  };
  $('select-all').onclick = () => {
    const list = visible();
    const all = list.length && list.every((s) => selected.has(s.id));
    for (const s of list) if (all) selected.delete(s.id); else selected.add(s.id);
    render();
  };
  // Keys 1 to 8 label the selected pictures.
  addEventListener('keydown', (e) => {
    if ($('view-data').hidden || e.target.matches('input,select') || e.ctrlKey || e.metaKey || e.altKey) return;
    const cls = data.classes[Number(e.key) - 1];
    if (cls && selected.size) label(cls);
  });

  $('load-sample').onclick = () => attempt(async () => {
    const samples = ['Circle', 'Square', 'Triangle'].flatMap((name) =>
      Array.from({ length: 24 }, () => ({ label: name, src: toDataURL(drawShape(name)) })));
    await ds.importDataset({ classes: ['Circle', 'Square', 'Triangle'], samples });
    filter = 'all';
  });
  $('data-export').onclick = () => download('ai101-dataset.json', ds.exportDataset());
  filePicker($('data-import'), $('data-import-file'), async (file) => {
    try { toast(`Added ${plural(await ds.importDataset(await readJSON(file, 'ai101-dataset')), 'picture')}`); } finally { render(); }
  });

  $('cap-toggle').onclick = () => (camera.on ? closeCamera() : openCamera(() => camera.start()));
  $('cap-flip').onclick = () => openCamera(() => camera.flip());
  setupRecording();
}

export function show() { render(); }
export function hide() { closeCamera(); }

async function upload(files) {
  let failed = 0;
  const sources = [];
  for (const [i, file] of files.entries()) {
    if (files.length > 10) toast(`Reading picture ${i + 1} of ${files.length}`);
    try { sources.push(toDataURL(await fileToSquare(file))); } catch { failed++; }
  }
  await attempt(async () => {
    await ds.addSamples(sources, target());
    toast(`Added ${plural(sources.length, 'picture')}${failed ? `. ${plural(failed, 'file')} could not be read; use JPG or PNG.` : ''}`);
  });
}

function label(cls) {
  const list = chosen();
  const before = list.map((s) => s.classId);
  attempt(async () => {
    await ds.setLabel(list, cls.id);
    selected.clear();
    toast(`Labelled ${plural(list.length, 'picture')} as ${cls.name}`, () => attempt(async () => {
      for (const [i, s] of list.entries()) {
        if (data.samples.includes(s)) await ds.setLabel([s], data.classes.some((c) => c.id === before[i]) ? before[i] : null);
      }
    }));
  });
}

// ---- Camera ----
async function openCamera(start) {
  $('cap-box').hidden = false;
  $('cap-toggle').textContent = 'Close camera';
  try {
    if (!(await start())) return;
    $('cap-shoot').hidden = false;
    $('cap-flip').hidden = !(await hasTwoCameras());
  } catch (e) { closeCamera(); toast(e.message); }
}

function closeCamera() {
  camera.stop();
  $('cap-box').hidden = $('cap-shoot').hidden = $('cap-flip').hidden = true;
  $('cap-toggle').textContent = 'Open camera';
}

function setupRecording() {
  const button = $('cap-shoot');
  let timer;
  const shoot = () => {
    if (!camera.on || !camera.video.videoWidth) return stop();
    attempt(() => ds.addSamples([toDataURL(toSquare(camera.video))], target()));
  };
  const stop = () => { clearInterval(timer); timer = null; };
  button.onpointerdown = (e) => {
    if (e.button) return;
    button.setPointerCapture(e.pointerId);
    stop();
    shoot();
    timer = setInterval(shoot, CONFIG.recordEvery);
  };
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = stop;
  button.oncontextmenu = (e) => e.preventDefault();
  button.onclick = (e) => { if (e.detail === 0) shoot(); }; // keyboard: one picture per press
}

// ---- Drawing the page ----
function render() {
  if (filter !== 'all' && filter !== 'none' && !data.classes.some((c) => c.id === filter)) filter = 'all';

  const addTo = $('add-to');
  const keep = addTo.value;
  addTo.replaceChildren(new Option('Unlabelled (label them later)', ''), ...data.classes.map((c) => new Option(c.name, c.id)));
  addTo.value = data.classes.some((c) => c.id === keep) ? keep : '';

  $('classes').replaceChildren(...data.classes.map((c) => h('li', { style: colour(c) },
    h('span.dot'),
    h('input', { value: c.name, maxLength: 30, 'aria-label': `Name of class ${c.name}`,
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
      onchange: (e) => attempt(() => ds.renameClass(c, e.target.value)) }),
    h('span.n', {}, String(ds.samplesIn(c.id).length)),
    h('button', { 'aria-label': `Delete class ${c.name}`, onclick: () => attempt(async () => {
      const undo = await ds.deleteClass(c);
      toast(`Deleted ${c.name}. Its pictures are now unlabelled.`, () => attempt(undo));
    }) }, 'Delete'))));

  const chip = (id, name, n, cls) => h('button', { 'aria-pressed': filter === id, style: colour(cls),
    onclick: () => { filter = id; selected.clear(); render(); } },
    cls && h('span.dot'), name, h('span.n', {}, String(n)));
  $('filters').replaceChildren(
    chip('all', 'All', data.samples.length),
    chip('none', 'Unlabelled', ds.samplesIn(null).length),
    ...data.classes.map((c) => chip(c.id, c.name, ds.samplesIn(c.id).length, c)));

  const list = visible();
  const ids = new Set(data.samples.map((s) => s.id));
  for (const id of nodes.keys()) if (!ids.has(id)) { nodes.delete(id); selected.delete(id); }
  $('grid').replaceChildren(...list.map(picture));
  $('grid-empty').hidden = list.length > 0;
  const none = !data.samples.length;
  $('empty-title').textContent = none ? 'Start with some pictures' : 'No pictures here';
  $('empty-text').textContent = none
    ? `Add at least ${CONFIG.minPerClass} pictures of each thing you want the model to recognise. More, with different backgrounds and angles, is better.`
    : 'Choose another group above, or add new pictures.';
  $('load-sample').hidden = !none;
  $('data-export').disabled = none;
  renderLabelBar(list);
}

function picture(s) {
  let node = nodes.get(s.id);
  if (!node) {
    node = h('button.pic', { onclick: () => {
      if (!selected.delete(s.id)) selected.add(s.id);
      node.setAttribute('aria-pressed', selected.has(s.id));
      renderLabelBar(visible());
    } }, h('img', { src: s.src, alt: '', loading: 'lazy' }));
    nodes.set(s.id, node);
  }
  const cls = ds.classOf(s);
  node.style.setProperty('--c', colour(cls)['--c']);
  node.title = cls?.name ?? 'Unlabelled';
  node.setAttribute('aria-label', `Picture, ${node.title}`);
  node.setAttribute('aria-pressed', selected.has(s.id));
  return node;
}

function renderLabelBar(list) {
  $('select-all').hidden = !list.length;
  $('select-all').textContent = list.length && list.every((s) => selected.has(s.id)) ? 'Select none' : 'Select all';
  const n = selected.size;
  $('label-bar').replaceChildren(...(n ? [
    h('span', {}, `Label ${plural(n, 'picture')} as`),
    ...data.classes.map((c) => h('button', { style: colour(c), onclick: () => label(c) }, h('span.dot'), c.name)),
    h('button', { onclick: () => attempt(async () => {
      const undo = await ds.deleteSamples(chosen());
      selected.clear();
      toast(`Deleted ${plural(n, 'picture')}`, () => attempt(undo));
    }) }, `Delete ${plural(n, 'picture')}`),
  ] : [h('span.hint', {}, list.length ? 'Click pictures to select them, then choose a label.' : '')]));
}
