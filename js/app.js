// Starts the app and switches between the four pages.
import { $, toast } from './ui.js';
import { loadDataset } from './dataset.js';
import { loadModels } from './model.js';
import * as data from './views/data.js';
import * as train from './views/train.js';
import * as results from './views/results.js';
import * as test from './views/test.js';

const views = { data, train, results, test };
let current;

function go() {
  const name = location.hash.slice(1) in views ? location.hash.slice(1) : 'data';
  views[current]?.hide?.();
  current = name;
  for (const key of Object.keys(views)) $(`view-${key}`).hidden = key !== name;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${name}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  views[name].show();
}

// Anything that goes wrong without its own handler is shown to the student.
addEventListener('unhandledrejection', (e) => toast(e.reason?.message ?? 'Something went wrong. Please try again.'));

try {
  await loadDataset();
  await loadModels();
} catch (e) {
  console.error(e);
  toast('Saved work could not be opened. A private window may block saving.');
}
for (const view of Object.values(views)) view.setup();
addEventListener('hashchange', go);
go();
