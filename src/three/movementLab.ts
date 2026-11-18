import * as THREE from 'three';
import { createPlayerRig } from './characterRigs';
import { LabStepSmoother } from './movementLabMotion';
import { TouchJoystick } from '../ui/touchControls';
import { screenToCameraWorldIntent } from './cameraControls';
import {
  createLabBody, LAB_PLATFORMS, requestLabJump, stepLabBody, toggleLabLevitation,
} from '../simulation/movementLab';

/** A disposable courtyard: no game state, save controller, combat or rewards. */
export function startMovementLab(parent: HTMLElement): () => void {
  const root = document.createElement('section');
  root.className = 'movement-lab'; root.setAttribute('aria-label', 'Movement courtyard');
  const style = document.createElement('style');
  style.textContent = `
    .movement-lab {position:absolute;inset:0;z-index:65;background:#b5c9b7;color:#f3ead1;font:14px system-ui;touch-action:none;overflow:hidden}
    .movement-lab canvas {display:block;width:100%;height:100%}
    .lab-card {position:absolute;top:max(12px,env(safe-area-inset-top));left:12px;width:min(340px,calc(100% - 48px));padding:16px;background:#182c27ed;border:1px solid #afaa7a;border-radius:12px;box-shadow:0 8px 30px #0003}
    .lab-card h1 {font:25px Georgia;margin:0 0 6px;color:#f0d49a}
    .lab-card p {margin:6px 0;line-height:1.45;font-size:13px}
    .lab-card details {margin-top:8px;font-size:13px}
    .lab-card summary {cursor:pointer;padding:6px 0}
    .lab-status {color:#c4e7d1;font-variant-numeric:tabular-nums}
    .lab-toolbar {display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
    .movement-lab button {min-height:44px;padding:8px 12px;border:1px solid #a8b78c;border-radius:8px;background:#29473b;color:#fff3d7;font:inherit;touch-action:none;cursor:pointer}
    .movement-lab button:focus-visible {outline:3px solid #f4d68b;outline-offset:2px}
    .lab-actions {position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(24px,env(safe-area-inset-bottom));display:flex;gap:10px;flex-direction:column;z-index:12}
    .lab-actions button {min-width:104px;min-height:54px;background:#1d493feF}
    .lab-actions button[aria-pressed=true] {background:#49766b;border-color:#dfd09b}
    .lab-crosshair {position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:24px;pointer-events:none;color:#fff9}
    .lab-look-hint {position:absolute;bottom:18px;left:50%;transform:translateX(-50%);background:#182c27d9;padding:6px 10px;border-radius:8px;pointer-events:none;font-size:12px;white-space:nowrap}
    @media(max-width:600px) {.lab-card {padding:10px;width:calc(100% - 46px)}.lab-card h1{font-size:21px}.lab-card p{font-size:12px}.lab-toolbar button{padding:6px 9px;font-size:12px}.lab-look-hint{bottom:190px}.lab-actions{bottom:24px}}
    @media(max-height:500px) {.lab-card{width:310px;padding:8px;max-height:calc(100% - 165px);overflow:auto}.lab-card h1{font-size:18px}.lab-card > p:first-of-type{display:none}.lab-card p{font-size:11px;margin:3px 0}.lab-toolbar{margin-top:4px}.lab-toolbar button{min-height:36px;padding:4px 7px;font-size:11px}.lab-look-hint{display:none}}
  `;
  root.append(style); parent.append(root);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb5c9b7);
  scene.fog = new THREE.Fog(0xb5c9b7, 38, 85);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  root.append(renderer.domElement); renderer.domElement.setAttribute('aria-label', 'Three dimensional movement test courtyard');
  scene.add(new THREE.HemisphereLight(0xe6f2e1, 0x576349, 2.5));
  const sun = new THREE.DirectionalLight(0xffe0a0, 3); sun.position.set(8, 25, 15);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 80 });
  sun.target.position.set(14, 0, 12); scene.add(sun, sun.target);
  const overhead = new THREE.PerspectiveCamera(48, 1, .1, 110);
  const eyes = new THREE.PerspectiveCamera(72, 1, .05, 110);
  function box(x: number, z: number, width: number, depth: number, top: number, bottom: number, color: number): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, top - bottom, depth), new THREE.MeshStandardMaterial({ color, roughness: .92 }));
    mesh.position.set(x + width / 2, (top + bottom) / 2, z + depth / 2);
    mesh.receiveShadow = mesh.castShadow = true; scene.add(mesh); return mesh;
  }
  box(-2, -2, 32, 28, -.02, -.6, 0x758975);
  box(0, 0, 28, 24, 0, -.1, 0x8c9678);
  // A paved circuit and coloured routes make height and destinations readable.
  box(4, 17.9, 3, 4.5, .015, 0, 0xc0b28b);
  box(10.3, 4, 2.3, 16, .015, 0, 0x739b9b);
  const platformMeshes = LAB_PLATFORMS.map(p => box(p.x, p.z, p.width, p.depth, p.top, p.bottom, p.color));
  // Thin amber lips mark take-off / landing; no invisible guard rails.
  box(12.65, 8, .35, 3, 3.025, 3, 0xd3ad5d);
  box(14.6, 8, .35, 3, 3.025, 3, 0xd3ad5d);
  box(21, 8, .35, 3, 4.525, 4.5, 0x8cddd2);
  for (let i = 0; i < 14; i++) {
    const x = i * 2;
    box(x, -.8, 1.7, .6, 1 + (i % 3) * .4, 0, 0x6f7c69);
    box(x, 24.2, 1.7, .6, .7 + (i % 2) * .4, 0, 0x6f7c69);
  }
  for (const [x, z] of [[1, 3], [26, 3], [1, 21], [26, 21]] as const) {
    box(x, z, .8, .8, 2.8, 0, 0x7d896f);
    box(x - .2, z - .2, 1.2, 1.2, 3.1, 2.8, 0x9da78b);
  }
  const labels: THREE.Sprite[] = [];
  function label(text: string, x: number, y: number, z: number, width = 4): void {
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#183c32ee'; ctx.fillRect(0, 0, 768, 128);
    ctx.strokeStyle = '#d5c08a'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, 762, 122);
    ctx.fillStyle = '#fff0cd'; ctx.font = 'bold 40px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 384, 64);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: true }));
    sprite.position.set(x, y, z); sprite.scale.set(width, width / 6, 1); scene.add(sprite); labels.push(sprite);
  }
  label('01  •  THE STAIR', 5.5, 1.3, 18.5);
  label('02  •  BROKEN WALKWAY', 13.8, 5, 8.2, 5);
  label('03  •  WALK UNDER', 11.5, 1.25, 13.4, 3.5);
  label('04  •  LEVITATION LEDGE', 23, 6, 8.4, 5);
  const rig = createPlayerRig({}, 'compact'); scene.add(rig.root);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.4, 24), new THREE.MeshBasicMaterial({ color: 0x263a2e, transparent: true, opacity: .23, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  const body = createLabBody();
  const stairMotion = new LabStepSmoother();
  let presentedHeight = body.y;
  let firstPerson = false, yaw = 0, pitch = -.05;
  const keys = new Set<string>(), completed = new Set<string>();
  let jumpedFromBridge = false, hadLevitation = false;
  const card = document.createElement('div'); card.className = 'lab-card';
  card.innerHTML = `<h1>The Broken Courtyard</h1><p>A movement experiment · temporary Levitation · no save changes</p><p data-lab-objective>Follow the numbered signs. Start with the staircase.</p><p class="lab-status" data-lab-status></p><details><summary>Controls &amp; route</summary><p>WASD / arrows or left pad to walk. Space / Jump to hop. L / Levitate to float 1.8 blocks above your casting height; toggle off to land. V / View to change camera. Drag the scene to look in first person; Q / E also turn.</p><p>Climb the stairs, jump the amber gap, walk the blue path underneath, then float from the far walkway onto the teal ledge. Missed jumps land safely on the courtyard floor. Reset returns you to the stairs.</p></details>`;
  root.append(card);
  const status = card.querySelector<HTMLElement>('[data-lab-status]')!;
  const objective = card.querySelector<HTMLElement>('[data-lab-objective]')!;
  const toolbar = document.createElement('div'); toolbar.className = 'lab-toolbar'; card.append(toolbar);
  function button(host: HTMLElement, text: string, action: () => void): HTMLButtonElement {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
    b.addEventListener('click', action); host.append(b); return b;
  }
  const crosshair = document.createElement('div'); crosshair.className = 'lab-crosshair'; crosshair.textContent = '+'; crosshair.hidden = true; root.append(crosshair);
  const viewButton = button(toolbar, 'View: overhead (V)', () => {
    firstPerson = !firstPerson; viewButton.textContent = firstPerson ? 'View: first person (V)' : 'View: overhead (V)';
    crosshair.hidden = !firstPerson;
  });
  button(toolbar, 'Reset (R)', () => { Object.assign(body, createLabBody()); stairMotion.reset(); presentedHeight = body.y; jumpedFromBridge = false; });
  button(toolbar, 'World menu', () => {
    const url = new URL(location.href); url.searchParams.delete('movementLab'); location.assign(url);
  });
  const actions = document.createElement('div'); actions.className = 'lab-actions'; root.append(actions);
  const jump = button(actions, 'Jump · Space', () => {});
  jump.addEventListener('pointerdown', event => { event.preventDefault(); requestLabJump(body); });
  jump.addEventListener('click', event => { if (event.detail === 0) requestLabJump(body); });
  const levitate = button(actions, 'Levitate · L', () => toggleLabLevitation(body));
  levitate.setAttribute('aria-pressed', 'false');
  const hint = document.createElement('div'); hint.className = 'lab-look-hint'; hint.textContent = 'WASD / pad to walk · Space to jump'; root.append(hint);
  let stepX = 0, stepZ = 0, stepTime = 0;
  const joystick = new TouchJoystick(root, { onStep: (x, z) => { stepX = x; stepZ = z; stepTime = .18; } });
  const keydown = (event: KeyboardEvent): void => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.repeat) return;
    if (event.code === 'Space') requestLabJump(body);
    if (event.code === 'KeyL') toggleLabLevitation(body);
    if (event.code === 'KeyV') viewButton.click();
    if (event.code === 'KeyR') { Object.assign(body, createLabBody()); stairMotion.reset(); presentedHeight = body.y; jumpedFromBridge = false; }
  };
  const keyup = (event: KeyboardEvent): void => { keys.delete(event.code); };
  const blur = (): void => { keys.clear(); stepTime = 0; };
  window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('blur', blur);
  let drag: { id: number; x: number; y: number } | null = null;
  renderer.domElement.addEventListener('pointerdown', event => {
    if (!firstPerson) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY }; renderer.domElement.setPointerCapture(event.pointerId);
  });
  renderer.domElement.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    yaw -= (event.clientX - drag.x) * .005;
    pitch = THREE.MathUtils.clamp(pitch - (event.clientY - drag.y) * .004, -1.2, 1.1);
    drag.x = event.clientX; drag.y = event.clientY;
  });
  const endDrag = (): void => { drag = null; };
  renderer.domElement.addEventListener('pointerup', endDrag); renderer.domElement.addEventListener('pointercancel', endDrag);
  const resize = (): void => {
    renderer.setSize(root.clientWidth, root.clientHeight);
    for (const camera of [eyes, overhead]) { camera.aspect = root.clientWidth / root.clientHeight; camera.updateProjectionMatrix(); }
  };
  const observer = new ResizeObserver(resize); observer.observe(root); resize();
  let accumulator = 0, last = performance.now(), frame = 0, stopped = false;
  const cameraTarget = new THREE.Vector3();
  function render(now: number): void {
    if (stopped) return;
    const dt = document.hidden ? 0 : Math.min((now - last) / 1000, .05); last = now; accumulator += dt;
    while (accumulator >= 1 / 120) {
      const tick = 1 / 120;
      if (firstPerson) yaw += ((keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0)) * tick * 1.8;
      const stick = joystick.getVector();
      const ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x + (stepTime > 0 ? stepX : 0);
      const iz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + stick.y + (stepTime > 0 ? stepZ : 0);
      stepTime = Math.max(0, stepTime - tick);
      const move = screenToCameraWorldIntent({ x: ix, y: iz, slow: false }, firstPerson ? yaw * 180 / Math.PI : 20);
      if (body.grounded && body.surface === 'bridge-start' && body.jumpBuffer > 0) jumpedFromBridge = true;
      const previousHeight = body.y, wasGrounded = body.grounded;
      stepLabBody(body, move.x, move.y, tick);
      presentedHeight = stairMotion.update(previousHeight, body.y, wasGrounded, body.grounded, tick);
      if (body.levitating && body.x > 18 && body.y > 3) hadLevitation = true;
      if (body.surface === 'terrace') completed.add('stairs');
      if (body.surface === 'bridge-end' && jumpedFromBridge) completed.add('jump');
      if (body.x > 10.5 && body.x < 12.5 && body.z > 8.2 && body.z < 10.8 && body.y < .2) completed.add('underpass');
      if (body.surface === 'levitation-ledge' && hadLevitation) completed.add('levitation');
      if (body.grounded && body.y === 0) jumpedFromBridge = false;
      if (Math.hypot(ix, iz) > .1) rig.root.rotation.y = Math.atan2(move.x, move.y);
      accumulator -= tick;
    }
    rig.root.position.set(body.x, presentedHeight, body.z); rig.root.visible = !firstPerson;
    const moving = keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') || [...keys].some(k => k.startsWith('Arrow')) || joystick.getVector().magnitude > .1 || stepTime > 0;
    rig.animate(now, moving && body.grounded ? 'walk' : 'idle', false);
    if (!body.grounded) { rig.joints.leftLeg.rotation.x = -.35; rig.joints.rightLeg.rotation.x = .4; rig.joints.leftArm.rotation.z = -.3; rig.joints.rightArm.rotation.z = .3; }
    let shadowY = 0;
    for (const p of LAB_PLATFORMS) if (body.x >= p.x && body.x <= p.x + p.width && body.z >= p.z && body.z <= p.z + p.depth && p.top <= body.y + .02) shadowY = Math.max(shadowY, p.top);
    shadow.position.set(body.x, shadowY + .035, body.z);
    eyes.position.set(body.x, presentedHeight + 1.6, body.z); eyes.rotation.order = 'YXZ'; eyes.rotation.set(pitch, yaw, 0);
    // Billboards should never fill the first-person view when standing beside a sign.
    for (const sign of labels) sign.visible = !firstPerson || sign.position.distanceTo(eyes.position) > 3.5;
    // Keep the warden visible while demonstrating the bridge's lower route.
    LAB_PLATFORMS.forEach((p, i) => {
      const material = platformMeshes[i]!.material as THREE.MeshStandardMaterial;
      const under = !firstPerson && p.bottom > 2 && body.y < p.bottom
        && body.x > p.x - .6 && body.x < p.x + p.width + .6 && body.z > p.z - .6 && body.z < p.z + p.depth + .6;
      material.transparent = under; material.opacity = under ? .25 : 1; material.depthWrite = !under;
    });
    cameraTarget.set(body.x, presentedHeight + .7, body.z);
    const distance = root.clientWidth < 600 ? 18 : 15;
    overhead.position.set(body.x + distance * .342, presentedHeight + distance * 1.3, body.z + distance * .94); overhead.lookAt(cameraTarget);
    renderer.render(scene, firstPerson ? eyes : overhead);
    hint.textContent = firstPerson ? 'Drag the scene or Q / E to look' : 'WASD / pad to walk · Space to jump';
    levitate.setAttribute('aria-pressed', String(body.levitating));
    status.textContent = `${completed.size}/4 explored · Height ${body.y.toFixed(1)} · ${body.levitating ? 'Levitating' : body.grounded ? 'Grounded' : body.vy > 0 ? 'Rising' : 'Falling'}`;
    const next = !completed.has('stairs') ? '01 · Walk up the stairs to the terrace.' : !completed.has('jump') ? '02 · Jump the amber gap on the raised walkway.' : !completed.has('underpass') ? '03 · Drop safely down and follow the blue path under the bridge.' : !completed.has('levitation') ? '04 · Return upstairs. Levitate from the far walkway to the teal ledge, then toggle off to land.' : 'All four routes explored. Try the other view and compare how movement feels.';
    if (objective.textContent !== next) objective.textContent = next;
    // Read-only diagnostics also let production browser checks observe actual input outcomes.
    root.dataset.labX = body.x.toFixed(3); root.dataset.labZ = body.z.toFixed(3); root.dataset.labHeight = body.y.toFixed(3);
    root.dataset.labViewHeight = presentedHeight.toFixed(3);
    root.dataset.labGrounded = String(body.grounded); root.dataset.labSurface = body.surface;
    root.dataset.labJumps = String(body.jumps); root.dataset.labCompleted = [...completed].join(',');
    frame = requestAnimationFrame(render);
  }
  frame = requestAnimationFrame(render);
  return () => {
    stopped = true; cancelAnimationFrame(frame); observer.disconnect(); joystick.destroy();
    window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', blur);
    scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
      }
    });
    labels.forEach(sprite => { sprite.material.map?.dispose(); sprite.material.dispose(); });
    renderer.dispose(); root.remove();
  };
}
