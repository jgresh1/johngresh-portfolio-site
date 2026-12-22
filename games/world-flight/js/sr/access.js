// Flush covers follow the parent sheet, even at a curved nacelle seam.
// These supplementary maintenance fittings are a visual reconstruction.
// q is the distance from the centre of a cover in metres on its surface.
export const access=`
  float pencil=1.-smoothstep(.009,.024,px);
  float bedding=0.,rimPaint=0.;
  vec2 q=vec2(7.),halfSize=vec2(.142,.087);
  float curve=.024,hand=.0;
  if(body){
    if(srUV.y>0.){
      if(x>=5.403&&x<8.675){
        // The sill joint runs under the four quarter-turns and returns
        // into the rear spine. Two rows of close-pitched flush rivets.
        float l=mix(.745,.689,smoothstep(6.49,7.31,x));
        float D=(y-l)*1.27;
        float thickness=abs(D);
        float jointPixel=clamp(fwidth(D),.00006,.017);
        float seam=srFillet(thickness,.0014,jointPixel);
        float hem=srFillet(thickness-.00269,.00112,jointPixel);
        float pitch=.06476;
        float localS=mod(x-5.403+.026*step(0.,D),pitch)-pitch*.5;
        vec2 P=vec2(localS,thickness-.0122);
        float R=length(P);
        float crimp=srFillet(R-.00357,.000635,px);
        float well=srLine(R,.00277,px);
        float cap=srFillet(R-.00462,.000947,px)*smoothstep(-.004,.003,P.y+.28*P.x);
        float peen=srFillet(R-.00268,.000537,px);
        float centre=srFillet(R,.00333,px);
        float zone=smoothstep(5.402,5.455,x)*(1.-smoothstep(8.471,8.672,x));
        land=max(land,zone*.969*seam);
        lip=mix(lip,hem,zone*max(hem,seam));
        fastener+=zone*pencil*(1.05*crimp+.217*well);
        rim+=zone*pencil*(.72*cap+.534*peen+.372*well);
        rough-=zone*pencil*(.128*well+.091*cap);
        relief+=zone*pencil*(.000097*cap-.00019*crimp+.000136*centre-.00049*seam+.000103*hem);
        bedding=.176*exp(-thickness*39.)*zone;
      }else if(x>12.05&&x<29.34){
        if(x<13.518){q=vec2(x-12.791,(y-.586)*1.32);halfSize=vec2(.284,.156);hand=1.;}
        else if(x<14.995){q=vec2(x-14.298,(y-.727)*1.27);halfSize=vec2(.227,.109);}
        else if(x<16.47){q=vec2(x-15.562,(y-.556)*1.33);halfSize=vec2(.188,.107);hand=1.;}
        else if(x<25.88){
          q=vec2(x-21.536,(y-.548)*1.32);halfSize=vec2(.095);curve=.095;
        }else if(x<28.812){q=vec2(x-27.303,(y-.638)*1.338);halfSize=vec2(.193,.127);}
      }
    }else{
      // Belly, maintenance points at the keel and around the wheel wells.
      if(x<8.13){
        q=vec2(x-6.215,y-.376);halfSize=vec2(.39,.238);hand=1.;
      }else if(x<22.03&&x>10.932){
        float centre=x<12.042?11.485:x<13.518?12.916:x<14.995?14.413:x<16.47?15.82:x<18.315?17.83:x<20.16?19.716:21.504;
        float r=step(16.47,centre);
        q=vec2(x-centre,y-(r>.5?.683:.254));
        halfSize=mix(vec2(.382,.143),vec2(.116),r);curve=mix(.035,.116,r);hand=1.-r;
      }else if(x>23.252&&x<28.244){
        q=vec2(x-(x<25.?24.324:26.281),y-.552);
        halfSize=vec2(.298,.161);hand=1.;
      }
    }
  }else if(pod&&x<8.822&&x>.32){
    float arc=abs(srUV.y);
    if(arc>1.53){
      if(x<1.206){q=vec2(x-.94,arc-2.064);halfSize=vec2(.099);curve=.099;}
      else if(x<3.961){
        q=vec2(x-2.841,arc-1.759);halfSize=vec2(.227,.148);hand=1.;
      }else{
        float station=x<5.26?4.64:x<6.5?6.198:x<7.752?7.165:8.429;
        q=vec2(x-station,arc-(x<6.5?2.386:2.631));halfSize=vec2(.186,.149);
      }
    }else if(x<2.11){q=vec2(x-1.868,arc-1.232);halfSize=vec2(.123,.117);}
    else if(x<3.91){q=vec2(x-2.816,arc-1.212);halfSize=vec2(.204,.133);hand=1.;}
    else if(x<7.75){
      float station=x<5.26?4.682:x<6.5?5.882:7.341;
      float delta=arc-(x<6.5?1.218:.676);
      q=vec2(x-station,delta);halfSize=vec2(.132,.112);
      if(x>5.26&&x<6.5){halfSize=vec2(.089);curve=.089;}
    }else{q=vec2(x-8.29,arc-.703);halfSize=vec2(.227,.111);}
  }
  if(max(abs(q.x),abs(q.y))<.48){
    bool circular=curve>=min(halfSize.x,halfSize.y)-.0001;
    float sd=circular?length(q)-curve:srRound(q,halfSize,curve);
    float w=clamp(fwidth(sd),.00003,.07);
    float mask=1.-smoothstep(-w,w,sd);
    float cut=srFillet(sd,.001947,w);
    float scrape=srFillet(sd+.004,.0012,w);
    float bell=srLine(abs(sd+.011),.001,w);
    float slant=clamp(.511+dot(normalize(q+.000001),vec2(.536,.249)),.0,1.);
    vec2 strips=abs(q)-halfSize+.018;
    vec2 period=(halfSize-.018)/max(vec2(1.),round((halfSize-.018)/.091));
    vec2 mpos=abs(mod(q+.5*period,period)-.5*period);
    vec2 d=abs(strips.x)<abs(strips.y)?vec2(strips.x,mpos.y):vec2(mpos.x,strips.y);
    if(circular){
      float angle=atan(q.y,q.x);
      d=vec2(abs(mod(angle+.392699,.785398)-.392699)*curve,sd+.018);
    }
    float rr=length(d);
    float screw=srLine(rr,.0049,px);
    float circle=srFillet(rr-.00483,.000857,px);
    float slot=srFillet(d.x+.42*d.y,.000595,px)*srLine(rr,.00381,px);
    float bolts=mask*pencil;
    fastener+=bolts*(.836*circle+.62*slot+.124*screw);
    rim+=bolts*(.42*screw+.48*srLine(abs(rr-.006),.00074,px)*slant);
    float catchD=srRound(q,vec2(.047,.017),.007);
    float pocket=hand*srLine(max(.0,catchD+.002),.002,px);
    float handle=hand*srLine(max(.0,srRound(q-vec2(0.,.006),vec2(.037,.006),.004)),.00094,px);
    land+=cut*.951;lip+=scrape*(.48+.63*slant);
    rimPaint=.13*bell+.34*handle;
    bedding=.158*exp(-abs(sd)*58.)+.52*pocket-.077*mask;
    relief+=.00087*mask-.0013*cut+.00034*scrape;
    relief+=bolts*(.000216*screw-.00026*circle-.00043*slot)-.0019*pocket+.0012*handle;
    rough+=.041*mask-.106*handle;
  }
`;
