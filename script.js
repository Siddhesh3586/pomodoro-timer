(function(){
"use strict";
var KEY="pomodoro-focus-v1";
var CIRC=892;
var $=function(id){return document.getElementById(id)};
var reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;

var defaults={
  settings:{focus:25,short:5,long:15,cycle:4,autoBreak:false,autoFocus:false,sound:true,tick:false,goal:8},
  tasks:[],activeTaskId:null,history:{},log:[],distractions:[],theme:"light"
};
var state=load();
function load(){
  try{
    var raw=localStorage.getItem(KEY);
    if(!raw)return JSON.parse(JSON.stringify(defaults));
    var parsed=JSON.parse(raw);
    var merged=JSON.parse(JSON.stringify(defaults));
    Object.keys(parsed).forEach(function(k){merged[k]=parsed[k]});
    merged.settings=Object.assign({},defaults.settings,parsed.settings||{});
    return merged;
  }catch(e){return JSON.parse(JSON.stringify(defaults))}
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function todayKey(d){d=d||new Date();
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function clamp(v,min,max){v=parseInt(v,10);if(isNaN(v))return min;return Math.min(max,Math.max(min,v))}

/* ---------- timer core ---------- */
var mode="focus",running=false,endsAt=0,timerId=null,cycleDone=0,lastWholeSec=-1;
var totalSec=state.settings.focus*60,remainingSec=totalSec;
var MODE_NAMES={focus:"Focus",short:"Short break",long:"Long break"};

function durationFor(m){return state.settings[m]*60}
function setMode(m,keepCycle){
  stopTimer();
  mode=m;totalSec=durationFor(m);remainingSec=totalSec;lastWholeSec=-1;
  document.documentElement.setAttribute("data-mode",m);
  document.querySelectorAll(".mode-tab").forEach(function(t){
    var on=t.getAttribute("data-mode")===m;
    t.classList.toggle("active",on);t.setAttribute("aria-selected",on?"true":"false");
  });
  $("breatheBox").hidden=!(m!=="focus");
  if(!keepCycle&&m==="focus"){/* cycle dots stay until long break finishes */}
  renderTimer();renderCycle();
}
function startTimer(){
  if(running)return;
  running=true;endsAt=Date.now()+remainingSec*1000;lastWholeSec=-1;
  ensureAudio();
  timerId=setInterval(tick,200);tick();
  renderTimer();
}
function pauseTimer(){
  if(!running)return;
  remainingSec=Math.max(0,(endsAt-Date.now())/1000);
  stopTimer();renderTimer();
}
function stopTimer(){running=false;if(timerId){clearInterval(timerId);timerId=null}}
function tick(){
  remainingSec=Math.max(0,(endsAt-Date.now())/1000);
  var whole=Math.ceil(remainingSec);
  if(state.settings.tick&&state.settings.sound&&whole<=5&&whole>0&&whole!==lastWholeSec)beep(880,.06,.04);
  lastWholeSec=whole;
  if(remainingSec<=0){completeSession();return}
  renderTimer();
}
function fmt(sec){
  sec=Math.max(0,Math.ceil(sec));
  var m=Math.floor(sec/60),s=sec%60;
  if(m>=60)return Math.floor(m/60)+":"+String(m%60).padStart(2,"0")+":"+String(s).padStart(2,"0");
  return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
}
function renderTimer(){
  $("clock").textContent=fmt(remainingSec);
  $("clock").classList.toggle("pulse",running&&remainingSec<=10);
  var frac=totalSec>0?remainingSec/totalSec:0;
  $("ringProg").style.strokeDashoffset=String(CIRC*(1-frac));
  var angle=(1-frac)*Math.PI*2-Math.PI/2;
  var dot=$("ringDot");
  dot.setAttribute("cx",String(160+142*Math.cos(angle)));
  dot.setAttribute("cy",String(160+142*Math.sin(angle)));
  var label;
  if(mode==="focus")label=running?"Focusing — phone down":(remainingSec<totalSec?"Paused — breathe, then resume":"Ready to focus");
  else label=running?(mode==="long"?"Long break — properly rest":"Short break — look away"):"Break ready when you are";
  $("modeLabel").textContent=label;
  var btn=$("startBtn");
  btn.textContent=running?"⏸ Pause":(remainingSec<totalSec?"▶ Resume":"▶ Start "+(mode==="focus"?"focus":"break"));
  document.title=(running||remainingSec<totalSec?"("+fmt(remainingSec)+") ":"")+MODE_NAMES[mode]+" · Pomodoro Focus Timer";
  renderActiveTask();
}
function renderCycle(){
  var wrap=$("cycleDots");wrap.innerHTML="";
  for(var i=0;i<state.settings.cycle;i++){
    var d=document.createElement("i");
    if(i<cycleDone)d.className="done";
    wrap.appendChild(d);
  }
  wrap.setAttribute("aria-label",cycleDone+" of "+state.settings.cycle+" focus sessions in this cycle");
}
function completeSession(){
  stopTimer();remainingSec=0;renderTimer();
  var finished=mode;
  chime();notify(finished);
  if(finished==="focus"){
    var mins=Math.max(1,Math.round(totalSec/60));
    var key=todayKey();
    if(!state.history[key])state.history[key]={sessions:0,minutes:0};
    state.history[key].sessions++;state.history[key].minutes+=mins;
    var task=activeTask();
    if(task){task.donePoms=(task.donePoms||0)+1;
      if(task.donePoms>=task.est&&!task.completed){task.completed=true;toast("Task complete: "+task.title+" 🎉")}}
    state.log.unshift({at:Date.now(),minutes:mins,task:task?task.title:"Untitled focus"});
    state.log=state.log.slice(0,30);
    cycleDone++;
    save();renderAll();
    var next=cycleDone>=state.settings.cycle?"long":"short";
    toast(next==="long"?"Cycle done! Time for a long break 🌿":"Tomato banked 🍅 Take a short break.");
    setMode(next,true);
    if(state.settings.autoBreak)startTimer();
  }else{
    if(finished==="long")cycleDone=0;
    toast("Break over — back to it, one tomato at a time 🍅");
    setMode("focus",true);
    if(state.settings.autoFocus)startTimer();
  }
  renderCycle();
}
function skip(){
  stopTimer();
  if(mode==="focus"){
    var next=cycleDone>=state.settings.cycle?"long":"short";
    toast("Skipped — no tomato banked for that one.");
    setMode(next,true);
  }else{
    if(mode==="long")cycleDone=0;
    setMode("focus",true);
  }
  renderCycle();
}
function adjust(minutes){
  var delta=minutes*60;
  remainingSec=Math.max(5,remainingSec+delta);
  totalSec=Math.max(remainingSec,totalSec+delta);
  if(running)endsAt=Date.now()+remainingSec*1000;
  renderTimer();
}

/* ---------- sound + notifications ---------- */
var audioCtx=null;
function ensureAudio(){
  if(!audioCtx){try{audioCtx=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}
  if(audioCtx&&audioCtx.state==="suspended")audioCtx.resume();
}
function beep(freq,dur,vol,delay){
  if(!state.settings.sound)return;
  ensureAudio();if(!audioCtx)return;
  var t=audioCtx.currentTime+(delay||0);
  var osc=audioCtx.createOscillator(),gain=audioCtx.createGain();
  osc.type="sine";osc.frequency.value=freq;
  gain.gain.setValueAtTime(0.0001,t);
  gain.gain.exponentialRampToValueAtTime(vol||.12,t+.02);
  gain.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  osc.connect(gain);gain.connect(audioCtx.destination);
  osc.start(t);osc.stop(t+dur+.05);
}
function chime(){beep(659,.5,.12,0);beep(784,.5,.12,.18);beep(1047,.8,.13,.36)}
function notify(finished){
  if(!("Notification" in window)||Notification.permission!=="granted")return;
  try{new Notification(finished==="focus"?"Focus session done 🍅":"Break over 🍅",
    {body:finished==="focus"?"Stand up, stretch, look at something far away.":"Ready for the next tomato?"})}catch(e){}
}
function renderNotifyBtn(){
  var b=$("notifyBtn");
  if(!("Notification" in window)){b.textContent="Notifications not supported";b.disabled=true;return}
  b.textContent=Notification.permission==="granted"?"Notifications on ✓":
    Notification.permission==="denied"?"Notifications blocked in browser":"Enable notifications";
}

/* ---------- tasks ---------- */
function activeTask(){
  return state.tasks.filter(function(t){return t.id===state.activeTaskId})[0]||null;
}
function renderActiveTask(){
  var t=activeTask(),el=$("activeTaskLabel");
  if(t&&!t.completed)el.innerHTML="Working on <strong>"+esc(t.title)+"</strong>";
  else if(t&&t.completed)el.innerHTML="<strong>"+esc(t.title)+"</strong> is done — pick the next one below.";
  else el.textContent="No task selected — pick one below, or just start.";
}
function renderTasks(){
  var list=$("taskList");list.innerHTML="";
  var open=state.tasks.filter(function(t){return !t.completed}).length;
  $("taskCount").textContent=state.tasks.length?open+" open · "+(state.tasks.length-open)+" done":"";
  $("taskEmpty").style.display=state.tasks.length?"none":"block";
  state.tasks.forEach(function(t){
    var li=document.createElement("li");
    li.className="task"+(t.completed?" done":"")+(t.id===state.activeTaskId&&!t.completed?" active":"");
    var tomatoes="";
    for(var i=0;i<t.est;i++)tomatoes+=i<(t.donePoms||0)?"🍅":"○";
    if((t.donePoms||0)>t.est)tomatoes+=" +"+((t.donePoms)-t.est)+"🍅";
    li.innerHTML=
      '<button class="task-check" data-act="toggle" data-id="'+t.id+'" type="button" aria-label="Mark task '+(t.completed?"not done":"done")+'">'+(t.completed?"✓":"")+"</button>"+
      '<div class="task-main"><span class="task-title">'+esc(t.title)+'</span>'+
      '<span class="task-meta">'+tomatoes+" · "+(t.donePoms||0)+"/"+t.est+" tomatoes</span></div>"+
      '<div class="task-actions">'+
      '<button class="mini-btn focus-btn" data-act="focus" data-id="'+t.id+'" type="button" title="Focus on this task" aria-label="Focus on this task">🍅</button>'+
      '<button class="mini-btn" data-act="delete" data-id="'+t.id+'" type="button" title="Delete task" aria-label="Delete task">🗑</button>'+
      "</div>";
    list.appendChild(li);
  });
  renderActiveTask();
}

/* ---------- stats, goal, week, log ---------- */
function animateNum(el,value){
  var from=parseInt(el.textContent,10)||0;
  if(reduced||from===value){el.textContent=value;return}
  var start=null;
  function step(ts){
    if(!start)start=ts;
    var p=Math.min((ts-start)/650,1),e=1-Math.pow(1-p,3);
    el.textContent=Math.round(from+(value-from)*e);
    if(p<1)requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
function streak(){
  var count=0,d=new Date();
  if(!(state.history[todayKey(d)]||{}).sessions)d.setDate(d.getDate()-1);
  while((state.history[todayKey(d)]||{}).sessions){count++;d.setDate(d.getDate()-1)}
  return count;
}
function renderStats(){
  var today=state.history[todayKey()]||{sessions:0,minutes:0};
  var total=Object.keys(state.history).reduce(function(a,k){return a+(state.history[k].sessions||0)},0);
  animateNum(document.querySelector('[data-stat="sessions"]'),today.sessions||0);
  animateNum(document.querySelector('[data-stat="minutes"]'),today.minutes||0);
  animateNum(document.querySelector('[data-stat="total"]'),total);
  animateNum(document.querySelector('[data-stat="streak"]'),streak());
  var goal=state.settings.goal;
  $("goalInput").value=goal;
  var pct=Math.min(100,Math.round((today.sessions||0)/goal*100));
  $("goalFill").style.width=pct+"%";
  $("goalBarWrap").setAttribute("aria-valuenow",pct);
  $("goalText").textContent=(today.sessions||0)+" of "+goal+" tomatoes"+
    (pct>=100?" — goal smashed. Anything else is bonus. 🏆":
     pct>=50?" — past halfway, keep the rhythm.":
     (today.sessions?" — good start, the next one is easier.":" — the first one is the hardest."));
}
function renderWeek(){
  var wrap=$("weekChart");wrap.innerHTML="";
  var days=[],max=1,totalMin=0;
  for(var i=6;i>=0;i--){
    var d=new Date();d.setDate(d.getDate()-i);
    var h=state.history[todayKey(d)]||{sessions:0,minutes:0};
    days.push({d:d,h:h,today:i===0});
    max=Math.max(max,h.minutes||0);totalMin+=h.minutes||0;
  }
  days.forEach(function(day){
    var col=document.createElement("div");
    col.className="day"+(day.today?" today":"");
    var height=Math.max(4,Math.round((day.h.minutes||0)/max*92));
    col.innerHTML="<b>"+(day.h.minutes||0)+"m</b>"+
      '<div class="day-bar" style="height:'+height+'px" title="'+(day.h.sessions||0)+' sessions"></div>'+
      "<span>"+day.d.toLocaleDateString(undefined,{weekday:"short"}).slice(0,2)+"</span>";
    wrap.appendChild(col);
  });
  $("weekTotal").textContent=totalMin?Math.floor(totalMin/60)+"h "+(totalMin%60)+"m focused this week":"No focus logged yet this week";
}
function renderLog(){
  var list=$("sessionLog");list.innerHTML="";
  $("logEmpty").style.display=state.log.length?"none":"block";
  state.log.slice(0,8).forEach(function(entry){
    var li=document.createElement("li");
    var when=new Date(entry.at);
    li.innerHTML="<span>🍅 "+esc(entry.task)+" · "+entry.minutes+"m</span><time>"+
      when.toLocaleDateString(undefined,{day:"numeric",month:"short"})+" "+
      when.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})+"</time>";
    list.appendChild(li);
  });
}
function renderDistractions(){
  var list=$("distractionList");list.innerHTML="";
  $("distractionEmpty").style.display=state.distractions.length?"none":"block";
  state.distractions.forEach(function(item){
    var li=document.createElement("li");
    li.innerHTML="<span>"+esc(item.text)+"</span><time>"+
      new Date(item.at).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})+"</time>";
    list.appendChild(li);
  });
}
var PRESETS={classic:[25,5,15],deep:[50,10,20],sprint:[15,3,10],study:[45,10,25]};
function renderPresets(){
  document.querySelectorAll(".preset").forEach(function(btn){
    var p=PRESETS[btn.getAttribute("data-preset")];
    btn.classList.toggle("active",
      state.settings.focus===p[0]&&state.settings.short===p[1]&&state.settings.long===p[2]);
  });
}
function renderAll(){renderTasks();renderStats();renderWeek();renderLog();renderDistractions();renderPresets();renderTimer();renderCycle()}

/* ---------- toast ---------- */
var toastTimer=null;
function toast(msg){
  var el=$("toast");el.textContent=msg;el.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){el.hidden=true},3400);
}

/* ---------- wiring ---------- */
$("startBtn").addEventListener("click",function(){running?pauseTimer():startTimer()});
$("resetBtn").addEventListener("click",function(){setMode(mode,true);toast("Timer reset.")});
$("skipBtn").addEventListener("click",skip);
$("plusBtn").addEventListener("click",function(){adjust(1)});
$("minusBtn").addEventListener("click",function(){adjust(-1)});
document.querySelectorAll(".mode-tab").forEach(function(tab){
  tab.addEventListener("click",function(){setMode(tab.getAttribute("data-mode"),true)});
});
$("notifyBtn").addEventListener("click",function(){
  if(!("Notification" in window))return;
  Notification.requestPermission().then(function(p){
    renderNotifyBtn();
    toast(p==="granted"?"Notifications on — we will tap your shoulder.":"No notifications. The chime has you covered.");
  });
});
function renderSoundBtn(){$("soundBtn").textContent=state.settings.sound?"🔔":"🔕"}
$("soundBtn").addEventListener("click",function(){
  state.settings.sound=!state.settings.sound;save();renderSoundBtn();
  if(state.settings.sound)beep(784,.25,.1);
  toast(state.settings.sound?"Sound on 🔔":"Sound off 🔕");
});
function applyTheme(){
  document.documentElement.setAttribute("data-theme",state.theme);
  $("themeBtn").textContent=state.theme==="dark"?"☀":"🌙";
  document.querySelector('meta[name="theme-color"]').setAttribute("content",state.theme==="dark"?"#1b1611":"#f6f0e4");
}
$("themeBtn").addEventListener("click",function(){
  state.theme=state.theme==="dark"?"light":"dark";save();applyTheme();
});
$("goalInput").addEventListener("change",function(){
  state.settings.goal=clamp(this.value,1,24);save();renderStats();
});
$("taskForm").addEventListener("submit",function(e){
  e.preventDefault();
  var title=$("taskTitle").value.trim();
  if(!title){toast("Give the task a name first.");$("taskTitle").focus();return}
  var task={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),
    title:title,est:clamp($("taskEst").value,1,12),donePoms:0,completed:false};
  state.tasks.unshift(task);
  if(!activeTask()||activeTask().completed)state.activeTaskId=task.id;
  $("taskTitle").value="";save();renderTasks();
  toast("Added — 🍅 it when you are ready.");
});
$("taskList").addEventListener("click",function(e){
  var btn=e.target.closest("[data-act]");if(!btn)return;
  var task=state.tasks.filter(function(t){return t.id===btn.getAttribute("data-id")})[0];
  if(!task)return;
  var act=btn.getAttribute("data-act");
  if(act==="toggle"){task.completed=!task.completed;
    if(task.completed)toast("Done: "+task.title+" ✓")}
  if(act==="focus"){state.activeTaskId=task.id;task.completed=false;
    toast("Now focusing on: "+task.title);
    window.scrollTo({top:0,behavior:reduced?"auto":"smooth"})}
  if(act==="delete"){
    state.tasks=state.tasks.filter(function(t){return t.id!==task.id});
    if(state.activeTaskId===task.id)state.activeTaskId=null;
    toast("Task deleted.");
  }
  save();renderTasks();
});
$("distractionForm").addEventListener("submit",function(e){
  e.preventDefault();
  var text=$("distractionInput").value.trim();if(!text)return;
  state.distractions.unshift({text:text,at:Date.now()});
  state.distractions=state.distractions.slice(0,30);
  $("distractionInput").value="";save();renderDistractions();
  toast("Parked. Back to the tomato 🍅");
});
$("clearDistractions").addEventListener("click",function(){
  if(!state.distractions.length)return;
  state.distractions=[];save();renderDistractions();toast("Parking lot cleared.");
});
document.querySelectorAll(".preset").forEach(function(btn){
  btn.addEventListener("click",function(){
    var p=PRESETS[btn.getAttribute("data-preset")];
    state.settings.focus=p[0];state.settings.short=p[1];state.settings.long=p[2];
    save();setMode(mode,true);renderPresets();
    toast(btn.querySelector("strong").textContent+" rhythm set: "+p[0]+"/"+p[1]+"/"+p[2]);
  });
});

