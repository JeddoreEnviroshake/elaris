import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { GameState, RaiderKindId, ResourceNodeState, SpeciesId } from '../simulation/state';
import { RAIDER_BODY } from '../content/raiders';
import { TILE_SIZE } from '../config/platform';
import { compileClipped } from './clippedCompile';
import { PerformanceScene } from './performanceScene';

/** A restrained photographic finish; DOM text and controls remain sharp. */
export class SceneFinish {
  performanceMode = false;
  readonly performanceScene = new PerformanceScene();
  readonly focus = { x: 0, z: 0 };
  readonly stats = {drawCalls:0,triangles:0};
  private readonly composer: EffectComposer;
  private readonly output = new OutputPass();
  private readonly renderPass: RenderPass;
  private readonly foregroundPass: RenderPass;

  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
    foreground: { scene: THREE.Scene; camera: THREE.Camera }) {
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, samples: 2,
      // Depth is used only while drawing the scene/hands. OutputPass samples
      // colour alone; resolving MSAA depth is wasted bandwidth (costly on ANGLE).
      resolveDepthBuffer: false, resolveStencilBuffer: false,
    });
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    // Composite hands into the same graded image, retaining their own depth so
    // nearby walls cannot slice a tool in half. No extra framebuffer is needed.
    this.foregroundPass = new RenderPass(foreground.scene, foreground.camera);
    this.foregroundPass.clear = false;
    this.foregroundPass.clearDepth = true;
    this.foregroundPass.enabled = false;
    this.composer.addPass(this.foregroundPass);
    // Grade linear light in the output pass, before its standard tone mapping.
    // This avoids a separate full-screen pass and its framebuffer bandwidth.
    this.output.material.fragmentShader = this.output.material.fragmentShader.replace(
      'gl_FragColor = texture2D( tDiffuse, vUv );', `
          vec4 frame=texture2D(tDiffuse,vUv);
          vec3 c=frame.rgb; float l=dot(c,vec3(.2126,.7152,.0722));
          // AgX desaturates bright colour; restore it, and add a gentle
          // contrast around mid-grey so the image is not milky.
          c=mix(vec3(l),c,1.22);
          c=.18*pow(max(c,vec3(0.))/.18,vec3(1.14));
          c+=vec3(.014,.006,-.006)*smoothstep(.15,.8,l);
          c+=vec3(-.005,.004,.009)*(1.-smoothstep(.0,.4,l));
          vec2 p=(vUv-.5)*vec2(1.,.85);
          c*=1.-.2*smoothstep(.12,.65,dot(p,p));
          gl_FragColor=vec4(max(c,vec3(0.)),frame.a);`);
    this.composer.addPass(this.output);
    // Keep the existing colour-pass budget comparable across views, adding
    // the hands' draw cost when their foreground pass actually runs.
    scene.onAfterRender = () => {
      this.stats.drawCalls = renderer.info.render.calls + 1;
      this.stats.triangles = renderer.info.render.triangles + 2;
    };
    foreground.scene.onAfterRender = () => {
      this.stats.drawCalls += renderer.info.render.calls;
      this.stats.triangles += renderer.info.render.triangles;
    };
  }

  resize(width: number, height: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(width, height);
  }

  /**
   * Compile `scene`'s shaders for the target the composer draws into. Shader
   * programs depend on the render target (tone mapping and output colour
   * space differ off-screen), so compiling against the canvas builds
   * programs the composer never uses and the first real frame still blocks.
   */
  compileAsync(scene: THREE.Object3D, camera: THREE.Camera, targetScene: THREE.Scene | null = null): Promise<unknown> {
    const previous = this.renderer.getRenderTarget();
    // compileAsync reads the target synchronously, then only waits.
    this.renderer.setRenderTarget(this.composer.readBuffer);
    try { return compileClipped(this.renderer, scene, camera, targetScene); }
    finally { this.renderer.setRenderTarget(previous); }
  }

  /** Draw through a different camera (first person swaps in a perspective one). */
  setCamera(camera: THREE.Camera): void { this.renderPass.camera = camera; }
  setForegroundEnabled(enabled: boolean): void { this.foregroundPass.enabled = enabled; }

  render(): void {
    this.renderer.info.reset();
    if (!this.performanceMode) { this.composer.render(); return; }
    // Software rendering goes straight to the canvas: no half-float buffers,
    // MSAA resolves or full-screen grading pass. Built-in tone mapping remains.
    this.renderer.setRenderTarget(null);
    this.performanceScene.render(this.renderer, this.renderPass.scene, this.renderPass.camera, this.focus);
    this.stats.drawCalls = this.renderer.info.render.calls;
    this.stats.triangles = this.renderer.info.render.triangles;
    if (this.foregroundPass.enabled) {
      const autoClear = this.renderer.autoClear;
      this.renderer.autoClear = false;
      try {
        this.renderer.clearDepth();
        this.performanceScene.render(this.renderer, this.foregroundPass.scene, this.foregroundPass.camera, { x: 0, z: 0 });
      } finally { this.renderer.autoClear = autoClear; }
    }
  }
  dispose(): void { this.performanceScene.clear(); this.output.dispose(); this.composer.dispose(); }
}

