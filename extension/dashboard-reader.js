// Read only normal student-visible course, grade report and submission-status pages. Never fetch private attachments, credentials or tokens.
globalThis.aituReadDashboard=async function(knownUrls=[]){
  const origin="https://lms.astanait.edu.kz";
  if(location.origin!==origin)return {ok:false,error:"Open AITU LMS first."};
  const clean=x=>String(x||"").replace(/\s+/g," ").trim();
  const courseUrl=(raw,base=location.href)=>{
    try{const u=new URL(raw,base),id=u.searchParams.get("id");return u.origin===origin&&u.pathname==="/course/view.php"&&/^\d+$/.test(id||"")?origin+"/course/view.php?id="+id:null;}catch{return null;}
  };
  const courseLinks=(d,base)=>[...d.querySelectorAll('a[href]')].map(a=>courseUrl(a.getAttribute("href"),base)).filter(Boolean);
  const isLogin=d=>!!d.querySelector('form#login,input[name="password"]')||/page-login/.test(d.body?.id||"");
  if(isLogin(document)||/\/login\//.test(location.pathname))return {ok:false,authRequired:true,error:"Sign in to LMS, then open My courses."};
  const errors=[], stopAt=Date.now()+115000; let authRequired=false;
  async function getPage(u){
    const remaining=stopAt-Date.now();if(remaining<1000)throw Error("Sync time budget reached");
    const response=await fetch(u,{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(Math.min(18000,remaining)),referrerPolicy:"same-origin"});
    if(new URL(response.url).origin!==origin||/\/login\//.test(new URL(response.url).pathname)){authRequired=true;throw Error("Login required");}
    if(!response.ok||!(response.headers.get("content-type")||"").includes("text/html"))throw Error("Page unavailable");
    const raw=await response.text();
    if(raw.length>8*1024*1024)throw Error("Page too large");
    const d=new DOMParser().parseFromString(raw,"text/html");
    if(isLogin(d)){authRequired=true;throw Error("Login required");}return d;
  }
  // My courses may render its list after the initial HTML. Use live DOM when available.
  if(location.pathname==="/my/courses.php"&&!courseLinks(document,location.href).length){
    for(let n=0;n<10&&!courseLinks(document,location.href).length;n++)await new Promise(r=>setTimeout(r,400));
  }
  const urls=new Set([...courseLinks(document,location.href),...knownUrls.map(x=>courseUrl(x)).filter(Boolean)]);
  const here=courseUrl(location.href);if(here)urls.add(here);
  try{const d=await getPage(origin+"/my/courses.php");for(const u of courseLinks(d,origin+"/my/courses.php"))urls.add(u);}
  catch(e){errors.push("My courses: "+e.message);}
  function parseDate(v){
    const m=String(v||"").match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if(!m)return null;
    const month=["january","february","march","april","may","june","july","august","september","october","november","december"].indexOf(m[2].toLowerCase())+1;
    const day=+m[1],year=+m[3],hour=+m[4],minute=+m[5],pad=n=>String(n).padStart(2,"0");
    if(!month||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()||hour<1||hour>12||minute>59)return null;
    return year+"-"+pad(month)+"-"+pad(day)+"T"+pad(hour%12+(m[6].toUpperCase()==="PM"?12:0))+":"+pad(minute)+":00+05:00";
  }
  const courses=[];
  const list=[...urls].slice(0,15);
  if(urls.size>15)errors.push("Discovery capped at 15 courses.");
  async function scan(u){
    try{
      const d=u===here?document:await getPage(u);
      const title=clean(d.querySelector("#page-header h1,h1")?.textContent||d.title);
      const sections=[];
      for(const s of d.querySelectorAll('.course-content [data-for="section"]')){
        const number=s.getAttribute("data-number")??s.getAttribute("data-sectionid"),name=clean(s.getAttribute("data-sectionname")||s.querySelector(".sectionname")?.textContent)||"Section";
        const activities=[];
        for(const cm of s.querySelectorAll('[data-for="cmitem"]')){
          if(activities.length>=150)break;
          const card=cm.querySelector("[data-activityname]"),link=cm.querySelector(".activityname a[href]");
          const kind=[...cm.classList].find(x=>x.startsWith("modtype_"))?.slice(8)||"other";
          const restricted=!!cm.querySelector(".availabilityinfo.isrestricted");
          let href=null;
          try{const a=new URL(link?.getAttribute("href")||"",u);if(link&&!restricted&&a.origin===origin&&/^\/mod\/[a-z_]+\/view\.php$/.test(a.pathname)&&/^\d+$/.test(a.searchParams.get("id")||""))href=origin+a.pathname+"?id="+a.searchParams.get("id");}catch{}
          const dates={};
          for(const item of cm.querySelectorAll(".activity-dates .date-item")){
            const label=clean(item.querySelector(".date-item-label")?.textContent).replace(/:$/,"").toLowerCase();
            if(label)dates[label]=clean(item.textContent).replace(/^[^:]+:\s*/,"");
          }
          const name=clean(card?.getAttribute("data-activityname")||link?.textContent||cm.querySelector(".instancename")?.textContent)||kind;
          activities.push({id:cm.getAttribute("data-id")||null,title:name,kind,href,restricted,dates,due:parseDate(dates.due||dates.closes),opened:parseDate(dates.opened||dates.opens),submission:null,grading:null});
        }
        sections.push({number,name,current:s.classList.contains("current"),activities});
      }
      if(!sections.length)errors.push(title+": no weekly sections found.");
      courses.push({id:new URL(u).searchParams.get("id"),title,href:u,sections});
    }catch(e){errors.push("Course "+new URL(u).searchParams.get("id")+": "+e.message);}
  }
  // Two concurrent ordinary page reads, bounded.
  for(let i=0;i<list.length;i+=2)await Promise.all(list.slice(i,i+2).map(scan));
  courses.sort((a,b)=>a.title.localeCompare(b.title));
  if(authRequired)return {ok:false,authRequired:true,error:"LMS session expired. Sign in again."};
  if(!courses.length)return {ok:false,error:"No courses discovered. Open the My courses page and wait for your course cards to appear.",errors};
  // Standard Moodle student grade report. Preserve raw displayed values, never calculate a GPA.
  function readGrades(d){
    const tables=[...d.querySelectorAll('table.user-grade,table.generaltable,table')];
    for(const t of new Set(tables)){
      const headers=[...t.querySelectorAll("thead th")].map(x=>clean(x.textContent).toLowerCase());
      const gradeIndex=headers.findIndex(x=>x==="grade"),nameIndex=headers.findIndex(x=>/^(grade item|item name|item)$/.test(x));
      const rangeIndex=headers.indexOf("range"),pctIndex=headers.indexOf("percentage");
      const out=[];
      for(const tr of t.querySelectorAll("tbody tr")){
        const cells=[...tr.children].filter(x=>x.matches("th,td"));
        const pick=(cls,i)=>tr.querySelector("."+cls)||((i>=0&&cells.length===headers.length)?cells[i]:null);
        const item=pick("column-itemname",nameIndex),grade=pick("column-grade",gradeIndex);
        if(!item||!grade)continue;
        const title=clean(item.querySelector(".gradeitemheader,.itemname,a")?.textContent||item.textContent);
        const val=clean(grade.textContent);
        if(!title||!val||title.length>300||val.length>80)continue;
        const range=clean(pick("column-range",rangeIndex)?.textContent).slice(0,80),percentage=clean(pick("column-percentage",pctIndex)?.textContent).slice(0,80);
        out.push({title,grade:val,range,percentage,total:/^course total$/i.test(title)||tr.classList.contains("course-total")});
        if(out.length>=180)break;
      }
      if(out.length)return out;
    }
    return [];
  }
  const gradeJobs=courses.map(c=>async()=>{
    const url=origin+"/grade/report/user/index.php?id="+c.id;
    c.grades={state:"unknown",url,items:[]};
    try{const d=await getPage(url),items=readGrades(d);c.grades={state:items.length?"loaded":"unrecognized",url,items};}
    catch(e){c.grades.state="unavailable";}
  });
  const assignments=courses.flatMap(c=>c.sections.flatMap(s=>s.activities.filter(a=>a.kind==="assign"&&a.href&&!a.restricted).map(a=>({a,general:s.number==="0"}))));
  const now=Date.now();
  const priority=x=>x.general?1e16:x.a.due?Math.abs(Date.parse(x.a.due)-now):1e15;
  assignments.sort((a,b)=>priority(a)-priority(b));
  const selected=assignments.slice(0,30);
  const jobs=selected.map(({a})=>async()=>{
    try{
      const d=await getPage(a.href);
      const table=d.querySelector(".submissionstatustable");
      if(!table)return;
      for(const tr of table.querySelectorAll("tr")){
        const cells=[...tr.querySelectorAll("th,td")];
        if(cells.length!==2)continue;
        const key=clean(cells[0].textContent).toLowerCase().replace(/:$/,""),value=clean(cells[1].textContent).slice(0,160);
        if(key==="submission status")a.submission=value;
        if(key==="grading status")a.grading=value;
      }
      if(!a.due)for(const item of d.querySelectorAll(".activity-dates .date-item")){
        const label=clean(item.querySelector(".date-item-label")?.textContent).replace(/:$/,"").toLowerCase();
        if(label==="due")a.due=parseDate(clean(item.textContent).replace(/^[^:]+:\s*/,""));
      }
    }catch{}
  });
  // Interleave grade reports and assignment checks, limited to three concurrent requests.
  const detailJobs=[];for(let i=0;i<Math.max(gradeJobs.length,jobs.length);i++){if(gradeJobs[i])detailJobs.push(gradeJobs[i]);if(jobs[i])detailJobs.push(jobs[i]);}
  for(let i=0;i<detailJobs.length&&Date.now()<stopAt-1000&&!authRequired;i+=3)await Promise.all(detailJobs.slice(i,i+3).map(fn=>fn()));
  if(authRequired)return {ok:false,authRequired:true,error:"LMS session expired. Sign in again."};
  const coverage={assignments:assignments.length,checked:assignments.filter(x=>x.a.submission!==null).length,gradeCourses:courses.filter(c=>c.grades?.state==="loaded").length};
  return {ok:true,courses,errors,coverage,syncedAt:new Date().toISOString(),source:"Visible course cards, student grade reports and submission tables"};
};