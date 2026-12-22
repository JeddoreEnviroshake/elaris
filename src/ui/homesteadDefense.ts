import { GarrisonPanel } from './garrison';
import { EVENTS } from '../simulation/siege';
import { ARROWS_PER_FRAGMENT, exchangeDefenseFragment, buyDefenseUpgrade, DEFENSE_UPGRADES, defeatsNeeded, type DefenseReport } from '../simulation/homesteadDefense';
import { defenseForecast } from '../simulation/raids';
import { survivalSchedule } from '../simulation/survivalCycle';
import type { GameState } from '../simulation/state';
import { div, uiButton } from './controls';
import { setKeyHint } from './inputModality';

/** "5/8", then "8/8 ✓": spare Hollow never push the count past what was asked. */
export function defeatProgress(round: { kills: number; needed?: number; enemies: readonly string[] }): string {
  const needed = defeatsNeeded(round, round.enemies.length);
  return `${Math.min(round.kills, needed)}/${needed}${round.kills >= needed ? ' ✓' : ''}`;
}

export function raidOutlook(state: GameState): string {
  const timer = survivalSchedule(state);
  if (timer.openingPhase === 'waiting') return 'Build a working shelter to start the first Whiteout.';
  if (timer.threat !== 'raid') {
    return (timer.threat === 'fog' ? 'Whiteout' : 'The Shake') +
      (timer.phase === 'safe' ? ' in ' : ' remaining · ') + timer.label + ' · No raid this cycle';
  }
  const active = state.homesteadDefense?.active;
  if (active) return active.left ? 'Left the defended area · No bonus this night'
    : `${active.event ? EVENTS[active.event][0] : 'Night raid'} · ${timer.label} remaining · ${defeatProgress(active)} defeated${active.secondWave && state.tick < active.secondWave ? ' · Wave 2 in ' + Math.ceil((active.secondWave-state.tick)/60) + 's' : ''}\nStay in this area until dawn.`;
  const forecast = defenseForecast(state, timer.cycleIndex);
  const clock = timer.phase === 'danger' ? timer.label + ' remaining' : 'in ' + timer.label;
  const risk = forecast.power >= forecast.hp ? 'Enough damage on paper' :
    forecast.power * 2 >= forecast.hp ? 'Needs support' : 'High risk without help';
  const lines = [`Night raid ${clock} · ${forecast.bounty} coins in bounties`, forecast.roster];
  if (!forecast.eligible) lines.push('No exposed purified room here · No defense bonus');
  else {
    if (forecast.spares) lines.push(`${forecast.spares} spare Hollow also rise · you do not need them all`);
    if (forecast.towerHeat) lines.push('Elarium tower · one extra Hollow included');
    if (forecast.event) {
      const [title, tip] = EVENTS[forecast.event];
      lines.push(title + ' · ' + (['swarm','siege','long','frenzy'].includes(forecast.event) ? '1.5×' : '2×') + ' bonus', tip);
    }
    lines.push(`${risk} · ${forecast.power} turret damage vs ${forecast.hp} HP`,
      'Estimate assumes loaded shots hit within range. Walls and player attacks are extra.');
    if (forecast.bowShots) lines.push(`Bow alone · ${forecast.bowShots} hits needed · ${state.inventory.arrow} arrows carried`);
    if (forecast.reserve) lines.push(`${forecast.reserve} reserve arrows included from supply boxes`);
    if (forecast.empty) lines.push(`Load empty turrets (${forecast.empty})`);
    if (forecast.damaged) lines.push(`Repair damaged structures (${forecast.damaged})`);
    lines.push('Hold a purifier until dawn and defeat at least one Hollow. A perfect defense adds 20 coins.');
  }
  return lines.filter(Boolean).join('\n');
}

function resultText(report: DefenseReport, streak: number) {
  const heldOnly = report.stars && !report.kills && report.fragments === 1;
  const result = heldOnly ? 'Shelter survived · no victory' : report.defeated ? 'Defeated during siege' : report.left ? 'Left the area' : report.stars ? '★'.repeat(report.stars) + '  Homestead held' : report.bossId && !report.slain ? 'Boss escaped' : 'Purifier lost';
  return [
    result + ' · ' + report.area + (report.event ? ' · ' + EVENTS[report.event][0] : ''),
    `${report.kills}/${defeatsNeeded(report, report.total)} defeated · ${report.turret} turret · ${report.companion} companion`,
    report.left ? 'Defense abandoned' : `${report.lost} structures lost · ${streak} consecutive wins`,
    heldOnly ? '+1 Hollow Fragment · Defeat at least one Hollow next time to advance.' :
    report.stars ? `+${report.coins} coins   +${report.xp} XP   +${report.fragments} Hollow Fragments` : 'No defense bonus',
  ].join('\n');
}

