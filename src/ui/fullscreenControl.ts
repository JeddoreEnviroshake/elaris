/** Safari before 16.4 (iPad, Mac) only has the prefixed names. */
type WebkitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
};
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => void };

const doc = document as WebkitDocument;

function isFullscreen(): boolean {
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

function isSupported(): boolean {
  return Boolean(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
}

/** The whole page goes fullscreen, not the canvas, so the HUD and menus stay on screen. */
async function setFullscreen(on: boolean): Promise<void> {
  const page = document.documentElement as WebkitElement;
  if (on) {
    if (page.requestFullscreen) await page.requestFullscreen({ navigationUI: 'hide' });
    else page.webkitRequestFullscreen?.();
  } else if (doc.exitFullscreen) await doc.exitFullscreen();
  else doc.webkitExitFullscreen?.();
}

/**
 * Fullscreen switch for Menu → Settings. It always mirrors the browser, because
 * Esc and the phone's back gesture leave fullscreen too. Nothing is saved:
 * browsers only allow fullscreen from a tap, so it cannot be restored on load.
 */
export function createFullscreenControl(): HTMLDivElement {
  const root = document.createElement('div');
  root.dataset.fullscreenSettings = '';
  Object.assign(root.style, { maxWidth: '520px' });

  const toggle = document.createElement('label');
  Object.assign(toggle.style, { display: 'flex', alignItems: 'center', gap: '10px', minHeight: '44px', cursor: 'pointer' });
  const enabled = document.createElement('input');
  enabled.type = 'checkbox';
  enabled.setAttribute('aria-label', 'Fullscreen');
  Object.assign(enabled.style, { width: '22px', height: '22px', margin: '0', cursor: 'pointer' });
  toggle.append(enabled, document.createTextNode('Fullscreen'));

  const hint = document.createElement('p');
  Object.assign(hint.style, { lineHeight: '1.6', margin: '4px 0 0' });
  root.append(toggle, hint);

  if (!isSupported()) {
    // iPhone browsers have no page fullscreen; the installed app is the way there.
    enabled.disabled = true;
    toggle.style.opacity = '0.5';
    toggle.style.cursor = enabled.style.cursor = 'default';
    hint.textContent = 'This browser cannot go fullscreen. On a phone, use Add to Home Screen and open Elaris from there.';
    return root;
  }

  const defaultHint = window.matchMedia?.('(pointer: fine)').matches
    ? 'Hides the browser around the game. Esc also leaves fullscreen.'
    : 'Hides the browser around the game.';
  const sync = (): void => {
    enabled.checked = isFullscreen();
    hint.textContent = defaultHint;
  };
  const refused = (): void => {
    enabled.checked = isFullscreen();
    hint.textContent = 'The browser refused to change fullscreen. Try again.';
  };
  enabled.addEventListener('change', () => { setFullscreen(enabled.checked).catch(refused); });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.addEventListener('webkitfullscreenerror', refused);
  sync();
  return root;
}
