// Small helpers shared by every page.
export const $ = (id) => document.getElementById(id);

// h('p.hint', {title: 'x'}, 'text', childNode): build an element. Text is always
// added as text, never as HTML, so a class called "<b>" is safe.
export function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (key === 'style') for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v);
    else if (key.startsWith('aria-')) el.setAttribute(key, value);
    else el[key] = value;
  }
  el.append(...children.flat().filter((c) => c != null));
  return el;
}

export const colour = (cls) => ({ '--c': cls ? `var(--c${cls.slot})` : 'var(--line)' });
export const percent = (x) => `${Math.round(x * 100)}%`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// One horizontal bar: name, bar, number.
export const bar = (cls, share, text) =>
  h('div.hbar', { style: colour(cls) },
    h('span', {}, cls.name),
    h('div.track', {}, h('div.fill', { style: { width: `${share * 100}%` } })),
    h('span.n', {}, text));

let toastTimer;
export function toast(message, undo) {
  const box = $('toast');
  box.replaceChildren(h('span', {}, message));
  if (undo) box.append(h('button', { onclick: () => { box.hidden = true; undo(); } }, 'Undo'));
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, undo ? 8000 : 5000);
}

export function download(filename, object) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(object)], { type: 'application/json' }));
  h('a', { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Connect a button to a hidden file input.
export function filePicker(button, input, onFile) {
  button.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try { await onFile(file); } catch (e) { console.error(e); toast(e.message); }
  };
}

export async function readJSON(file, format) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { /* handled below */ }
  if (data?.format !== format) throw new Error(`${file.name} is not the right kind of file.`);
  return data;
}
