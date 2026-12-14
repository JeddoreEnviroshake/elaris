import * as THREE from 'three';
import { DANGER_PRESENTATION } from '../scenes/dangerPresentation';
import type { DangerThreat } from '../simulation/survivalCycle';
import { artNoise } from './visualNoise';

const CLEAR_ZENITH = new THREE.Color(0x21649f);
const SUNLIT_CLOUD = new THREE.Color(0xfff2d7);
const TWILIGHT_ZENITH = new THREE.Color(0x474876);
const PEACH_CLOUD = new THREE.Color(0xffad79);
const THREAT_SLOT: Readonly<Record<DangerThreat, number>> = { fog: 0, raid: 1, storm: 2 };

/** Compass silhouettes, painted into the sky rather than traversable terrain.
 * SphereGeometry runs west, south, east, north, then back to west. */
function paintedDome() {
  const segments = 200;
  const geometry = new THREE.SphereGeometry(95, segments, 4);
  const heights = new Float32Array(geometry.attributes.position!.count * 3);
  for (let col = 0; col < segments; col++) {
    const a = col * Math.PI * 2 / segments;
    const peak = (centre: number, width: number) => {
      const delta = Math.abs(col - centre);
      return Math.max(0, 1 - Math.min(delta, segments - delta) / width);
    };
    const twins = Math.max(.237 * peak(145, 12), .211 * peak(154, 11));
    const table = Math.min(.173, .277 * peak(100, 13));
    const needle = Math.max(.239 * peak(0, 5), .155 * peak(5, 9));
    const spine = .109 + .031*Math.sin(5*a) + .022*Math.cos(13*a);
    heights[col*3] = Math.max(spine, twins, table, needle) + .025*artNoise(991,col,0);
    heights[col*3+1] = .103 + .029*Math.cos(7*a) + .016*Math.sin(17*a) + .018*artNoise(537,col,0);
    heights[col*3+2] = .074 + .016*Math.sin(9*a) + .013*artNoise(815,col,0);
  }
  const stride = (segments + 1) * 3;
  heights.copyWithin(stride - 3, 0, 3);
  for (let row = stride; row < heights.length; row += stride) heights.copyWithin(row, 0, stride);
  geometry.setAttribute('ridgeHeight', new THREE.BufferAttribute(heights,3));
  return geometry;
}

/**
 * One unlit draw: the painted sky dome. Fair weather is a gradient with drifting
 * soft clouds; a danger phase paints its own sky over it — rolling poison murk,
 * a starlit raid night with a moon, or a slow violet storm vortex — so the sky
 * names the threat even from inside a sealed room.
 *
 * Event motion is slow drift only (the camera itself never moves the sky), and
 * frozen when the player prefers reduced motion.
 */
