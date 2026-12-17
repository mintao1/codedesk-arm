import {makeStage} from './scene.js';
import {initPhysics,plan,execute,parseWorld} from './physics.js';
const $=id=>document.getElementById(id);
const defaults={offset:-10, friction:.48, zone:150, fixed:false};
let w={...defaults},stage,p,run,executed,mode,t=0,playing=false,speed=1,busy=false,prev=0;
const setText=(id,s)=>$(id).textContent=s;
const progress=el=>el.style.setProperty('--progress',(el.value-el.min)/(el.max-el.min)*100+'%');
function setBusy(text){
 busy=!!text;$('busy').hidden=!busy;setText('busy',text);
 document.querySelectorAll('button,input').forEach(b=>b.disabled=busy);
 $('run').disabled=busy||!p?.best;
}
async function api(route){
 const scene=parseWorld(w);
 await new Promise(done=>{let fired=false;const go=()=>{if(!fired){fired=true;done()}};requestAnimationFrame(go);setTimeout(go,60)});
 return route==='plan'?plan(scene):execute(scene)
}
function fail(e){
 console.error(e);setBusy('');setText('decision','仿真失败 · '+e.message+'。刷新页面可重新开始。');
 $('decision').className='warn';$('run').disabled=true
}
function select(r,kind,auto){
 run=r;mode=kind;
 const best=p.best===r.id;
 $('viewlabel').className=r.ok?'':'bad';
 setText('mode',kind+' · '+r.name);
 document.querySelectorAll('#list button').forEach(b=>{
   b.classList.toggle('chosen',b.dataset.id===r.id);b.setAttribute('aria-pressed',b.dataset.id===r.id)
 });
 const first=Object.values(r.reasons)[0];
 $('mark').hidden=first===undefined;
 if(first!==undefined)$('mark').style.left=first/r.duration*100+'%';
 setText('peak',r.peak.toFixed(1)+'°');setText('drift',r.drift.toFixed(1)+' mm');setText('duration',r.duration.toFixed(2)+' s');
 $('peak').className=r.peak>5?'bad':'';$('drift').className=r.drift>15?'bad':'';
 $('decision').className=!r.ok?'warn':'';
 let notes=first!==undefined?first.toFixed(2)+' s · '+Object.keys(r.reasons)[0]+'。':'';
 if(mode==='执行复测'){
   const pred=p.runs.find(a=>a.id===r.id);
   notes+='摩擦系数 '+w.friction.toFixed(2)+' → '+r.friction.toFixed(3)+'，峰值倾角 '+pred.peak.toFixed(2)+'° → '+r.peak.toFixed(2)+'°。'+(r.ok?'复测通过。':'本轮未通过。')
 }else if(!p.best){
   notes+='当前四种方案均未通过。'+(w.fixed?'解除「杯子留在原位」后可重新推演。':'请调整实验参数。')
 }else if(!best){
   notes+='推荐「'+p.runs.find(a=>a.id===p.best).name+'」，'+(r.ok?'移杯距离更短或用时更少。':'点击方案查看预演。')
 }else if(r.dest){
   notes='先把杯子移至'+(r.id==='left'?'左侧':'前方')+'，再向右抽书。'+(r.id==='left'&&w.zone?'前方落点进入相机禁放区。':'优先选择移杯距离较短的方案。')
 }else notes='杯子倾角和意外偏移在阈值内，可直接取书。';
 setText('decision',notes);
 $('seek').max=r.frames.length-1;seek(0);play(auto)
}
function show(){
 setText('engine','MuJoCo '+p.version+' · 浏览器内');
 setText('count',p.runs.filter(r=>r.ok).length+' / 4 可行');
 $('list').replaceChildren();
 p.runs.forEach((r,i)=>{
   const b=document.createElement('button');b.dataset.id=r.id;
   b.innerHTML='<span class="num">0'+(i+1)+'</span><span><b>'+r.name+'</b><small>峰值 '+r.peak.toFixed(1)+'° · '+r.duration.toFixed(2)+' s</small></span><em class="'+(r.ok?'':'fail')+'">'+(r.id===p.best?'推荐':r.ok?'可行':'未通过')+'</em>';
   b.title=Object.keys(r.reasons).join(' / ')||'满足当前约束';
   b.onclick=()=>select(r,'方案预演',true);$('list').append(b)
 });
 stage.paint(w.zone);$('zonelegend').hidden=!w.zone;
 select(p.runs.find(r=>r.id===p.best)||p.runs[0],'方案预演',false)
}
async function compute(){
 play(false);setBusy('MuJoCo 正在推演四种方案…');
 try {p=await api('plan');executed=null;show();setBusy('')}
 catch(e){fail(e)}
}
$('run').onclick=async()=>{
 play(false);setBusy('使用变化后的摩擦系数重新执行…');
 try{executed=await api('execute');select(executed,'执行复测',true);setBusy('')}
 catch(e){fail(e)}
};
function seek(s){
 t=Math.min(run.duration,Math.max(0,s));const idx=Math.min(run.frames.length-1,Math.round(t*run.fps));
 const f=run.frames[idx];stage.update(f);
 $('seek').value=idx;progress($('seek'));
 setText('phase',t>=run.duration?'回放结束':run.phases.filter(a=>a[0]<=t).at(-1)[1]);
 setText('clock',t.toFixed(2)+' / '+run.duration.toFixed(2)+' s');
 setText('angle',f[12].toFixed(1)+'°');$('angle').className=f[12]>5?'bad':''
}
function play(on){
 playing=on;prev=performance.now();
 $('play').innerHTML='<svg><use href="#ic-'+(on?'pause':'play')+'"/></svg>'
}
function tick(now){
 if(playing&&run){
   seek(t+Math.max(0,Math.min((now-prev)/1000,.1))*speed);
   if(t>=run.duration)play(false)
 }
 prev=now;stage.render();requestAnimationFrame(tick)
}
$('play').onclick=()=>{if(!run)return;if(t>=run.duration)seek(0);play(!playing)};
$('seek').oninput=()=>{play(false);seek($('seek').value/run.fps)};
$('speed').onclick=()=>{speed=({1:.5,.5:.25,.25:2,2:1})[speed];setText('speed',speed+'×')};
for(const id of ['orbit','top'])$(id).onclick=()=>{
  stage.camera(id==='top');for(const el of ['orbit','top'])$(el).className=id===el?'active':''
};
for(const id of ['zone','fixed'])$(id).onchange=()=>{
 w.zone=$('zone').checked?150:0;w.fixed=$('fixed').checked;compute()
};
$('reset').onclick=()=>{
 w={...defaults};speed=1;setText('speed','1×');$('fixed').checked=false;$('zone').checked=true;
 $('orbit').click();compute()
};
function describe(){
 progress($('offset'));progress($('friction'));setText('mm',$('offset').value+' mm');setText('mu',Number($('friction').value).toFixed(2))
}
$('settings').onclick=()=>{
 play(false);$('offset').value=w.offset;$('friction').value=w.friction;describe();$('config').showModal()
};
$('offset').oninput=$('friction').oninput=describe;
$('params').onsubmit=e=>{
 e.preventDefault();w.offset=+$('offset').value;w.friction=+$('friction').value;
 $('config').close();compute()
};
$('world').onclick=()=>{
 if(!p)return;play(false);
 setText('meta','初始偏移 '+w.offset+' mm  ·  摩擦系数 '+w.friction+'  ·  禁放半径 '+w.zone+' mm  ·  '+(w.fixed?'原位限制 2 mm / 2°':'允许移杯')+'  ·  最大倾角 5°');
 setText('xml',p.xml);$('model').showModal()
};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('save').onclick=()=>{
 const blob=new Blob([JSON.stringify({...p,executed,frameFields:'cupX_mm cupY_mm cupZ_mm qw qx qy qz bookX_mm toolX_mm toolY_mm toolZ_mm gap_mm tilt_deg cupTravel_mm'})],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='CodeDesk-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
};
try{
 stage=makeStage($('stage'));requestAnimationFrame(tick);
 setBusy('正在加载物理引擎…');
 initPhysics(q=>setBusy(q<1?'正在下载物理引擎 '+Math.round(q*100)+'%':'正在启动物理引擎…')).then(compute).catch(fail)
}catch(e){console.error(e);setText('busy','无法启动三维视图。请启用浏览器 WebGL 2，或用 Chrome 打开。')}
