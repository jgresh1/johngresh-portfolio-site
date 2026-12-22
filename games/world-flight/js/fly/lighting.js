import * as THREE from 'three';

// The aircraft and the ground are drawn with separate near planes. Project the
// same cone on both runway and terrain materials to keep its footprint attached
// over a sloping threshold and across changes of world origin. One active jet.
const source = new THREE.Vector4();
const aim = new THREE.Vector3(), from = new THREE.Vector3();
export const landing = {
  uPuLightSource:{value:source}, uPuLightAxis:{value:aim}
};
export function directBeam(f,jet,night){
  const s=f.systems,sr=f.plant?.id==='sr71';
  const on=sr?f.plant.powered&&f.plant.sw.landing:s?.bus&&s.switches.landing;
  source.w=0;
  if(!on || f.gear<.985 || f.agl>165 || !jet.root.visible) return;
  from.set(0,sr?-1.28:-.921,sr?-9.64:-3.766).applyQuaternion(jet.root.quaternion).add(jet.root.position);
  aim.set(0,-.108,-1).normalize().applyQuaternion(jet.root.quaternion);
  source.set(from.x,from.y,from.z,(.12+.88*night)*THREE.MathUtils.smoothstep(f.gear,.985,.999));
}
export const beamPars=/* glsl */`
    uniform vec4 uPuLightSource;
    uniform vec3 uPuLightAxis;
    vec3 apLandingBeam(vec3 q, vec3 albedo) {
      vec3 ray=q-uPuLightSource.xyz;
      float d2=dot(ray,ray);
      if (d2>22500. || uPuLightSource.w<=0.) return vec3(0.);
      float forward=dot(ray,uPuLightAxis);
      if (forward<.08) return vec3(0.);
      float angle2=max(d2-forward*forward,0.)/(forward*forward+.045);
      float core=exp2(-angle2*38.);
      float fringe=.24*exp2(-angle2*7.5);
      float power=(core+fringe)*uPuLightSource.w*259./(35.+d2);
      return albedo*vec3(1.,.819,.571)*power;
    }
`;
export const beamLight=/* glsl */`
    if (uPuLightSource.w>0.) totalEmissiveRadiance+=apLandingBeam(vWp,diffuseColor.rgb);
`;

// A single depth-tested draw for the five points of light. The physical
// coloured lenses are part of the model. Only their optical scatter is added.
export function navigationLenses(u,night) {
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([
    2.076,-5.156,.152, 2.076,5.156,.152, 4.223,0,.573, -.875,0,.975, -3.778,0,-.921
  ],3));
  geo.setAttribute('lampIndex',new THREE.Float32BufferAttribute([0,1,2,3,4],1));
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,
    uniforms:{...u,uNight:night},
    vertexShader:/* glsl */`
      attribute float lampIndex;
      uniform float puPower,puGear,puPulse,uNight;
      uniform vec4 puLight;
      varying vec3 tint; varying float strength;
      void main(){
        vec4 cam=modelViewMatrix*vec4(position,1.);
        vec3 v=normalize(-cam.xyz);
        float d=max(length(cam.xyz),.12);
        float nav=puLight.x*puPower;
        tint=lampIndex<.5?vec3(1.,.049,.014):lampIndex<1.5?vec3(.009,1.,.45):vec3(.8,.91,1.);
        strength=nav;
        if(lampIndex>2.5){
          tint=vec3(1.,.035,.007);
          strength=min(1.,puPulse)*1.42;
        }
        if(lampIndex>3.5){
          vec3 axis=normalize(mat3(modelViewMatrix)*vec3(-1.,0.,-.108));
          strength=puPower*puLight.y*puGear*smoothstep(.68,.993,dot(v,axis))*2.;
          tint=vec3(1.,.848,.666);
        }
        // Move the sample a lens radius toward the eye so a lens does not
        // occlude its own halo. Far wings and the fin still hide it.
        cam.xyz+=v*(lampIndex<1.5?.089:.038);
        gl_Position=projectionMatrix*cam;
        gl_PointSize=clamp((lampIndex>3.5?590.:300.)/d,6.,82.);
        strength*=(.055+.945*uNight)*min(1.,75./d);
      }`,
    fragmentShader:/* glsl */`
      varying vec3 tint; varying float strength;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r2=dot(p,p);
        float halo=.25*exp(-5.4*r2)+.48*exp(-31.*r2)+.76*exp(-115.*r2);
        gl_FragColor=vec4(tint,strength*halo);
      }`
  });
  const mesh=new THREE.Points(geo,mat);
  mesh.name='Pulqui II navigation light bloom';mesh.renderOrder=24;mesh.frustumCulled=false;
  return mesh;
}
