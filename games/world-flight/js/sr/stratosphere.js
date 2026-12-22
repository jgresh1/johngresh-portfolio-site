// Inspection light stage at a nominal 80,000 feet. Distances below are
// kilometres. Cloud and surface layers use intersections with concentric
// shells, so the horizon follows the lens when orbiting the airframe.
import {T,vec,D} from './shape.js';

export const skyPitch=23;
export function skyDome(grain,lite=false,baking=false){
  const u={plate:{value:grain},world:{value:new T.Matrix4()},inv:{value:new T.Matrix4()},
    beam:{value:vec(Math.cos(skyPitch*D),0,Math.sin(skyPitch*D))},travel:{value:0}};
  const m=new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:true,
    defines:{LAYERS:lite?6:8,HIGH_SKY:+!lite},
    vertexShader:`varying vec2 clip;
      void main(){clip=position.xy;gl_Position=vec4(clip,.9999999,1.);}`,
    fragmentShader:`
      varying vec2 clip;
      uniform sampler2D plate;
      uniform mat4 world,inv;
      uniform vec3 beam;
      uniform float travel;
      const mat2 rot=mat2(.8,.6,-.6,.8);
      vec2 clouds(vec2 x){
        vec2 p=floor(x),f=x-p;
        return textureLod(plate,(p+f*f*(3.-2.*f)+.5)/512.,0.).rb-.5;
      }
      // Correlated ridges and density, with a gentle shear through each
      // cloud bank. Move the sampling point in the direction of flight.
      vec2 banks(vec2 p){
        p=rot*p*vec2(.055,.091)+vec2(57.79,38.52);
        p+=clouds(p*.41)*.71;
        vec2 sum=vec2(0.);
        float amp=.91;
        for(int i=0;i<LAYERS;i++){
          vec2 a=clouds(p);
          sum+=amp*vec2(a.x,.24-abs(a.y));
          p=rot*p*2.057+vec2(34.14,37.78);amp*=.663;
        }
        return sum;
      }
      float shade(vec2 p){
        p=rot*p*vec2(.055,.091)+vec2(57.79,38.52);
        p+=clouds(p*.41)*.71;
        float n=.91*clouds(p).r;
        p=rot*p*2.057+vec2(34.14,37.78);
        n+=.603*clouds(p).r;
        return n+.4*clouds(rot*p*2.057+vec2(34.14,37.78)).r;
      }
      float rangeTo(float down,float height){
        float shell=(24.384-height)*(2.*6371.+24.384+height);
        float b=6395.384*down;
        return shell/max(.001,b+sqrt(max(b*b-shell,0.)));
      }
      vec3 landscape(vec3 d,vec3 haze){
        float dc=rangeTo(-d.z,5.23);
        vec2 run=vec2(-travel,0.);
        vec2 p=d.xy*dc+run;
        vec2 b=banks(p);
        vec2 shadow=beam.xy*(4.81/beam.z);
        vec2 land=d.xy*rangeTo(-d.z,0.)+run;
        vec2 grain=clouds(land*.014);
        vec3 low=mix(vec3(.036,.089,.136),vec3(.185,.158,.118),smoothstep(-.32,.32,grain.y+.32*grain.x));
        low*=1.+grain.g*.34+clouds(land*.284).x*.107;
        low*=1.-.463*smoothstep(-.04,.36,shade(land+shadow));
        float puff=.76*b.x+.53*b.y;
        float w=smoothstep(.062,.367,puff);
        float relief=clamp(.68+.94*(b.x-shade(p+.217*shadow))+.926*b.y,.04,1.27);
        vec3 cumulus=mix(vec3(.209,.253,.329),vec3(1.295,1.204,1.067),relief);
        low=mix(low,cumulus,w);
        #if HIGH_SKY == 1
          // A second, more distant stratum and small-scale wisps below.
          vec2 nearer=run+d.xy*rangeTo(-d.z,10.4);
          vec2 drift=rot*nearer*vec2(.023,.109);
          vec2 fine=banks(vec2(drift.x*9.1,drift.y*12.3)+16.);
          float streak=smoothstep(.128,.593,fine.x+.29*fine.y+clouds(drift*.22).r*.78);
          low=mix(low,vec3(.91,.904,.938),.424*streak);
        #endif
        float reach=exp(-max(0.,dc-15.)*.0126);
        low=mix(vec3(.166,.245,.347),low,reach*.912);
        return mix(haze,low,smoothstep(.075,.257,-d.z));
      }
      void main(){
        vec3 d=normalize(mat3(world)*(inv*vec4(clip,1.,1.)).xyz);
        float h=d.z+.08723;
        float cs=clamp(dot(d,beam),-1.,1.);
        float sun=max(0.,cs);
        vec3 horizon=vec3(.619,.896,1.34)+pow(sun,8.)*vec3(.572,.453,.329);
        vec3 space=vec3(.0013,.0039,.0111)+vec3(.0036,.014,.043)*exp(-4.83*max(h,0.));
        vec3 air=space+vec3(.0189,.071,.198)*exp(-9.3*max(h-.018,0.));
        air+=vec3(.033,.077,.171)*exp(-31.*max(h-.025,0.));
        vec3 sky=mix(air,horizon,exp(-49.*max(h,0.)));
        if(h<0.)sky=landscape(d,horizon);
        float glow=.00855/(1.006-cs)+.00108/(1.00038-cs);
        sky+=vec3(1.131,1.073,.893)*glow*smoothstep(-.046,.068,h);
        float disk=1.-smoothstep(.00375,.00559,length(d-beam));
        sky+=vec3(19.5,18.3,16.9)*disk;
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  m.toneMapped=!baking;
  const dome=new T.Mesh(new T.PlaneGeometry(2,2),m);
  dome.name='High-altitude light stage';dome.frustumCulled=false;
  // Last opaque object lets the depth test discard pixels behind the
  // aircraft before the procedural background is evaluated.
  dome.renderOrder=1900;
  dome.onBeforeRender=(r,scene,camera)=>{
    u.world.value.copy(camera.matrixWorld);
    u.inv.value.copy(camera.projectionMatrixInverse);
  };
  return dome;
}
