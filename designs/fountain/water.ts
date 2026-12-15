import {
  BufferGeometry,
  Float32BufferAttribute,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Color,
  Group,
  Mesh,
  DoubleSide,
} from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import {
  ports,
  range,
  spacing,
  water,
  outlet,
  normalHeight,
  tau,
  lift,
  maxHeight,
  path,
  landingRadius,
  launchHistory,
  samples,
  frequency,
} from './layout'
const surface = /* glsl */ `
 uniform sampler2D tDiffuse;
 uniform float tick,wake,night,power;
 uniform vec2 rings[3];
 uniform vec2 impact[3];
 uniform vec3 tint;
 varying vec4 reflected;
 varying vec3 p;
 float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 void main(){
 vec2 uv=p.xz;
 float t=tick;
 vec2 d=vec2(noise(uv*6.+vec2(t,-t*.7)),noise(uv*7.+vec2(-t,t*1.3)))-.5;
 float fine=noise(uv*32.+d*3.-t*2.);
 vec2 slope=d*.088+vec2(sin(uv.x*18.+uv.y*30.+t*3.),cos(uv.y*14.-uv.x*11.+t*2.))*.023;
 slope*=.28+.72*wake;
 float froth=0.,glow=0.;
 for(int j=-2;j<=2;j++){
 vec2 v=uv-vec2(float(j)*${spacing},0.);
 float l=length(v);
 vec2 dist=abs(l-rings[abs(j)]);
 vec2 wave=sin(dist*vec2(52.,69.)-t*vec2(7.,10.)+fine*1.6+d.x)*exp(-dist*1.95);
 slope+=wake*v/max(.001,l)*dot(wave,vec2(.064,.071));
 vec2 foam=exp(-dist*vec2(25.,21.));
 vec2 splash=impact[abs(j)];
 froth+=dot(splash,foam*vec2(.48,.62)+.5*exp(-l*7.));
 glow+=.5*exp(-l*2.3)+.7*exp(-l*6.);
 }
 vec3 view=normalize(cameraPosition-p);
 vec3 n=normalize(vec3(slope.x,1.,slope.y));
 vec3 r=reflect(-view,n);
 float fres=pow(1.-max(0.,dot(n,view)),3.);
 vec4 mirror=texture2D(tDiffuse,reflected.xy/reflected.w+slope*.065);
 float edge=min(4.-abs(uv.x),1.5-abs(uv.y));
 vec3 sky=mix(vec3(.065,.295,.39),vec3(.42,.74,.89),smoothstep(-.3,.9,r.y));
 vec3 base=mix(vec3(.003,.119,.169),sky,.27+.47*fres);
 base=mix(base,vec3(.005,.033,.066),night);
 base+=glow*tint*power*(.14+night*.88)*(.76+fine*.5);
 base=mix(base,mirror.rgb,min(.83,mirror.a*(.39+fres*.48)));
 base*=.52+.48*smoothstep(0.,.15,edge);
 base+=vec3(.12,.23,.23)*pow(fine,4.)*(1.-.83*night)*(.24+.76*wake);
 base+=pow(max(dot(r,normalize(vec3(-.35,.61,-.7))),0.),170.)*(1.4-night);
 base=mix(base,mix(vec3(.85,1.,1.),mix(vec3(.12,.20,.26),tint*1.13,power),night),clamp(froth*smoothstep(.26,.83,fine)*1.3,0.,.9));
 gl_FragColor=vec4(base,.74+.14*fres);
 #include <colorspace_fragment>
 }`
