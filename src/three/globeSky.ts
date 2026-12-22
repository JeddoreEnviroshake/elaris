import * as THREE from 'three';
import type { DangerThreat } from '../simulation/survivalCycle';
import { globeModeWanted } from '../presentation/globeMode';

/**
 * The snow globe's glass sky (snow-globe-plan.md Phase 1).
 *
 * Claude owns the inputs (the switch, the room cue, the glass geometry and the
 * texture loading). ChatGPT owns the look: everything inside
 * `GLOBE_SKY_GLSL` may be restyled freely as long as `globeView` keeps its
 * signature and the uniforms below keep their names. See
 * src/three/GLOBE-ART-HANDOFF.md.
 */

/** Whether the globe sky is on (`?globe=1`, remembered). */
export const globeSkyWanted = globeModeWanted;

/** How the Far Room beyond the glass is lit right now. Every value is 0..1. */
export interface GlobeRoomCue {
  /** 0 shows the night painting (hearth only), 1 the day painting (window light). */
  readonly dayMix: number;
  /** Overall room light: fog nights dim it, raid nights put the lamp out. */
  readonly brightness: number;
  /** How far the Keeper's eye has opened at the top of the glass (the Shake). */
  readonly keeperEye: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Maps the existing day cycle and danger phase onto the Far Room's lighting. */
export function globeRoomCue(
  night: number,
  twilight: number,
  threat: DangerThreat | null,
  threatStrength: number,
): GlobeRoomCue {
  const strength = threat ? clamp01(threatStrength) : 0;
  const dayMix = clamp01((1 - clamp01(night)) * (1 - .35 * clamp01(twilight)));
  const dim = threat === 'fog' ? .5 * strength : threat === 'raid' ? .55 * strength : 0;
  return {
    dayMix,
    brightness: 1 - dim,
    keeperEye: threat === 'storm' ? strength : 0,
  };
}

/** Uniforms the glass sky adds to the sky dome's material. */
export function globeSkyUniforms(): Record<string, THREE.IUniform> {
  return {
    globeFromCentre: { value: new THREE.Vector3(0, -1, 0) },
    globeRadius: { value: 1000 },
    farRoomDay: { value: FAR_ROOM_PLACEHOLDER },
    farRoomNight: { value: FAR_ROOM_PLACEHOLDER },
    roomDayMix: { value: 1 },
    roomBrightness: { value: 1 },
    keeperEye: { value: 0 },
  };
}

const FAR_ROOM_PLACEHOLDER = (() => {
  const texture = new THREE.DataTexture(new Uint8Array([92, 64, 46, 255]), 1, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
})();

/**
 * The panoramas are heavily blurred, so they are drawn down to 1024×512
 * (2 MB each on the GPU instead of 8 MB). No mipmaps: the sky is always
 * magnified, and mipmaps would show a seam where the longitude wraps.
 */
const FAR_ROOM_WIDTH = 1024;
const FAR_ROOM_HEIGHT = 512;
export const FAR_ROOM_URLS = {
  day: '/assets/sky/far-room-v2-day.webp',
  night: '/assets/sky/far-room-v2-night.webp',
} as const;

async function loadPanorama(url: string): Promise<THREE.Texture> {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = FAR_ROOM_WIDTH;
  canvas.height = FAR_ROOM_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas for the Far Room');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, FAR_ROOM_WIDTH, FAR_ROOM_HEIGHT);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** Loads both Far Room paintings; resolves null (keeping the plain placeholder) if either fails. */
export async function loadFarRoom(): Promise<{ day: THREE.Texture; night: THREE.Texture } | null> {
  try {
    const [day, night] = await Promise.all([loadPanorama(FAR_ROOM_URLS.day), loadPanorama(FAR_ROOM_URLS.night)]);
    return { day, night };
  } catch (error) {
    console.warn('Far Room panoramas did not load; the globe sky keeps its placeholder.', error);
    return null;
  }
}

/**
 * GLSL for the glass and the Far Room, inserted into the sky dome's fragment
 * shader after its `hash`/`noise`/`fbm` helpers. Contract:
 *
 *   vec3 globeView(vec3 d, out float glassDistance)
 *
 * `d` is the normalised world-space view direction. Return the linear colour
 * seen through the glass and write the distance to the glass in tiles to
 * `glassDistance`. The sky shader uses that distance to keep the near glass
 * crisp down to the horizon and to hide the far ridge painting where the glass
 * is close. Anything inside may change; keep it cheap (no loops, two texture
 * reads per pixel at most).
 */
export const GLOBE_SKY_GLSL = /* glsl */`
  uniform vec3 globeFromCentre;
  uniform float globeRadius;
  uniform sampler2D farRoomDay;
  uniform sampler2D farRoomNight;
  uniform float roomDayMix;
  uniform float roomBrightness;
  uniform float keeperEye;

  // Turns the paintings so their window faces north, where the noon sun is.
  const float FAR_ROOM_U_OFFSET = -.38;

  vec3 farRoom(vec3 d) {
    float u = fract(atan(d.x, -d.z) / 6.2831853 + .5 + FAR_ROOM_U_OFFSET);
    float v = .5 + asin(clamp(d.y, -1., 1.)) / 3.1415927;
    vec2 uv = vec2(u, v);
    vec3 room = mix(texture2D(farRoomNight, uv).rgb, texture2D(farRoomDay, uv).rgb, roomDayMix);
    return room * roomBrightness * 1.35;
  }

  // The eyelids open over a stationary iris. Tangent coordinates keep the
  // catchlight and the pupil registered to the same point in the Far Room.
  vec3 keeperEyeOver(vec3 d, vec3 room) {
    vec3 axis = normalize(vec3(.18, .93, -.32));
    float k = dot(d, axis);
    if (k < .72) return room;
    vec3 tx = normalize(cross(axis, vec3(0., 1., 0.)));
    vec2 q = vec2(dot(d, tx), dot(d, cross(tx, axis))) / k;
    float x = q.x / .47;
    float y = q.y - .025*x + .018;
    float socket = 1.-smoothstep(.28,1.,length(vec2(q.x*1.14,y*1.82)));
    if (socket <= 0.) return room;

    // The upper lid does most of the opening. Offset the peaks of the
    // two curves so the corners taper differently at either end.
    float arch = 1.-x*x;
    float upper = (.245*keeperEye*(1.-.16*x)-.085)*arch - y;
    float lower = y + (.085+.048*keeperEye*(1.+.28*x))*arch;
    float gap = min(upper,lower);
    float fold = upper + .087 - .033*x*x;
    vec3 skin = mix(vec3(.035,.015,.022),vec3(.21,.087,.058),
                    smoothstep(-.22,.19,-y+.08*x));
    skin *= .42+.58*smoothstep(.0,.06,abs(fold));
    skin *= .19+.81*smoothstep(.0,.056,abs(upper+.007));
    skin += vec3(.12,.048,.025)*(1.-smoothstep(.0,.035,abs(lower+.023)));
    float taper = 1.-smoothstep(.72,1.11,abs(x));
    vec3 surround = mix(room,skin,socket*taper*.94);
    if (gap < -.025) return mix(room,surround,keeperEye);

    // A deep outer ring, broken amber fibres and a dilated pupil.
    vec2 pos = q - vec2(-.012,.008);
    float r = length(pos);
    vec2 radial = pos / max(r,.01);
    float grain = noise(radial*19. + r*8.);
    float fibre = noise(radial*43. - r*12.);
    float gold = 1.-smoothstep(.086,.178,r+.032*(grain-.5));
    vec3 iris = mix(vec3(.031,.133,.121),vec3(.74,.31,.063),gold);
    iris *= (.42+.74*grain+.4*fibre)*(1.-.92*smoothstep(.146,.185,r));
    iris = mix(vec3(.004,.002,.006),iris,smoothstep(.07,.099,r));
    vec3 white = mix(vec3(.39,.34,.30),vec3(.15,.06,.047),smoothstep(.18,.44,r));
    vec3 eye = mix(iris,white,smoothstep(.179,.204,r));
    eye *= (.18+.82*smoothstep(.0,.17,upper))*(.42+.58*smoothstep(.0,.054,lower));

    // The tall divided window curves across the cornea. A thin reflected
    // strip on the lower lid catches the warmer hearth light.
    vec2 pane = pos - vec2(-.068,.04);
    pane.x += .19*pane.y + 1.6*pane.y*pane.y;
    vec2 bar = abs(pane);
    float window = 1.-smoothstep(.48,1.32,max(bar.x/.028,bar.y/.04));
    window *= .28+.72*smoothstep(.0,.009,min(bar.x,bar.y));
    eye += vec3(.66,.87,1.1)*window + vec3(.06,.08,.11)*(1.-smoothstep(.0,.12,length(pane)));
    eye += vec3(.28,.15,.066)*(1.-smoothstep(.0,.009,abs(lower-.012)))
           *smoothstep(.0,.08,upper)*(1.-smoothstep(.1,.37,abs(q.x-.08)));
    return mix(room,mix(surround,eye,smoothstep(-.016,.015,gap)*taper),keeperEye);
  }
  vec3 roomThreat(vec3 d, vec3 n, vec3 room) {
    if (eventMix.x > 0.) {
      // Frost blooms from the horizon. Stretch the same two noise samples
      // along the wind, leaving glimpses of the room through the high glass.
      vec2 p = (n.xz + n.y*vec2(.51,-.69))*9.;
      float frost = noise(p)*.68 + noise(vec2(n.z*9.+n.x*5.,n.y*31.+n.x*6.))*.32;
      float low = 1.-smoothstep(.03,.88,d.y+.38*(frost-.5));
      float veil = .48+.52*low;
      vec3 ice = mix(vec3(.28,.39,.52),vec3(1.22,1.39,1.52),frost);
      room = mix(room,ice,veil*eventMix.x);
    }
    if (eventMix.y > 0.) {
      // Cold window light replaces the lamp. Long silver reflections on
      // the curved surface pick up the mullions even opposite the window.
      float band = abs(n.y+.16+.32*n.x-.12*n.z);
      float mullion = abs(fract((n.x+.57*n.z)*3.)-.5);
      float silver = (1.-smoothstep(.0,.16,band))*smoothstep(.02,.13,mullion);
      vec3 cold = room*vec3(.29,.56,1.16) + vec3(.009,.024,.063);
      cold += raidAccent*(.065*silver+.022*(1.-smoothstep(.0,.46,d.y)));
      room = mix(room,cold,eventMix.y);
    }
    if (keeperEye > 0.) {
      // Fixed spiral paths with flecks of Elarium catching the light.
      float a = atan(d.z,d.x);
      float phase = 4.*a + 14.*d.y;
      float ribbon = smoothstep(.39,1.,sin(phase))*smoothstep(.0,.22,length(d.xz));
      vec3 cell = d*106.;
      float seed = hash3(floor(cell));
      float fleck = step(.92,seed)*(1.-smoothstep(.05,.42,length(fract(cell)-.5)));
      float shine = .65+.35*sin(time*1.4+seed*43.);
      room += stormAccent*keeperEye*(.084+.082*ribbon+fleck*shine*(.5+2.*ribbon));
      room = keeperEyeOver(d,room);
    }
    return room;
  }
  vec3 globeView(vec3 d, out float glassDistance) {
    vec3 o = globeFromCentre;
    float b = dot(o, d);
    float c = dot(o, o) - globeRadius * globeRadius;
    float t = -b + sqrt(max(b * b - c, 0.));
    glassDistance = t;
    vec3 hit = o + d * t;
    vec3 n = hit / globeRadius;
    float facing = clamp(dot(d, n), 0., 1.);
    float closeGlass = 1.-smoothstep(30.,230.,t);
    float grazing = 1.-facing;
    float rim = grazing*grazing;
    vec3 ray = normalize(d + (n-facing*d)*(.027+.084*rim));
    vec3 color = roomThreat(d,n,farRoom(ray))*vec3(.94,.97,1.);
    // A broad reflection with a thinner return from the outer glass wall.
    float arc = dot(n,normalize(vec3(.62,.35,-.7)));
    float edge = abs(arc-.72);
    float sheen = .12*(1.-smoothstep(.0,.095,edge))
                + .21*(1.-smoothstep(.0,.012,abs(edge-.059)));
    float film = .018 + rim*(.25+.52*rim) + sheen*(.18+.62*closeGlass);
    if (closeGlass > 0.) {
      vec2 uv = hit.xz*.031 + hit.y*vec2(-.018,.027);
      float wipe = noise(uv)*.7 + noise(uv*4.6)*.3;
      film += closeGlass*(.05*wipe+.11*smoothstep(.58,.82,wipe));
    }
    vec3 reflection = mix(vec3(.075,.13,.23),vec3(.54,.82,1.),roomDayMix);
    return color*(1.-.32*film) + reflection*film*roomBrightness;
  }
`;
