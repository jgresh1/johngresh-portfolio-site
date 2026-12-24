// Restoration hall. All construction is in metres. The four painted stands
// correspond to the four centres on the flight line in app.js.
import * as THREE from 'three';
import { patch } from '../atmo.js';
import { DECK } from './surfaces.js';

const split = p => new THREE.Vector3(...p);
const plane2 = (w,h) => new THREE.PlaneGeometry(w,h);

// The room seen from under the floor, drawn again when the camera has moved. The floor's shader (surfaces.js, DECK)
// blurs it by its own roughness and by how far the reflected thing stands from it, which the depth beside it tells.
export class FloorReflection {
  constructor(r, floorMesh, tier) {
    this.r = r; this.floor = floorMesh;
    this.allow = tier.jetShadow >= 1024;
    this.width = tier.jetShadow >= 2048 ? 1024 : 640;
    const fine = tier.jetShadow >= 2048;            // only the fine blur asks how far off a reflected thing is
    this.tex = new THREE.WebGLRenderTarget(this.width,512, {
      type:THREE.HalfFloatType, generateMipmaps:true, minFilter:THREE.LinearMipMapLinearFilter, depthBuffer:true,
      depthTexture:fine ? new THREE.DepthTexture(this.width,512,THREE.UnsignedIntType) : null,
    });
    this.eye = new THREE.PerspectiveCamera();
    this.U={hgReflect:{value:0},hgMap:{value:new THREE.Matrix4()},hgMirror:{value:this.tex.texture},hgDepth:{value:this.tex.depthTexture},hgLens:{value:new THREE.Vector4(.05,3000,1000,0)},hgFrame:{value:0}};
    this.last = new THREE.Vector3(1e4,0,0); this.aim = new THREE.Quaternion();
    patch(floorMesh.material,'hg-sealed-floor',{...DECK,fragPars:(fine ? '#define HG_FINE\n#define HG_TAPS 14\n' : '')+DECK.fragPars},this.U);
  }
  draw(room, still, enabled) {
    const r=this.r, c=room.camera, eye=this.eye, U=this.U;
    if(!this.allow || !enabled || room.exhibit || c.position.y<.2){
      U.hgReflect.value=0;
      return;
    }
    const env=room.env, light=room.light.key, gap=performance.now()-this.at;
    if(this.env===env && this.light===light && U.hgReflect.value>0 && this.last.distanceTo(c.position)<(still?.036:.016) &&
       this.aim.angleTo(c.quaternion)<.003 && Math.abs(c.fov-eye.fov)<.05 && c.aspect===eye.aspect && (still && this.settled || gap<350)) return;
    this.settled=this.last.distanceTo(c.position)<1e-4 && this.env===env && gap>=350;       // nothing moved since the last picture: this one stays
    const prev=r.getRenderTarget(), shadows=r.shadowMap.autoUpdate;
    this.at=performance.now();this.last.copy(c.position);this.aim.copy(c.quaternion);this.env=env;this.light=light;
    eye.copy(c,false);eye.position.y*=-1;
    const above=new THREE.Vector3(0,1,0), dir=c.getWorldDirection(new THREE.Vector3()).reflect(above);
    eye.up.set(0,1,0).applyQuaternion(c.quaternion).reflect(above).negate();
    eye.lookAt(dir.add(eye.position));eye.updateMatrixWorld();
    // a little wider than the view, so that the blur never runs out of picture at its edges
    const e=eye.projectionMatrix.elements; for(const i of [0,1,4,5,8,9,12,13])e[i]/=1.14; eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    U.hgMap.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    const h=Math.round(this.width/Math.max(.75,c.aspect));
    if(this.tex.height!==h)this.tex.setSize(this.width,h);
    U.hgLens.value.set(c.near,c.far,h/(2.28*Math.tan(c.fov*Math.PI/360)),U.hgLens.value.w);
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

export function fitOut(B,M,W,H,ZF,ZB,std) {
  const lamp = new THREE.MeshBasicMaterial({color:0x000000}), list = [];
  const red = std('pipe',0x8e2a20,.47), iron=std('iron',0x737c81,.5),
    yellow=std('ochre',0xc99024,.5), white=std('wall',0xc3c6c1,.57),
    green=std('paint',0x3c6459,.5), dark=std('black',0x1c2125,.5);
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
    B.box(M.office,2.28,1.89,.071,x+1.18,bottom+2.05,zo);
    B.box(iron,.056,1.99,.106,x+1.18,bottom+2.05,zo-.16);
    B.box(iron,2.35,.056,.104,x+1.18,bottom+2.51,zo-.16);
    B.box(white,2.36,.82,.25,x+1.18,top-.42,zo);
    B.box(iron,2.32,.13,.24,x+1.18,bottom+1.03,zo-.18);
    B.box(lamp,1.38,.074,.078,x+1.18,bottom-.25,zo-.46);list.push({p:[x+1.18,bottom-.29,zo-.46],u:[.69,0,0],v:[0,0,.039]});
  }
  for(let i=0;i<6;i++){
    const x=xo+(i-2.5)*2.36;
    if(i===1||i===4){
      B.box(iron,1.37,2.63,.15,x,1.31,zo);
      B.box(green,1.25,2.52,.065,x,1.27,zo-.096);
      B.box(M.office,.84,.64,.064,x,1.68,zo-.153);
      B.box(M.alu,.28,.057,.09,x+.38,1.05,zo-.151);
      B.box(white,.62,.16,.05,x,2.86,zo-.13);
    } else {
      B.box(iron,2.01,1.32,.121,x,2,zo);
      for(let dx of [-.47,.47])B.box(M.office,.876,1.19,.065,x+dx,2,zo-.088);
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
    B.box(lamp,2.06,.046,.51,x,7.88,ZB-.69);list.push({p:[x,7.85,ZB-.69],u:[1.03,0,0],v:[0,0,.255]});
    for(let d of [-.82,.82])B.box(iron,.086,.62,.7,x+d,8.17,ZB-.46);
  }
  return { mat: lamp, list };
}
