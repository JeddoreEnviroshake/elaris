import { afterEach,expect,it,vi } from 'vitest';
import { setUiIcon } from '../../src/ui/icons';
import { Hotbar } from '../../src/ui/hotbar';
import { createInitialState } from '../../src/simulation/state';

afterEach(()=>{document.body.replaceChildren();localStorage.clear();});

it('retains unchanged icon nodes and rebuilds when the requested symbol or owned child changes',()=>{
  const container=document.createElement('span');setUiIcon(container,'axe',20);const original=container.firstChild;
  for(let i=0;i<20;i++)setUiIcon(container,'axe',20);
  expect(container.firstChild).toBe(original);expect(container.childNodes.length).toBe(1);
  setUiIcon(container,'bow',20);expect(container.firstChild).not.toBe(original);
  container.replaceChildren();setUiIcon(container,'bow',20);expect(container.querySelector('svg')).not.toBeNull();
});

it('keeps hotbar DOM steady while idle, then reflects wear and equipment changes without changing the save',()=>{
  const state=createInitialState(42);
  state.tools=[{instanceId:'ui-axe',definitionId:'wooden-axe',durability:17,maxDurability:30,powerRank:0,speedRank:0,durabilityRank:0}];
  state.equippedToolId='ui-axe';const before=JSON.stringify(state);
  const hotbar=new Hotbar(document.body,state,{onEquipTool:vi.fn(),onEquipBareHands:vi.fn()});
  const slot=document.querySelector<HTMLButtonElement>('[aria-label^="Hotbar slot 1:"]')!,icon=slot.querySelector('svg');
  const writes=vi.spyOn(slot,'setAttribute');
  for(let i=0;i<20;i++)hotbar.refresh();expect(writes).not.toHaveBeenCalled();expect(slot.querySelector('svg')).toBe(icon);
  expect(JSON.stringify(state)).toBe(before);
  state.tools[0]!.durability=9;hotbar.refresh();expect(slot.getAttribute('aria-label')).toContain('9/30');expect(slot.querySelector('svg')).toBe(icon);
  state.equippedToolId=null;hotbar.refresh();expect(slot.getAttribute('aria-pressed')).toBe('false');hotbar.destroy();
});
