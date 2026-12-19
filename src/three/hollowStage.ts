// Development controls for the paired local captures only.
const stage = import.meta.env.DEV && typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('hollowStage') : null;
export const hollowLandscape = stage !== '0';
export const hollowCreatures = hollowLandscape && stage !== '1';