export class DefensePanel {
  readonly root = document.createElement('details');
  private readonly heading = document.createElement('summary');
  private readonly forecast = div({ whiteSpace: 'pre-line', marginTop: '8px' });
  private readonly report = div({ whiteSpace: 'pre-line', color: '#ffe3a5', marginTop: '8px' });
  private readonly exchange: HTMLButtonElement;
  private readonly buttons: HTMLButtonElement[] = [];
  private readonly banner = div({
    position: 'absolute', top: '20%', left: '50%', transform: 'translateX(-50%)', zIndex: '5',
    width: 'min(345px, 86vw)', maxHeight: '65vh', overflowY: 'auto', boxSizing: 'border-box',
    background: '#12271af7', border: '1px solid #caa866', color: '#ffe3a5', borderRadius: '14px',
    padding: '16px', font: 'bold 14px/1.65 system-ui', textAlign: 'center', pointerEvents: 'auto',
  });
  private readonly recap = div({ whiteSpace: 'pre-line' });
  private readonly garrison: GarrisonPanel;
  private seen: number | undefined;

  constructor(private state: GameState, hud: HTMLElement, changed: (result: {ok: boolean; message: string}) => void) {
    this.seen = state.homesteadDefense?.last?.cycle;
    this.banner.hidden = true;
    this.banner.setAttribute('role', 'status');
    const hint = div({ fontSize: '12px', marginBottom: '10px', color: '#cdf0da' });
    hint.textContent = 'Spend fragments in Bag → Stats → Homestead defense';
    const dismiss = uiButton('Dismiss', () => { this.banner.hidden = true; });
    setKeyHint(dismiss, 'G');
    this.banner.append(this.recap, hint, dismiss);
    hud.append(this.banner);
    this.root.style.cssText = 'margin:10px 0;padding:12px;background:#173326;border-radius:9px;line-height:1.5';
    this.heading.style.cssText = 'color:#ffe3a5;font-weight:bold;cursor:pointer;padding:6px 0';
    const help = div({ margin: '10px 0', fontSize: '13px' });
    help.textContent = 'Defeat at least one Hollow to earn a victory. ★ Save a purifier · ★★ Save all sheltered facilities · ★★★ Reach the defeat count without losses for 20 extra coins. Earn 2–4 fragments before event bonuses. Upgrades apply to all bases.';
    this.garrison = new GarrisonPanel(state,changed);
    this.root.append(this.heading, this.forecast, this.report, this.garrison.root, help);
    this.root.addEventListener('toggle', () => this.refresh());
    for (const item of DEFENSE_UPGRADES) {
      const button = uiButton('', () => {
        changed(buyDefenseUpgrade(state, item.id));
        this.refresh();
      });
      Object.assign(button.style, { width: '100%', marginTop: '6px', textAlign: 'left', whiteSpace: 'pre-line' });
      this.root.append(button);
      this.buttons.push(button);
    }
    this.exchange = uiButton('Trade 1 Hollow Fragment for ' + ARROWS_PER_FRAGMENT + ' arrows', () => {
      changed(exchangeDefenseFragment(state));
      this.refresh();
    });
    Object.assign(this.exchange.style, { width: '100%', marginTop: '10px' });
    this.root.append(this.exchange);
    this.refresh();
  }

  /** G closes the night-raid result banner; false when none is showing. */
  dismissResult(): boolean {
    if (this.banner.hidden) return false;
    this.banner.hidden = true;
    return true;
  }

  refresh() {
    const book = this.state.homesteadDefense;
    const report = book?.last;
    if (report && report.cycle !== this.seen) {
      this.seen = report.cycle;
      this.recap.textContent = resultText(report, book!.streak);
      this.banner.hidden = false;
    }
    const balance = book?.fragments ?? 0;
    const title = `Homestead defense · ${balance} Hollow Fragments`;
    if (this.heading.textContent !== title) this.heading.textContent = title;
    if (!this.root.open || this.root.parentElement?.style.display === 'none') return;
    this.exchange.disabled = balance < 1;
    this.garrison.refresh();
    this.forecast.textContent = raidOutlook(this.state);
    if (report) this.report.textContent = 'Last raid · ' + resultText(report, book!.streak);
    DEFENSE_UPGRADES.forEach((item, index) => {
      const owned = book?.owned.includes(item.id);
      const button = this.buttons[index]!;
      button.disabled = !!owned || balance < item.cost;
      button.style.background = owned ? '#355641' : button.disabled ? '#283e34' : '#317545';
      const label = item.name + ' · ' + (owned ? 'Owned' : item.cost + ' fragments') + '\n' + item.effect;
      if (button.textContent !== label) button.textContent = label;
    });
  }
}
