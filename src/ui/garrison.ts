import { designateSupply, displayHonor, earnedHonors, HONORS, installTower, RUNES, SUPPORT, supported,
  supportAvailable, toggleSupport, towerRunes, type Honor, type Support } from '../simulation/defenseLegacy';
import { claimRemote } from '../simulation/remoteDefense';
import { isStorageContainer } from '../simulation/storageBox';
import { isCreatureAway } from '../simulation/expeditions';
import { buildableById } from '../content/buildingParts';
import { isStructureDamaged, raidCanDamage, repairStructure } from '../simulation/gameplayCommands';
import { DUTIES, EVENTS, FITTINGS, fitDefense, fittingFor, nearbyPosts, pendingBoss, postDefender, readyBoss, type Duty } from '../simulation/siege';
import type { GameState } from '../simulation/state';
import { survivalSchedule } from '../simulation/survivalCycle';
import { div, uiButton } from './controls';

function selector(label: string) {
  const field = document.createElement('select');
  field.setAttribute('aria-label', label);
  field.style.cssText = 'width:100%;min-height:44px;margin-top:6px;border-radius:6px;background:#10241b;color:#fff;padding:6px';
  return field;
}

function options(field: HTMLSelectElement, entries: string[][]) {
  const key = JSON.stringify(entries);
  if (field.dataset.options === key) return;
  const old = field.value;
  field.dataset.options = key;
  field.replaceChildren(...entries.map(([value,label]) => new Option(label, value)));
  if (entries.some(([value]) => value === old)) field.value = old;
}

type Result = { ok: boolean; message: string };

export class GarrisonPanel {
  readonly root = div({ marginTop: '14px', borderTop: '1px solid #526756', paddingTop: '10px' });
  private readonly status = div({ color: '#ffe3a5', whiteSpace: 'pre-line' });
  private readonly location = selector('Nearby structure');
  private readonly creature = selector('Defender');
  private readonly duty = selector('Defense duty');
  private readonly roster = div({ whiteSpace: 'pre-line', marginTop: '8px' });
  private readonly details = div({ margin: '6px 0' });
  private readonly feedback = div({color: '#ffe3a5'});
  private readonly fit: HTMLButtonElement;
  private readonly fix: HTMLButtonElement;
  private readonly boss: HTMLButtonElement;
  private readonly assign: HTMLButtonElement;
  private readonly rings: HTMLButtonElement;
  private readonly tower: HTMLButtonElement;
  private readonly supply: HTMLButtonElement;
  private readonly claim: HTMLButtonElement;
  private readonly remote = div({whiteSpace:'pre-line',marginTop:'8px'});
  private readonly honor = selector('Decoration');
  private readonly honors = div({marginTop:'12px'});
  private readonly collection = div({whiteSpace:'pre-line',color:'#ffe3a5'});
  private readonly aid = new Map<Support,HTMLButtonElement>();

  constructor(private s: GameState, changed: (result: Result) => void) {
    const action = (run: () => Result) => {
      const button = uiButton('', () => {
        const result = run();
        this.feedback.textContent = result.message;
        changed(result);
        this.refresh();
      });
      Object.assign(button.style, {width:'100%',margin:'4px 0'});
      return button;
    };
    this.feedback.setAttribute('role','status');
    this.boss = action(() => readyBoss(s));
    this.rings = action(() => {
      const book = s.homesteadDefense ??= { fragments:0, streak:0, owned:[] };
      book.coverage = !book.coverage;
      return {ok:true, message:book.coverage ? 'Green circles show loaded turrets. Red marks show uncovered boundaries.' : 'Range display off'};
    });
    this.tower = action(() => installTower(s,this.location.value));
    this.supply = action(() => designateSupply(s,this.location.value));
    this.claim = action(() => claimRemote(s,this.location.value));
    this.honor.onchange = () => this.refresh();
    this.honors.append(this.collection,this.honor);
    for (const mode of ['preview','place','recall'] as const) {
      const button = action(() => displayHonor(s,this.honor.value as Honor,this.location.value,mode));
      button.textContent = mode === 'preview' ? 'Preview' : mode === 'place' ? 'Place' : 'Recall';
      button.style.width = '33%';
      button.style.padding = '4px';
      button.setAttribute('aria-label',button.textContent + ' decoration');
      this.honors.append(button);
    }
    const services = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Resident support';
    summary.style.cssText = 'cursor:pointer;padding:12px 0;font-weight:bold;color:#ffe3a5';
    services.append(summary,'Finish each resident’s chapter and reopen their service. Choose any available benefits at no cost.');
    for (const id of Object.keys(SUPPORT) as Support[]) {
      const button = action(() => toggleSupport(s,id));
      this.aid.set(id,button);
      button.style.textAlign = 'left';
      services.append(button);
    }
    this.fit = action(() => fitDefense(s,this.location.value));
    this.fix = action(() => repairStructure(s,this.location.value));
    this.fix.textContent = 'Repair selected structure';
    this.assign = action(() => postDefender(s,this.creature.value,this.location.value,
      this.pet()?.guard ? 'recall' : this.duty.value as Duty));
    options(this.duty,Object.entries(DUTIES));
    this.location.onchange = this.creature.onchange = () => this.refresh();
    this.root.append(this.status,this.boss,this.rings,this.remote,'Choose a structure within 7 tiles',this.location,
      this.details,this.fit,this.tower,this.fix,this.supply,this.claim,this.honors,this.feedback,services,
      this.roster,this.creature,this.duty,this.assign);
  }

  private pet() { return this.s.ownedCreatures.find(p => p.id === this.creature.value); }

