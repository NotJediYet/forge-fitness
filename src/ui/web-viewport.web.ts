/**
 * Web only: pin the page to the visible viewport so only the in-app ScrollViews scroll.
 * Without this, some browsers (Safari's rubber-band overscroll, mobile browsers whose toolbars change the
 * viewport height) move the whole page, pushing the header and the tab bar off screen.
 */
if (typeof document !== 'undefined' && !document.getElementById('forge-viewport')) {
  const style = document.createElement('style');
  style.id = 'forge-viewport';
  style.textContent = `
    html, body { height: 100%; overflow: hidden; overscroll-behavior: none; }
    body { position: fixed; inset: 0; }
    #root { height: 100%; height: 100dvh; overflow: hidden; }
  `;
  document.head.appendChild(style);
}

export {};
