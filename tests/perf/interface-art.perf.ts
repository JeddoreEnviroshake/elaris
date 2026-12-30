import { test, expect } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('review HUD, bag, magic and conversation', async ({page}, info) => {
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await openApp(page,'graphics=performance',90000);
  await waitForDebugHandles(page);
  const phone=info.project.name==='phone-viewport';
  const folder='tmp/wood-'+(process.env.ART_RUN || 'current');
  const capture=async (name:string)=>{
    await page.waitForTimeout(350);
    const timings=await page.evaluate(async()=>{
      const frame=()=>new Promise<number>(resolve=>requestAnimationFrame(resolve));
      const samples:number[]=[];
      let previous=await frame();
      for(let i=0;i<60;i++){
        const next=await frame();
        samples.push(next-previous);
        previous=next;
      }
      samples.sort((a,b)=>a-b);
      return {median:samples[30],p95:samples[56]};
    });
    console.log(info.project.name+'-ui-'+name,JSON.stringify(timings));
    await page.screenshot({path:folder+'/'+info.project.name+'-'+name+'.png',scale:'css'});
  };
  await capture('hud');
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  const menu=page.getByRole('dialog',{name:'Game menu',exact:true});
  for(const name of ['Bag','Magic']){
    const tab=menu.getByRole('tab',{name,exact:true});
    await tab.click();
    await capture(name);
    const body=page.locator('#'+await tab.getAttribute('aria-controls'));
    expect.soft(await body.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await menu.getByRole('button',{name:'Close',exact:true}).click();
  await page.evaluate(async()=>{
    const load=(path:string)=>import(/* @vite-ignore */ path);
    const {NpcDialogue}=await load('/src/ui/npcDialogue.ts');
    const {NpcDialogueController}=await load('/src/presentation/npcDialogue.ts');
    const state=structuredClone((globalThis as any).__game.scene.getScene('world').state);
    const ui=new NpcDialogue(document.body,{onChoice:()=>ui.close(),onClose:()=>ui.close()});
    ui.open(new NpcDialogueController().start(state,'mara-smith'));
  });
  const dialog=page.locator('[data-ui-panel=npc-dialogue]:visible');
  await expect(dialog.locator('[data-choice-id]').first()).toBeVisible();
  await expect.poll(()=>dialog.locator('[data-resident] img').evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(192);
  await capture('conversation');
  if(phone){
    await page.setViewportSize({width:844,height:390});
    await capture('landscape');
  }
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});
