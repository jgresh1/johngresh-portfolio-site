// surfaces.js — what the hangar is made of: ribbed sheet, painted steel, cast and sealed concrete, glass that is not
// quite clean, roof sheet that lets the day through, and the works office behind its windows.
// Every pattern knows how large a pixel is on it (fwidth) and gives way to its own average before it is finer than
// one, so that nothing crawls or sparkles from across the floor.
import * as THREE from 'three';

// trapezium-ribbed steel sheet: 250 mm from rib to rib, the ribs running up the walls and across the roof
const RIB_PARS = /* glsl */`
  // x: which way the face leans along the wall (-1, 0, 1), y: how deep in the trough, z: how well it can be seen
  vec3 rib( float u, float w ) {
    float s = u * 4., a = 1. - smoothstep( .10, .42, w * 4. ), t = fract( s ), e = clamp( w * 4., .012, .3 );
    float up = smoothstep( .30 - e, .30 + e, t ) * ( 1. - smoothstep( .44 - e, .44 + e, t ) ), dn = smoothstep( .86 - e, .86 + e, t ) + 1. - smoothstep( 0., 2. * e, t + e );
    float deep = 1. - smoothstep( .30, .44, t ) + smoothstep( .86, 1., t );
    return vec3( ( up - min( dn, 1. ) ) * a, mix( .42, deep, a ), a );
  }`;
export const RIBS = {
  fragPars: '#define HALL_WALL\n' + RIB_PARS,
  normal: /* glsl */`
    normal = normalize( normal + ( viewMatrix * vec4( rT * rR.x * .95, 0. ) ).xyz );`,
  color: /* glsl */`
    bool rFlat = abs( vWn.y ) > .7, rSide = abs( vWn.x ) > .6;
    vec3 rT = rSide ? vec3( 0., 0., 1. ) : vec3( 1., 0., 0. ); float rU = rSide ? vWp.z : vWp.x, rV = rFlat ? vWp.z : vWp.y, rW = fwidth( rU );
    vec3 rR = rib( rU, rW ); float rN = 1. - smoothstep( .004, .02, rW + fwidth( rV ) );
    float rA = apFbm( vec2( rU * .33, rV * .21 ) + 3. ), rS = apFbm( vec2( rU * 3.1, rV * .16 ) );
    float rBand = rFlat ? 0. : 1. - smoothstep( 2.46, 2.47 + fwidth( rV ), rV );                                 // the lower part is painted darker, to the first rail
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .105, .165, .205 ), rBand );
    diffuseColor.rgb *= ( .90 + .20 * rA ) * ( 1. - .30 * rR.y * ( .55 + .45 * rR.z ) );
    diffuseColor.rgb *= 1. - ( rFlat ? .10 : .20 ) * smoothstep( .52, .86, rS ) * smoothstep( 0., 3., rV );                        // rain that got in, dust that ran
    if ( ! rFlat ) diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .16, .145, .125 ), ( .10 + .34 * apNoise( vec2( rU * 1.7, rV * 2.3 ) ) ) * ( 1. - smoothstep( 1.1, 2.2, rV ) ) );
    // sheets lap every metre and are screwed to the rails behind
    float rL = abs( fract( rU + .5 ) - .5 ); diffuseColor.rgb *= 1. - .42 * ( 1. - smoothstep( .002, .004 + rW, rL ) ) * ( 1. - smoothstep( .004, .03, rW ) );
    vec2 rK = vec2( abs( fract( rU * 4. + .85 ) - .5 ) * .25, abs( mod( rV + .75, 2.2 ) - 1.1 ) - .0 ); float rD = length( vec2( rK.x, min( rK.y, 1. ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .30 ), rN * ( 1. - smoothstep( .006, .009, rD ) ) );
    diffuseColor.rgb *= 1. - .35 * rN * smoothstep( .004, .010, rD ) * ( 1. - smoothstep( .010, .018, rD ) );
    float rScr = rBand * rN * smoothstep( .80, .88, apNoise( vec2( rU * 3.1, rV * 97. ) ) ) * smoothstep( .60, .82, apNoise( vec2( rU * .9, rV * 1.3 ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .26, .27, .27 ), rScr * .4 );`,
  rough: 'roughnessFactor = clamp( roughnessFactor + .16 * rA - .08 + .12 * rR.y + .15 * rBand * ( rS - .5 ), .3, .95 );',
};
// the same sheet on the door leaves, which move: lit from the air's grid and not from the wall's map
export const LEAF = { ...RIBS, fragPars: RIB_PARS };