// A continuous core breaks into beads on the descent. Each vertex carries its own launch port.
const launch = /* glsl */ `
 uniform float tick,level,flow,night,power;
 uniform vec2 history[${samples}];
 uniform vec3 tint;
 attribute vec4 origin,jet;
 attribute vec3 seed;
 varying vec3 rgb;
 varying float alpha;
 void main(){
 float f=position.x;
 float size=jet.w;
 float r=seed.x;
 float a=seed.y;
 vec2 radial=vec2(cos(a),sin(a));
 vec2 source=vec2(level,flow);
 #ifdef BEADS
 // Sample by time since launch. Changing the slider cannot reset a droplet mid-flight.
 float age=mod(tick+f*position.z,position.z);
 float hop=mod(tick+position.x*.34,.34);
 float launchSpeed=sqrt(19.62*(level*jet.z-${(outlet - water).toFixed(3)}));
 float travel=(launchSpeed+sqrt(launchSpeed*launchSpeed+19.62*${(outlet - water).toFixed(3)}))/9.81;
 float elapsed=position.y>0.?hop+travel:age;
 float delay=elapsed*${frequency}.;
 int idx=min(int(delay),${samples - 2});
 source=mix(history[idx],history[idx+1],fract(delay));
 #endif
 float rise=max(.002,source.x*jet.z-${(outlet - water).toFixed(3)})*source.y*source.y;
 float speed=sqrt(19.62*rise);
 #ifdef BEADS
 speed*=.958+.042*r;
 #endif
 float duration=(speed+sqrt(speed*speed+19.62*${(outlet - water).toFixed(3)}))/9.81;
 #ifdef BEADS
 f=age/duration;
 #endif
 float t=f*duration;
 vec3 p=vec3(origin.x,${outlet},origin.y);
 p.xz+=jet.xy*speed*t+vec2(0.,origin.w*f*f);
 p.y+=t*(speed-4.905*t);
 float turbulence=sin(37.*t-37.*tick+origin.z)*.5+.5;
 float k=smoothstep(.12,.8,f);
 vec2 wobble=vec2(sin(22.*t-22.*tick+origin.z),cos(t*29.-tick*29.+origin.x*10.));
 p.xz+=wobble*(.001+.005*turbulence)*k;
 float shine;
 #ifdef BEADS
 p.xz+=radial*(size*r+(.02+.14*seed.z*seed.z)*k*sqrt(rise));
 if(position.y>0.){
   // Secondary spray above each impact ring.
   p.xz=origin.xy+jet.xy*speed*duration+vec2(0.,origin.w);
   float span=sqrt((.024+.104*r)*8./9.81)*source.y;
   p.xz+=radial*(.021+.69*hop)*seed.z;
   p.y=${water}+4.905*hop*(span-hop);
 }
 shine=.45+.83*r;
 alpha=(.43+.53*r)*smoothstep(.0,.035,p.y-${water});
 #else
 float radius=size*(1.+smoothstep(.0,.14,f)*(.12+.43*turbulence+.74*k+.25*sin(3.*a+t*31.-tick*31.)));
 // The axial stream breaks up around the apex. Only the beads carry
 // the return flow, avoiding two overlapping ribbons with a flat top.
 if(origin.w>0.){
   float crown=smoothstep(.26,.51,f);
   radius*=1.+crown*(.25+.34*sin(4.*a+tick*8.+origin.z+f*42.));
   p.xz+=wobble*crown*.009;
 }
 p.xz+=radial*radius;
 shine=.42+.39*turbulence+.35*pow(abs(cos(a+f*24.-tick*16.)),6.);
 float breakup=origin.w>0.?smoothstep(.29,.50,f):smoothstep(.32,.78,f);
 alpha=(1.-breakup)*(.80+.15*turbulence);
 #endif
 alpha*=smoothstep(.0,.4,source.y)*smoothstep(.398,.408,p.y);
 float illum=power*exp(-max(0.,p.y-.41)*.73);
 rgb=mix(vec3(.043,.26,.34),vec3(.12,.24,.35),night)*shine+tint*illum*(.046+1.41*night)*shine;
 rgb+=vec3(.88,1.,1.)*smoothstep(.82,1.08,shine)*(.87-.6*night);
 #ifdef BEADS
 // Shaded edges remain visible against a light sky.
 rgb+=vec3(.63,.83,.94)*(.13+.52*smoothstep(.28,.84,seed.z))*(1.-.81*night);
 #endif
 vec4 mv=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*mv;
 #ifdef BEADS
 gl_PointSize=clamp((.004+.012*r)*projectionMatrix[1][1]*viewport/(-2.*mv.z),1.,9.);
 #endif
 }`