  refresh() {
    const s = this.s;
    const book = s.homesteadDefense;
    const pending = pendingBoss(s);
    const safe = survivalSchedule(s).phase === 'safe';
    this.status.textContent = [`${book?.wins ?? 0} victories · Boss challenges at defenses 10, 15 and 20`,
      ...(book?.trophies ?? []).map(id => '🏆 ' + EVENTS[id][0]),
      pending ? EVENTS[pending][1] + ' Defeat the boss and hold until dawn.' : ''].join('\n');
    this.boss.hidden = !pending;
    this.boss.disabled = !safe;
    if (pending) this.boss.textContent = (book?.readyArea === s.currentArea.key ? 'Postpone ' : 'Accept here · ') + EVENTS[pending][0];
    this.rings.textContent = book?.coverage ? 'Hide turret coverage' : 'Show turret coverage';
    const nearby = nearbyPosts(s).filter(b => fittingFor(b) || raidCanDamage(b,s.gameBalance));
    options(this.location, nearby.map(b => [b.id, `${buildableById(b.definitionId).displayName} · ${b.tileX},${b.tileY} ${b.boundaryEdge ?? ''}${isStructureDamaged(b,s.gameBalance) ? ' · damaged' : ''}`]));
    const b = nearby.find(p => p.id === this.location.value);
    const kind = b && (b.fitting ?? fittingFor(b));
    const local = book?.remote?.find(r=>r.area===s.currentArea.key);
    this.remote.textContent = (book?.remote ?? []).map(r => {
      const name = s.visitedAreas[r.area]?.name ?? r.area;
      return `${name} (${r.area}) · ${r.held ? 'Held' : 'Breached'} · ${r.defeated}/${r.total} defeated · ${r.shots} arrows fired · ${r.repairs} repairs · ${r.losses} lost`
        + (r.arrows || r.fragments ? `\nCollect at local storage · ${r.arrows} arrows, ${r.fragments} fragment${r.fragments===1?'':'s'}` : '');
    }).join('\n');
    this.supply.hidden = !b || !isStorageContainer(b);
    this.supply.textContent = b?.defenseSupply ? 'Stop supplying defenders' : 'Supply arrows and repair wood';
    this.claim.hidden = this.supply.hidden || !(local?.arrows || local?.fragments);
    this.claim.textContent = 'Collect defense rewards';
    const runes = towerRunes(s);
    this.tower.hidden = b?.definitionId !== 'turret' || !!b.fitting;
    this.tower.disabled = !runes.length || !s.inventory.cornerstone;
    this.tower.textContent = 'Install Elarium tower · 1 Elarium';
    for (const [id,button] of this.aid) {
      const ready = supportAvailable(s,id);
      const on = supported(s,id);
      button.disabled = !ready;
      button.setAttribute('aria-pressed',String(on));
      button.style.background = on ? '#317545' : '#283e34';
      button.textContent = (on ? 'Active · ' : ready ? 'Enable · ' : 'Locked · ') + SUPPORT[id];
    }
    const earned = earnedHonors(book);
    this.honors.hidden = !earned.length;
    options(this.honor,earned.map(id => [id,HONORS[id]]));
    const placed = book?.displays?.find(d => d.honor === this.honor.value);
    this.collection.textContent = 'Decorations · ' + (placed ? 'Displayed in ' + placed.area : 'In collection')
      + '\nOne per structure. Placing moves the original.';

    this.fit.hidden = !kind || !!b?.fitting;
    this.fix.hidden = !b || !isStructureDamaged(b,s.gameBalance);
    this.details.textContent = !b ? 'Move closer to your base.' : b.definitionId === 'workbench' && b.hp === 1
      ? 'Workshop offline until repaired.' : 'Mount spikes on walls, reinforce gates or doors, fit ballistas to turrets or set fire traps on prepared ground or floor.';
    if (kind) {
      const item = FITTINGS[kind];
      this.details.textContent = item.name + ' · ' + item.effect;
      this.fit.textContent = `Install · ${item.wood} wood + ${item.iron} iron ingots`;
    }
    if (b && isStorageContainer(b)) this.details.textContent = 'Supply nearby defenses within ' +
      (supported(s,'tavi') ? 14 : 8) + ' tiles. Arrows and wood are spent only when needed.';
    if (b?.definitionId === 'turret' && (!b.fitting || b.fitting === 'tower')) {
      this.details.textContent += ' ' + (runes.length ? runes.map(id=>RUNES[id]).join(' · ') : 'Learn a Temple spell to channel Elarium.')
        + (b.fitting ? '' : ' · One extra Hollow per area with a tower.');
    }
    const pets = s.ownedCreatures.filter(p => p.role === 'rest' && !isCreatureAway(s,p.id));
    options(this.creature,pets.map(p => [p.id,p.name + (p.guard ? ' · ' + p.guard.duty : ' · resting')]));
    const pet = this.pet();
    this.roster.textContent = ['Defenders · Assign resting creatures by day. They recover at the next defense.',
      ...pets.flatMap(p => p.guard ? [`${p.name} · ${p.guard.duty} · area ${p.guard.area} · ${p.guard.stamina || 'Resting'}/12 · ${p.guard.actions} actions · +${p.guard.bond} bond`] : [])].join('\n');
    this.creature.hidden = this.assign.hidden = !pet;
    this.duty.hidden = !pet || !!pet.guard;
    this.assign.textContent = pet?.guard ? 'Recall ' + pet.name : 'Assign to selected structure';
    this.assign.disabled = !pet?.guard && (!safe || !b || !raidCanDamage(b,s.gameBalance));
  }
}
