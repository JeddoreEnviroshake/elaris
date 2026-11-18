import { graphicsSettings, type GraphicsPreference } from '../three/graphicsSettings';

export function createGraphicsControl(): HTMLLabelElement {
  const label = document.createElement('label');
  label.textContent = 'Graphics ';
  Object.assign(label.style, { display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '260px' });
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Graphics quality');
  select.className = 'elaris-button';
  Object.assign(select.style, { minHeight: '44px', padding: '8px 12px' });
  select.title = 'Performance uses simpler effects and a softer world image at up to 30 FPS. Text and controls stay sharp.';
  for (const [value, text] of [['auto', 'Automatic'], ['performance', 'Performance'], ['quality', 'Quality']]) {
    const option = document.createElement('option');
    option.value = value!; option.textContent = text!; select.append(option);
  }
  select.value = graphicsSettings.preference;
  select.addEventListener('change', () => graphicsSettings.set(select.value as GraphicsPreference));
  label.append(select);
  return label;
}
