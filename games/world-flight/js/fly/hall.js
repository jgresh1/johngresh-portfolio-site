// Restoration hall. All construction is in metres. The four painted stands
// correspond to the four centres on the flight line in app.js.
import * as THREE from 'three';
import { patch } from '../atmo.js';

export const STANDS = {
  sr71: { x:23.8, z:-.3, contact:[[-2.474,2.544,.442],[2.474,2.544,.442],[0,-9.67,.364]] },
  pulqui: { x:0, z:-4.6, contact:[[-1.217,.18,.325],[1.217,.18,.325],[0,-3.78,.223]] },
  ad1: { x:-9.92, z:8.48, contact:[[-.47,.28,.125],[.47,.28,.125],[0,-3.79,.095]] },
  katy: { x:10.91, z:5.05, contact:[[-1.005,.23,.2],[1.005,.23,.2],[0,-2.27,.13]] }
};
const split = p => new THREE.Vector3(...p);
const plane2 = (w,h) => new THREE.PlaneGeometry(w,h);
function paint(w,h,fn) {
  const c = document.createElement('canvas'); c.width=w;c.height=h;
  fn(c.getContext('2d'),w,h);
  const m=new THREE.CanvasTexture(c);
  m.anisotropy=8; m.colorSpace=THREE.SRGBColorSpace;
  return m;
}

export function tireContact(name) {
  const s = STANDS[name], root = new THREE.Group();
  root.name = name + ' tire shadows'; root.position.set(s.x,.014,s.z);
  const ink = paint(128,128,(g,w,h) => {
    const gr = g.createRadialGradient(64,64,0,64,64,64);
    for (const [x,a] of [[0,1],[.17,.96],[.32,.49],[.58,.17],[1,0]]) gr.addColorStop(x,'rgba(7,10,15,'+a+')');
    g.fillStyle=gr;g.fillRect(0,0,w,h);
  });
  const m = new THREE.MeshBasicMaterial({map:ink, transparent:true, depthWrite:false, toneMapped:false});
  for(const [x,z,r] of s.contact) {
    const tire=new THREE.Mesh(plane2(.31+r*1.82,.44+r*2.82).rotateX(-Math.PI/2),m);
    tire.position.set(x,0,z);root.add(tire);
  }
  return root;
}

