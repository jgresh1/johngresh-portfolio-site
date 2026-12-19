// View-space thermal refraction shared by the bench and the film lens.
export const wake=`    float turbulence(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    // Project the viewing ray onto the centreline of each hot wake. A
    // foreground part of the aircraft masks the distortion just as it masks
    // the exhaust itself. This only offsets the 3D image, never the dials/UI.
    vec2 refractWake(vec3 p,vec4 outlet,float level,vec2 pixelSize){
      if(level<.006)return vec2(0.);
      vec3 ray=normalize(p),n=outlet.xyz;
      float q=dot(ray,jetAxis),depth=dot(ray,n);
      float u=clamp((q*depth-dot(jetAxis,n))/max(.0001,1.-q*q),0.,outlet.w*19.);
      float d=depth+q*u;
      if(d<.015||d>length(p)+.12*outlet.w)return vec2(0.);
      vec3 off=ray*d-n-jetAxis*u;
      float r=outlet.w+.102*u;
      float edge=dot(off,off)/(r*r);
      if(edge>=1.)return vec2(0.);
      float f=u/outlet.w,blend=(1.-smoothstep(.13,1.,edge))*(1.-smoothstep(3.8,19.,f));
      vec2 uv=off.xy/r*4.2+vec2(f*.82-thermal.z*(14.+level*12.),thermal.z*2.3);
      vec2 t=vec2(turbulence(uv),turbulence(uv*1.22+5.9))-.5;
      t+=.45*(vec2(turbulence(uv*2.75),turbulence(uv*3.3-3.1))-.5);
      return pixelSize*clamp(2.65*r/d*430.,1.3,8.)*level*blend*t;
    }
`;