const fragment = /* glsl */ `
 varying vec3 rgb;
 varying float alpha;
 void main(){
 float a=alpha;
 #ifdef BEADS
 float l=length(gl_PointCoord-.5);
 a*=1.-smoothstep(.20,.5,l);
 #endif
 gl_FragColor=vec4(rgb,a);
 #include <colorspace_fragment>
 }`
export function createWater() {
  const history = launchHistory()
  const root = new Group()
  const uniforms = {
    tick: { value: 0 },
    level: { value: normalHeight },
    flow: { value: 1 },
    history: { value: history.values },
    wake: { value: 1 },
    rings: { value: new Float32Array(6) },
    impact: { value: new Float32Array(6) },
    night: { value: 0 },
    power: { value: 1 },
    tint: { value: new Color(0x61e6ff) },
    viewport: { value: 900 },
  }
  const sheet = new Reflector(new PlaneGeometry(8, 3), {
    textureWidth: 768,
    textureHeight: 512,
    multisample: 0,
    shader: {
      uniforms: { color: { value: null }, textureMatrix: { value: null }, tDiffuse: { value: null } },
      vertexShader: `uniform mat4 textureMatrix; varying vec3 p; varying vec4 reflected;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;reflected=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: surface,
    },
  })
  const mat = sheet.material as ShaderMaterial
  Object.assign(mat.uniforms, uniforms)
  mat.transparent = true
  mat.depthWrite = false
  sheet.rotation.x = -Math.PI / 2
  sheet.position.y = water
  sheet.renderOrder = 1
  root.add(sheet)
  const spray = new Group()
  root.add(spray)
  let n = 451
  const rand = () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296
  for (const beads of [false, true]) {
    const pos: number[] = [],
      origin: number[] = [],
      jet: number[] = [],
      seed: number[] = [],
      indices: number[] = []
    for (const i of range)
      for (const [id, port] of ports.entries()) {
        const cycle = path(i, port, maxHeight).duration + 0.01
        const add = (f: number, a: number, splash = 0) => {
          pos.push(f, splash, cycle)
          origin.push(i * spacing + port.x, port.z, id * 4 + i, id === 0 ? 0.105 : 0)
          jet.push(port.dx, port.dz, lift(i, port.scale), port.radius)
          seed.push(rand(), a, rand())
        }
        if (beads) {
          for (let j = 0; j < (id ? 245 : 1450); j++) add(rand(), tau * rand(), rand() < 0.23 ? 1 : 0)
        } else {
          for (let row = 0; row <= 48; row++)
            for (let j = 0; j < 7; j++) {
              const b = pos.length / 3
              add((0.86 * row) / 48, (tau * j) / 7)
              const c = j === 6 ? b - 6 : b + 1
              if (row < 48) indices.push(b, b + 7, c, c, b + 7, c + 7)
            }
        }
      }
    const geometry = new BufferGeometry()
    for (const [name, arr, stride] of [
      ['position', pos, 3],
      ['origin', origin, 4],
      ['jet', jet, 4],
      ['seed', seed, 3],
    ] as const)
      geometry.setAttribute(name, new Float32BufferAttribute(arr, stride))
    if (!beads) geometry.setIndex(indices)
    const m = new ShaderMaterial({
      uniforms,
      defines: beads ? { BEADS: 1 } : {},
      vertexShader: 'uniform float viewport;\n' + launch,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
    m.forceSinglePass = true
    const o = beads ? new Points(geometry, m) : new Mesh(geometry, m)
    o.frustumCulled = false
    o.renderOrder = beads ? 3 : 2
    spray.add(o)
  }
  function update(dt: number | null) {
    const h = uniforms.level.value,
      flow = uniforms.flow.value
    if (dt === null) history.reset(h, flow)
    else history.advance(dt, h, flow)
    // Delay each impact independently by its nominal flight time.
    for (let i = 0; i < 3; i++) {
      for (const [j, p] of [ports[1], ports[6]].entries()) {
        const k = 2 * Math.round(path(i, p, h).duration * frequency)
        const height = history.values[k],
          pressure = history.values[k + 1]
        uniforms.rings.value[2 * i + j] = landingRadius(i, p, height, pressure)
        uniforms.impact.value[2 * i + j] = pressure
      }
    }
  }
  return { root, spray, uniforms, update }
}
