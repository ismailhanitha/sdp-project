const $=id=>document.getElementById(id);
/* ---------- slide navigation ---------- */
const slides=[...document.querySelectorAll('.slide')];let cur=0;
$('dots').innerHTML=slides.map((_,i)=>`<button data-go="${i}" aria-label="Slide ${i+1}"></button>`).join('');
function go(n){
 cur=Math.max(0,Math.min(slides.length-1,n));
 slides.forEach((s,i)=>{s.classList.toggle('active',i===cur);s.classList.toggle('before',i<cur);if(i===cur)s.scrollTop=0;});
 document.querySelectorAll('#dots button').forEach((d,i)=>d.classList.toggle('on',i===cur));
 document.querySelectorAll('.nav-link').forEach(l=>l.classList.toggle('on',+l.dataset.go===cur));
 $('count').textContent=(cur+1)+' / '+slides.length;
 $('prev').disabled=cur===0;$('next').disabled=cur===slides.length-1;
 $('nav').classList.remove('show');
 try{history.replaceState(null,'','#'+(cur+1));}catch(e){}
}
document.addEventListener('click',e=>{const t=e.target.closest('[data-go]');if(t)go(+t.dataset.go);});
$('prev').onclick=()=>go(cur-1);$('next').onclick=()=>go(cur+1);
document.addEventListener('keydown',e=>{
 if(['INPUT','TEXTAREA'].includes(e.target.tagName))return;
 if(['ArrowRight','PageDown'].includes(e.key))go(cur+1);
 if(['ArrowLeft','PageUp'].includes(e.key))go(cur-1);
});
let x0=null;
$('deck').addEventListener('touchstart',e=>x0=e.touches[0].clientX,{passive:true});
$('deck').addEventListener('touchend',e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>70)go(cur+(dx<0?1:-1));x0=null;});
go((parseInt(location.hash.slice(1))||1)-1);

/* ---------- digital twin simulation ---------- */
const BASE={rpm:5200,egt:780,cht:160,oilP:4.2,oilT:95,boost:1.35,vib:1.2,fuel:22};
const META={rpm:['Engine speed','rpm',0],egt:['EGT','\u00b0C',0],cht:['CHT','\u00b0C',0],oilP:['Oil pressure','bar',2],
 oilT:['Oil temperature','\u00b0C',0],boost:['Boost pressure','bar',2],vib:['Vibration','g',2],fuel:['Fuel flow','L/h',1]};
const FAULTS={
 oil:{name:'Oil pressure loss',conf:94,win:'Immediate, within 2 flight hours',act:'Land at nearest strip and inspect oil pump and filter.',eff:s=>({oilP:-2.6*s,oilT:25*s,vib:.8*s})},
 bearing:{name:'Crankshaft bearing wear',conf:91,win:'Within 18 to 25 flight hours',act:'Schedule bearing inspection. Mission may continue with monitoring.',eff:s=>({vib:3.2*s,oilT:12*s})},
 turbo:{name:'Turbocharger underboost',conf:89,win:'At next landing',act:'Reduce loiter altitude. Check wastegate and intercooler ducting after landing.',eff:s=>({boost:-.5*s,egt:60*s})},
 injector:{name:'Injector clogging, cylinder 3',conf:87,win:'At next ground check',act:'Clean or replace injector 3. Limit power to 80% until then.',eff:s=>({egt:90*s,fuel:4*s,cht:25*s})},
 sensor:{name:'EGT probe defect (engine healthy)',conf:96,win:'Next scheduled service',act:'Probe disagrees with CHT and boost. Engine is healthy, mission may proceed.',eff:s=>({})}
};
let fault=null,sev=0,tick=0,vals={...BASE};
const noise=a=>(Math.random()-.5)*a;
$('teleGrid').innerHTML=Object.keys(META).map(k=>`<div class="col-6 col-md-3"><div class="tele ok" id="t-${k}"><small>${META[k][0]}</small><div class="num"><span id="v-${k}">-</span> <small>${META[k][1]}</small></div></div></div>`).join('');
$('probs').innerHTML=Object.keys(FAULTS).map(k=>`<div class="mb-3"><div class="d-flex justify-content-between small"><span>${FAULTS[k].name.replace(' (engine healthy)','')}</span><span id="pp-${k}">2%</span></div><div class="pbar"><i id="pb-${k}"></i></div></div>`).join('');

const chart=window.Chart?new Chart($('chart'),{type:'line',data:{labels:[],datasets:[
 {label:'EGT (\u00b0C)',data:[],borderColor:'#f2a93b',tension:.3,pointRadius:0,yAxisID:'y'},
 {label:'CHT (\u00b0C)',data:[],borderColor:'#7aa7ff',tension:.3,pointRadius:0,yAxisID:'y'},
 {label:'Health',data:[],borderColor:'#4cc9b0',borderDash:[5,4],tension:.3,pointRadius:0,yAxisID:'y1'}]},
 options:{animation:false,responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:'#8da2b3'}}},
 scales:{x:{display:false},y:{min:0,max:950,ticks:{color:'#8da2b3'},grid:{color:'#1f2f3c'}},y1:{position:'right',min:0,max:100,ticks:{color:'#8da2b3'},grid:{display:false}}}}}):null;

