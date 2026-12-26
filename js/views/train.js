// Page 2: choose settings and train.
import { $, h, bar, percent, plural } from '../ui.js';
import { CONFIG } from '../config.js';
import { data, samplesIn } from '../dataset.js';
import { trainModel, models, summarise } from '../model.js';
import { curves } from '../charts.js';
import { select } from './results.js';

let busy = false;
let stop = false;

export function setup() {
  $('t-epochs').value = CONFIG.epochs;
  $('t-lr').value = CONFIG.learningRate;
  $('t-batch').value = CONFIG.batchSize;
  $('t-split').value = CONFIG.checkSplit;
  $('train-form').onsubmit = (e) => { e.preventDefault(); start(); };
  $('t-stop').onclick = () => { stop = true; $('t-stop').disabled = true; };
}

export function show() {
  if (!busy) $('t-progress').hidden = true;
  let number = models.length + 1;
  while (models.some((m) => m.name === `Model ${number}`)) number++;
  $('t-name').placeholder = `Model ${number}`;
  const counts = data.classes.map((c) => samplesIn(c.id).length);
  const most = Math.max(1, ...counts);
  $('t-data').replaceChildren(...data.classes.map((c, i) => bar(c, counts[i] / most, String(counts[i]))));

  const few = data.classes.filter((c, i) => counts[i] < CONFIG.minPerClass).map((c) => c.name);
  const unlabelled = samplesIn(null).length;
  const problem = data.classes.length < 2 ? 'You need at least 2 classes. Add them on the Data page.'
    : few.length ? `Each class needs at least ${CONFIG.minPerClass} pictures. Add more to: ${few.join(', ')}. You can also delete a class you don't need.` : '';
  const advice = most > 2 * Math.min(...counts) ? 'Some classes have far more pictures than others. The model may favour the big ones.'
    : unlabelled ? `${plural(unlabelled, 'unlabelled picture')} will not be used.` : '';
  $('t-problem').textContent = problem || advice;
  $('t-problem').hidden = !(problem || advice);
  $('t-start').disabled = busy || !!problem;
}

async function start() {
  if (busy) return;
  busy = true;
  stop = false;
  $('t-start').disabled = true;
  $('t-stop').disabled = false;
  $('t-stop').hidden = $('t-progress').hidden = false;
  $('t-charts').replaceChildren();
  const settings = {
    epochs: Number($('t-epochs').value),
    learningRate: Number($('t-lr').value),
    batchSize: Number($('t-batch').value),
    split: Number($('t-split').value),
  };
  const status = (text, share) => { $('t-status').textContent = text; $('t-bar').value = share; };
  try {
    // Copies, so editing the dataset while training can't confuse the model.
    const classes = data.classes.map((c) => ({ ...c }));
    const record = await trainModel({
      name: $('t-name').value.trim() || $('t-name').placeholder,
      classes,
      samples: data.samples.filter((s) => s.classId).map((s) => ({ ...s })),
      settings,
      shouldStop: () => stop,
      onStatus: status,
      onEpoch: (history) => {
        status(`Epoch ${history.length} of ${settings.epochs}`, history.length / settings.epochs);
        curves($('t-charts'), history);
      },
    });
    if (record) {
      select(record.id);
      $('t-name').value = '';
      $('t-status').replaceChildren(`${record.name} is ready: ${percent(summarise(record).accuracy)} right `,
        h('a.button.primary', { href: '#results' }, 'See results'));
      $('t-bar').value = 1;
    } else status('Training stopped', 0);
  } catch (e) {
    console.error(e);
    status(`Training did not finish. ${e.message}`, 0);
  } finally {
    busy = false;
    $('t-stop').hidden = true;
    if (!$('view-train').hidden) { show(); $('t-progress').hidden = false; }
  }
}