// painted steel and other plain things: the tone wanders, dust lies on what is level, feet and trolleys mark what is low
export const PLAIN = {
  color: /* glsl */`
    float sW = length( fwidth( vWp ) ), sA = apFbm( vWp.xz * 1.1 + vWp.y * vec2( .43, .37 ) ), sN = 1. - smoothstep( .002, .012, sW );
    diffuseColor.rgb *= .90 + .20 * sA;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .27, .255, .235 ), smoothstep( .75, .97, vWn.y ) * ( .16 + .26 * sA ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .075, .070, .064 ), ( 1. - smoothstep( .02, .55, vWp.y ) ) * ( .10 + .35 * sA ) * step( vWn.y, .7 ) );
    // small chips near the floor and thin scratches at trolley height, both rare
    vec2 sP = vec2( vWp.x + vWp.z * 1.1, vWp.y + vWp.z * .07 ); float sM = smoothstep( .58, .82, apNoise( sP * 1.7 + 7. ) );
    float sC = sN * sM * max( smoothstep( .84, .88, apNoise( sP * 143. ) ) * ( 1. - smoothstep( .1, .7, vWp.y ) ), .6 * smoothstep( .86, .91, apNoise( sP * vec2( 5.3, 181. ) ) ) * ( 1. - smoothstep( .7, 1.5, vWp.y ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * .35 + vec3( .03 ), sC * .6 );`,
  rough: 'roughnessFactor = clamp( roughnessFactor + .18 * ( sA - .5 ) + .22 * smoothstep( .75, .97, vWn.y ) + .2 * sC, .16, .97 );',
};

// cast concrete along the foot of the walls: a joint every three metres, bolt holes, mottled, dirty at the floor
export const CONC = {
  color: /* glsl */`
    float cU = abs( vWn.x ) > .5 ? vWp.z : vWp.x, cW = fwidth( cU ) + fwidth( vWp.y ), cN = 1. - smoothstep( .003, .014, cW );
    vec2 cP = vec2( cU, vWp.y + vWp.x * step( .5, vWn.y ) );
    float cJ = 1. - smoothstep( .006, .010 + cW, abs( fract( cU / 3. + .5 ) - .5 ) * 3. ), cT = apFbm( cP * 1.3 ), cG = apNoise( cP * 97. ) - .5;
    diffuseColor.rgb *= ( .74 + .46 * cT ) * ( 1. + .18 * cN * cG );
    // air bubbles in the cast face: a few millimetres across
    vec2 cB = cP * 23. + .7 * vec2( apNoise( cP * 9. ), apNoise( cP * 9. + 40. ) ), cI = floor( cB ); float cR = .03 + .13 * pow( apHash( cI + 5. ), 4. );
    diffuseColor.rgb *= 1. - .55 * cN * step( apHash( cI ), .30 ) * ( 1. - smoothstep( cR * .7, cR + cW * 23., length( cB - cI - .3 - .4 * vec2( apHash( cI + 2. ), apHash( cI + 3. ) ) ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .10, .092, .080 ), ( .30 + .45 * apNoise( cP * vec2( 1.9, 6. ) ) ) * ( 1. - smoothstep( 0., .34, vWp.y ) ) );
    diffuseColor.rgb *= 1. - .30 * smoothstep( .50, .85, apFbm( vec2( cU * 2.4, vWp.y * .3 ) ) ) * smoothstep( .15, 1.1, vWp.y );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .03 ), .55 * smoothstep( .66, .80, apNoise( vec2( cU * .8, vWp.y * 23. ) ) ) * smoothstep( .15, .3, vWp.y ) * ( 1. - smoothstep( .4, .6, vWp.y ) ) );    // what trolleys leave
    diffuseColor.rgb *= 1. - .6 * cJ * step( abs( vWn.y ), .5 );`,
};

