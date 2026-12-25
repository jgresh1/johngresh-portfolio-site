import {el,glyph,put,ltr,rpm,celsius,deg} from './instrumentation.js';
import {positionOf} from './controls.js';
import {vec} from './metal.js';
import {through} from './fingers.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const at=(node,x,y)=>{node.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)'};

function components(air,p,v){
  const ad=p.twin;
  const data=[];
  function item(name,coord,side,width,note,live,action,dir=[-.26,-1,.226]){
    data.push({name,pt:vec(...coord),side,width,note,live,action,dir});
  }
  const fuel=(i)=>()=>ltr(p.tanks[i])+' / '+ltr(p.spec.capacity[i]);
  const power=()=>p.bus.toFixed(1)+' V   ·   '+p.amps.toFixed(1)+' A';
  const shaft=i=>()=>rpm(p.engines[i])+'   ·   '+celsius(p.engines[i].egt);
  const crew=()=>Math.round(p.air.speed*3.6)+' km/h   ·   '+Math.round(p.air.alt)+' m';
  const pivot=()=>deg(p.skew)+'   ·   '+(p.skewMoving?'In motion':'Stationary');
  if(v.mode==='engine'){
    const i=v.unit,e=p.engines[i],m=air.parts.engines[i],{x,y,z}=m.root.position;
    const a=(t,r,h)=>[x+t*m.L,y+r*m.R,z+h*m.R];
    const w=m.L;
    if(v.explode){
      item('Diffuser',a(.324,1.81+.84*Math.sin(.74),.84*Math.cos(.74)),-1,w*.432,
        'Stationary passages around the impeller turn the air toward the burner and slow it to increase its pressure.',
        ()=>e.pressure.toFixed(2)+' ∶ 1','section',[-.59,-.652,.783]);
      item('Rotating group',a(.284,-.075,.528),1,w*.81,
        'The casing is split here for illustration. The compressor and turbine wheels remain connected by their common shaft.',
        shaft(i),'core',[-.26,-.34,1]);
      item('Turbine wheel',a(.776,.004,.482),-1,w*.435,
        'The turbine blades extract energy from the hot gas to turn the compressor and the accessory drive.',
        shaft(i),'core',[.528,-.09,1]);
      item(ad?'Reverse-flow liner':'Burner liner',a(.563,-1.81-.72*Math.sin(.74),.72*Math.cos(.74)),1,w*.526,
        'Perforations in the liner admit air to sustain combustion and cool the gas before it reaches the turbine.',
        ()=>e.flow.toFixed(1)+' kg/h   ·   '+celsius(e.egt),'flow',[.092,.66,.93]);
      return data;
    }
    if(v.section===2){
      const bearing=()=>e.oil.toFixed(2)+' bar   ·   '+celsius(e.oilT);
      item('Drive armature',a(.093,-.126,.061),1,w*.233,
        'Copper windings sit inside the forward electrical machine. The simulated drive turns with the reduction gear.',
        ()=>e.start?'Starter engaged':e.generating?'Generating':power(),'power',[-.466,-1,.21]);
      item('Impeller',a(.293,-.398,.461),-1,w*.491,
        'The impeller accelerates air radially. The fixed diffuser around the tips converts velocity to pressure.',
        ()=>rpm(e)+'   ·   '+e.pressure.toFixed(2)+' ∶ 1','section',[-.741,-1,.283]);
      item('Front bearing',a(ad?.392:.39,-.097,-.032),1,w*.167,
        'The cage carries the rolling elements around the forward race. Its motion comes from the same shaft as the compressor.',
        bearing,'section',[.55,-1,.19]);
      if(ad)item('Shaft',a(.514,-.069,.004),-1,w*.349,
        'A single spool joins the compressor and the hot turbine. Stop the engine and switch off Slow spin to examine it at rest.',
        shaft(i),'section');
      else item('Fuel slinger',a(.51,-.188,.208),-1,w*.315,
        'Fuel passes from a stationary supply to the spinning distributor. Its radial ports spray fuel into the annular chamber.',
        ()=>e.flow.toFixed(1)+' kg/h   ·   '+rpm(e),'flow',[-.467,-1,.249]);
      item('Rear bearing',a(ad?.667:.66,-.092,-.028),1,w*.157,
        'The rear bearing supports the shaft just ahead of the turbine. Lubrication follows the engine speed.',
        bearing,'section',[-.49,-1,.16]);
      item('Turbine wheel',a(.778,-.389,.324),-1,w*.399,
        'Expanding gas drives the turbine wheel. The shaft turns the compressor at the same speed.',
        shaft(i),'section',[.61,-1,.18]);
      return data;
    }
    item('Compressor',a(.276,v.section?-.4:-.78,.42),-1,w*.584,'The centrifugal impeller throws incoming air out to the diffuser. It shares one shaft with the turbine.',()=>rpm(e)+'   ·   '+e.pressure.toFixed(2)+' ∶ 1','section',[-.56,-1,.094]);
    item(ad?'Reverse-flow burner':'Annular burner',a(.534,v.section?.473:-.789,.573),-1,w*.6,ad?
      'Compressed air turns back through the annular liner. The cut exposes the injector ring and the return path into the turbine.':
      'A shaft-driven slinger distributes fuel around the annular chamber. Cooling air enters through the perforated liner.',
      ()=>e.flow.toFixed(1)+' kg/h   ·   '+celsius(e.egt),'flow');
    item('Turbine',a(.782,v.section?-.257:-.621,-.284),1,w*.474,'Hot gas turns this wheel. The turbine supplies the power to drive the compressor at the other end of the shaft.',shaft(i),'core',[.473,-1,.136]);
    item('Jet nozzle',a(.967,v.section?.219:-.39,.11),-1,w*.529,'Gas expands out through the nozzle around the central fairing. The aircraft’s tailpipe attaches here.',()=>Math.round(e.thrust)+' N   ·   '+celsius(e.egt),'outlet',[1,-.691,.263]);
    if(v.section===0)item('Accessories',a(.171,-.695,-.245),1,w*.59,'External lines carry fuel and lubricant between the accessory drive, bearings and fuel delivery system.',()=>e.oil.toFixed(2)+' bar   ·   '+celsius(e.oilT),'power',[-.67,-1,.3]);
  }else if(v.mode==='cutaway'){
    item(ad?'Air data boom':'Pitot tube',ad?[-.379,0,.167]:[-.402,0,1.247],-1,ad?.681:.522,
      ad?'Two vanes sense incidence and sideslip. The probe carries pressure signals to the flight instruments.':
        'Trace the pitot and static lines to see how the pressure difference moves the airspeed needle.',
      ()=>(p.ports.speed*3.6).toFixed(1)+' km/h   ·   '+(p.ports.static/100).toFixed(1)+' hPa','ports',[-.29,-1,.403]);
    if(ad){
      item('Electrical bay',[3.919,-.134,.584],-1,1.17,'A 24-volt battery feeds the bus before the engine-driven generators come online.',power,'electric');
      item('Forward tank',[4.767,-.233,.522],1,2.38,'The forward 40 US gallon cell feeds the left pod. The equalizer connects it to the smaller aft cell.',fuel(0),'fuel');
      item('Wing pivot',[6.16,0,.824],-1,1.63,'Two electric drives turn the bearing through 60°. Pull either drive breaker to see the change in sweep rate.',pivot,'drive',[-.14,-.638,1.31]);
      item('TRS 18',[6.417,-.762,.47],1,2.094,'Two small turbojets have independent starters, fuel pumps and generators. Select one for an isolated cutaway.',shaft(0),'engine',[-.285,-1,.051]);
      item('Aft tank',[7.252,-.211,.601],-1,2.28,'The 32 US gallon aft cell supplies the right engine through its own feed and return lines.',fuel(1),'fuel');
      item('Control runs',[9.202,-.082,.631],1,2.56,'Mechanical cables transmit pilot inputs to the tail. Use Airframe to move the rudder and elevators.',()=>Math.round(p.air.yaw*100)+'% rudder','controls');
    }else{
      item('Electrical bay',[.593,-.081,1.256],-1,.944,'The battery, distribution lines and radio sit ahead of the instrument panel in this reconstruction.',power,'electric');
      item('Air intake',[1.991,-.445,1.128],1,1.8,'Two inlet passages follow the cockpit walls and merge at the compressor inlet.',()=>p.engines[0].pressure.toFixed(2)+' ∶ 1','air',[-.855,-1,.524]);
      item('Fuel tank',[2.553,-.174,1.362],-1,1.471,'A strapped tank aft of the seat feeds the Palas through a valve and pump. Its capacity is estimated.',fuel(0),'fuel');
      item('Palas',[3.51,-.176,1.216],1,2.007,'A centrifugal compressor, annular combustor and single axial turbine fit between the wing roots.',shaft(0),'engine');
      item('Fin structure',[4.338,-.039,1.889],-1,2.03,'Light timber frames and longitudinal stringers carry the fin skin. The rudder is linked to the pedals.',()=>Math.round(p.air.yaw*100)+'% rudder','controls');
    }
  }else if(v.mode==='exterior'){
    item('Cockpit',ad?[3.08,-.201,.68]:[1.882,-.20,1.57],-1,ad?2.189:1.727,'Select the panel to operate the switches. Both side consoles are accessible from the cockpit.',crew,'cockpit');
    if(ad){
      item('Oblique wing',[6.16,0,1.002],-1,3.665,'A single wing pivots on the fuselage. Inspect the powered mechanism beneath its center.',pivot,'cutaway',[-.351,-.845,1.06]);
      item('Engine pod',[5.887,-.781,.432],1,2.063,'The pod houses a Microturbo TRS 18. Look into the inlet or open the engine separately.',shaft(0),'engine',[-1,-.328,.186]);
    }else{
      item('Delta wing',[2.91,-1.462,1.176],1,3.928,'Open the aircraft to examine the wooden ribs, spars, control rods and twin inlet ducts.',()=>p.sw.brake?'Speed brake selected':'Wood structure','cutaway');
      item('Tailpipe',[4.594,0,1.202],-1,1.083,'The short jet pipe connects the Palas with the outlet at the tail.',shaft(0),'engine',[1,-.124,.112]);
    }
  }
  return data;
}
// Frame the installed mechanism from the cut side with the wing on, and
// look into the rim from starboard when the wing has been lifted away.
export function pivotPose(hideWing,covered=false){
  if(covered&&!hideWing)return {at:[6.152,.056,.784],dir:[-.723,1,-.203],width:1.126,height:.54,angle:14};
  return hideWing?
    {at:[6.16,0,.796],dir:[-.285,1,.241],width:.934,height:.456,angle:15}:
    {at:[6.16,0,.687],dir:[-.318,-1,.118],width:1.34,height:.769,angle:21};
}
export function annotations(air,st,p,v,rig,action){
  const box=el('labels'),detail=el('detail'),guides=el('guides');
  let pins=[],selected=null,points=[];
  const clip=vec(),world=vec();
  function dismiss(){
    if(!selected)return;
    selected=null;detail.hidden=true;box.hidden=false;
  }
  function select(o){
    selected=o;box.hidden=true;detail.hidden=false;
    const pivot=v.mode==='cutaway'&&p.twin&&o.action==='drive';
    const names={drive:'Operate wing',engine:'Inspect engine',core:'Reveal core',section:'Section view',outlet:'Exhaust view',
      flow:'Show flow',power:'Engine controls',cutaway:'Cutaway',cockpit:'Cockpit',electric:'Trace wiring',controls:'Trace controls',air:'Trace airflow',fuel:'Trace fuel',ports:'Trace lines'};
    detail.innerHTML='<button aria-label="Dismiss" data-cmd="dismiss">'+glyph('close')+'</button><h3>'+o.name+'</h3><p>'+o.note+'</p><output></output><button data-cmd="part">'+names[o.action]+glyph('arrow')+'</button>';
    v.spin=false;
    if(pivot)rig.home(false,'pivot',pivotPose(v.hideWing));
    else rig.home(false,'component',{at:o.pt,dir:o.dir,width:o.width,height:o.width*.657,angle:25});
    action('focused');
  }
  function rebuild(){
    dismiss();box.hidden=false;box.replaceChildren();guides.replaceChildren();pins=[];points=[];
    if(v.mode==='cockpit'){
      // The column, trim and trigger are also in reach below the gauges.
      points=air.panel.targets.filter(t=>v.station===t.zone||
        (v.station==='seat'&&t.zone!=='pedals')||(v.station==='panel'&&t.zone==='seat')).map(t=>{
        const dot=document.createElement('span');dot.className='dot';guides.append(dot);return {...t,dot,visible:false};
      });
    }else if(v.labels&&!v.axis&&!v.bay){
      pins=components(air,p,v).map(o=>{
        const line=document.createElement('div'),marker=document.createElement('span'),label=document.createElement('button');
        line.className='leader';marker.className='anchor';label.className='pin';label.textContent=o.name;
        label.onclick=()=>select(o);through(label,st.renderer.domElement);box.append(line,marker,label);
        return {...o,label,line,marker};
      });
      for(const o of pins){o.w=o.label.offsetWidth;o.h=o.label.offsetHeight}
    }
  }
  function place(){
    const [w,h]=[st.renderer.domElement.clientWidth,st.renderer.domElement.clientHeight];
    guides.hidden=!v.guide&&!v.hint;
    if(v.mode==='cockpit'){
      const unit=h/(2*Math.tan(st.cam.fov*Math.PI/360));
      for(const t of points){
        world.copy(t.at);
        if(t.pivot)world.applyMatrix4(t.pivot.matrixWorld);
        clip.copy(world).project(st.cam);
        t.x=(.5+.5*clip.x)*w;t.y=(.5-.5*clip.y)*h;
        t.r2=clamp(t.r*unit/world.distanceTo(st.cam.position),w<600?12:8,62)**2;
        t.visible=clip.z<1&&clip.z>-1&&t.x>3&&t.x<w-3&&t.y>2&&t.y<h-8;
        if(v.guide||v.hint){
          t.dot.classList.toggle('target',t.id===v.hint);
          t.dot.hidden=!t.visible||!v.guide&&t.id!==v.hint;
          if(t.visible){
            at(t.dot,t.x,t.y);t.dot.classList.toggle('live',!!positionOf(p,t.id));
          }
        }
      }
      return;
    }
    if(!pins.length||selected)return;
    box.hidden=v.mode==='engine'&&Math.abs(v.spread-Number(v.explode))>.015;
    if(box.hidden)return;
    const compact=w<650,occupied=[],origin=el('room').getBoundingClientRect();
    // The engine readout grows with the RPM digits, and the toolbar can
    // move below the model. Reserve the actual bounds in this viewport.
    for(const id of ['heading','status','top','lens','controls']){
      const node=el(id);
      if(node.hidden||node.classList.contains('close'))continue;
      const r=node.getBoundingClientRect();
      if(r.width&&r.height)occupied.push({x:r.left-origin.left,y:r.top-origin.top,w:r.width,h:r.height});
    }
    const cx=w/2,cy=h/2;
    const high=compact?66:46;
    const low=el('bottom').getBoundingClientRect().top-origin.top-10;
    for(const o of pins){
      clip.copy(o.pt).project(st.cam);
      const x=(clip.x+1)*cx,y=(1-clip.y)*cy;
      let hidden=clip.z>1||clip.z< -1||x<4||x>w-4||y<4||y>low;
      let rx,ry;
      if(!hidden){
        const dist=Math.min(compact?83:162,Math.max(59,h*.169));
        const xTarget=cx+(x-cx)*(compact?1.27:1.17);
        let best=Infinity;
        for(const dy of [0,1,-1,2,-2,3])for(const dx of [0,-1,1,-2,2]){
          let a=clamp(xTarget-o.w/2+dx*(o.w*.675+4),10,w-o.w-10),b=clamp(y+o.side*dist+dy*(o.h+8)-o.h*.5,high,low-o.h);
          if(Math.hypot(a+o.w/2-x,b+o.h/2-y)<42)continue;
          if(occupied.some(r=>a<r.x+r.w+7&&a+o.w+7>r.x&&b<r.y+r.h+7&&b+o.h+7>r.y))continue;
          const score=dx*dx+dy*dy*1.3;
          if(score<best){rx=a;ry=b;best=score}
        }
        hidden=best===Infinity;
      }
      o.marker.hidden=o.label.hidden=o.line.hidden=hidden;if(hidden)continue;
      occupied.push({x:rx,y:ry,w:o.w,h:o.h});
      const dx=rx+o.w*.5-x,dy=ry+o.h*.5-y;
      o.line.style.transform='translate('+x+'px,'+y+'px) rotate('+Math.atan2(dy,dx)+'rad) scaleX('+Math.hypot(dx,dy)+')';
      at(o.marker,x,y);at(o.label,rx,ry);
    }
  }
  function pick(x,y){
    let best=1,hit=null;
    for(const t of points){
      if(!t.visible)continue;
      const n=((t.x-x)**2+(t.y-y)**2)/t.r2;
      if(n<best){best=n;hit=t}
    }
    return hit;
  }
  return {rebuild,place,pick,dismiss,live(){if(selected)put(detail.querySelector('output'),selected.live())},
    get selection(){return selected},get items(){return points}};
}
