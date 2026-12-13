import { soundSettings } from '../audio/soundSettings';

/** Sound on/off and a volume slider for Menu → Settings. */
export function createSoundControl(): HTMLDivElement {
  const root = document.createElement('div');
  root.dataset.soundSettings = '';
  Object.assign(root.style, { display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '260px' });

  const toggle = document.createElement('label');
  Object.assign(toggle.style, { display: 'flex', alignItems: 'center', gap: '10px', minHeight: '44px', cursor: 'pointer' });
  const enabled = document.createElement('input');
  enabled.type = 'checkbox';
  enabled.setAttribute('aria-label', 'Sound on');
  Object.assign(enabled.style, { width: '22px', height: '22px', margin: '0', cursor: 'pointer' });
  toggle.append(enabled, document.createTextNode('Sound on'));

  const volumeLabel = document.createElement('label');
  Object.assign(volumeLabel.style, { display: 'flex', flexDirection: 'column', gap: '8px' });
  const volumeText = document.createElement('span');
  const volume = document.createElement('input');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '100';
  volume.step = '5';
  volume.setAttribute('aria-label', 'Sound volume');
  Object.assign(volume.style, { width: '100%', minHeight: '44px', margin: '0', cursor: 'pointer' });
  volumeLabel.append(volumeText, volume);

  const sync = (): void => {
    const { enabled: on, volume: level } = soundSettings.preference;
    enabled.checked = on;
    volume.value = String(level);
    volume.disabled = !on;
    volumeLabel.style.opacity = on ? '1' : '0.5';
    volumeText.textContent = `Volume ${level}%`;
  };
  enabled.addEventListener('change', () => soundSettings.set({ enabled: enabled.checked }));
  // Live while dragging so room tones follow the thumb; the store clamps and saves.
  volume.addEventListener('input', () => soundSettings.set({ volume: Number(volume.value) }));
  soundSettings.subscribe(sync);
  sync();

  root.append(toggle, volumeLabel);
  return root;
}
