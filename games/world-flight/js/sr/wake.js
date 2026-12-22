import {T} from './shape.js';

// A small, bounded participating volume behind each nozzle. Evaluate the
// projected path through successive shock cells analytically. This keeps
// the soft edges continuous even directly astern, without slice ordering
// or a fullscreen ray marcher. Dimensions are in local nozzle metres.
export function wakeVolume(parent,uniforms,lite){
  const m=new T.ShaderMaterial({
    name:'J58 • shock cells',uniforms,clipping:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.BackSide,
    vertexShader:`
      varying vec3 rayEnd,eye;
      varying vec2 depthTerms;
      #include <clipping_planes_pars_vertex>
      void main(){
        eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        rayEnd=position;
        depthTerms=vec2(-projectionMatrix[2].z,projectionMatrix[3].z);
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`
      varying vec3 rayEnd,eye;
      varying vec2 depthTerms;
      uniform float seconds,ab,exitStation,mixture;
      #include <clipping_planes_pars_fragment>
      float rnd(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float soft(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),
                   mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y);
      }
      float path(vec3 p,vec3 d,vec3 r){
        vec3 q=p/r,s=d/r;
        float t=max(0.,-dot(q,s)/dot(s,s));
        vec3 e=q+t*s;
        return exp2(-dot(e,e)*1.4427);
      }
      void main(){
        #include <clipping_planes_fragment>
        vec3 ray=rayEnd-eye;
        float lengthRay=length(ray);
        vec3 d=ray/max(lengthRay,.00001);
        vec3 o=eye-vec3(exitStation,0.,0.);
        // Looking straight upstream, avoid filling the camera with an
        // unresolved foreground cell if the eye enters the jet volume.
        float upstream=smoothstep(.91,.999,-d.x);
        o+=d*min(max(0.,o.x-.68),1.48*upstream);
        float t=seconds;
        // Resolve the depth at the luminous gas, not the bounding box.
        // A line of sight across the outlet sees the foreground core
        // before it meets the ribbed liner on the opposite side.
        vec3 start=eye-vec3(exitStation,0.,0.);
        float approach=clamp(-dot(start.yz,d.yz)/max(dot(d.yz,d.yz),.00001),0.,lengthRay);
        float axial=start.x+approach*d.x;
        if(abs(d.x)>.00001)approach=clamp((clamp(axial,-exitStation,9.6)-start.x)/d.x,.0,lengthRay);
        vec3 u=start+approach*d;
        float fraction=clamp((approach+.008)/max(lengthRay,.00001),.0002,1.);
        gl_FragDepth=clamp(.5+.5*(depthTerms.x+depthTerms.y*gl_FragCoord.w/fraction),.0,1.);
        float fade=smoothstep(0.,8.6,u.x);
        vec2 p=vec2(u.x*2.3-t*39.+u.y*2.4,8.3*u.z+4.5*u.y-t*.79);
        float coarse=soft(.495*p);
        float rough=.64*coarse+.36*soft(p*1.515+coarse);
        ${lite?'':'rough=.86*rough+.14*soft(3.92*p+rough*2.1);'}
        float corr=(rough-.5)*(.091+fade*.396);
        o.yz+=vec2(.73*corr,.83*corr);
        float r=.225+.049*rough-.024*fade;
        // A shear layer fans out around each compression region. Temper
        // the contrast of successive shock cells as they mix downstream.
        float thin=1.-mixture;
        float pulse=cos(5.06*(u.x-.904+.017*rough)+.107*u.x*u.x);
        r*=1.-.155*pulse*(1.-upstream);
        // Rapid axial striations within a warmer, wider mixing layer.
        float core=path(o-vec3(2.75,0.,0.),d,vec3(3.38,r,r));
        float shroud=path(o-vec3(2.45,0.,0.),d,vec3(3.16,.375,.375));
        float lamp=path(o-vec3(.069,0.,0.),d,vec3(.214,.359,.359));
        float heated=path(o-vec3(.174,0.,0.),d,vec3(.687,.339,.339));
        float white=.0,amber=.0;
        for(int j=0;j<8;j++){
          float f=float(j);
          float x=(.902+1.238*f-.023*f*f)*(.794+.206*ab);
          vec3 rel=o-vec3(x+.036*sin(35.*t+f*1.9),0.,0.);
          float dec=1.-.971*smoothstep(1.37,7.52-1.29*thin,f);
          float k=(.69+.31*ab)*dec;
          float size=.159+.028*rough+f*.005;
          float b=abs(u.x-x);
          size+=.083*(1.-upstream)*smoothstep(.022,.401,b)*(1.-smoothstep(.42,.69,b));
          float cell=path(rel,d,vec3(.391+f*.015,size,size));
          white+=k*cell*cell;
          amber+=k*cell;
        }
        float dilution=smoothstep(.02,.95,ab)*(.711+.426*rough);
        vec3 energy=vec3(.219,.093,.061)*shroud+vec3(.552,.292,.324)*core;
        energy+=vec3(1.042,.487,.218)*(amber+.71*heated)+vec3(1.449,1.044,.641)*(white+.58*lamp);
        energy*=mix(.087+.724*mixture*mixture,.796,1.-smoothstep(.12,.63,abs(u.x)));
        energy*=dilution*(1.-.76*upstream)*(1.-smoothstep(8.03,9.83,u.x)*.96);
        // Subtle cool transition at fuel light-off.
        energy.g+=.025*heated*ab;
        // At inspection distances the eye can be inside the plume. Suppress
        // emission between it and the lip to keep the flameholder visible.
        if(d.x<-.45){
          float nearJet=(1.-smoothstep(.34,1.65,length(start.yz)))*(1.-smoothstep(8.6,11.25,start.x));
          float outside=smoothstep(.23,.78,length(start.yz-start.x*d.yz/d.x));
          energy*=1.-nearJet*(.85+.148*outside);
        }
        float emerge=smoothstep(-1.48,.15,u.x);
        energy*=mix(vec3(.66,.423,.301),vec3(1.),emerge);
        energy*=1.-smoothstep(.536+.129*fade,.84,length(u.yz))*(1.-upstream);
        energy*=1.+smoothstep(.137,1.7,u.x)*(.438-.73*fade+.641*(rough-.5));
        float alpha=1.-exp(-energy.r*1.49);
        energy/=max(.275,alpha);
        if(alpha<.0001)discard;
        gl_FragColor=vec4(energy,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(new T.BoxGeometry(11.71,1.77,1.77).translate(5.854,0,0),m);
  mesh.name='Reheat volume';mesh.renderOrder=4;parent.add(mesh);
  return mesh;
}
