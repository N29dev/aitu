// Read only normal, visible course cards. Do not read cookies, tokens, grades or private files.
globalThis.aituReadDashboard=async function(knownUrls=[]){
  const origin="https://lms.astanait.edu.kz";
  if(location.origin!==origin)return {ok:false,error:"Open AITU LMS first."};
  const clean=x=>String(x||"").replace(/\s+/g," ").trim();
  const courseUrl=(raw,base=location.href)=>{
    try{const u=new URL(raw,base),id=u.searchParams.get("id");return u.origin===origin&&u.pathname==="/course/view.php"&&/^\d+$/.test(id||"")?origin+"/course/view.php?id="+id:null;}catch{return null;}
  };
  const courseLinks=(d,base)=>[...d.querySelectorAll('a[href]')].map(a=>courseUrl(a.getAttribute("href"),base)).filter(Boolean);
  const isLogin=d=>!!d.querySelector('form#login,input[name="password"]')||/page-login/.test(d.body?.id||"");
  if(isLogin(document))return {ok:false,error:"Sign in to LMS, then open My courses."};
  const errors=[];
  async function getPage(u){
    const response=await fetch(u,{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(20000),referrerPolicy:"same-origin"});
    if(!response.ok||new URL(response.url).origin!==origin||/\/login\//.test(new URL(response.url).pathname)||!(response.headers.get("content-type")||"").includes("text/html"))throw Error("Page unavailable or login required");
    const raw=await response.text();
    if(raw.length>8*1024*1024)throw Error("Page too large");
    const d=new DOMParser().parseFromString(raw,"text/html");
    if(isLogin(d))throw Error("Login required");return d;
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
          activities.push({id:cm.getAttribute("data-id")||null,title:name,kind,href,restricted,dates,due:parseDate(dates.due||dates.closes),opened:parseDate(dates.opened||dates.opens)});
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
  if(!courses.length)return {ok:false,error:"No courses discovered. Open the My courses page and wait for your course cards to appear.",errors};
  return {ok:true,courses,errors,syncedAt:new Date().toISOString(),source:"Visible course cards; submission status not checked"};
};