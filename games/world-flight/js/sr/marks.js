import {el,glyph,put,rpm,celsius,pct} from '../lab/instrumentation.js';
import {through} from '../lab/fingers.js';
import {vec,clamp,nacelle,sides,hinge,wingZ} from './shape.js';
import {elevonInput} from './pose.js';
import {fields} from './systems.js';
import {inspectionPoint,wingCell} from './wet.js';
import {bays} from './fuel.js';
import {adsPoint} from './drive.js';
import {faceX} from './installation.js';

const at=(node,x,y)=>node.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
const mass=x=>Math.round(x).toLocaleString('en-US')+' kg';
const names={cockpit:'Pilot’s seat',rso:'Rear cockpit',cutaway:'Open cutaway',engine:'Inspect engine',gear:'Inspect gear',sensors:'Inspect cameras',
  oil:'Inspect lubrication',ports:'Turn aft selector',inlet:'Add inlet',section:'Section view',core:'Isolate rotor',flow:'Follow air',power:'Power controls',fuel:'Trace fuel',electrical:'Trace wiring',
  hydraulics:'Trace lines',air:'Trace air',structure:'Show structure',tank:'Select tank',airdata:'Air data',services:'Systems controls',
  outletSkin:'Outside',dumpTest:'Toggle flow test',refuel:'Operate hatch',chute:'Operate chute',deploy:'Cycle gear',explode:'Explode',camera:'Run cameras',align:'Track stars',shell:'Fit casing',full:'Show aircraft'};