// Imperfect sealer, fibres, chipped paint, expansion joints and traffic marks.
// Plane reflections below use a real mirrored camera with a roughness-dependent
// blur, including the door opening, moving undercarriage and the opposite walls.
const deck = {
  fragPars: `
    uniform sampler2D hgMirror;
    uniform mat4 hgMap;
    uniform float hgReflect, hgDay;
    float hgBand(float x,float w,float aa){return 1.-smoothstep(w-aa,w+aa,abs(x));}
    float hgStand(vec2 xy,vec2 c,vec2 span,float aa){
      vec2 d=abs(xy-c)-span;
      float box=hgBand(max(d.x,d.y),.045,aa);
      float ruler=hgBand(xy.x-c.x,.054,aa) * step(xy.y,c.y+span.y);
      float end=hgBand(d.y+1.2,.073,aa)*step(abs(xy.x-c.x),.83);
      return max(max(ruler,end),box*.71);
    }
    float hgRubber(vec2 p,vec2 centre,float axle){
      vec2 q=p-centre;
      float tyre=exp(-pow(abs(abs(q.x)-axle)*4.6,2.));
      float nose=exp(-pow(abs(q.x)*6.,2.));
      return (tyre+.27*nose)*(.40+.6*apNoise(p*vec2(16.,.8)))*(1.-smoothstep(.0,2.,q.y));
    }`,
  color:`
    vec2 fq = vWp.xz;
    float aa=clamp(.63*max(fwidth(fq.x),fwidth(fq.y)),.003,.17);
    vec2 panel=fq+vec2(2.9,3.2);
    vec2 join=abs(fract(panel/5.75+.5)-.5)*5.75;
    float sep=min(join.x,join.y);
    float joint=hgBand(sep,.011,aa);
    float slab=apHash(floor(panel/5.75));
    float fStain=apFbm(fq*.35+9.);
    float grain=apNoise(fq*114.)-.5;
    float scuff=apFbm(fq*vec2(1.5,.64)+7.72);
    float wear=clamp(1.09-.7*smoothstep(.44,.75,apFbm(fq*2.54+4.))-grain*.27,.15,1.);
    float arc=0.;
    for(int i=0;i<3;i++) {
      vec2 p=fq+vec2(float(i)*5.7-1.1,float(i)*3.31+6.);
      float y=abs(length(p)-7.5-float(i)*2.);
      arc+=hgBand(abs(y-.132),.047,aa)*smoothstep(.35,.76,scuff);
    }
    float rubber=hgRubber(fq,vec2(23.8,-.3),2.474)+hgRubber(fq,vec2(0.,-4.6),1.217)+hgRubber(fq,vec2(-9.92,8.48),.47)+hgRubber(fq,vec2(10.91,5.05),1.005);
    float age=clamp(1.-(rubber*.27+arc*.21)-.32*smoothstep(.59,.83,scuff),.34,1.);
    vec3 c=vec3(.151,.167,.182)*(.86+.17*slab)*(.63+.61*fStain)*(.91+.17*scuff+grain*.115)*age;
    float fLine=max(hgStand(fq,vec2(0.,-4.6),vec2(6.06,6.61),aa),
      max(hgStand(fq,vec2(-9.92,8.48),vec2(5.77,6.92),aa),hgStand(fq,vec2(10.91,5.05),vec2(3.65,4.75),aa)));
    vec3 yellow=vec3(.672,.368,.046);
    fLine=max(fLine,hgStand(fq,vec2(23.8,-4.03),vec2(9.24,17.81),aa));
    c=mix(c,yellow,fLine*wear*.83);
    float edge=step(35.26,abs(fq.x))*step(abs(fq.x),37.68);
    c=mix(c,vec3(.045,.154,.151),edge*wear*.85);
    c=mix(c,vec3(.66,.68,.66),hgBand(abs(abs(fq.x)-36.47)-1.21,.055,aa)*wear);
    float keep=step(-37.26,fq.y)*step(fq.y,-35.85)*step(abs(fq.x),34.);
    float stripe=smoothstep(.47,.55,fract((fq.x+fq.y)*.908));
    c=mix(c,mix(vec3(.015),yellow,stripe),keep*wear*.83);
    c*=1.-.73*joint-.105*hgBand(sep,.041,aa);
    c*=.41+.59*smoothstep(0.,3.1,min(40.-abs(fq.x),32.-fq.y));
    // Cool light through the high window banks. The frames cast softer strokes on the floor.
    vec2 windowP=vec2((fq.x+.24*fq.y)/6.,fq.y);
    float windows=hgBand(fract(windowP.x)-.5,.392,.048)*hgBand(windowP.y-13.,3.54,.45);
    windows*=.5+.5*smoothstep(.0,.065,abs(fract(windowP.x*4.)-.5));
    float west=hgBand(fract((fq.y-.23*fq.x)/6.)-.5,.354,.054)*hgBand(fq.x+15.,3.6,.6);
    c+=vec3(.11,.144,.19)*(windows+west)*hgDay;
    // The cart and the back wall sit beyond the high resolution shadow frustum.
    vec2 cart=fq-vec2(34.62,3.5);
    cart=mat2(.853,-.523,.523,.853)*cart;
    c*=1.-.81*exp(-dot(cart*vec2(.79,1.45),cart*vec2(.79,1.45)));
    c*=1.-.53*smoothstep(20.1,22.6,fq.y)*smoothstep(11.72,13.4,fq.x);
    diffuseColor.rgb=c;`,
  rough:`
    roughnessFactor=clamp(.216+.208*fStain+.16*rubber+.32*joint+.075*scuff+.08*fLine+grain*.055,.21,.89);`,
  final:`
    if(hgReflect>.0001){
      vec4 r=hgMap*vec4(vWp,1.);
      vec2 xy=r.xy/max(.001,r.w)*.5+.5;
      float safe=smoothstep(.0,.04,min(min(xy.x,xy.y),min(1.-xy.x,1.-xy.y)));
      float graz=1.-abs(dot(normalize(vViewPosition),normal));
      float tilt=clamp(roughnessFactor-.19,.04,.51);
      xy+=vec2(scuff-.5,fStain-.5)*tilt*.019;
      float level=clamp(1.1+tilt*8.4,.4,5.9);
      vec3 mirror=textureLod(hgMirror,xy,level).rgb;
      mirror+=textureLod(hgMirror,xy+vec2(0,.033*tilt),level+.35).rgb;
      mirror+=textureLod(hgMirror,xy-vec2(0,.033*tilt),level+.35).rgb;
      mirror=min(mirror/3.,vec3(2.1));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,mirror,safe*hgReflect*(.078+.34*pow(graz,3.))*(1.-tilt*.97));
    }`,
};