export const APRON = {
  color: /* glsl */`
    vec2 aq = vWp.xz; vec2 ab = abs( fract( aq / 7.5 ) - 0.5 ) * 7.5;
    float aJoint = 1.0 - smoothstep( 0.02, 0.06, 3.75 - max( ab.x, ab.y ) );
    diffuseColor.rgb = vec3( 0.47, 0.46, 0.44 ) * ( 0.85 + 0.2 * apFbm( aq * 0.21 ) ) * ( 0.94 + 0.12 * apNoise( aq * 9.0 ) ) * ( 1.0 - 0.5 * aJoint );
    diffuseColor.rgb *= 1.0 - 0.22 * exp( - pow( ( abs( aq.x ) - 1.0 ) / 0.5, 2.0 ) ) * apFbm( aq * vec2( 3.0, 0.3 ) );
    float aLine = 1.0 - smoothstep( 0.07, 0.09, abs( aq.x ) );
    aLine = max( aLine, ( 1.0 - smoothstep( 0.07, 0.09, abs( aq.y + 62.0 ) ) ) * step( abs( aq.x ), 140.0 ) );                 // the taxi lane it joins
    aLine = max( aLine, ( 1.0 - smoothstep( 0.10, 0.12, abs( abs( aq.x ) - 22.0 ) ) ) * step( -44.0, aq.y ) * step( 0.5, fract( aq.y / 3.0 ) ) );   // stand limits, broken
    float aa=max(.012,min(fwidth(aq.x)+fwidth(aq.y),.53));
    float runup=abs(abs(aq.x)-14.);
    float wash=1.-smoothstep(.051-aa*.27,.085+aa*.37,runup);
    float white=(1.-step(-40.,aq.y))*step(-49.,aq.y)*wash;
    float light=1.-smoothstep(.07,.127+aa*.09,abs(aq.y+39.75));
    white=max(white,light*(1.-step(17.,abs(aq.x)))*step(3.,abs(aq.x)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.89,.84),white*.77);
    aLine=max(aLine,(1.-smoothstep(.066,.1+aa*.35,abs(abs(aq.x)-.24)))*step(-59.,aq.y)*step(aq.y,-53.));
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.66, 0.41, 0.04 ), aLine * .84 );
    float rwy=abs(aq.y+104.);
    vec3 grass=mix(vec3(.084,.114,.047),vec3(.48,.36,.13),apFbm(aq*.084+3.1));
    grass*=.67+.36*apNoise(aq*vec2(.1,.57))+.36*apNoise(aq*7.31);
    diffuseColor.rgb=mix(diffuseColor.rgb,grass,1.-smoothstep(-75.-aa,-75.+aa,aq.y));
    float stripe=step(.5,fract(aq.x*.043))*step(rwy,.43)+step(abs(rwy-8.3),.18);
    vec3 tarmac=vec3(.142,.141,.14)*(.74+.4*apNoise(aq*.5));
    diffuseColor.rgb=mix(diffuseColor.rgb,tarmac+stripe*.58,1.-smoothstep(9.4-aa,9.4+aa,rwy));
    diffuseColor.rgb*=1.-.34*smoothstep(.56,.85,apFbm(aq*.26+6.2));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.37,.35),smoothstep(100.,460.,-aq.y)*.55);`,
};

