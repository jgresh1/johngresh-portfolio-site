const paths={
 plane:'M12 2c-1 0-1.8 1-1.8 2.4V9l-8 5v2l8-2.3v4L7 20v1.6l5-1 5 1V20l-3.2-2.3v-4l8 2.3v-2l-8-5V4.4C13.8 3 13 2 12 2Z',
 layers:'m2 7 10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5',
 dial:'M4.8 20a10 10 0 1 1 14.4 0Zm7.2-14v2m-6 4H4m16 0h-2m-7.4 2.4L17 8l-3.9 8a1.6 1.6 0 1 1-2.5-1.6Z',
 fan:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-7.45 0a2.55 2.55 0 1 1-5.1 0 2.55 2.55 0 1 1 5.1 0ZM12 9.45Q8 5 15 2.5M9.8 10.8Q4 11 5 5.1M9.75 13.2Q6 17 2.15 14m9.85.55Q16 19 9 21.5m5.2-8.3Q20 13 19 19m-4.75-8.25Q18 7 21.85 10',
 fly:'m2 10 20-8-8 20-3-9Zm9 3L22 2',
 silent:'M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5',
 sound:'M3 9h4l5-4v14l-5-4H3Zm13 0q3 3 0 6m3-9q6 6 0 12',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.45',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 controls:'M3 5h3m4 0h11M3 12h11m4 0h3M3 19h5m4 0h9M10 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',close:'m6 6 12 12M6 18 18 6',
 center:'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3m13-4a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 orbit:'M8 18c-8-2-7-8-1-10m6-1c11 0 12 11 3 11m-3-11 3-3m-3 3 3 3M8 18l-4 1m4-1-2-3',
 tag:'M3 3h9l9 9-9 9-9-9Zm4 4h.5',
 cut:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM12 3v18m0-10 8-7m-8 13 9-8m-6 12 6-6',
 trace:'M2 18h3q3 0 3-3V9q0-3 3-3h2m-2 12h3q3 0 3-3V9q0-3 3-3h2',
 arrow:'M3 12h18m-7-7 7 7-7 7',back:'M21 12H3m7-7-7 7 7 7',
 person:'M17 7A5 5 0 1 1 7 7a5 5 0 1 1 10 0Zm-14 14a9 7 0 0 1 18 0Z',
};
export const glyph=key=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';
export const el=id=>document.getElementById(id);
export const put=(node,text)=>{if(node&&node.textContent!==String(text))node.textContent=text};
export const flag=(node,b)=>{const value=String(!!b);if(node?.getAttribute('aria-pressed')!==value)node?.setAttribute('aria-pressed',value)};
export const on=(cmd,b)=>flag(document.querySelector('[data-cmd="'+cmd+'"]'),b);
export const button=(cmd,name,state,icon)=>'<button data-cmd="'+cmd+'"'+(state==null?'':' aria-pressed="'+!!state+'"')+'>'+(icon?glyph(icon):'')+'<span>'+name+'</span></button>';
export const rpm=e=>Math.round(e.rpm).toLocaleString('en-US')+' rpm';
export const ltr=n=>n.toFixed(1)+' L';
export const celsius=n=>Math.round(n)+' °C';
export const deg=x=>Math.round(x*60)+'°';
export const pct=n=>Math.round(n*100)+'%';
export const range=(key,label,lo=0,hi=100,step=1)=>'<label class="range"><span>'+label+'<output data-number="'+key+'"></output></span><input type="range" aria-label="'+label+'" data-range="'+key+'" min="'+lo+'" max="'+hi+'" step="'+step+'"></label>';