export class FloorReflection {
  constructor(r, floorMesh, tier) {
    this.r = r; this.floor = floorMesh;
    this.allow = tier.jetShadow >= 1024;
    this.width = tier.jetShadow >= 2048 ? 1024 : 640;
    this.tex = new THREE.WebGLRenderTarget(this.width,512, {
      type:THREE.HalfFloatType, generateMipmaps:true, minFilter:THREE.LinearMipMapLinearFilter, depthBuffer:true,
    });
    this.eye = new THREE.PerspectiveCamera();
    this.U={hgReflect:{value:0},hgMap:{value:new THREE.Matrix4()},hgMirror:{value:this.tex.texture},hgDay:{value:1}};
    this.last = new THREE.Vector3(1e4,0,0); this.aim = new THREE.Quaternion();
    patch(floorMesh.material,'hg-sealed-floor',deck,this.U);
  }
  draw(room, still, enabled) {
    const r=this.r, c=room.camera, eye=this.eye, U=this.U;
    U.hgDay.value=Math.min(room.lamps*.25,1);
    if(!this.allow || !enabled || room.exhibit || c.position.y<.2 || room.lamps<.2){
      U.hgReflect.value=0;
      return;
    }
    const env=room.env, gap=performance.now()-this.at;
    if(this.env===env && U.hgReflect.value>0 && this.last.distanceTo(c.position)<(still?.036:.016) &&
       this.aim.angleTo(c.quaternion)<.003 && Math.abs(c.fov-eye.fov)<.05 && c.aspect===eye.aspect && gap<350) return;
    const prev=r.getRenderTarget(), shadows=r.shadowMap.autoUpdate;
    this.at=performance.now();this.last.copy(c.position);this.aim.copy(c.quaternion);this.env=env;
    eye.copy(c,false);eye.position.y*=-1;
    const above=new THREE.Vector3(0,1,0), dir=c.getWorldDirection(new THREE.Vector3()).reflect(above);
    eye.up.set(0,1,0).applyQuaternion(c.quaternion).reflect(above).negate();
    eye.lookAt(dir.add(eye.position));eye.updateMatrixWorld();
    U.hgMap.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    const h=Math.round(this.width/Math.max(.75,c.aspect));
    if(this.tex.height!==h)this.tex.setSize(this.width,h);
    this.floor.visible=false; room.apron.visible=false;
    try {
      r.shadowMap.autoUpdate=false;
      r.setRenderTarget(this.tex);
      r.render(room.scene,eye);
    } finally {
      this.floor.visible=true;room.apron.visible=true;
      r.setRenderTarget(prev);r.shadowMap.autoUpdate=shadows;
    }
    U.hgReflect.value=1;
  }
}