export class WoodlandSky {
  private readonly material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      horizon: { value: new THREE.Color() },
      zenith: { value: new THREE.Color() },
      cloud: { value: new THREE.Color() },
      daylight: { value: 1 },
      sunDirection: { value: new THREE.Vector3() },
      twilight: { value: 0 },
      time: { value: 0 },
      // x poison, y raid night, z arcane storm; each 0..1.
      eventMix: { value: new THREE.Vector3() },
      fogAccent: { value: new THREE.Color(DANGER_PRESENTATION.fog.skyAccent) },
      raidAccent: { value: new THREE.Color(DANGER_PRESENTATION.raid.skyAccent) },
      stormAccent: { value: new THREE.Color(DANGER_PRESENTATION.storm.skyAccent) },
    },
    vertexShader: `varying vec3 vDirection; attribute vec3 ridgeHeight; varying vec3 vRidge;
      void main() {
        vRidge = ridgeHeight;
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec3 vDirection; varying vec3 vRidge;
      uniform vec3 horizon; uniform vec3 zenith; uniform vec3 cloud; uniform float daylight;
      uniform float time; uniform vec3 eventMix;
      uniform vec3 sunDirection; uniform float twilight;
      uniform vec3 fogAccent; uniform vec3 raidAccent; uniform vec3 stormAccent;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
      }
      float fbm(vec2 p) {
        return noise(p)*.5+noise(p*2.03+1.7)*.27+noise(p*4.07+3.1)*.15+noise(p*8.11+5.3)*.08;
      }
      void main() {
        vec3 d=normalize(vDirection);
        float up=max(d.y,0.);
        vec3 color=mix(horizon,zenith,smoothstep(0.,.46,up));
        // Project above the horizon so the cloud pattern has no longitude seam.
        // The offset keeps the projection compressing all the way down: a
        // clamped denominator stops varying with height and smears the noise
        // into white vertical streaks over the distant ridges.
        vec2 p=d.xz/(max(d.y,0.)+.06)*2.2;
        float calm=1.-max(eventMix.x,max(eventMix.y,eventMix.z));
        vec2 wind=vec2(.024,.014)*time;
        vec2 cloudUV=p*.73-wind;
        float body=noise(cloudUV);
        float n=body*.59+noise(cloudUV*2.1)*.27+noise(cloudUV*4.3-wind*.35)*.14;
        float clouds=smoothstep(.47,.61,n)*smoothstep(.12,.29,d.y);
        float sunFace=max(dot(d,sunDirection),0.);
        float amber=twilight*calm*sunFace*sunFace;
        float bankLight=amber*(1.-smoothstep(.20,.68,up));
        color+=vec3(.95,.31,.055)*bankLight;
        vec3 cloudBase=mix(horizon*.76,zenith*.82,twilight*.72);
        vec3 cloudShade=mix(cloudBase,cloud*1.33,smoothstep(.49,.79,n));
        // Catch low sunlight along the thin, sunward edges of cloud banks.
        cloudShade+=vec3(1.7,.67,.18)*amber*(1.-smoothstep(.54,.67,n));
        color=mix(color,cloudShade,clouds*.91*daylight*calm);
        float disc=smoothstep(.9989,.99935,sunFace);
        vec3 glow=vec3(.64,.39,.17)*pow(sunFace,24.)+vec3(5.,3.6,1.65)*disc;
        color+=glow*daylight*calm*(1.-clouds*.78);

        // Poison: heavy murk banks that roll low over the horizon, lit sickly
        // from beneath, with a thinner green haze reaching up overhead.
        if (eventMix.x > 0.) {
          vec2 q=p*.45+vec2(time*.018,time*.011);
          float murk=fbm(q+vec2(fbm(q*1.4-time*.006),fbm(q*1.1+4.2)));
          float low=1.-smoothstep(.04,.62,up);
          float bank=smoothstep(.38,.72,murk)*(.35+.65*low);
          vec3 murkColor=mix(fogAccent*.16,fogAccent*.55,smoothstep(.45,.85,murk));
          color=mix(color,murkColor,bank*.78*eventMix.x);
          color+=fogAccent*.16*(1.-smoothstep(0.,.22,up))*eventMix.x;
        }

        // Raid night: a black sky with stars and a pale moon.
        if (eventMix.y > 0.) {
          vec3 cell=floor(d*140.);
          float h=hash3(cell);
          vec3 local=fract(d*140.)-.5;
          float star=step(.989,h)*(1.-smoothstep(0.,.5,length(local)));
          float twinkle=.65+.35*sin(time*1.7+h*91.);
          color+=raidAccent*star*twinkle*smoothstep(.04,.28,up)*eventMix.y*.9;
          vec3 moonDirection=normalize(vec3(26.,30.,20.));
          float facing=dot(d,moonDirection);
          float disc=smoothstep(.9986,.9991,facing);
          float craters=.82+.18*noise(d.xz*260.);
          color=mix(color,raidAccent*craters,disc*eventMix.y);
          color+=raidAccent*(.10*pow(max(facing,0.),90.)+.03*pow(max(facing,0.),8.))*eventMix.y;
          // Slow ragged cloud shadows drifting across the stars.
          float rag=smoothstep(.55,.8,fbm(p*.6+vec2(time*.01,0.)))*smoothstep(.05,.3,up);
          color=mix(color,zenith*.6,rag*.7*eventMix.y);
        }

        // Arcane storm: a violet vortex turning slowly around the zenith, with
        // bright veins and an eye that breathes.
        if (eventMix.z > 0.) {
          float r=length(p);
          float a=1.9*log(1.+r)-time*.05;
          vec2 s=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
          float swirl=fbm(s*.55+vec2(0.,time*.02));
          float veins=smoothstep(.6,.72,swirl)*(1.-smoothstep(.72,.9,swirl));
          float body=smoothstep(.3,.75,swirl);
          vec3 vortex=mix(stormAccent*.12,stormAccent*.42,body);
          float skyward=smoothstep(.02,.35,up);
          color=mix(color,vortex,body*.72*skyward*eventMix.z);
          color+=stormAccent*veins*.55*skyward*eventMix.z;
          float eye=exp(-r*.9)*(.75+.25*sin(time*.8));
          color+=stormAccent*eye*.32*eventMix.z;
          float flicker=pow(max(sin(time*.53)*sin(time*1.31+1.3),0.),8.);
          color+=stormAccent*flicker*.18*skyward*eventMix.z;
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        // Direct-to-canvas fog is mixed after tone mapping. Match its horizon
        // before sRGB encoding, leaving the event skies and HDR pass alone.
        #ifdef TONE_MAPPING
          gl_FragColor.rgb=mix(gl_FragColor.rgb,horizon,calm*(1.-smoothstep(.0,.19,up)));
        #endif
        // Opaque crests hide bright cloud fragments. Each range fades into its
        // own mist band before the foothills meet the terrain's fog colour.
        vec3 ridge = smoothstep(vec3(-.002),vec3(.002),vRidge-d.y);
        // Leave the distant tree line in solid fog, including its canopy.
        vec3 density = ridge*smoothstep(vec3(.065,.055,.045),vec3(.19,.145,.115),vec3(up));
        vec3 farRock=mix(horizon*vec3(.70,.81,.92),zenith*.58+horizon*.23,twilight);
        vec3 ranges = mix(horizon, farRock+vec3(.23,.066,.021)*bankLight,density.x);
        ranges = mix(ranges, horizon*vec3(.52,.69,.81),density.y);
        ranges = mix(ranges, horizon*vec3(.42,.60,.65),density.z);
        gl_FragColor.rgb = mix(gl_FragColor.rgb,ranges,daylight*calm*max(ridge.x,max(ridge.y,ridge.z)));
        #include <colorspace_fragment>
      }`,
  });
  readonly mesh = new THREE.Mesh(paintedDome(), this.material);
  private readonly eventZenith = new THREE.Color();

  constructor() {
    this.mesh.name = 'first-person.woodland-sky';
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /**
   * @param horizon the distance-fog colour, so terrain fades seamlessly into sky
   * @param night 0 by day, 1 at full dark
   * @param threat the danger phase being painted, or null in fair weather
   * @param eventStrength how far that danger has settled in, 0..1
   * @param seconds animation clock; hold it still for reduced motion
   */
  update(
    camera: THREE.Camera,
    horizon: THREE.Color,
    night: number,
    threat: DangerThreat | null,
    eventStrength: number,
    seconds: number,
    sunDirection: THREE.Vector3,
    twilight: number,
  ): void {
    const uniforms = this.material.uniforms;
    this.mesh.position.copy(camera.position);
    uniforms.horizon!.value.copy(horizon);
    const zenith = uniforms.zenith!.value as THREE.Color;
    zenith.copy(horizon).lerp(CLEAR_ZENITH, .88 * (1 - night)).multiplyScalar(1 - night * .48);
    zenith.lerp(TWILIGHT_ZENITH, twilight);
    uniforms.sunDirection!.value.copy(sunDirection);
    uniforms.twilight!.value = twilight;
    const strength = threat ? THREE.MathUtils.clamp(eventStrength, 0, 1) : 0;
    if (threat && strength > 0) {
      zenith.lerp(this.eventZenith.setHex(DANGER_PRESENTATION[threat].skyZenith), strength);
    }
    uniforms.cloud!.value.copy(horizon).lerp(SUNLIT_CLOUD, .85 * (1 - night)).lerp(PEACH_CLOUD, twilight);
    uniforms.daylight!.value = 1 - night;
    uniforms.time!.value = seconds;
    const mix = uniforms.eventMix!.value as THREE.Vector3;
    mix.set(0, 0, 0);
    if (threat) mix.setComponent(THREAT_SLOT[threat], strength);
  }

  dispose(): void { this.mesh.geometry.dispose(); this.material.dispose(); }
}