/* ------------------------------------------------------------------ the floor */
// Power-floated concrete under a coat of sealer that has been driven on for years. The reflection is a real picture of
// the room from under the floor (FloorReflection, hall.js); how much of it there is and how far it is blurred follow
// from the sealer's roughness at that spot, the angle, and how far off the thing reflected is.
export const DECK = {
  fragPars: /* glsl */`
    #define HALL_FLOOR
    uniform sampler2D hgMirror, hgDepth;
    uniform mat4 hgMap;
    uniform vec4 hgLens;                 // near, far, pixels of the mirror picture in one radian, share of noise
    uniform float hgReflect, hgFrame;
    float hgBand(float x,float w,float aa){return clamp((w-abs(x))/aa+.5,0.,1.)*min(1.,2.*w/aa);}
    float hgStand(vec2 xy,vec2 c,vec2 span,float aa){
      vec2 d=abs(xy-c)-span;
      float box=hgBand(max(d.x,d.y),.045,aa);
      float ruler=hgBand(xy.x-c.x,.054,aa) * step(xy.y,c.y+span.y);
      float end=hgBand(d.y+1.2,.073,aa)*step(abs(xy.x-c.x),.83);
      return max(max(ruler,end),box*.9);
    }
    float hgRubber(vec2 p,vec2 centre,float axle){
      vec2 q=p-centre;
      float tyre=exp(-pow(abs(abs(q.x)-axle)*5.6,2.));
      float nose=exp(-pow(abs(q.x)*7.,2.));
      return (tyre+.35*nose)*(.35+.65*apNoise(p*vec2(16.,.8)))*(1.-smoothstep(.0,2.,q.y));
    }
    // spots of oil: one chance in each cell, its size, place and age by the cell's number
    float hgDrip(vec2 p,float cell,float lot,float aa,out float wet){
      vec2 g=p/cell,i=floor(g); float h=apHash(i),k=apHash(i+17.3); vec2 c=vec2(apHash(i+3.1),apHash(i+9.7))*.6+.2;
      float r=(.012+.19*k*k*k*k*k)*step(h,lot); vec2 d=(g-i-c); d+=((vec2(apNoise(p*7./cell),apNoise(p*7./cell+31.))-.5)*1.1+(vec2(apNoise(p*21./cell+7.),apNoise(p*21./cell+3.))-.5)*.5)*r; float s=1.-smoothstep(r*.55,r+aa/cell,length(d)); wet=s*step(.6,k); return s*(.45+.55*k);
    }`,
  color: /* glsl */`
    vec2 fq = vWp.xz;
    float aa=clamp(max(fwidth(fq.x),fwidth(fq.y)),.0015,.4);
    float near=1.-smoothstep(.002,.012,aa), mid=1.-smoothstep(.012,.07,aa);
    vec2 panel=fq+vec2(2.9,3.2), cell=floor(panel/5.75);
    vec2 join=abs(fract(panel/5.75+.5)-.5)*5.75;
    float sep=min(join.x,join.y), chip=near*.0022*smoothstep(.5,.9,apNoise(fq*61.));
    float joint=hgBand(sep,.0045+chip,aa);
    float slab=apHash(cell);
    float tone=apFbm(fq*.21+4.), mott=apFbm(fq*1.13+vec2(slab*9.,3.)), fine=apFbm(fq*9.7), grain=(apNoise(fq*151.)-.5)*near;
    // swirls the power float left
    float swirl=apNoise(vec2(length(fract(fq/3.3+.31)-.5)*46.,mott*3.))-.5;
    vec3 c=vec3(.212,.208,.198)*(.90+.18*slab)*(.70+.60*tone)*(.80+.40*mott)*(1.+.16*(fine-.5)*mid)*(1.+.20*grain)*(1.+.07*swirl*mid);
    // the coarse stone just under the skin, where the skin is worn
    float worn=smoothstep(.50,.78,apFbm(fq*.47+21.));
    c*=1.+near*worn*.30*(smoothstep(.60,.75,apNoise(fq*57.))-.35);
    // slabs cut out and cast again, paler and duller
    vec2 pc=abs(panel-(cell+.5)*5.75-(vec2(apHash(cell+4.),apHash(cell+8.))-.5)*2.4), ps=vec2(.45+1.1*apHash(cell+2.),.35+.8*apHash(cell+6.));
    float patchK=step(.86,apHash(cell+31.))*(1.-smoothstep(0.,aa+.004,max(pc.x-ps.x,pc.y-ps.y)));
    c=mix(c,vec3(.262,.255,.238)*(.8+.4*fine)*(1.+.2*grain),patchK*.75);
    float cut=step(.86,apHash(cell+31.))*hgBand(max(pc.x-ps.x,pc.y-ps.y),.005,aa);
    // hairline cracks, in places
    float cr=abs(apFbm(fq*.62+vec2(7.,2.))-.5)+.02*(fine-.5), crack=mid*smoothstep(.62,.80,apFbm(fq*.17+13.))*(1.-smoothstep(.0011,.0022+aa*.35,cr));
    // rubber: what the aircraft and the tugs leave where they brake and turn
    float arc=0.;
    for(int i=0;i<4;i++) {
      vec2 p=fq+vec2(float(i)*7.7-9.1,float(i)*5.31-7.);
      float r=5.2+float(i)*1.7, y=length(p)-r, a=atan(p.y,p.x);
      arc+=(exp(-pow((y-.62)*9.,2.))+exp(-pow((y+.62)*9.,2.)))*smoothstep(.35,.75,apNoise(vec2(a*2.3+float(i)*5.,float(i))))*(.5+.5*apNoise(vec2(a*r*7.,y*26.)));
    }
    float rubber=hgRubber(fq,vec2(23.8,-.3),2.474)+hgRubber(fq,vec2(0.,-4.6),1.217)+hgRubber(fq,vec2(-9.92,8.48),.47)+hgRubber(fq,vec2(10.91,5.05),1.005);
    float rub=clamp(rubber*.55+arc*.42,0.,1.);
    c=mix(c,vec3(.040,.039,.038),rub*.62);
    // stand lines, the painted walkway along both sides, the keep-clear strip at the doors
    float bare=apFbm(fq*2.1+4.)+.16*(fine-.5)+.22*(apNoise(fq*37.)-.5)*mid;
    float wear=clamp(1.02-.55*smoothstep(.62,.74,bare)-.8*rub-.12*mott-.2*grain,.10,1.);
    float fLine=max(hgStand(fq,vec2(0.,-4.6),vec2(6.06,6.61),aa),
      max(hgStand(fq,vec2(-9.92,8.48),vec2(5.77,6.92),aa),hgStand(fq,vec2(10.91,5.05),vec2(3.65,4.75),aa)));
    fLine=max(fLine,hgStand(fq,vec2(23.8,-4.03),vec2(9.24,17.81),aa));
    vec3 yellow=vec3(.60,.355,.045)*(.80+.35*fine);
    c=mix(c,yellow,fLine*wear*.92);
    float edge=clamp((1.21-abs(abs(fq.x)-36.47))/aa+.5,0.,1.);
    c=mix(c,vec3(.055,.150,.125)*(.8+.4*mott),edge*wear*.88);
    float eLine=hgBand(abs(abs(fq.x)-36.47)-1.21,.05,aa); c=mix(c,vec3(.58,.58,.55),eLine*wear);
    float keep=step(-37.26,fq.y)*step(fq.y,-35.85)*step(abs(fq.x),34.), st=fract((fq.x+fq.y)*.908), sw=clamp(aa*1.3,.02,.5);
    float stripe=smoothstep(.5-sw,.5+sw,st)-smoothstep(1.-sw,1.,st)*.5+.5*(1.-smoothstep(0.,sw,st));
    c=mix(c,mix(vec3(.030),yellow,stripe),keep*wear*.88);
    float painted=max(max(fLine,edge),keep)*wear;
    // oil and hydraulic fluid: small spots everywhere, more under the aircraft, old wide stains
    float w1; float under=exp(-dot(fq-vec2(0.,-3.),fq-vec2(0.,-3.))*.05)+exp(-dot(fq-vec2(-9.9,9.6),fq-vec2(-9.9,9.6))*.08)+exp(-dot(fq-vec2(10.9,5.5),fq-vec2(10.9,5.5))*.1)+exp(-dot((fq-vec2(23.8,2.))*vec2(1.,.5),(fq-vec2(23.8,2.))*vec2(1.,.5))*.05);
    // they come in patches: where something once stood and leaked, and hardly at all between
    float leaked=smoothstep(.46,.7,apFbm(fq*.31+77.)); float drip=mid*hgDrip(fq,.62,(.004+.12*under)*(.02+leaked*leaked),aa,w1);
    float stain=smoothstep(.66,.86,apFbm(fq*.58+31.))*(.45+.55*min(under+.3,1.));
    c*=1.-.62*drip; c*=1.-.34*stain;
    // dust: along the walls and in the corners nobody sweeps
    float dust=exp(-max(min(39.5-abs(fq.x),31.5-fq.y),0.)*1.4)*(.4+.6*fine);
    c=mix(c,vec3(.30,.28,.25),dust*.35);
    c*=1.-.80*max(joint,cut*.6); c*=1.-.45*crack; c*=1.-.10*hgBand(sep,.05,aa+.03);
    diffuseColor.rgb=c;`,
  rough: /* glsl */`
    float traffic=smoothstep(.40,.72,apFbm(fq*vec2(.31,.12)+2.));
    roughnessFactor=clamp(.43+.07*(tone-.5)+.10*(mott-.5)+.10*(fine-.5)*mid-.07*traffic+.07*worn+.22*patchK+.05*rub+.10*painted*(1.-mott)+.3*dust+.4*joint+.2*grain-.12*w1*mid*(1.-worn),.17,.93);`,
  final: /* glsl */`
    if(hgReflect>.0001){
      vec4 r=hgMap*vec4(vWp,1.); vec2 xy=r.xy/max(.001,r.w)*.5+.5;
      float safe=smoothstep(.0,.03,min(min(xy.x,xy.y),min(1.-xy.x,1.-xy.y)));
      float nv=saturate(dot(geometryNormal,geometryViewDir)), alpha=roughnessFactor*roughnessFactor, eye=length(vViewPosition);
      // the floor is not dead flat: the picture in it bends a little
      vec2 bow=vec2(apNoise(fq*.9+5.)-.5+.35*(apNoise(fq*4.1)-.5),apNoise(fq*.9+55.)-.5+.35*(apNoise(fq*4.1+9.)-.5))*.0045;
      xy+=vec2(bow.x,bow.y*2.)*vec2(1.,1.)*clamp(12./eye,.2,2.);
      // The lobe of a rough surface, as an oval on the picture: tall at a low angle, never wider than it is tall, and
      // the larger the farther the thing reflected stands from the floor. That distance differs from sample to sample,
      // so samples are spread over every size of oval, and each counts by how likely it is at its own distance (and what
      // is nearer to the floor stands in front of what is behind it).
      vec2 px=1./vec2(textureSize(hgMirror,0)), oval=vec2(mix(.26,1.,nv*nv),1.)*alpha*.83*hgLens.z; float turn=hgLens.w*fract(52.9829189*fract(dot(gl_FragCoord.xy+hgFrame*5.588238,vec2(.06711056,.00583715))));
      vec3 sum=vec3(0.); float sw2=0.;
      #ifdef HG_FINE
      if(hgLens.w>.5){
      // first a look at how near and how far the things are that this spot can show, so that no sample is spent beyond
      float g0=1., g1=.016; for(int i=0;i<5;i++){ float a=(turn+float(i)*.31)*6.2831853, s=i<1?0.:i<3?.12:.5, zm=hgLens.x*hgLens.y/(hgLens.y-(hgLens.y-hgLens.x)*textureLod(hgDepth,clamp(xy+vec2(cos(a),sin(a))*oval*s*px,vec2(.002),vec2(.998)),0.).r), g=clamp((zm-r.w)/max(zm,.01),.016,1.); g0=min(g0,g); g1=max(g1,g); }
      g0*=.42; g1*=2.1;
      for(int i=0;i<HG_TAPS;i++){ float k=(float(i)+.5+fract(turn*7.31)-.5)/float(HG_TAPS), a=(float(i)+turn)*2.3999632, s=g0*pow(g1/g0,k); vec2 o=oval*s, at=clamp(xy+vec2(cos(a),sin(a))*o*px,vec2(.002),vec2(.998));
        float zm=hgLens.x*hgLens.y/(hgLens.y-(hgLens.y-hgLens.x)*textureLod(hgDepth,at,0.).r), g=clamp((zm-r.w)/max(zm,.01),.016,1.), q=s/g;
        vec3 m=textureLod(hgMirror,at,max(0.,log2(max(o.x+.35*o.y,.5))+.1)).rgb; float w=(q*q*exp(-q*q)+1e-5)/(g*sqrt(g))/(1.+.06*max(m.r,max(m.g,m.b))); sum+=m*w; sw2+=w; }
      } else
      #endif
      // where frames are not gathered: one even blur, as noise would stay in sight. How wide goes by how far off the wall
      // is that this spot shows: close to a wall its picture is sharp, and the bright windows above stay out of it
      { float off=hlFar(hlP,reflect(-hlV,hlN)); vec2 o=oval*.5*off/(off+eye); float lod=max(0.,log2(max(o.x+.34*o.y,.5))-.1); for(int i=-2;i<=2;i++){ float w=i==0?.32:abs(i)==1?.24:.10; sum+=w*textureLod(hgMirror,clamp(xy+vec2(0.,float(i)*.62*o.y*px.y),vec2(.002),vec2(.998)),lod).rgb; sw2+=w*1.18; } }
      vec3 mirror=sum/max(sw2,.001);
      vec2 ab=material.dfg; float k=.04*ab.x+ab.y;
      // the wide part of a rough floor's mirror image looks up at the aircraft's belly from everywhere, so it goes dark there with the light
      gl_FragColor.rgb+=safe*hgReflect*(mirror*k*mix(.30,1.,min(hlSh,1.))*(1.-.75*max(joint,crack))-reflectedLight.indirectSpecular);
    }`,
};

