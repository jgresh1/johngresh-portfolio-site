// Shared control pivots in the airframe datum. Keep the physical grip,
// control animation, gloved hand and desktop pick point on the same axis.
import {T,vec,sin,cos,clamp} from './shape.js';
export const zone={
  pilot:[5.511,0,0],rso:[6.914,0,0],
  front:[6.123,0,1.036],back:[7.389,0,1.05],
  stick:[5.814,0,.108],pedals:[5.213,0,-.108],
  left:[5.947,-.344,.271],right:[5.947,.344,.271],
  rearL:[7.223,-.335,.258],rearR:[7.223,.335,.258]
};
export const stickPin=.067,quad=.086,quadZ=-.119,tilt=.17,seats=[6.349,7.573];
export const throwAngle=lever=>.61-1.22*lever;
// p.surf: where the flight has the surfaces, as shares of the travel drawn here. Without it (hangar, studio) they follow the stick.
export const rudderInput=p=>p.surf?clamp(p.surf.yaw,-1,1):clamp(p.air.yaw+.132*(p.yawTrim||0),-1,1);
export const elevonInput=(p,s)=>p.surf?clamp(p.surf.pitch+s*p.surf.roll,-1,1):clamp(p.air.pitch+s*p.air.roll+.146*p.trim,-1,1);
export const setStick=(o,p)=>o.rotation.set(-.266*p.air.roll,.228*p.air.pitch,0,'XYZ');
const armBase=vec(...zone.stick).add(vec(-seats[0],0,stickPin));
const consoleBase=vec(...zone.left).add(vec(-seats[0],0,0));
const leftAngle=new T.Quaternion().setFromAxisAngle(vec(1,0,0),-tilt);
export function handPose(hand,p,s){
  if(s===1){
    hand.position.copy(armBase);
    setStick(hand,p);
  }else{
    const a=throwAngle(p.engines[0].lever);
    hand.position.set(quad+.243*sin(a),-.041,quadZ+.243*cos(a)).applyQuaternion(leftAngle).add(consoleBase);
    hand.rotation.set(-tilt,.38*a,0,'XYZ');
  }
}


// These lenses stay in the same live cabin and share the same pick
// targets as the full panel. Width is a minimum for narrow viewports.
export const closeups={
  stick:[['grip','Grip',[[5.805,-.006,.571],[.252,-.052,.132],.174,29,true]]],
  panel:[
    ['attitude','Horizon',[[5.47,0,.737],[.345,-.058,.062],.205,29,true]],
    ['compass','Compass',[[5.482,0,.587],[.235,.005,.071],.213,39,true]],
    ['airdata','Airspeed',[[5.474,-.129,.658],[.296,-.046,.038],.155,51,true]],
    ['altimeter','Altimeter',[[5.475,.126,.724],[.207,-.044,.037],.173,35,true]],
    ['engine','J58',[[5.48,.243,.656],[.213,-.039,.031],.175,54,true]],
    ['lubrication','Fuel & oil',[[5.495,.245,.436],[.224,-.047,.038],.171,48,true]]
  ]
};
export const closeView=v=>v.mode==='cockpit'&&!v.rear&&closeups[v.station]?.find(a=>a[0]===v.macro)?.[2];
