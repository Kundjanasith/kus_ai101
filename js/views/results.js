// Page 3: how good is each model, and what does it get wrong?
import { $, h, colour, percent, plural, toast, download, filePicker, readJSON } from '../ui.js';
import { models, summarise, deleteModel, exportModel, importModel } from '../model.js';
import { curves } from '../charts.js';

let selectedId;
export const select = (id) => { selectedId = id; };
export const selectedModel = () => models.find((m) => m.id === selectedId) ?? models[0];

export function setup() {
  filePicker($('r-import'), $('r-import-file'), async (file) => {
    const record = await importModel(await readJSON(file, 'ai101-model'));
    select(record.id);
    show();
    toast(`Opened ${record.name}`);
  });
}

export function show() {
  const current = selectedModel();
  $('r-list').className = 'models';
  $('r-list').replaceChildren(...(models.length
    ? models.map((m) => h('button', { 'aria-pressed': m === current, onclick: () => { select(m.id); show(); } },
      h('span', {}, m.name), h('span', {}, percent(summarise(m).accuracy))))
    : [h('p.hint', {}, 'Models you train appear here.')]));
  $('r-detail').replaceChildren(...(current ? detail(current) : [h('div.empty', {},
    h('h2', {}, 'No results yet'), h('p', {}, 'Train a model to see how well it does.'),
    h('a.button.primary', { href: '#train' }, 'Go to Train'))]));
}

function detail(m) {
  const { checked, right, accuracy, guessing } = summarise(m);
  const charts = h('div.charts');
  curves(charts, m.history);
  return [
    h('h2', {}, m.name),
    h('div.score', {}, h('strong', {}, percent(accuracy)),
      h('p', {}, `It got ${right} of ${plural(checked, 'check picture')} right. Always answering with the most common class would score ${percent(guessing)}.`,
        checked < 20 ? ' With so few check pictures, this score can change a lot from one training to the next.' : '')),
    h('div.row', {},
      h('a.button.primary', { href: '#test' }, 'Test this model'),
      h('button', { onclick: () => download(`${m.name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')}.json`, exportModel(m)) }, 'Download model'),
      h('button', { onclick: async () => {
        const undo = await deleteModel(m);
        show();
        toast(`Deleted ${m.name}`, async () => { await undo(); show(); });
      } }, 'Delete model')),
    h('p.hint', {}, `Studied ${plural(m.studied, 'picture')} for ${plural(m.history.length, 'epoch')}, learning rate ${m.settings.learningRate}, batch size ${m.settings.batchSize}.`),

    h('h2', {}, 'How it learned'),
    h('p', {}, 'If the study line keeps improving while the check line gets worse, the model is memorising its pictures instead of learning the idea. This is called overfitting.'),
    charts,
    h('details', {}, h('summary', {}, 'Show the numbers for every epoch'), h('div.scroll', {}, epochTable(m.history))),

    h('h2', {}, 'What it mixes up'),
    h('p', {}, 'Each row is a real class. The columns show what the model answered. Right answers are on the diagonal.'),
    h('div.scroll', {}, matrix(m)),

    h('h2', {}, 'Its mistakes'),
    m.mistakes.length
      ? h('div.misses', {}, m.mistakes.map((x) => h('div', {}, h('img', { src: x.src, alt: '' }),
        h('b', {}, `Said ${m.classes[x.guess].name}`), h('br'), `${percent(x.sure)} sure, really ${m.classes[x.actual].name}`)))
      : h('p', {}, 'None on the check pictures. Try it on the live camera to find some.'),
  ];
}

function matrix(m) {
  const name = (c) => [h('span.dot', { style: colour(c) }), ' ', c.name];
  return h('table.matrix', {},
    h('tr', {}, h('th', {}, 'Real class'), m.classes.map((c) => h('th', { scope: 'col' }, name(c)))),
    m.classes.map((c, r) => {
      const total = m.confusion[r].reduce((a, b) => a + b, 0);
      return h('tr', {}, h('th', { scope: 'row' }, name(c)), m.confusion[r].map((n, k) => {
        const share = total ? n / total : 0;
        return h('td', {
          title: `${n} of ${total} ${c.name} pictures were called ${m.classes[k].name}`,
          style: n ? { background: `color-mix(in oklab, var(--heat) ${15 + share * 85}%, var(--bg))`, color: share > 0.45 ? 'var(--bg)' : 'var(--ink)' } : {},
        }, String(n));
      }));
    }));
}

function epochTable(history) {
  return h('table.epochs', {},
    h('tr', {}, ['Epoch', 'Study accuracy', 'Check accuracy', 'Study loss', 'Check loss'].map((t) => h('th', {}, t))),
    history.map((e, i) => h('tr', {}, [i + 1, percent(e.acc), percent(e.checkAcc), e.loss.toFixed(3), e.checkLoss.toFixed(3)].map((t) => h('td', {}, String(t))))));
}