/* ------------------------------------------------------------------ glass */
// Daylight comes in two ways. The roof sheets are ribbed plastic that glows evenly, yellowed, with dirt lying in the
// troughs. The windows are glass in steel bars: through them stand the sky and the tree line, and on them is dust.
const HASHED = /* glsl */`
  float gh( vec2 p ) { vec3 a = fract( p.xyx * vec3( .1031, .1136, .1379 ) ); a += dot( a, a.yzx + 19.19 ); return fract( ( a.x + a.y ) * a.z ); }
  float gn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( gh( i ), gh( i + vec2( 1., 0. ) ), f.x ), mix( gh( i + vec2( 0., 1. ) ), gh( i + 1. ), f.x ), f.y ); }
  float gf( vec2 p ) { return .5 * gn( p ) + .27 * gn( p * 2.03 + 7. ) + .15 * gn( p * 4.1 + 3. ) + .08 * gn( p * 8.3 ); }`;
const PLACE = 'varying vec3 gP, gN; void main() { vec4 w = modelMatrix * vec4( position, 1. ); gP = w.xyz; gN = mat3( modelMatrix ) * normal; gl_Position = projectionMatrix * viewMatrix * w; }';
// tint: the colour of the sky's light that morning, the same as in roomlight.js
export function glazing(day, cap, tint) {
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { day, cap, tint }, vertexShader: PLACE, fragmentShader: /* glsl */`
    varying vec3 gP, gN; uniform float day, cap; uniform vec3 tint; ${HASHED}
    void main() {
      vec3 n = normalize( gN ), d = normalize( gP - cameraPosition ), c;
      if ( abs( n.y ) > .7 ) {
        float w = fwidth( gP.x ), rib = .5 + .5 * cos( gP.x * 6.2831853 * 6. ) * ( 1. - smoothstep( .02, .08, w ) );
        float dirt = gf( gP.xz * vec2( 2.1, .7 ) ), lap = 1. - .35 * ( 1. - smoothstep( .015, .03 + fwidth( gP.z ), abs( fract( gP.z / 2.1 + .3 ) - .5 ) * 2.1 ) );
        c = vec3( 1.03, 1.0, .90 ) * ( .80 + .28 * gf( gP.xz * .4 ) ) * ( 1. - .38 * smoothstep( .45, .9, dirt ) * ( 1.2 - rib ) ) * ( .90 + .12 * rib ) * lap;
      } else {
        bool side = abs( n.x ) > .7; float u = side ? gP.z : gP.x, bar = side ? .965 : .895, cu = side ? ( u + 33. ) / 6. : u / 6., lu = ( fract( cu + .5 ) - .5 ) * 6.;
        float pu = lu / bar + ( side ? .5 : 0. ); vec2 id = vec2( floor( cu + .5 ) * 9. + floor( pu + .5 ), floor( gP.y * .72 ) ); float eu = ( .5 - abs( fract( pu + .5 ) - .5 ) ) * bar;
        // each pane sits a little differently in its putty, so the view jumps from one to the next
        d = normalize( d + ( vec3( gh( id ), gh( id + 5. ), gh( id + 9. ) ) - .5 ) * .035 );
        float az = atan( d.x, d.z ) * 9.; vec3 sky = mix( vec3( 1.18, 1.20, 1.22 ), vec3( .50, .72, 1.08 ), smoothstep( 0., .75, d.y ) );
        float cl = gf( d.xz / ( abs( d.y ) + .18 ) * 1.6 ); sky = mix( sky, vec3( 1.30, 1.28, 1.24 ), smoothstep( .48, .72, cl ) * smoothstep( .02, .2, d.y ) * .75 );
        float tree = .012 + .05 * gf( vec2( az * 1.4, 1. ) ) + .014 * gn( vec2( az * 21., 4. ) ), e = fwidth( d.y ) + .002;
        c = mix( mix( vec3( .20, .235, .17 ), vec3( .36, .36, .32 ), smoothstep( .0, -.10, d.y ) ), sky, smoothstep( tree - e, tree + e, d.y ) );
        float film = .16 + .30 * gf( gP.xy * vec2( 1.3, .8 ) + gP.zz * vec2( 1.3, .1 ) ) + .34 * exp( - eu * 26. ) + .18 * smoothstep( .55, .8, gn( vec2( u * 13., gP.y * .9 ) ) );
        c = mix( c, vec3( .60, .62, .60 ), clamp( film, 0., .8 ) ) * ( .92 + .10 * gh( id + 2. ) ) * .86;
      }
      gl_FragColor = vec4( min( c * day * tint, vec3( cap ) ), 1. );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  m.name = 'hangar panes'; m.userData.bake = { kind: 'pane', albedo: [0.2, 0.2, 0.2] };
  return m;
}
// the works office: two floors of rooms behind their windows, found by following the line of sight through the glass
export function officeGlass(lit) {
  const m = new THREE.ShaderMaterial({ uniforms: { lit }, vertexShader: PLACE, fragmentShader: /* glsl */`
    varying vec3 gP, gN; uniform float lit; ${HASHED}
    void main() {
      vec3 d = normalize( gP - cameraPosition ), c; float up = step( 4., gP.y ), y0 = up * 4.13, y1 = mix( 3.35, 7.6, up ), wide = mix( 4.72, 7.08, up );
      float room = floor( ( gP.x - 13.12 ) / wide ), x0 = 13.12 + room * wide, id = room + up * 7.; vec3 lo = vec3( x0, y0, 0. ), hi = vec3( x0 + wide, y1, 4.4 ), p = vec3( gP.xy, .02 );
      d.z = max( d.z, .02 ); vec3 t = ( mix( lo, hi, step( vec3( 0. ), d ) ) - p ) / ( d + vec3( 1e-5 ) ); float k = min( t.x, min( t.y, t.z ) ); vec3 q = p + d * k, l = ( q - lo ) / ( hi - lo );
      vec3 wall = mix( vec3( .52, .50, .44 ), vec3( .40, .47, .46 ), step( .5, gh( vec2( id, 3. ) ) ) ); float amb = .20 + .22 * l.y;
      if ( k == t.y ) { if ( d.y > 0. ) { vec2 g = abs( fract( vec2( l.x * wide / 2.36, l.z * 2. ) ) - .5 ); c = vec3( .5 ) * .3 + vec3( 1., .97, .88 ) * 4.5 * step( g.x, .30 ) * step( g.y, .10 ); } else c = vec3( .13, .12, .11 ) * .55; }
      else {
        float u = k == t.z ? l.x * wide : l.z * 4.4, i = floor( u / .9 ), h = gh( vec2( i, id ) ); c = wall * amb;
        if ( h > .55 ) { float top = .32 + .30 * gh( vec2( i, id + 2. ) ); vec3 cab = mix( vec3( .16, .20, .22 ), vec3( .34, .33, .30 ), gh( vec2( i, 9. ) ) ); c = mix( c, cab * amb * ( .8 + .2 * step( .06, fract( l.y * 9. ) ) ), step( l.y, top ) * step( .04, fract( u / .9 ) ) ); }
        else if ( h > .30 ) { vec2 g = abs( vec2( fract( u / .9 ) - .5, ( l.y - .56 ) * 2.2 ) ); c = mix( c, mix( vec3( .55, .54, .50 ), mix( vec3( .10, .17, .24 ), vec3( .34, .13, .09 ), step( .6, gh( vec2( i, id + 6. ) ) ) ), step( .15, g.y * ( gh( vec2( i, id + 4. ) ) > .5 ? 1. : 0. ) ) ) * amb * 1.1, step( g.x, .30 ) * step( g.y, .28 ) ); }
      }
      // a desk under the window, its lamp, and blinds let down here and there
      vec3 a = p + d * ( ( .55 - p.z ) / d.z ); float desk = step( a.y - y0, .78 ) + step( abs( a.x - x0 - wide * .3 ), .26 ) * step( a.y - y0, 1.16 ); c = mix( c, vec3( .10, .085, .07 ) * .4, min( desk, 1. ) * step( .4, gh( vec2( id, 1. ) ) ) );
      vec2 pane = vec2( floor( ( gP.x - 13.12 ) / 2.36 ), up ); float drop = gh( pane + 4. ) > .45 ? gh( pane + 8. ) * .8 : 0., v = ( y1 - gP.y ) / ( y1 - y0 - 1. );
      if ( v < drop ) { float w = fwidth( gP.y ) * 22., s = fract( gP.y * 22. ), slat = mix( .5, smoothstep( .1, .3, s ) - smoothstep( .75, .95, s ), 1. - smoothstep( .3, .9, w ) ); c = mix( c * .35, vec3( .46, .45, .41 ) * .34, .55 + .45 * slat ); }
      float graze = pow( 1. - abs( d.z ), 5. ), film = .05 + .07 * gf( gP.xy * 2.3 );
      gl_FragColor = vec4( mix( c, vec3( .30, .31, .32 ), film ) * mix( .25, 1., lit ) * .30 + graze * .12 * lit, 1. );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  m.name = 'office windows'; m.userData.bake = { kind: 0, albedo: [0.12, 0.12, 0.12] };
  return m;
}
