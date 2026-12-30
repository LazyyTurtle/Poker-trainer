// Home screen version only: offline copy, updates, and how to add it.
window.PWA = {
  hint() {
    if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return '';
    return '<section class="note install"><b>Add this to your home screen before you play</b><br>Tap Share, then Add to Home Screen. Share may be under the ••• button. The icon keeps its own results, separate from this page.</section>';
  },
};
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
  navigator.serviceWorker.register('sw.js').then((r) => { if (r.waiting && had) r.waiting.postMessage('go'); }).catch(() => {});
}
