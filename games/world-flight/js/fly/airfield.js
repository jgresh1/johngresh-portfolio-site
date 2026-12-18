// The neighbouring field belongs to the hangar scene, not the live globe.
// A low winter sun and the hills west of Córdoba inspire the departure shot.
// Coordinates are in metres. The taxi lane runs east-west, z=-62.
import * as THREE from 'three';

const tau = Math.PI * 2;
const color = (r,g,b) => new THREE.Color(r,g,b);
const base = (r,g,b) => new THREE.MeshBasicMaterial({color:color(r,g,b)});

// The projected cloud layer and highlights on the windows agree with the
// direction of the hangar's key light, independently of in-flight solar time.
export function fieldSky() {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1650,32,16),new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader: `
      varying vec3 ray;
      float rnd(vec2 p) {
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      float wxNoise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+vec2(1.)),f.x),f.y);
      }
      float cirrus(vec2 p) {
        mat2 r=mat2(1.62,1.27,-1.27,1.62);
        float f=0.,w=.55;
        for(int j=0;j<5;j++){f+=wxNoise(p)*w;p=r*p+3.6;w*=.48;}
        return f;
      }
      void main(){
        vec3 d=normalize(ray), sun=normalize(vec3(-.012,.235,-.972));
        float h=max(d.y,0.), a=length(d-sun);
        vec3 sky=mix(vec3(3.98,3.46,2.89),vec3(.42,1.02,2.03),1.-exp(-h*5.4));
        sky+=vec3(1.16,.93,.64)*exp(-a*4.);
        vec2 p=d.xz/(.025+h)*vec2(.81,1.46);
        float layer=cirrus(p+vec2(-3.45,5.7));
        float v=smoothstep(.5,.74,layer)*smoothstep(.035,.145,h);
        vec3 clouds=mix(vec3(6.,5.55,5.11),vec3(2.84,2.67,2.62),smoothstep(.51,.79,layer));
        sky=mix(sky,clouds,.84*v);
        sky+=vec3(1.91,1.38,.82)*(exp(-a*13.)+4.*exp(-a*56.)+45.*(1.-smoothstep(.006,.008,a)));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.name='Apron sky'; sky.frustumCulled=false; sky.renderOrder=20;
  return sky;
}

const fract = x=>x-Math.floor(x), hash = i=>fract(Math.sin(i*321.432+44.5)*9787.505);
function noise(x){
  const i=Math.floor(x), t=fract(x);
  return THREE.MathUtils.lerp(hash(i),hash(i+1),t*t*(3-2*t));
}

// Fold successive strips back from the field. Triangles share vertices so
// crests have continuous silhouettes. Blue in the shadows suggests distance.
function sierras(set) {
  const N=892, rows=11, verts=[],cols=[],ids=[];
  for(const [layer,z0,h0,cold,warm] of [
    [0,1190,84,color(1.56,1.63,1.96),color(2.60,2.24,2.14)],
    [1,840,43,color(.73,.85,1.16),color(1.52,1.31,1.22)],
    [2,520,16,color(.29,.40,.5),color(.91,.85,.66)]
  ]) {
    const seed=737*layer;
    for(let j=0;j<=rows;j++) for(let i=0;i<=N;i++){
      const u=i/N*2-1,v=j/rows;
      const x=(u*1.39+(.5-hash(i*81+j*533+seed))*v*.008)*z0;
      const s=u*5.4+seed+v*.19;
      const profile=.55+.46*noise(s*1.6)+.19*noise(s*3.87)+.113*noise(s*10.61)+.041*noise(s*24.6)+.034*noise(s*91.)+.017*hash(i+seed);
      const flank=.85*noise(s*7.11-.6*v)+.35*noise(s*17.2+v)+.13*hash(i+j*711);
      const h=h0*profile*Math.pow(1-v,.92)*(.94+.39*v*(flank-.5))-2.4;
      const depth=-z0+z0*v*.29+h0*flank*.16;
      const col=cold.clone().lerp(warm,Math.max(0,flank-.45)*(.97-.46*v));
      col.multiplyScalar(.89+.13*noise(s*.92)+.12*v+.03*hash(i*13+j*151));
      const index=verts.length/3;verts.push(x,h,depth);cols.push(col.r,col.g,col.b);
      if(i&&j)ids.push(index-N-2,index-N-1,index,index-N-2,index,index-1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.setIndex(ids);
  const ridges=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  ridges.name='Foothills';set.add(ridges);
}


export function airfield(set, B, M) {
  const field = new THREE.Group();
  field.name='Airfield beyond the hangar';
  set.add(field);sierras(field);
  const grey=base(.67,.68,.72), metal=base(.32,.375,.405), iron=base(.104,.13,.154);
  const stone=base(1.03,1.028,1.06), white=base(2.6,2.48,2.31);
  const red=base(2.34,.143,.046), glass=base(.081,.18,.226), amber=base(6.,2.5,.33);
  const beacon=new THREE.Mesh(baseSphere(.134),base(13.,.4,.078));
  const amber2=base(1.72,.83,.04);
  const ivory=base(1.5,1.41,1.27);
  function baseSphere(r){return new THREE.SphereGeometry(r,8,6);}
  // Unlit scenery at long range includes aerial perspective. All the scenery
  // is batched by finish and excluded from the close-range shadow map.
  // A bank of irregular poplar and eucalyptus crowns, with a second line
  // behind the first. Preserve a ragged edge even in the telephoto shot.
  for(let j=0;j<2;j++) {
    const g=new THREE.PlaneGeometry(750,24);
    const m=new THREE.ShaderMaterial({
      uniforms:{layer:{value:j}},
      vertexShader:`varying vec2 w; void main(){w=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 w; uniform float layer;
      float h(vec2 p) {vec3 a=fract(p.xyx*vec3(.103,.113,.132)); a+=dot(a,a.yzx+11.8);return fract((a.x+a.y)*a.z);}
      float n(vec2 p) {vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      void main(){
        vec2 p=w+vec2(37.*layer,9.5);
        float m=n(p*vec2(.04,.013)),c=n(p*vec2(.39,.218)),b=n(p*.96),leaf=n(p*2.45);
        float hedge=1.+5.*m+3.9*c+1.22*b+1.1*leaf+.57*h(floor(p*5.6));
        if(p.y>hedge)discard;
        vec3 col=mix(vec3(.095,.137,.126),vec3(.382,.39,.187),clamp(c*.55+b*.29+leaf*.28-.2,0.,1.));
        col*=.44+.48*smoothstep(0.,9.,p.y)+.36*smoothstep(-1.38,.1,p.y-hedge);
        gl_FragColor=vec4(mix(col,vec3(.543,.56,.57),.18+.19*layer),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    });
    const wood=new THREE.Mesh(g,m);wood.position.set(0,9.1+2.98*j,-304-34*j);field.add(wood);
  }
  // Arched sheds behind the runway and a balcony around the operations tower.
  for(const [x,z,w,h] of [[-179,-246,54,9],[-126,-246,47,9],[-72,-255,42,8],[97,-250,49,8],[157,-257,54,9],[224,-248,56,10]]){
    B.box(grey,w,h,30,x,h/2,z);
    for(const s of [-1,1]){
      B.add(stone,new THREE.BoxGeometry(w*.531,.48,31.7),x+s*w*.25,h+w*.028,z,0,0,-s*.133);
      B.box(metal,.46,h+1,.41,x+s*(w*.5-.3),h/2,z+15.3);
    }
    B.box(grey,w*.86,1.41,30,x,h+.32,z).box(grey,w*.44,1.48,30,x,h+1.27,z);
    B.box(iron,w*.83,h*.78,.54,x,h*.39,z+15);
    for(let i=-3;i<=3;i++) {
      const a=x+i*w*.117;
      if(x===-72&&i>=-1&&i<=1)continue;
      B.box(stone,w*.112,h*.75,.5,a,h*.375,z+15.26);
      B.box(glass,w*.097,.79,.5,a,h*.556,z+15.42);
    }
    B.box(white,w*.84,.26,.55,x,h*.82,z+15.39);
    for(let a=-12;a<=12;a++) {
      const dx=a*w*.0319;
      if(x===-72&&Math.abs(a)<=5)continue;
      B.box(grey,.083,h*.73,.04,x+dx,h*.38,z+15.53);
    }
    B.box(iron,w*.9,.36,.45,x,h*.78,z+15.68);
  }
  const xt=54,zt=-185;
  B.box(metal,24,5.4,15,xt+4,2.7,zt);
  B.box(stone,25,.43,16,xt+4,5.48,zt);
  for(let i=0;i<10;i++) {
    B.box(glass,1.78,1.43,.12,xt-6.6+i*2.3,3.4,zt+7.57);
    B.box(stone,1.96,.18,.32,xt-6.6+i*2.3,2.6,zt+7.67);
    B.box(grey,.14,4.98,.27,xt-7.73+i*2.3,2.51,zt+7.6);
  }
  B.box(iron,2.26,4.51,.18,xt-2.12,2.25,zt+7.74);
  for(let i=0;i<5;i++){
    B.box(stone,6.48,3.47,6.44,xt,3+i*3.5,zt);
    B.box(glass,3.26,.95,.21,xt,3.35+i*3.5,zt+3.25);
    B.box(metal,.66,3.55,6.82,xt-2.77,3+i*3.5,zt);
    B.box(metal,.66,3.55,6.82,xt+2.77,3+i*3.5,zt);
  }
  B.box(metal,7.4,.88,7.4,xt,17.45,zt);
  B.box(iron,8.2,.64,8.2,xt,18.0,zt);
  B.box(white,11.86,.66,11.86,xt,18.6,zt);
  B.add(glass,new THREE.CylinderGeometry(6,4.89,3.54,8),xt,20.67,zt,Math.PI/8);
  B.cyl(white,6.68,.6,xt,22.65,zt,0,0,12);
  B.cyl(metal,3.13,1.24,xt,23.47,zt,0,0,12);
  B.cyl(iron,.12,6,xt,26.9,zt);
  for(let i=0;i<8;i++){
    const a=tau*(i+.5)/8;
    B.cyl(white,.115,3.65,xt+5.48*Math.sin(a),20.65,zt+5.48*Math.cos(a),-.28*Math.cos(a),.28*Math.sin(a),6);
  }
  for(let i=-3;i<=3;i++)B.box(iron,.074,1.18,.074,xt+i*1.87,19.32,zt+5.86);
  B.box(iron,11.4,.088,.088,xt,19.95,zt+5.86);
  beacon.position.set(xt,29.95,zt);field.add(beacon);
  // A runway fence, amber stop bars, hold signs, edge lights and apron masts.
  for(let x=-180;x<=180;x+=5){
    B.cyl(metal,.077,2.26,x,1.129,-146,0,0,6);
    if(x%15===0) {
      B.cyl(amber2,.148,.29,x,.145,-94,0,0,8).cyl(amber,.094,.077,x,.306,-94,0,0,8);
      B.cyl(iron,.15,.18,x,.09,-114,0,0,8).cyl(white,.091,.069,x,.213,-114,0,0,8);
    }
  }
  for(let y of [1.74,2.12])B.box(metal,360,.045,.045,0,y,-146);
  for(let x of [-93,-43,43,93]){
    const z=-106;
    B.cyl(metal,.153,14,x,7,z,0,0,10).cyl(grey,.44,1.45,x,.72,z,0,0,8);
    B.box(iron,2.86,.71,.33,x,14,z);
    for(let i=-2;i<=2;i++)B.box(white,.4,.44,.12,x+.54*i,14,z+.21);
  }
  for(let s of [-1,1]){
    for(let x=4.6;x<17;x+=.56)B.cyl(amber,.041,.024,s*x,.005,-39.7,0,0,8);
    B.box(iron,2.42,.92,.28,s*18,.68,-56);
    B.box(amber2,2.23,.74,.3,s*18,.68,-56);
    for(let i of [-.84,.84])B.box(iron,.093,.27,.088,s*18+i,.131,-56);
    B.box(iron,.79,.092,.34,s*18,.68,-56);
    for(let a of [-.68,.68])B.add(iron,new THREE.BoxGeometry(.35,.10,.34),s*18+s*.31,.68+Math.sign(a)*.086,-56,0,0,-s*a);
  }


  // Fabric windsock on a free yoke. The curvature increases towards the tip.
  const wx=-24,wz=-78;
  for(let i=0;i<7;i++)B.cyl(i%2?ivory:red,.084,.99,wx,.49+.98*i,wz,0,0,9);
  B.cyl(iron,.049,1,wx,7.1,wz);
  B.add(iron,new THREE.TorusGeometry(.401,.021,6,16),wx,7.38,wz,Math.PI*.5);
  for(let j=0;j<7;j++){
    const a=.39-j*.036,b=a-.036,k=.056*j;
    B.add(j%2?white:red,new THREE.CylinderGeometry(a,b,.502,14,1,true),wx-.482*(j+.5),7.38-.0136*(j+.5)**2,wz,0,0,k-Math.PI*.5);
  }
  B.into(field,{cast:false,receive:false});
  field.visible=false;
  return {field,beacon};
}