// Taller windows and high light on the alloy skin. Use separate panes with
// slightly different tint, condensation down the mullions and wiry reflections.
export function glazing(){
  const m = new THREE.MeshBasicMaterial({ color:0xffffff, side:THREE.DoubleSide });
  m.onBeforeCompile = shader => {
    shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 glassP;')
      .replace('#include <project_vertex>','#include <project_vertex>\nglassP=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 glassP;
      float randGlass(vec2 p) { return fract(52.982*fract(dot(p,vec2(.06711,.00584)))); }`)
      .replace('#include <color_fragment>',`
      vec3 p=glassP;
      float axis=abs(p.x)>39.3?p.z:p.x;
      float tint=randGlass(vec2(floor(axis*1.31), floor(p.y*.86)));
      float patina=randGlass(vec2(floor(axis*66.),1.));
      float scale=.73+.37*tint-.16*patina;
      vec3 glow=mix(vec3(.36,.56,.75),vec3(1.32,1.54,1.64),smoothstep(8.,12.,p.y));
      float h=sin(axis*3.5+p.y*4.)+sin(axis*9.5-p.y*3.);
      diffuseColor.rgb=glow*scale*(.97+.025*h);
      `);
  };
  m.customProgramCacheKey=()=> 'hangar-clerestory';
  return m;
}

export function fitOut(B,M,W,H,ZF,ZB,std) {
  const lamp = new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,2.83,2.24)});
  const red = std('pipe',0x792e26,.47,.46), iron=std('iron',0x364353,.47,.59),
    yellow=std('ochre',0xc78a33,.51,.47), white=std('wall',0xa3acac,.57,.32),
    green=std('paint',0x18403e,.44,.23), dark=std('black',0x0d171e,.37,.5);
  const rod = (m,a,b,r,segments=8) => {
    const d=split(b).sub(split(a)),mid=d.clone().multiplyScalar(.5).add(split(a));
    const g=new THREE.CylinderGeometry(r,r,d.length(),segments,1,true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));
    B.add(m,g,mid.x,mid.y,mid.z);
  };
  const flat = (m,w,h,d,x,y,z,angle=0) => B.add(m,new THREE.BoxGeometry(w,h,d),x,y,z,0,0,angle);
  // Rear clerestory, verticals, sun diffusers and horizontal glazing rails.
  for(let i=-6;i<=6;i++){
    const x=i*6,z=ZB-.19;
    B.add(M.pane,plane2(5.41,3.72),x,H-4.22,z,Math.PI);
    for(let j=-3;j<=3;j++)B.box(iron,j===-3||j===3?.16:.081,3.95,.19,x+j*.895,H-4.22,z-.112);
    for(let d of [-1.86,-.35,1.15,1.86])B.box(iron,5.57,.081,.19,x,H-4.22+d,z-.12);
    B.box(M.steel,.31,H-1,.36,x-3,H*.5-.5,ZB-.24);
    B.box(M.steel,5.72,.14,.84,x,H-6.17,ZB-.45);
  }
  // Central roof lantern, straw-coloured timber boards and roof cross ties.
  for(let z=ZF+2; z<ZB-2; z+=6) {
    for (const s of [-1,1]) {
      for(let q of [-.14,.14])B.box(iron,.48,H-1.62,.068,s*(W*.5-.504),(H-1.62)*.5,z+q);
      B.box(yellow,.54,1.26,.46,s*(W*.5-.548),.68,z);
      for(let i=0;i<3;i++)B.box(dark,.552,.15,.47,s*(W*.5-.548),.33+i*.36,z);
      B.box(M.steel,.45,.27,5.96,s*(W*.5-1.095),H-5.8,z+3);
      B.box(iron,.082,.14,5.96,s*(W*.5-1.083),H-5.61,z+3);
      flat(M.steel,2.2,.22,.28,s*(W*.5-1.24),H-6.57,z,s*.76);
      for(let j of [-.87,.87])B.box(iron,.14,.166,5.94,s*7.81+j,H-.26,z+3);
      B.add(M.pane,plane2(1.61,4.97),s*7.81,H-.31,z+3,0,Math.PI*.5);
      for(let j=0;j<5;j++)B.box(M.steel,1.72,.11,.072,s*7.81,H-.42,z+.56+j*1.2);
      if(z<ZB-5)for(let d of [-1.93,-.96,0,.96,1.93])B.box(M.steel,.11,2.85,.072,s*(W*.5-.22),H-3.35,z+3+d);
    }
    for(let x=-35;x<=35;x+=10){
      B.box(iron,1.65,.118,.38,x,H-2.05,z);
      for(let i of [-1,1])rod(iron,[x+i*2.67,H-.23,z],[x,H-2.05,z],.063);
    }
  }
  // Paired crane rails, riveted plate girder, maintenance walkway, trolley and hoist.
  const zCrane=14.23, base=H-5.39;
  for(const x of [-38.35,38.35])B.box(iron,1.44,.41,4.85,x,base,zCrane);
  for(const s of [-1,1]) {
    let z=zCrane+s*1.08;
    B.box(yellow,W-2.9,1.23,.24,0,base+.71,z);
    for(const y of [.137,1.32])B.box(yellow,W-2.83,.12,.63,0,base+y,z);
    for(let i=-38;i<=38;i+=2)B.box(yellow,.056,1.05,.52,i,base+.73,z);
    B.box(dark,W-2.91,.096,.125,0,base+1.449,z);
    B.box(iron,W-3.15,.058,.82,0,base+.22,z+s*.65);
    for(const ht of [.68,1.14])B.box(yellow,W-3.17,.042,.042,0,base+ht,z+s*.99);
    for(let j=-38;j<=38;j+=2)B.box(yellow,.047,1.03,.04,j,base+.68,z+s*.99);
  }
  const craneX=13.22;
  B.box(iron,3.15,.54,3.6,craneX,base+1.736,zCrane);
  B.cyl(red,.49,1.58,craneX,base+2.16,zCrane,0,Math.PI/2,24);
  B.box(yellow,1.39,.81,.94,craneX,base+.06,zCrane);
  for (let i of [-.29,-.21,.21,.29])rod(dark,[craneX+i,base-.2,zCrane],[craneX+.65*i,4.97,zCrane],.018);
  B.box(yellow,.68,.68,.44,craneX,4.95,zCrane);
  for(let j of [-.18,.18])flat(dark,.15,.655,.45,craneX+j,4.95,zCrane,.36);
  B.add(iron,new THREE.TorusGeometry(.24,.061,8,24,Math.PI*1.59),craneX,4.41,zCrane,0,0,Math.PI/2);
  // Safety systems visible through the glazing and on the service wall.
  for(let s of [-1,1]){
    const x=s*(W/2-1.36);
    rod(red,[x,7.62,ZF+.8],[x,7.62,ZB-.7],.084);
    rod(M.alu,[x,7.22,ZF+.8],[x,7.22,ZB-.7],.048);
    for(let z=ZF+3;z<ZB;z+=3){
      B.box(iron,.76,.116,.092,x+s*.27,7.0,z);
      B.box(iron,.08,.97,.085,x+s*.52,7.47,z);
      for(let dz of [-.07,.07])B.cyl(red,.102,.041,x,7.62,z+dz,Math.PI/2,0,12);
      if(z%2!==0)rod(red,[x,1.26,z],[x,7.62,z],.043);
    }
  }
  // Glazed two-storey works office, against the rear wall on the starboard side.
  const xo=20.2, zo=ZB-5.5, bottom=4.13, top=7.9;
  for(let a=-3;a<=3;a++) {
    const x=xo+a*2.36;
    B.box(iron,.21,top,.3,x,top*.5,zo);
    if(a===3)continue;
    B.box(white,2.36,3.48,.18,x+1.18,1.86,zo+.25);
    B.box(green,2.36,1.04,.21,x+1.18,.53,zo+.17);
    B.box(green,2.36,1.11,.18,x+1.18,bottom+.55,zo);
    B.box(M.pane,2.28,1.89,.071,x+1.18,bottom+2.05,zo);
    B.box(iron,.056,1.99,.106,x+1.18,bottom+2.05,zo-.16);
    B.box(iron,2.35,.056,.104,x+1.18,bottom+2.51,zo-.16);
    B.box(white,2.36,.82,.25,x+1.18,top-.42,zo);
    B.box(iron,2.32,.13,.24,x+1.18,bottom+1.03,zo-.18);
    B.box(lamp,1.38,.074,.078,x+1.18,bottom-.25,zo-.46);
  }
  for(let i=0;i<6;i++){
    const x=xo+(i-2.5)*2.36;
    if(i===1||i===4){
      B.box(iron,1.37,2.63,.15,x,1.31,zo);
      B.box(green,1.25,2.52,.065,x,1.27,zo-.096);
      B.box(M.pane,.84,.64,.064,x,1.68,zo-.153);
      B.box(M.alu,.28,.057,.09,x+.38,1.05,zo-.151);
      B.box(white,.62,.16,.05,x,2.86,zo-.13);
    } else {
      B.box(iron,2.01,1.32,.121,x,2,zo);
      for(let dx of [-.47,.47])B.box(M.pane,.876,1.19,.065,x+dx,2,zo-.088);
      for(let dy of [-.59,-.24,.18,.61])B.box(iron,2,.036,.07,x,2+dy,zo-.144);
      B.box(iron,2.2,.08,.38,x,1.32,zo-.144);
    }
    B.box(iron,2.25,.15,.24,x,3.41,zo);
  }
  B.box(iron,14.6,.37,7.4,xo,bottom-.2,zo+1.82);
  B.box(iron,14.82,.24,6.38,xo,top,zo+2.28);
  B.box(green,.22,top,5.45,xo-7.09,top/2,zo+2.725);
  for(let h of [.49,1.07])rod(yellow,[xo-7.25,bottom+h,zo-1.75],[xo+7.23,bottom+h,zo-1.75],.027);
  for(let i=-7;i<=7;i++)B.cyl(yellow,.027,1.17,xo+i,bottom+.52,zo-1.75,0,0,8);
  for(let i=0;i<22;i++){
    const y=bottom*(i+1)/22,x=xo-7.49-(21-i)*.248;
    B.box(iron,.285,.049,1.28,x,y,zo-1.13);
    B.box(yellow,.036,.055,1.29,x-.132,y,zo-1.13);
    if(i%3===0)B.cyl(yellow,.024,1.19,x,y+.514,zo-1.75,0,0,8);
  }
  for(let dz of [-1.75,-.52]){
    rod(iron,[xo-12.78,.05,zo+dz],[xo-7.25,bottom-.107,zo+dz],.092);
    rod(yellow,[xo-12.78,1.23,zo+dz],[xo-7.25,bottom+1.14,zo+dz],.027);
  }
  // Suspended shop lights and conduits on the rear wall.
  for(let i=-4;i<=4;i++) {
    let x=i*6;
    B.box(dark,2.36,.18,.63,x,7.98,ZB-.65);
    B.box(lamp,2.06,.046,.51,x,7.88,ZB-.69);
    for(let d of [-.82,.82])B.box(iron,.086,.62,.7,x+d,8.17,ZB-.46);
  }
}