/* settings sheet */
function openSettings(){
  $("setFocus").value=state.settings.focus;
  $("setShort").value=state.settings.short;
  $("setLong").value=state.settings.long;
  $("setCycle").value=state.settings.cycle;
  $("setAutoBreak").checked=state.settings.autoBreak;
  $("setAutoFocus").checked=state.settings.autoFocus;
  $("setSound").checked=state.settings.sound;
  $("setTick").checked=state.settings.tick;
  $("sheetBackdrop").hidden=false;$("settingsSheet").hidden=false;
  $("settingsClose").focus();
}
function closeSettings(){$("sheetBackdrop").hidden=true;$("settingsSheet").hidden=true}
$("settingsBtn").addEventListener("click",openSettings);
$("settingsClose").addEventListener("click",closeSettings);
$("sheetBackdrop").addEventListener("click",closeSettings);
$("settingsSave").addEventListener("click",function(){
  state.settings.focus=clamp($("setFocus").value,1,180);
  state.settings.short=clamp($("setShort").value,1,60);
  state.settings.long=clamp($("setLong").value,1,90);
  state.settings.cycle=clamp($("setCycle").value,2,8);
  state.settings.autoBreak=$("setAutoBreak").checked;
  state.settings.autoFocus=$("setAutoFocus").checked;
  state.settings.sound=$("setSound").checked;
  state.settings.tick=$("setTick").checked;
  if(cycleDone>state.settings.cycle)cycleDone=state.settings.cycle;
  save();renderSoundBtn();closeSettings();setMode(mode,true);renderPresets();renderCycle();
  toast("Settings saved ⚙");
});
$("resetDataBtn").addEventListener("click",function(){
  if(!confirm("Delete all tasks, history and settings saved in this browser?"))return;
  state=JSON.parse(JSON.stringify(defaults));cycleDone=0;save();
  applyTheme();renderSoundBtn();setMode("focus");renderAll();
  toast("Fresh start. First tomato awaits 🍅");
});
document.addEventListener("keydown",function(e){
  var tag=(e.target.tagName||"").toLowerCase();
  if(e.key==="Escape"&&!$("settingsSheet").hidden){closeSettings();return}
  if(tag==="input"||tag==="textarea"||tag==="select"||e.target.isContentEditable)return;
  if(e.code==="Space"){e.preventDefault();running?pauseTimer():startTimer()}
  else if(e.key==="r"||e.key==="R")setMode(mode,true);
  else if(e.key==="s"||e.key==="S")skip();
  else if(e.key==="1")setMode("focus",true);
  else if(e.key==="2")setMode("short",true);
  else if(e.key==="3")setMode("long",true);
});

/* reveal on scroll */
var items=document.querySelectorAll(".reveal");
if(reduced||!("IntersectionObserver" in window)){
  items.forEach(function(el){el.classList.add("in")});
}else{
  var io=new IntersectionObserver(function(entries){
    entries.forEach(function(entry){
      if(entry.isIntersecting){entry.target.classList.add("in");io.unobserve(entry.target)}
    });
  },{threshold:.1,rootMargin:"0px 0px -5% 0px"});
  items.forEach(function(el){io.observe(el)});
}

/* init */
applyTheme();renderSoundBtn();renderNotifyBtn();
setMode("focus");renderAll();
})();
