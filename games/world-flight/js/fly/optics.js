// Photographic treatment of the hangar only. Resolve a multisampled linear
// image before applying the camera response once. The plane surface nearest
// the subject and the centre of the focus band retain their full resolution.
import * as THREE from 'three';
import {wake} from './wake.js';

export class Optics {
  constructor(r, samples=4) {
    this.r=r;
    const depthTexture=new THREE.DepthTexture(4,4,THREE.UnsignedIntType);
    this.rt=new THREE.WebGLRenderTarget(4,4,{
      depthTexture,samples:Math.min(samples,r.capabilities.maxSamples),
      type:THREE.HalfFloatType, depthBuffer:true,
    });
    this.size=new THREE.Vector2(); this.screen=new THREE.Scene();this.eye=new THREE.Camera();
    const u=this.u={
      colour:{value:this.rt.texture}, depth:{value:depthTexture}, sizePx:{value:this.size},
      lens:{value:new THREE.Vector4()}, effects:{value:new THREE.Vector2()},
      invP:{value:new THREE.Vector2()},thermal:{value:new THREE.Vector3()},
      jet0:{value:new THREE.Vector4()},jetAxis:{value:new THREE.Vector3()}
    };
    this.shader=new THREE.ShaderMaterial({
      uniforms:u,depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 uvIn;
        void main(){uvIn=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
        varying vec2 uvIn;
        vec2 q;
        uniform vec2 invP;
        uniform vec4 jet0;
        uniform vec3 jetAxis,thermal;
        float hash(vec2 a){return fract(52.982*fract(dot(a,vec2(.06711056,.00583715))));}
        ${wake}
        uniform sampler2D colour,depth;
        uniform vec4 lens;
        uniform vec2 sizePx,effects;
        float distanceAt(vec2 x){
          float d=texture2D(depth,x).r;
          return (lens.x*lens.y)/(lens.y-(lens.y-lens.x)*d);
        }
        float brightness(vec3 col){return dot(col,vec3(.2126,.7152,.0722));}
        // Paired depths reject simple slopes. A falloff in metres prevents
        // parts with open air between them shading each other.
        float crease(vec2 offset,float d,float radius){
          float a=(d-distanceAt(q+offset))/radius,b=(d-distanceAt(q-offset))/radius;
          float lo=min(a,b),hi=max(a,b);
          return smoothstep(.014,.24,a+b)*(1.-smoothstep(.32,1.18,hi))*
            smoothstep(-.51,-.01,lo+.042);
        }
        void main(){
          vec2 px=1./sizePx;
          q=uvIn;
          float h=sizePx.y, d=distanceAt(q), focus=lens.z;
          if(thermal.x>.006){
            vec3 endpoint=vec3((uvIn*2.-1.)*invP,-1.)*d;
            vec2 shift=refractWake(endpoint,jet0,thermal.x,px);
            q=clamp(uvIn+shift,px,1.-px);
          }
          float scale=max(.65,min(1.83,h/955.));
          float coc=1.-focus/max(.001,d);
          float blur=lens.w*scale*smoothstep(.25,.82,abs(coc))*(coc>=0.?1.:.29);
          vec3 core=texture2D(colour,q).rgb;
          vec3 c=core;
          if(blur>.36){
            vec2 s=vec2(0.,1.);
            float sum=1.;
            for(int i=1;i<=13;i++){
              s=mat2(-.73737,.67549,-.67549,-.73737)*s;
              vec2 at=q+px*s*blur*sqrt(float(i)/13.);
              float w=smoothstep(.54,.87,distanceAt(at)/d);
              vec3 tap=texture2D(colour,at).rgb;
              w*=1.+.22*clamp(brightness(tap)-.75,0.,4.);
              c+=w*tap; sum+=w;
            }
            c/=sum;
          }
          if(d<55.){
            float a=.0;
            vec2 s=vec2(.947,.321);
            float r=clamp(d*.021,.036,.43);
            for(int i=0;i<6;i++){
              vec2 o=px*scale*(float(i)*2.+1.7)*s;
              a+=crease(o,d,r);
              s=mat2(.362,.932,-.932,.362)*s;
            }
            c*=1.-min(.37,a*effects.x);
          }
          vec3 glow=vec3(0.);
          vec2 o=vec2(.707,.707);
          for(int i=0;i<8;i++) {
            vec2 t=px*o*scale*(3.+1.64*float(i));
            vec3 p=texture2D(colour,q+t).rgb;
            glow+=min(vec3(5.),max(vec3(0.),p-1.65));
            o=mat2(-.73737,.67549,-.67549,-.73737)*o;
          }
          c+=glow*(.0042*effects.y);
          // Slightly cooler shadows than highlights. The neutral tone curve
          // protects the polished aluminium at the top of the range.
          c*=mix(vec3(.933,.987,1.045),vec3(1.016,1.006,.988),smoothstep(.055,.47,brightness(c)));
          vec2 corner=q-.5;
          c*=1.-.20*dot(corner,corner);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          gl_FragColor.rgb+=.004*(grain-.5);
        }`
    });
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.shader);
    plane.frustumCulled=false;this.screen.add(plane);
  }
  draw(hangar) {
    const {r,rt,size,u}=this,c=hangar.camera,prev=r.getRenderTarget();
    r.getDrawingBufferSize(size);
    if(size.x*size.y>4350000){r.render(hangar.scene,c);return;}
    if(rt.width!==size.x || rt.height!==size.y)rt.setSize(size.x,size.y);
    u.lens.value.set(c.near,c.far,c.userData.focus || 15,hangar.exhibit?.28:hangar.open>0?3.04:3.69);
    u.effects.value.set(hangar.exhibit?.081:.072,hangar.exhibit?.45:.84);
    const plume=hangar.plume;
    u.thermal.value.set(plume?.level||0,0,plume?.time||0);
    if(plume?.level){
      u.invP.value.set(c.projectionMatrixInverse.elements[0],c.projectionMatrixInverse.elements[5]);
      u.jet0.value.copy(plume.nozzle);
      u.jetAxis.value.copy(plume.axis);
    }
    try { r.setRenderTarget(rt);r.render(hangar.scene,c); }
    finally { r.setRenderTarget(prev); }
    r.render(this.screen,this.eye);
  }
  dispose(){this.rt.dispose();this.shader.dispose();this.screen.children[0].geometry.dispose();}
}