export function setup(ad){
  for(const b of document.querySelectorAll('[data-glyph]'))b.insertAdjacentHTML('afterbegin',glyph(b.dataset.glyph));
  const [brand,series,title,nation,type,year]=ad?['NASA','AD-1','AD-1','United States','Oblique wing','1979']:['Payen','Pa. 49','Katy','France','Delta wing','1954'];
  const name=brand+' '+title;
  document.title=name+' · World Flight';
  for(const [i,t] of Object.entries({brand,series:ad?'Dryden':series,title,nation,type,year,loadName:name,about:name}))put(el(i),t);
  const info=ad?
    'NASA used this experimental aircraft to study an oblique wing. Follow the two geared drives below the bearing, then watch the right wing move forward as the left moves back. Each pod has its own fuel circuit.':
    'Roland Payen’s small wooden delta surrounds a single Turbomeca Palas. Follow the two shoulder inlets around the cockpit to the compressor and look inside the annular burner at the fuel slinger.';
  const refs=ad?
    '<a href="https://www.nasa.gov/wp-content/uploads/2015/04/ThinkingObliquely-ebook.pdf#page=227" target="_blank" rel="noopener">NASA · Thinking Obliquely</a> · <a href="https://ntrs.nasa.gov/citations/19800024830" target="_blank" rel="noopener">NASA flight tests</a> · <a href="https://minijets.org/en/100-150/microturbo-trs-18/" target="_blank" rel="noopener">TRS 18</a>':
    '<a href="https://www.museeairespace.fr/aller-plus-haut/collections/payen-pa-49-katy/" target="_blank" rel="noopener">Musée de l’Air et de l’Espace</a> · <a href="https://minijets.org/fr/150-300/turbomeca-palas/payen-pa-49/" target="_blank" rel="noopener">Payen Pa. 49</a> · <a href="https://minijets.org/fr/150-300/turbomeca-palas/" target="_blank" rel="noopener">Turbomeca Palas</a> · <a href="https://commons.wikimedia.org/wiki/File:Turbomeca_Palas_cutaway_(MAA)-1.JPG" target="_blank" rel="noopener">Museum section</a>';
  el('notes').innerHTML='<p>'+info+'</p><h3>Explore</h3><p>Drag to orbit. Pinch or scroll to zoom. Use two fingers or Shift and drag to pan. Select a label to move closer. R returns to the main view.</p>'+
    '<h3>Look inside</h3><p>Choose a view with 1–4. In Cutaway, drag the Slice slider across the aircraft or use Trace to follow a circuit. Choose Air data and then Gauges to test the instruments. Open Gear to examine a wheel and test the brakes.</p>'+
    '<p>In Engine, try Section with Flow to follow the gas path. Explode opens both halves of the casing around the shaft. Turn off Slow spin to see a stopped engine at rest.</p>'+
    '<h3>Operate</h3><p>In the hangar, choose Cockpit and then Cold start. This resets the aircraft. Follow the gold ring or click the instruction to find the next switch. When the engine reaches idle, click the completion message to look inside.</p>'+
    '<p>Click switches in Cockpit or open Controls. Drag levers up and down. Right-click a knob to decrease its setting. K opens Controls in the hangar. During flight, K holds the aircraft for inspection. Press K again to resume with your changes.</p>'+
    '<h3>Model notes</h3><p>Component locations, instrument responses and engine dynamics are reconstructed estimates. Slow spin, section cuts and exploded views are visual aids. The traces illustrate how the systems connect. '+
    (ad?'The game retains its optional flap control.':'The 140 L fuel load and lift-away canopy view are illustrative.')+
    '</p><small>'+refs+'</small>';
}

export function soundBank(){
  let context=null,master,voices=[],on=false;
  function tone(n,hz,gain,kind='sine'){
    const osc=context.createOscillator(),vol=context.createGain();
    osc.type=kind;osc.frequency.value=hz;vol.gain.value=gain;
    osc.connect(vol);vol.connect(n);osc.start();
    return {osc,vol};
  }
  function toggle(p){
    if(!context){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return false;
      context=new AC();master=context.createGain();master.gain.value=0;master.connect(context.destination);
      const size=context.sampleRate*2,noise=context.createBuffer(1,size,context.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<size;i++)samples[i]=2*Math.random()-1;
      voices=p.engines.map((_,i)=>{
        const pan=context.createStereoPanner();pan.pan.value=p.twin?(i?.45:-.45):0;pan.connect(master);
        const vent=context.createBufferSource(),filter=context.createBiquadFilter(),flow=context.createGain();
        vent.buffer=noise;vent.loop=true;filter.type='lowpass';filter.Q.value=.67;
        vent.connect(filter);filter.connect(flow);flow.connect(pan);flow.gain.value=0;vent.start(0,.42*i);
        return {pan,flow,filter,base:tone(pan,80,0),tip:tone(pan,240,0),starter:tone(pan,110,0,'triangle')};
      });
    }
    if(context.state==='suspended')context.resume();
    on=!on;master.gain.setTargetAtTime(on?.4:0,context.currentTime,.033);return on;
  }
  function update(p,muted){
    if(!on||!context)return;
    const t=context.currentTime,set=(x,v)=>x.setTargetAtTime(v,t,.065);
    set(master.gain,muted?0:.4);
    voices.forEach(({base,tip,starter,filter,flow},i)=>{
      const e=p.engines[i],x=e.n,r=e.rpm/60;
      set(flow.gain,x*(e.lit?.66:.14));set(filter.frequency,214+1950*x);
      set(base.osc.frequency,64+r*.29);set(base.vol.gain,x*.047);
      set(tip.osc.frequency,240+r*2.1);set(tip.vol.gain,x*.025);
      set(starter.osc.frequency,85+x*890);set(starter.vol.gain,e.start?.038:0);
    });
  }
  function click(){
    if(!on)return;
    const {osc,vol}=tone(master,691,.05,'triangle');
    vol.gain.exponentialRampToValueAtTime(.0001,context.currentTime+.048);osc.stop(context.currentTime+.056);
  }
  return {toggle,update,click,close:()=>context?.close()};
}
