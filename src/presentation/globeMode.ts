/**
 * The snow globe switch (snow-globe-plan.md). On for everyone since
 * 2026-12-20. `?globe=0` turns it off on this device (for comparing against
 * the old open sky) and is remembered; `?globe=1` turns it back on.
 * Read once at start-up by the sky, the snow and the sounds.
 */
const STORAGE_KEY = 'elaris.globeSky';

export function globeModeWanted(): boolean {
  if (typeof window === 'undefined') return false;
  const flag = new URLSearchParams(window.location.search).get('globe');
  try {
    if (flag === '0') localStorage.setItem(STORAGE_KEY, '0');
    else if (flag === '1') localStorage.removeItem(STORAGE_KEY);
    return localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return flag !== '0';
  }
}