// Match the weight-bearing body, excluding antlers, tails and extended wings.
const BODY_SHADOW: Record<SpeciesId, number> = {
  'glade-stag': 2.1, 'bulwark-boar': 2.15, snarlfox: 1.65, masonmole: 1.55,
  tuftle: 1.25, craghopper: 1.3, quillfinch: .95, mistmoth: 1.1, slingtail: 1.15,
};

/** Soft, inexpensive grounding for the whole roster in one instanced draw. */
export class ContactShadows {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  // Centre and footprint are all a horizontal shadow needs. Avoid composing
  // and uploading a full transform for every moving character every frame.
  private readonly footprints = new THREE.InstancedBufferAttribute(new Float32Array(1024 * 4), 4);
  private index = 0;
  private resourceCount = 0;
  private resourceSignature = '';
  private resourcesDirty = true;

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(quad.index);
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('footprint', this.footprints.setUsage(THREE.DynamicDrawUsage));
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      // TerrainRelief bends each corner at project_vertex, just like the
      // feet and roots above it. A flat quad disappears inside a hill.
      vertexShader: `attribute vec4 footprint;
        varying vec2 offset;
        void main() {
          offset = position.xy * 2.;
          vec2 axis = footprint.zw;
          vec2 point = footprint.xy + axis * position.x + vec2(axis.y, -axis.x) * (.64 * position.y);
          vec3 transformed = vec3(point.x, .014, point.y);
          #include <project_vertex>
        }`,
      fragmentShader: `varying vec2 offset;
        void main() {
          float shade = max(0., 1. - dot(offset, offset));
          shade *= shade;
          gl_FragColor = vec4(.055, .07, .045, .32 * shade * shade);
        }`,
    }));
    this.mesh.name='world.contact-shadows';this.mesh.frustumCulled=false;this.mesh.renderOrder=1;
  }

  /** Stationary footprints change only when a node moves, dies or regrows. */
  syncResources(nodes: readonly ResourceNodeState[]): string {
    const signature = nodes.filter(node => node.hp > 0).map(node => `${node.id}:${node.kind}:${node.x}:${node.y}`).join('|');
    if (signature === this.resourceSignature) return signature;
    this.resourceSignature = signature;
    this.index=0;
    for(const node of nodes) if(node.hp>0 && this.index < 960) this.add(node.x/TILE_SIZE,node.y/TILE_SIZE,
      node.kind==='tree'?1.35:node.kind==='stone'||node.kind==='metal'?1.15:.65);
    this.resourceCount = this.index; this.resourcesDirty = true;
    return signature;
  }

  update(state: GameState, actors: readonly THREE.Object3D[] = [], playerPosition: Pick<GameState['player'], 'x' | 'y'> = state.player,
    wildlife?: Iterable<{ root: THREE.Object3D }>, pedestrians?: THREE.InstancedMesh,
    raiders?: Iterable<{ rig: { root: THREE.Object3D; kindId: RaiderKindId } }>,
    mount?: SpeciesId | null, facing?: THREE.Quaternion): void {
    this.index=this.resourceCount;
    const x = playerPosition.x / TILE_SIZE, z = playerPosition.y / TILE_SIZE;
    if (mount && facing) this.animal(x, z, mount, facing);
    else this.add(x, z, .7);
    if (wildlife) {
      for (const { root } of wildlife) this.actor(root);
    } else {
      for (const creature of state.wildCreatures) this.add(creature.x/TILE_SIZE, creature.y/TILE_SIZE, BODY_SHADOW[creature.speciesId]);
    }
    for (const actor of actors) this.actor(actor);
    if (pedestrians?.visible) {
      const matrices = pedestrians.instanceMatrix.array;
      for (let i=0; i<pedestrians.count; i++) this.add(matrices[i*16+12]!,matrices[i*16+14]!,.8);
    }
    // The sculpted Hollow bring their own; the Blender raiders share this draw.
    if (raiders) for (const { rig: { root, kindId } } of raiders) if (root.visible && !root.userData.hollow) {
      const { radius } = RAIDER_BODY[kindId];
      this.add(root.position.x,root.position.z,radius*3.6);
    }
    this.mesh.geometry.instanceCount = this.index;
    this.footprints.clearUpdateRanges();
    const start = this.resourcesDirty ? 0 : this.resourceCount;
    this.footprints.addUpdateRange(start * 4, (this.index - start) * 4);
    this.footprints.needsUpdate = true;
    this.resourcesDirty = false;
  }

  private actor(root: THREE.Object3D): void {
    if (!root.visible) return;
    const species = root.userData.speciesId as SpeciesId | undefined;
    if (species) this.animal(root.position.x, root.position.z, species, root.quaternion);
    else this.add(root.position.x, root.position.z, .8);
  }

  private animal(x: number, z: number, species: SpeciesId, rotation: THREE.Quaternion): void {
    // Yaw-only roots already have a unit quaternion. Its Z axis gives us
    // the long axis of the ellipse without trigonometry or a matrix.
    const length = BODY_SHADOW[species];
    this.add(x, z, length * 2 * rotation.y * rotation.w, length * (1 - 2 * rotation.y * rotation.y));
  }

  private add(x: number, z: number, axisX: number, axisZ = 0): void {
    if (this.index >= this.footprints.count) return;
    this.footprints.setXYZW(this.index++, x, z, axisX, axisZ);
  }
}
