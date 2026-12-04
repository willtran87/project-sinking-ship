/**
 * The wave between screens: three swells roll up and cover the window, `change` swaps the screen
 * while everything is under water, then the water drains away. An optional caption is shown in
 * the water while it is covered.
 */
let busy = false;

export function isWiping(): boolean {
  return busy;
}

export function waveWipe(change: () => void, caption = '', sub = ''): void {
  if (busy) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  busy = true;
  const wave = document.createElement('div');
  wave.className = 'wavewipe';
  wave.innerHTML = '<i class="w w1"></i><i class="w w2"></i><i class="w w3"></i><i class="bub"></i><i class="rays"></i>';
  if (caption) {
    const cap = document.createElement('div');
    cap.className = 'cap';
    const head = document.createElement('b');
    head.textContent = caption;
    cap.appendChild(head);
    if (sub) {
      const line = document.createElement('span');
      line.textContent = sub;
      cap.appendChild(line);
    }
    wave.appendChild(cap);
    wave.classList.add('titled');
  }
  document.body.appendChild(wave);
  // With a caption the water holds a little longer so it can be read.
  const hold = caption ? 520 : 0;
  wave.style.setProperty('--hold', `${hold}ms`);
  window.setTimeout(() => {
    busy = false;
    change();
  }, 640 + hold / 2);
  window.setTimeout(() => wave.remove(), 1600 + hold);
}
