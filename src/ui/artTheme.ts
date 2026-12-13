import woodlandStyles from './woodland.css?inline';
import interfaceStyles from './interface.css?inline';
import hudLayoutStyles from './hudLayout.css?inline';
import fieldStyles from './field.css?inline';

/** Local, texture-free woodland journal styling shared by gameplay surfaces. */
export function installArtTheme(): void {
  if(document.getElementById('elaris-art-direction'))return;
  const style=document.createElement('style');style.id='elaris-art-direction';
  style.textContent=[woodlandStyles,interfaceStyles,hudLayoutStyles,fieldStyles].join('\n');
  document.head.appendChild(style);
}