function components(p,v){
  const list=[],s=v.side,index=v.mode==='engine'?v.unit:+(s===1),e=p.engines[index],near=sides[index];
  const tag=(key,name,xyz,side,width,note,live,action,dir=[-.242,s,.298],center=xyz)=>{
    list.push({key,name,pt:vec(...xyz),side,pose:[center,dir,width,26],note,live,action});
  };
  const speed=()=>e.phase+' · '+rpm(e);
  const spike=()=>`M ${p.air.mach.toFixed(2)} · ${Math.round(e.spike*660.4)} mm aft`;
  const draw=()=>p.bus.toFixed(1)+' V · '+Math.round(p.amps)+' A';
  const temp=()=>celsius(e.egt)+' · '+Math.round(e.thrust/100)/10+' kN';
  const cap=()=>mass(p.fuel)+' · CG '+p.cg.toFixed(2)+' m';
  const flight=()=>`Mach ${p.air.mach.toFixed(2)} · ${Math.round(p.air.alt).toLocaleString('en-US')} m`;
  const state=()=>p.gear>.999?'Down and locked':p.gear<.001?'Stowed':pct(p.gear)+' extended';
  const tracker=()=>p.sw.align&&p.powered?p.alignment>.99?'Tracking':'Aligning · '+pct(p.alignment):'Standby';
  const film=()=>p.photos+' frames · '+(p.sw.image&&p.powered?'Scanning':'Standby');
  const hyd=()=>Math.round(p.hyd)+' psi · '+celsius(e.oil);
  const drive=()=>tag('drive','Accessory drive',adsPoint(near,3.23,.83,-.164),1,1.945,
    'A flexible shaft from the engine turns this gearbox ahead of the J58. It drives two hydraulic pumps, the fuel circulation pump and the generator through a constant-speed drive. Its oil supply is separate.',
    ()=>rpm(e)+' · '+celsius(e.lube.adsTemp)+' drive oil','power',[.366,-s,.354],adsPoint(near,3.287,.735,-.111));
  const obc=()=>tag('camera','Optical bar camera',[3.24,.26*s,-.041],1,2.942,'A rotating lens scans across the flight path. Follow the film from one magazine to the other.',film,v.bay?'camera':'sensors',[-.314,s,-.312]);
  const star=()=>tag('tracker','Star tracker',[9.221,0,.752],-1,1.493,'The astro-inertial navigator measures star directions through the dorsal window to correct drift.',tracker,v.bay?'align':'rso',[-.519,s,.759]);
  const cabin=()=>tag('pilot','Flight deck',[5.951,s*.271,.92],-1,2.267,'The forward cockpit houses the flight controls. The reconnaissance systems officer sits behind the pilot.',flight,'cockpit',[-.648,s,.446]);
  const port=()=>tag('refuelling','Refuelling port',[11.99,0,.983],-1,2.176,'The front-hinged cover drops into the fuselage to form a trough. Follow the fuel line from the receiver to the tanks.',cap,v.mode==='cutaway'?'fuel':'refuel',[-.621,s*.58,1]);
  const inlet=()=>tag('spike','Moving spike',nacelle(near,-.307,0,0),-1,4.792,'Above Mach 1.6 the spike moves aft to position the shock system. Watch it travel as you change airspeed.',spike,'airdata',[-.989,s,.184],nacelle(near,.174));
  const wheel=()=>tag('gear','Landing gear',[22.641,s*2.484,-1.664*p.gear],1,3.998,'Each main leg folds three wheels inward into a bay below the wing. The nose pair retracts forward.',state,'gear',[.62,s,-.326],[22.641,s*2.14,-.89]);
  const turbo=()=>tag('j58','J58 turbojet',nacelle(near,5.739,.316*s),1,8.719,'The engines sit inside separate nacelles. Select this one to open the case, expose the shaft and follow the air path.',speed,'engine',[.022,s,.215],nacelle(near,6.732));
  const main=()=>tag('cells','JP-7 tanks',[15.526,.98*s,.251],-1,5.721,'Fuel fills sealed spaces in the structure and absorbs heat. Transfer changes the balance along the aircraft.',cap,'fuel');
  const current=()=>tag('battery','Battery bay',[8.557,.661*s,.127],-1,1.939,'Ground power, batteries and the two generators feed the electrical buses. Switch loads on to see the current change.',draw,'electrical',[.218,s,.317]);
  const compressor=()=>tag('compressor','Compressor',local(.688,.186*s,.17),-1,2.191,'Nine compressor stages on one shaft raise the inlet pressure. The fourth stage also feeds six external bypass tubes.',speed,v.section===2?'shell':'core',[-.331,s,.224]);
  const local=(x,y,z)=>v.install?nacelle(near,x+faceX,y,z):[x,y,z];
  if(v.bay==='gear'){
    const y=v.gear===1?-2.474:v.gear===2?2.474:0,x=v.gear?22.644:10.43;
    tag('strut','Trunnion',[x,y,.08],-1,1.493,'A pivot supports the pressure strut. Follow the jack as the doors open and the leg rotates.',state,'deploy',[.76,s,-.47]);
    if(p.gear>.889)tag('tyre',v.gear?'Main wheels':'Nose wheels',[x,y,-1.664],1,1.974,'Tyres and hubs separate along the axle in the exploded view. Toe brakes slow the wheels during the roll test.',()=>celsius(p.tireHeat)+' · '+Math.round(p.wheelSpeed*3.6)+' km/h','explode',[-.77,s,-.032]);
  }else if(v.bay==='sensors'){
    if(!v.sensor){
      obc();
      tag('film','Take-up reel',[3.978,s*.205,.021],-1,.948,'The take-up magazine advances as the camera exposes each frame. Camera power is available at the rear console.',film,'rso');
    }else if(v.sensor===1)star();
    else tag('oblique','Oblique camera',[10.24,.861*s,-.287],-1,1.946,'These side-looking assemblies illustrate a paired camera fit in the chines. Sensor packages varied by mission.',film,'rso',[-.723,s,-.826]);
  }else if(v.mode==='exterior'){
    cabin();inlet();wheel();
    tag('tail','Brake chute',[29.353,0,.89],-1,4.774,'The deployment doors open on the spine behind the last fuel cell. A trailing parachute adds drag on the landing roll.',()=>p.chute>.984?'Deployed':p.chute<.01?'Packed':'In transit','chute',[.836,s,.689]);
    port();
    tag('nozzle','Ejector',nacelle(near,10.842,.666*s),1,4.918,'The primary nozzle sits inside an air-fed ejector. The outer flaps change angle as the aircraft accelerates.',temp,'engine',[1.375,s,.368]);
    tag('nose','Optical nose',[3.19,.233*s,-.181],1,3.197,'The removable nose housed different payloads. Here a panoramic camera looks through a ventral window.',film,'sensors',[-.192,s,-.639]);
  }else if(v.mode==='cutaway'){
    if(v.route==='fuel'){
      const notes=[
        'The forward auxiliary cell transfers fuel into No. 1.',
        'Four boost pumps supply the left and right manifolds. Each can be overridden from the right console.',
        'Two pumps feed the left engine. A pair of quantity probes sits between perforated anti-surge diaphragms.',
        'A large central cell and integral wing spaces supply the left manifold.',
        'Four pumps serve both sides. The manual crossfeed valve can join the two manifolds.',
        'The aft fuselage tank supplies the right manifold and takes part in balance transfers.',
        'The forward pair of wing cells transfers fuel aft into No. 6B.',
        'Fuel from both sides drains into a common sump in the tail to supply the right engine.'
      ];
      const active=wingCell(v);
      for(const [i,f]of fields.entries()){
        if(active>=0&&active!==i)continue;
        const anchor=[f.x,(i>5?2.422:.472)*s,i>5?.169:.262];
        if(i===active){
          const [x,y,z]=inspectionPoint(i,bays[i],s);
          anchor.splice(0,3,x-.186,y-.081*s,z-.004);
        }
        tag('tank'+i,'Tank '+f.name,anchor,i%2?1:-1,i===0?2.748:4.362,
          notes[i]+' Select it to follow the quantity on the pilot’s gauge.',
          ()=>mass(p.tanks[i])+' · '+pct(p.tanks[i]/f.max),'tank',i>5?[.11,s,1.311]:[-.314,s,.24]);
      }
      tag('dump','Dump mast',[32.731,0,.582],-1,.586,'The two fuel manifolds join a single discharge line under the aft sump. The mast exits at the tip of the tail cone. Its internal bends are reconstructed.',()=>v.dumpTest?'Dry test · flowing':'Valves closed','outletSkin',[.464,s,.247],[32.523,0,.582]);
      tag('valve','Discharge valve',[28.19,1.114*s,.053],1,.542,'An electrically operated valve serves each manifold. The yellow index turns as the example valves open. Flow test leaves the actual tanks alone.',()=>v.dumpTest?'Dry test · open':'Closed','dumpTest',[.18,s,-.168],[28.145,s*1.044,.09]);
      tag('sump','Sump',[29.571,.185*s,.238],-1,1.728,'Two boost pumps in the aft sump deliver fuel from the wing tanks to the right manifold.',()=>[p.boost.boost61,p.boost.boost62].filter(Boolean).length+' of 2 running','services',[1.131,s,.241]);
      tag('pumps','Boost pumps',[16.759,-.328,-.251],1,1.455,'Individual pumps run automatically. Switch on power and the feed circuits to see which are active. Green rings show the pumps that are running.',()=>Object.values(p.boost).filter(Boolean).length+' of 16 running','services',[-.441,-1,-.076],[16.945,-.31,-.184]);
    }else if(v.route==='power'){
      current();star();drive();
      tag('alternator','AC generator',adsPoint(near,2.886,.799,.133),1,.874,'The constant-speed drive between the generator and accessory gearbox compensates for changes in engine speed. Toggle this generator in the engine controls to take it off the bus.',()=>p.sw.master&&p.sw['gen'+index]&&e.n>.42?'Online · '+draw():'Generator offline','power',[-.245,-s,.176]);
      tag('supply','Distribution',[6.43,s*.662,.127],1,2.073,'Breakers and harnesses distribute power to both crew stations and the mission equipment.',draw,'services');
    }else if(v.route==='air'){
      tag('cooling','Heat exchanger',[12.906,s*1.224,-.103],-1,2.489,'The cooling loop removes heat from the equipment. JP-7 acts as a heat sink before reaching the engines.',()=>celsius(p.cabin)+' cabin · '+celsius(p.fuelHeat)+' fuel','services');
      tag('dewar','Crew oxygen',[7.306,-.765,.022],1,2.168,'Three 10-litre oxygen converters sit beside the rear cockpit. Select Standby oxygen in Systems to draw from the reserve.',()=>p.lox.map(x=>x.toFixed(2)).join(' / ')+' L','services',[-.474,-1,.167]);
      tag('nitrogen','Nitrogen',[9.963,.217*s,.341],-1,2.641,'Two 106-litre flasks sit in the nosewheel well. A third holds 50 litres in the forward left chine. The gas flows through heat exchangers in tanks 1 and 4.',()=>p.ln2.map(x=>x.toFixed(1)).join(' / ')+' L','services',[-.453,s,-.327]);
      tag('reserve','Forward flask',[5.655,-.723,-.053],-1,1.77,'The smaller nitrogen supply supplements the pair in the nosewheel well.',()=>p.ln2[2].toFixed(1)+' L','services',[-.196,-1,.277]);
      tag('vent','Tank vent',[14.934,0,1.024],1,4.262,'The vent line connects the fuel compartments. Watch the pressure change with fuel use and altitude.',()=>p.tankPSI.toFixed(2)+' psi above ambient','services',[-.314,s,.421]);
    }else if(v.route==='hydraulic'){
      drive();
      tag('tandem','Pump pair',adsPoint(near,2.97,.788,-.202),1,1.024,
        'The '+(s<0?'left unit powers A and L':'right unit powers B and R')+'. Follow the two pressure lines to the control and utility manifolds.',
        ()=>Math.round(e.surfaceP)+' psi controls · '+Math.round(e.pressure)+' psi utility','power',[-.355,-s,-.353]);
      tag('manifold','Hydraulic manifold',[24.582,s*1.347,.133],-1,2.294,'Two simulated pump circuits supply the control actuators and undercarriage. Turn pumps off individually to check redundancy.',hyd,'services');
      tag('actuator','Elevon drive',[hinge(2.409)-.522,s*2.409,wingZ(hinge(2.409),2.409,0)-.032],1,2.721,'The elevons combine pitch and roll inputs. Move the controls to compare each side.',()=>Math.round(p.surfaces)+' psi','airdata');
    }else if(v.route==='linkage'){
      const travel=value=>Math.round(value*100)+'%';
      const move=()=>travel(p.air.pitch)+' pitch · '+travel(p.air.roll)+' roll';
      const pair=()=>travel(elevonInput(p,-1))+' left · '+travel(elevonInput(p,1))+' right';
      tag('column','Pilot controls',[5.814,0,.191],-1,1.726,'Stick motion drives the pitch and roll tension regulators. Pedal pushrods operate the rudder loops.',move,'airdata',[.342,s,.191],[5.658,0,.017]);
      tag('cables','Control cables',[13.308,s*.578,.732],1,1.411,'Pairs of tensioned cables run aft. Look for the moving turnbuckles between the guides. Cable locations and sizes are reconstructed.',move,'airdata',[-.182,s,.514],[13.303,.669*s,.651]);
      tag('mixer','Elevon mixer',[29.567,s*.157,.587],-1,1.346,'Quadrants above the mixer receive the two stick inputs. The mixer adds trim and combines pitch and roll into one command for each side.',pair,'services',[.437,s,1.081],[29.484,0,.498]);
      tag('relay','Elevon relay',[27.972,s*1.826,.211],1,2.148,'A spring-loaded cartridge in the inner wing transmits the inboard command to the outboard elevon. Follow the silver links towards the actuators.',pair,'airdata',[-.294,s,1.051]);
      tag('fin','Rudder loop',[25.714,s*3.15,.195],-1,1.886,'A separate closed cable loop on each side drives an input beside the nacelle. The yaw servo turns the fin above it.',()=>travel(p.air.yaw)+' pedal travel','airdata',[-.937,-s,.592],[25.857,s*3.361,.504]);
    }else if(v.route==='structure'){
      tag('spar','Wing structure',[19.41,s*2.782,.174],1,6.992,'Spars span the wing box. Lightening holes reduce mass along the ribs and webs.',()=>celsius(p.skin)+' skin','full');
      tag('frames','Ring frames',[12.032,s*1.362,.421],-1,3.583,'Circumferential frames and longitudinal stiffeners carry the outer skin around the integral tanks.',cap,'full');
    }else{
      obc();cabin();current();main();if(!v.hideWing)turbo();else wheel();
      tag('hydraulic','Hydraulics',[24.71,s*1.438,.085],-1,4.325,'Actuators connect to the control surfaces behind the main gear bays.',hyd,'hydraulics',[.241,s,.938]);
      tag('cooling','Cooling',[13.17,s*1.163,-.069],1,3.52,'Fuel and air lines meet the heat exchangers behind the forward equipment bays.',()=>celsius(p.cabin)+' cabin','air');
      tag('ribs','Airframe',[28.122,s*.724,.319],1,4.291,'Look along the interlocking frames and ribs beneath the black titanium panels.',()=>celsius(p.skin)+' skin','structure');
    }
  }else if(v.mode==='engine'&&v.oiling){
    const o=e.lube,pressure=()=>Math.round(e.oilP)+' psi · '+celsius(e.oil);
    const dir=[.25,.671,-1];
    tag('hotTank','Oil tank',[1.283,.168,-.766],1,.941,'The hot tank sits on the lower right of each compressor case. It holds 6.7 US gallons and is normally filled to 5.15. The warning comes on below 2.25 gallons in the tank.',
      ()=>o.tank.toFixed(2)+' US gal'+(o.low?' · LOW':' · In tank'),'power',dir);
    tag('oilPump','Oil pump',[1.857,.157,-.724],-1,.562,'Gravity feeds the main pump. Follow the amber supply to the filter. The teal line carries scavenged oil back to the tank, where air separates from the oil.',pressure,'power',[.064,.437,-1]);
    tag('filter','Filter',[2.137,.161,-.725],1,.558,'The filter traps debris. Restrict the filter while running and watch the red bypass carry oil around the element.',
      ()=>o.relief>.05?'Bypass '+pct(o.relief):o.blocked?'Restricted':'Clear','power',[.19,.485,-1]);
    tag('cooler','Fuel–oil cooler',[2.499,.166,-.729],-1,.759,'JP-7 absorbs heat from the oil before it reaches the bearings. Fuel above the cooler capacity takes a separate path.',
      ()=>celsius(e.oil)+' oil · '+celsius(p.fuelHeat)+' fuel','power',dir);
    tag('jets','Bearing jets',[2.692,.086,-.179],-1,.818,'The screen ahead of each jet protects the rolling elements. The cage rotates with the balls as oil returns to the collector.',
      pressure,'power',[-.155,1,-.668],[2.67,.04,-.086]);
    tag('return','Scavenge',[3.598,.069,-.591],1,1.419,'Return pumps clear the bearing chambers. Watch the tank quantity recover as the rotor coasts down.',
      ()=>o.line.toFixed(2)+' US gal in circulation','power',[.966,1,-.343],[3.486,.012,-.192]);
  }else if(v.mode==='engine'&&!v.explode){
    if(v.install){
      inlet();
      if(v.section===1){
        tag('gates','Inlet bypass',nacelle(near,1.418,.618*-s,.29),1,3.966,
          'A rotating ring opens the forward ports to balance inlet flow. The pilot can select Closed, A, B or Open for the aft ports near the compressor.',
          ()=>pct(e.door)+' forward · '+pct(e.aft)+' aft','ports',[-.334,s,.266],nacelle(near,2.427));
      }
    }
    if(v.section===2||v.section===1)compressor();
    else if(!v.install)tag('fan','Inlet guide vanes',local(.141,.435*s,.102),-1,2.23,'Look down the axis to distinguish stationary vanes from the rotating compressor.',speed,'inlet',[-1,.114*s,.104]);
    if(!v.section){
      tag('duct','Bypass tubes',local(1.494,.683*s,.067),1,2.138,'Six ducts carry some fourth-stage air around the hot core to the afterburner at high speed.',()=>pct(e.bleed)+' bypass demand','flow');
      tag('gearbox','Lubrication',local(1.284,.168,-.755),1,1.834,'The pump supplies oil through a filter and a fuel-cooled heat exchanger. Inspect the supply and scavenge circuits.',()=>Math.round(e.oilP)+' psi · '+celsius(e.oil),'oil',[.441,.517,-1]);
    }
    if(v.section===1)tag('flame','Combustors',local(2.27,s*.238,.082),1,1.896,'Eight perforated liners contain the flames. Watch the light-off sequence and fuel demand change with throttle.',()=>celsius(e.egt)+' · '+e.flow.toFixed(2)+' kg/s','flow',[.11,s,.194]);
    if(v.section!==0)tag('turbine','Turbine',local(3.013,.214*s,.062),-1,1.292,'Two turbine stages drive the same shaft as the nine compressor stages.',speed,v.section===2?'section':'core',[.397,s,.197]);
    if(v.section===2)tag('shaft','Shaft',local(2.047,0,0),1,1.918,'The shaft passes through the centre of the combustion section. Supports and bearings locate the single rotating assembly.',()=>Math.round(e.oilP)+' psi oil','section');
    if(v.section!==2){
      tag('burner','Afterburner',local(4.311,s*(v.section?.215:.612),.127),-1,3.026,'Additional fuel burns aft of the turbine. Advance the throttle past 81% with ignition and afterburner enabled.',()=>pct(e.ab)+' reheat · '+e.shots+' TEB shots',v.section?'power':'section',[.284,s,.286]);
      tag('exhaust','Primary nozzle',local(5.783,s*.316,-.036),1,2.327,'Linked flaps vary the throat area. Look through the flameholders towards the turbine tail cone.',temp,'power',[1.32,s*.324,.174]);
    }
  }
  return list;
}
export function annotations(inst,st,p,v,rig,action){
  const box=el('labels'),detail=el('detail'),guides=el('guides');
  let pins=[],selected=null,points=[];
  const clip=vec(),world=vec();
  function dismiss(){
    if(!selected)return;
    selected=null;detail.hidden=true;box.hidden=false;rig.margins();
  }
  function select(o){
    if(!o)return;
    selected=o;box.hidden=true;detail.hidden=false;
    detail.innerHTML='<button aria-label="Dismiss" data-cmd="dismiss">'+glyph('close')+'</button><h3>'+o.name+'</h3><p>'+o.note+'</p><output></output><button data-cmd="part">'+names[o.action]+glyph('arrow')+'</button>';
    v.spin=false;rig.home(false,o.pose);action('focused');
  }
  function rebuild(){
    dismiss();box.hidden=false;box.replaceChildren();guides.replaceChildren();pins=[];points=[];
    if(v.mode==='cockpit'){
      const scope=t=>t.view===v.station||v.station==='seat'&&t.view!=='pedals'||v.station==='panel'&&t.view==='stick';
      points=inst.parts.pit.controls.items.filter(t=>t.rear===v.rear&&scope(t)).map(t=>{
        const dot=document.createElement('span');dot.className='dot';guides.append(dot);
        return {...t,dot,visible:false};
      });
    }else if(v.labels&&!v.axis){
      pins=components(p,v).map(o=>{
        const line=document.createElement('div'),marker=document.createElement('span'),label=document.createElement('button');
        line.className='leader';marker.className='anchor';label.className='pin';label.textContent=o.name;
        label.onclick=()=>select(o);through(label,st.renderer.domElement);box.append(line,marker,label);return {...o,label,line,marker};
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
        world.setFromMatrixPosition(t.center.matrixWorld);
        clip.copy(world).project(st.cam);
        t.x=(.5+.5*clip.x)*w;t.y=(.5-.5*clip.y)*h;
        t.r2=clamp(t.size*unit/world.distanceTo(st.cam.position),w<600?13:9,65)**2;
        t.visible=clip.z<1&&clip.z>-1&&t.x>3&&t.x<w-3&&t.y>2&&t.y<h-8;
        if(v.guide||v.hint){
          t.dot.classList.toggle('target',t.k===v.hint);
          t.dot.hidden=!t.visible||!v.guide&&t.k!==v.hint;
          if(t.visible){
            at(t.dot,t.x,t.y);t.dot.classList.toggle('live',!!p.sw[t.k]);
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
  return {focus:key=>select(pins.find(t=>t.key===key)),get pins(){return pins},rebuild,place,pick,dismiss,live(){if(selected)put(detail.querySelector('output'),selected.live())},
    get selection(){return selected},get items(){return points}};
}
