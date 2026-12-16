"use strict";
const $=s=>document.querySelector(s), el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
const LMS="https://lms.astanait.edu.kz",pending=new Map();
let snapshot=null,view="overview",connected=false,busy=false,filter="upcoming",courseFilter="all",search="";
const expectedVersion="0.6.0";
let autoSync=true,lastAttempt=0,clearing=false;
const INTERVAL=15*60*1000;
try{autoSync=localStorage.getItem("aituAutoSync")!=="off";}catch{}
function send(action,timeout=3000){
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID(),timer=setTimeout(()=>{pending.delete(id);reject(Error("Extension did not respond. Install or reload AITU Tools, then refresh this page."));},timeout);
    pending.set(id,r=>{clearTimeout(timer);resolve(r);});
    window.postMessage({source:"aitu-dashboard",action,id},location.origin);
  });
}
window.addEventListener("message",e=>{if(e.source!==window||e.origin!==location.origin||e.data?.source!=="aitu-extension")return;const cb=pending.get(e.data.id);if(cb){pending.delete(e.data.id);cb(e.data.result);}});
function link(text,href){const a=el("a",text);try{const u=new URL(href);if(u.origin===LMS)a.href=u.href;else throw Error();}catch{a.removeAttribute("href");}a.target="_blank";a.rel="noopener noreferrer";return a;}
function notice(text){const n=$("#notice");n.hidden=!text;n.textContent=text||"";}
function status(text,ready=false){const n=$("#connection");n.textContent=text;n.classList.toggle("ready",ready);}
async function detect(){
  if(clearing)return;
  try{const r=await send("status");if(!r?.ok)throw Error();connected=true;status("Extension "+r.version+" connected · "+(r.lmsOpen?"LMS tab found":"open LMS to refresh")+(r.version!==expectedVersion?" · update required for grades and cache":""),true);return r;}
  catch{connected=false;status("Extension not connected · install v"+expectedVersion+" or reload this page");}
}
$("#openLms").onclick=async()=>{try{if(connected){const r=await send("openLms");if(r.ok)return;}}catch{}window.open(LMS+"/my/courses.php","_blank","noopener");};
async function sync(manual=false){
  if(busy||clearing)return;busy=true;lastAttempt=Date.now();$("#sync").disabled=true;$("#sync").textContent="Syncing…";notice("Reading visible course cards from your signed-in LMS tab. Large course lists may take a little time.");
  try{const r=await send("sync",240000);if(!r?.ok){if(r?.authRequired){snapshot=null;render();}throw Error(r?.error||"Sync failed");}if(clearing)return;snapshot=r;connected=true;status("Connected · course data loaded",true);notice(r.errors?.length?"Partial scan: "+r.errors.join(" · "):"");render();}
  catch(e){notice(e.message);}
  finally{busy=false;$("#sync").disabled=false;$("#sync").textContent="Sync courses";}
}
$("#sync").onclick=()=>sync(true);
async function refresh(){
  if(clearing)return;
  const s=await detect();if(!s?.ok||s.version!==expectedVersion)return;
  if(!snapshot){try{const r=await send("cache");if(!clearing&&r.ok&&r.snapshot){snapshot=r.snapshot;render();}}catch{}}
  const fresh=snapshot&&Date.now()-Date.parse(snapshot.syncedAt)<INTERVAL;
  if(autoSync&&s.lmsOpen&&document.visibilityState==="visible"&&!fresh&&Date.now()-lastAttempt>INTERVAL)sync();
}
function deadlineRows(){return (snapshot?.courses||[]).flatMap(c=>c.sections.flatMap(s=>s.activities.filter(a=>["assign","quiz"].includes(a.kind)&&a.due).map(a=>({...a,course:c.title,courseId:c.id,section:s.name,general:s.number==="0",courseHref:c.href})))).sort((a,b)=>Date.parse(a.due)-Date.parse(b.due));}
function fmt(date){return new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Almaty",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(date));}
function day(date){return new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Almaty",weekday:"long",day:"numeric",month:"long"}).format(new Date(date));}
function state(a){
  if(a.restricted)return "restricted";
  const sub=String(a.submission||"").toLowerCase().trim(),grade=String(a.grading||"").toLowerCase().trim();
  if(/^submitted for grading\b/.test(sub)||/^submitted$/.test(sub))return grade==="graded"?"graded":"submitted";
  if(/^(no submission|nothing has been submitted|not submitted)/.test(sub)||/^draft/.test(sub))return Date.parse(a.due)<Date.now()?"overdue":"todo";
  return "unknown";
}
function stateLabel(a){return ({restricted:"Restricted",graded:"Graded",submitted:"Submitted",overdue:"Overdue · not submitted",todo:"To do",unknown:"Submission unknown"})[state(a)];}
function row(a){const r=el("div",undefined,"entry"),g=el("div",undefined,"grow"),name=a.href?link(a.title,a.href):el("strong",a.title);g.append(name,el("div",[a.course,a.section,a.restricted?"Restricted":null].filter(Boolean).join(" · "),"muted"));const end=el("div",undefined,"end");end.append(el("div",fmt(a.due),state(a)==="overdue"?"past":""),el("div",stateLabel(a),"status-pill "+state(a)));r.append(g,end);return r;}
function card(title){const c=el("section",undefined,"card");c.append(el("h2",title));return c;}
function empty(c,text){c.append(el("div",text,"empty"));}
function intro(){
  const c=card("Connect your LMS");
  c.append(el("p","View your actual course deadlines and weekly materials in one place. Nothing is sent to a server."));
  const a=el("a","Download extension v"+expectedVersion,"download");a.href="/downloads/aitu-tools.zip";a.download="aitu-tools.zip";c.append(a);
  const ol=el("ol");for(const t of ["Extract the ZIP and open chrome://extensions.","Enable Developer mode and Load unpacked: choose the extension folder.","Open My courses in AITU LMS and sign in normally.","Return here and refresh this page. Auto-sync starts when the extension and LMS tab are available."])ol.append(el("li",t));c.append(ol);return c;
}
function overview(root){
  const rows=deadlineRows().filter(a=>!a.general),now=Date.now(),open=rows.filter(a=>!["submitted","graded","restricted"].includes(state(a))),up=open.filter(a=>Date.parse(a.due)>=now),past=open.filter(a=>Date.parse(a.due)<now),overdue=past.filter(a=>state(a)==="overdue");
  const grid=el("div",undefined,"grid");
  for(const [name,value,note] of [["Courses",snapshot.courses.length,"Discovered"],["Due next 7 days",up.filter(a=>Date.parse(a.due)<now+7*86400000).length,"Teaching activities"],["Confirmed overdue",overdue.length,"Not submitted in LMS"],["Submitted",rows.filter(a=>["graded","submitted"].includes(state(a))).length,"Verified status"]]){const c=el("div",undefined,"card");c.append(el("div",name,"muted"),el("div",String(value),"metric"),el("div",note,"muted"));grid.append(c);}root.append(grid);
  const split=el("div",undefined,"split"),a=card("Next deadlines"),b=card("Your courses");
  if(!up.length)empty(a,"No upcoming teaching deadlines found.");else up.slice(0,7).forEach(x=>a.append(row(x)));
  for(const c of snapshot.courses){const r=el("div",undefined,"entry"),g=el("div",undefined,"grow");g.append(link(c.title,c.href),el("div",c.sections.reduce((n,s)=>n+s.activities.length,0)+" visible activities","muted"));r.append(g);b.append(r);}
  split.append(a,b);root.append(split);const p=card("Past deadlines needing review");if(!past.length)empty(p,"No past open or unknown deadlines found.");else past.slice(-6).reverse().forEach(x=>p.append(row(x)));root.append(p);
}
function deadlines(root){
  const c=card("Deadline planner"),tools=el("div",undefined,"tools"),sel=el("select");
  for(const [v,t] of [["upcoming","Upcoming teaching"],["todo","Confirmed to do"],["overdue","Confirmed overdue"],["submitted","Submitted / graded"],["unknown","Unknown submission status"],["past","Past teaching deadlines"],["all","All teaching deadlines"],["general","General / exams"],["restricted","Restricted activities"]]){const o=el("option",t);o.value=v;sel.append(o);}sel.value=filter;sel.onchange=()=>{filter=sel.value;render();};
  const cs=el("select");const all=el("option","All courses");all.value="all";cs.append(all);for(const course of snapshot.courses){const o=el("option",course.title);o.value=course.id;cs.append(o);}cs.value=courseFilter;cs.onchange=()=>{courseFilter=cs.value;render();};tools.append(sel,cs);c.append(tools,el("p","Dates are copied from LMS in Kazakhstan time. Only explicitly verified submission statuses are classified; unknown does not mean missing.","muted"));
  const now=Date.now();let rows=deadlineRows().filter(a=>(courseFilter==="all"||a.courseId===courseFilter)&&(filter==="general"?a.general:filter==="restricted"?a.restricted:!a.general&&(filter==="all"||filter==="past"&&Date.parse(a.due)<now||filter==="upcoming"&&Date.parse(a.due)>=now&&!["submitted","graded","restricted"].includes(state(a))||filter==="todo"&&state(a)==="todo"||filter==="overdue"&&state(a)==="overdue"||filter==="submitted"&&["submitted","graded"].includes(state(a))||filter==="unknown"&&state(a)==="unknown")));
  let prev="";for(const a of rows){const d=day(a.due);if(d!==prev){c.append(el("div",d,"dategroup"));prev=d;}c.append(row(a));}if(!rows.length)empty(c,"No deadlines match these filters.");root.append(c);
}
function courses(root){const q=el("input");q.type="search";q.placeholder="Search courses or materials";q.value=search;q.oninput=()=>{search=q.value;show();};const tools=el("div",undefined,"tools");tools.append(q);root.append(tools);const list=el("div");root.append(list);
  function show(){list.replaceChildren();const needle=search.trim().toLowerCase();for(const c of snapshot.courses){const matchesTitle=c.title.toLowerCase().includes(needle);const sections=c.sections.map(s=>({...s,activities:s.activities.filter(a=>!needle||matchesTitle||a.title.toLowerCase().includes(needle))})).filter(s=>s.activities.length||!needle);if(needle&&!sections.length&&!matchesTitle)continue;const box=card(c.title);box.classList.add("course");box.append(link("Open in LMS ↗",c.href));for(const s of sections){const d=el("details");d.open=s.current||!!needle;d.append(el("summary",s.name+(s.current?" · Current":"")+" ("+s.activities.length+")"));const sub=el("div",undefined,"sub");for(const a of s.activities){const r=el("div",undefined,"entry"),g=el("div",undefined,"grow");g.append(a.href?link(a.title,a.href):el("strong",a.title),el("div",a.kind+(a.restricted?" · Restricted":"")+(a.due?" · "+fmt(a.due):"")+(a.submission?" · "+a.submission:""),"muted"));r.append(g);sub.append(r);}if(!s.activities.length)empty(sub,"No visible activities.");d.append(sub);box.append(d);}list.append(box);}if(!list.children.length)empty(list,"No matching courses.");}show();}
function downloads(root){const c=card("Download manager");c.append(el("p","Choose courses, weeks and individual materials in the extension. Downloads stay on your device."));const b=el("button","Open download manager","primary");b.onclick=async()=>{try{const r=await send("export",10000);if(!r.ok)throw Error(r.error);notice("Download manager opened in your LMS tab.");}catch(e){notice(e.message);}};c.append(b);root.append(c,intro());}
function grades(root){
  const intro=card("Your grades");
  intro.append(el("p","Values are displayed exactly as Moodle reports them. A dash means no displayed grade; percentages and totals are not inferred."));
  const cov=snapshot.coverage;
  if(cov)intro.append(el("p",cov.gradeCourses+" of "+snapshot.courses.length+" course grade reports recognized.","muted"));
  root.append(intro);
  for(const c of snapshot.courses){
    const b=card(c.title),g=c.grades;
    b.append(link("Open official grade report ↗",g?.url||LMS+"/grade/report/user/index.php?id="+c.id));
    if(!g?.items?.length){empty(b,"Grade report not recognized or unavailable. Check the official report.");root.append(b);continue;}
    const table=el("table",undefined,"grade-table"),thead=el("thead"),tr=el("tr");for(const h of ["Grade item","Grade","Range","Percentage"])tr.append(el("th",h));thead.append(tr);table.append(thead);const body=el("tbody");
    for(const item of g.items){const r=el("tr");if(item.total)r.className="total";for(const v of [item.title,item.grade,item.range||"—",item.percentage||"—"])r.append(el("td",v));body.append(r);}table.append(body);const wrap=el("div",undefined,"table-wrap");wrap.append(table);b.append(wrap);root.append(b);
  }
}
function settings(root){
  const c=card("Synchronization and privacy");
  const label=el("label",undefined,"switch-row"),check=el("input");check.type="checkbox";check.checked=autoSync;check.onchange=()=>{autoSync=check.checked;try{localStorage.setItem("aituAutoSync",autoSync?"on":"off");}catch{}if(autoSync)refresh();};label.append(check,el("span","Automatically refresh when dashboard is open"));c.append(label,el("p","On opening the website and every 15 minutes while visible, if an LMS tab is open. No background polling when the dashboard is closed. The cache stays in this browser session and is cleared when Chrome restarts."));const clear=el("button","Clear cached student data");clear.onclick=async()=>{clearing=true;autoSync=false;try{localStorage.setItem("aituAutoSync","off");}catch{}try{const r=await send("clear");if(!r.ok)throw Error(r.error||"Unable to clear");snapshot=null;notice("Local student data cleared. Auto-sync disabled.");}catch(e){notice(e.message);}finally{clearing=false;render();}};c.append(clear,el("p","Use Clear before switching LMS accounts or sharing your browser. This does not log you out of Moodle.","muted"));root.append(c);
  if(snapshot?.coverage){const cov=snapshot.coverage,b=card("Last sync coverage");b.append(el("p",cov.checked+" of "+cov.assignments+" accessible assignments returned an explicit submission status; "+cov.gradeCourses+" grade reports recognized. Remaining items are unknown."));root.append(b);}
}
function render(){const root=$("#content");root.replaceChildren();$("#title").textContent=view[0].toUpperCase()+view.slice(1);document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));$("#freshness").textContent=snapshot?"Last synced "+fmt(snapshot.syncedAt)+" (Astana)":"Not synced";if(view==="downloads"){downloads(root);return;}if(view==="settings"){settings(root);return;}if(!snapshot){root.append(intro());return;}({overview,deadlines,courses,grades}[view]||overview)(root);}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;render();});render();refresh();window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refresh();});setInterval(refresh,60000);