function log(m){const d=document.createElement('div');d.textContent=new Date().toLocaleTimeString()+'  '+m;$('log').prepend(d);}
const level=h=>h>=85?['Healthy','ok']:h>=60?['Caution','warn']:['Critical','bad'];
const tint=(el,c)=>{el.style.background=`color-mix(in srgb, var(--${c}) 16%, transparent)`;el.style.color=`var(--${c})`;};

function step(){
 tick++;
 if(fault&&sev<1)sev=Math.min(1,sev+.08);
 const e=fault?FAULTS[fault].eff(sev):{},v={};
 for(const k in BASE)v[k]=BASE[k]+(e[k]||0)+noise(k==='rpm'?40:k==='egt'?6:BASE[k]*.02);
 const egtShown=(fault==='sensor'&&sev>.3)?18+noise(2):v.egt;
 vals={...v,egt:egtShown};
 const pen=Math.max(0,4.2-v.oilP)*12+Math.max(0,v.vib-1.4)*9+(fault==='sensor'?0:Math.max(0,v.egt-800)*.35)+Math.max(0,1.35-v.boost)*45+Math.max(0,v.cht-175)*.6;
 const h=Math.max(0,Math.min(100,Math.round(100-pen+noise(1.2))));
 render(h,Math.round(Math.max(0,(h-20)/80*250)),Math.round(Math.max(5,h-(100-h)*.3)*10)/10);
 if(chart){chart.data.labels.push(tick);
 chart.data.datasets[0].data.push(Math.round(egtShown));
 chart.data.datasets[1].data.push(Math.round(v.cht));
 chart.data.datasets[2].data.push(h);
 if(chart.data.labels.length>60){chart.data.labels.shift();chart.data.datasets.forEach(d=>d.data.shift());}
 chart.update();}
 if(fault&&sev>=.4&&!step.logged){step.logged=true;log('Fault classified: '+FAULTS[fault].name);}
}

function render(h,rul,rel){
 const [txt,cls]=level(h);
 $('health').textContent=h;$('gauge').style.setProperty('--p',h);$('gauge').style.setProperty('--c',`var(--${cls})`);
 $('status').textContent=txt;tint($('status'),cls);
 $('rul').textContent=rul+' h';$('rel').textContent=rel+'%';
 ['rulBox','relBox'].forEach(i=>$(i).className='tele '+cls);
 for(const k in META){
  $('v-'+k).textContent=vals[k].toFixed(META[k][2]);
  const d=Math.abs(vals[k]-BASE[k])/BASE[k];
  $('t-'+k).className='tele '+(d>.3?'bad':d>.1?'warn':'ok');
 }
 for(const k in FAULTS){
  const p=Math.round(fault===k?3+sev*92:2+Math.random()*2);
  $('pp-'+k).textContent=p+'%';
  const b=$('pb-'+k);b.style.width=p+'%';b.style.background=p>70?'var(--bad)':p>30?'var(--warn)':'var(--ok)';
 }
 const dg=$('diag'),al=$('alert');
 if(fault&&sev>=.4){
  const f=FAULTS[fault];
  dg.innerHTML=`<strong>${f.name}</strong> <span class="mute">(confidence ${f.conf}%)</span><div class="mt-2">${f.act}</div>`;
  $('win').textContent=f.win;
  if(fault==='sensor'){dg.style.borderColor='var(--ok)';al.textContent='Advisory: sensor fault';tint(al,'warn');}
  else{const c=cls==='ok'?'warn':cls;dg.style.borderColor=`var(--${c})`;al.textContent=c==='bad'?'Critical alert':'Warning';tint(al,c);}
 }else if(fault){dg.style.borderColor='var(--warn)';dg.innerHTML='<strong>Analysing deviation...</strong>';}
 else{dg.style.borderColor='var(--ok)';dg.innerHTML='<strong>No fault detected.</strong><div class="mute small mt-1">All parameters match the physics baseline. Mission can proceed.</div>';
  $('win').textContent='Next routine inspection in 250 h';al.textContent='Normal';tint(al,'ok');}
}

document.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>{
 fault=b.dataset.f;sev=0;step.logged=false;
 document.querySelectorAll('[data-f]').forEach(x=>x.classList.toggle('active',x===b));
 log('Fault injected: '+FAULTS[fault].name);
}));
$('reset').addEventListener('click',()=>{fault=null;sev=0;document.querySelectorAll('[data-f]').forEach(x=>x.classList.remove('active'));log('System reset to healthy state');});
$('cform').addEventListener('submit',e=>{e.preventDefault();$('sent').textContent='Message sent. We will reply soon.';e.target.reset();});

log('Digital twin initialised. Baseline loaded.');
step();setInterval(step,1000);