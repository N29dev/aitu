(() => {
  "use strict";
  if (location.origin !== "https://lms.astanait.edu.kz") return;
  if (document.getElementById("aitu-tools-panel")) return;
  const origin=location.origin, enc=new TextEncoder();
  const MAX_TOTAL=100*1024*1024, MAX_FILE=30*1024*1024, MAX_ACTIVITIES=150, MAX_COURSES=15;
  const safe = s => String(s||"untitled").normalize("NFKC").replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,"_").replace(/^\.+|[. ]+$/g,"").slice(0,100)||"untitled";
  const clean = s => String(s||"").replace(/\s+/g," ").trim();
  const main = d => d.querySelector("#region-main, main, [role=main]") || d.body;
  const heading = d => clean(d.querySelector("h1")?.textContent || d.title);
  function url(raw,base=location.href) {
    try { const u=new URL(raw,base); return u.origin===origin && u.protocol==="https:" ? u : null; } catch { return null; }
  }
  function activity(raw,base) {
    const u=url(raw,base); if(!u) return null;
    const m=u.pathname.match(/^\/(course\/view|mod\/(assign|resource|page|folder|url|book|label)\/view)\.php$/);
    const id=u.searchParams.get("id");
    if(!m || !/^\d+$/.test(id||"")) return null;
    return {kind:m[2]||"course",id,url:origin+u.pathname+"?id="+id};
  }
  function fileUrl(raw,base) {
    const u=url(raw,base);
    if(!u || !/^\/pluginfile\.php(?:\/|$)/.test(u.pathname)) return null;
    // Moodle may use path arguments or a file query. Never retain session keys/tokens.
    const p=u.searchParams.get("file");
    const f=new URL(u.pathname,origin);
    if(p && p.startsWith("/")) f.searchParams.set("file",p);
    if(f.pathname==="/pluginfile.php" && !p) return null;
    f.searchParams.set("forcedownload","1");
    return f.href;
  }
  function links(root,base) {
    const out=new Map();
    for(const a of root.querySelectorAll("a[href]")) {
      const x=activity(a.getAttribute("href"),base);
      if(x&&!out.has(x.url)) out.set(x.url,{...x,title:clean(a.textContent)||x.kind+" "+x.id});
    }
    return [...out.values()];
  }
  // Read the visible Moodle course cards, not incidental navigation/availability links.
  function courseActivities(d,base) {
    const sections=[...d.querySelectorAll('.course-content [data-for="section"]')];
    if(!sections.length) return links(main(d),base).filter(a=>a.kind!=="course").map(a=>({...a,section:null,current:false,dates:{}}));
    const result=[];
    for(const section of sections){
      const number=section.getAttribute("data-number")??section.getAttribute("data-sectionid");
      const sectionName=clean(section.getAttribute("data-sectionname")||section.querySelector(".sectionname")?.textContent)||"Section";
      for(const cm of section.querySelectorAll('[data-for="cmitem"]')){
        const card=cm.querySelector('[data-activityname]');
        const link=cm.querySelector(".activityname a[href]");
        const a=link&&activity(link.getAttribute("href"),base);
        const restricted=!!cm.querySelector(".availabilityinfo.isrestricted");
        const inline=cm.querySelector(".activity-altcontent");
        const kind=cm.classList.contains("modtype_label")?"label":cm.classList.contains("modtype_assign")?"assign":null;
        // Visible inline content is readable without opening an activity. Never generate
        // links for unavailable cards, or request their hidden resources.
        if((!a||restricted)&&(!kind||!inline))continue;
        if(a?.kind==="course")continue;
        const dates={};
        for(const item of cm.querySelectorAll(".activity-dates .date-item")){
          const label=clean(item.querySelector(".date-item-label")?.textContent).replace(/:$/,"").toLowerCase();
          if(label)dates[label]=clean(item.textContent).replace(/^[^:]+:\s*/,"");
        }
        const inlineOnly=!a||restricted;
        const item={...(inlineOnly?{kind,id:cm.getAttribute("data-id"),url:base}:a),title:clean(card?.getAttribute("data-activityname")||link?.textContent)||kind||a?.kind,section:{number,name:sectionName},current:section.classList.contains("current"),dates,inlineOnly,restricted};
        if(inlineOnly)Object.defineProperty(item,"inlineNode",{value:inline,enumerable:false});
        result.push(item);
      }
    }
    return [...new Map(result.map(a=>[a.kind+":"+a.id,a])).values()];
  }
  // AITU's English Moodle dates are in Asia/Almaty (UTC+05:00).
  // Ignore the displayed weekday; use the explicit calendar date.
  function dueISO(value){
    const m=String(value||"").match(/(?:\w+,\s*)?(\d{1,2})\s+([A-Za-z]+)\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if(!m)return null;
    const month=["january","february","march","april","may","june","july","august","september","october","november","december"].indexOf(m[2].toLowerCase());
    const day=+m[1],year=+m[3],h=+m[4],minute=+m[5];
    if(month<0||h<1||h>12||minute>59||day<1||day>new Date(Date.UTC(year,month+1,0)).getUTCDate())return null;
    const pad=v=>String(v).padStart(2,"0");
    return year+"-"+pad(month+1)+"-"+pad(day)+"T"+pad(h%12+(m[6].toUpperCase()==="PM"?12:0))+":"+pad(minute)+":00+05:00";
  }
  function assignmentTitle(d,a){
    if(a.title && a.title!==heading(d))return a.title;
    const root=main(d);
    const h=root.querySelector("h1,h2");
    return clean(h?.textContent)||a.title||heading(d)||a.kind;
  }
  function files(root,base) {
    const out=new Map();
    for(const el of root.querySelectorAll("a[href],img[src]")) {
      const f=fileUrl(el.getAttribute(el.tagName==="IMG"?"src":"href"),base);
      if(f&&!out.has(f)) out.set(f,clean(el.getAttribute("alt")||el.textContent)||"");
    }
    return out;
  }
  function markdown(root,base,localFiles) {
    const walk=node=>{
      if(node.nodeType===3) return node.nodeValue.replace(/\s+/g," ");
      if(node.nodeType!==1) return "";
      const tag=node.tagName;
      if(["SCRIPT","STYLE","FORM","INPUT","BUTTON","NAV","NOSCRIPT","SELECT","TEXTAREA","IFRAME"].includes(tag)) return "";
      if(tag==="IMG") {
        const f=fileUrl(node.getAttribute("src"),base);
        return f&&localFiles.has(f)?"\n![Image]("+encodeURI(localFiles.get(f))+")\n":"";
      }
      if(tag==="TABLE") {
        const rows=[...node.querySelectorAll("tr")].map(r=>[...r.querySelectorAll("th,td")].map(c=>clean(c.textContent).replace(/\|/g,"\\|")));
        if(!rows.length) return "";
        const n=Math.max(...rows.map(r=>r.length));
        const row=r=>"| "+Array.from({length:n},(_,i)=>r[i]||"").join(" | ")+" |";
        return "\n\n"+row(rows[0])+"\n"+row(Array(n).fill("---"))+"\n"+rows.slice(1).map(row).join("\n")+"\n\n";
      }
      const inner=[...node.childNodes].map(walk).join("");
      if(/^H[1-6]$/.test(tag)) return "\n\n"+"#".repeat(Number(tag[1]))+" "+inner.trim()+"\n\n";
      if(tag==="LI") return "\n- "+inner.trim();
      if(tag==="BR") return "\n";
      if(tag==="A") {
        const f=fileUrl(node.getAttribute("href"),base);
        const a=activity(node.getAttribute("href"),base);
        if(f&&localFiles.has(f)) return "["+(clean(inner)||"Attachment")+"]("+encodeURI(localFiles.get(f))+")";
        if(a) return "["+(clean(inner)||a.kind)+"]("+a.url+")";
        // Keep public external destinations without query strings or fragments.
        try{
          const external=new URL(node.getAttribute("href"),base);
          if(external.protocol==="https:"&&external.origin!==origin&&!external.username&&!external.password){
            external.search=""; external.hash="";
            return "["+(clean(inner)||external.hostname)+"]("+external.href+")";
          }
        }catch{}
        return inner;
      }
      if(tag==="STRONG"||tag==="B") return "**"+inner.trim()+"**";
      if(tag==="PRE") return "\n\n    "+node.textContent.replace(/\n/g,"\n    ")+"\n\n";
      if(["P","DIV","SECTION","UL","OL","ARTICLE"].includes(tag)) return "\n"+inner+"\n";
      return inner;
    };
    return walk(root).replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
  }
  const host=document.createElement("div"); host.id="aitu-tools-panel";
  const shadow=host.attachShadow({mode:"open"});
  shadow.innerHTML='<style>:host{all:initial}*{box-sizing:border-box}.panel{position:fixed;right:20px;top:70px;z-index:2147483647;width:min(400px,calc(100vw - 40px));padding:20px;background:#142033;color:#f1f5f9;border:1px solid #35465d;border-radius:16px;box-shadow:0 12px 48px #0006;font:14px/1.5 system-ui}h2{margin:0 0 6px;font-size:22px}p{margin:8px 0;color:#bac9db}label{display:block;margin:14px 0 5px}select,button{font:inherit;color:inherit;border:1px solid #41536e;border-radius:8px;padding:10px;background:#22334c;width:100%}button{cursor:pointer;margin-top:10px}button:disabled{opacity:.5;cursor:default}.primary{background:#2668c7;border:0;font-weight:600}.close{float:right;width:auto;margin:0;padding:2px 8px}pre{white-space:pre-wrap;max-height:145px;overflow:auto;color:#b8d3fa;font:12px/1.5 monospace}</style><div class="panel"><button class="close" aria-label="Close">×</button><h2>AITU Tools</h2><p>Local study packs. Nothing is uploaded.</p><label for="scope">Scope</label><select id="scope"><option value="page">Current course / activity</option><option value="visible">Courses visible on this page</option></select><label for="week">Sections</label><select id="week"><option value="teaching">All teaching weeks (exclude General)</option><option value="current">Current week</option><option value="all">All sections including General</option></select><label for="mode">Export</label><select id="mode"><option value="all">Assignments + course materials</option><option value="assign">Assignments + announcements + attachments</option><option value="text">Assignment instructions only</option><option value="overdue">Past-due assignments (not necessarily unsubmitted)</option></select><button class="primary" id="run">Download ZIP</button><button id="cancel" disabled>Cancel</button><pre id="status" role="status" aria-live="polite">Open a course or dashboard to start.</pre><p>Only export materials you are permitted to use. Review before sharing.</p></div>';
  document.documentElement.append(host);
  const $=s=>shadow.querySelector(s);
  let controller=null;
  $(".close").onclick=()=>{controller?.abort();host.remove();};
  $("#cancel").onclick=()=>controller?.abort();
  $("#run").onclick=async()=>{
    if(controller) return;
    controller=new AbortController();
    const signal=controller.signal, mode=$("#mode").value, scope=$("#scope").value, week=$("#week").value;
    const entries=new Map(), errors=[], records=[]; let total=0, count=0;
    const log=s=>{$("#status").textContent=s;};
    const delay=()=>new Promise(resolve=>setTimeout(resolve,140));
    function check(){if(signal.aborted) throw new DOMException("Cancelled","AbortError");}
    function put(path,data){
      const length=typeof data==="string"?enc.encode(data).length:data.length;
      if(total+length>MAX_TOTAL) throw Error("Archive payload limit reached");
      if(entries.has(path)) throw Error("Duplicate archive path");
      entries.set(path,data);total+=length;
    }
    const REQUEST_TIMEOUT=45000, RESOURCE_TIMEOUT=180000;
    let activeTitle="Course page";
    const responseTimeouts=new WeakMap();
    const mib=n=>(n/1048576).toFixed(2)+" MiB";
    async function request(u,timeout=REQUEST_TIMEOUT){
      check();await delay();check();
      const start=Date.now();
      const update=()=>log("Exporting "+count+": "+activeTitle+"\nConnecting to LMS ("+Math.floor((Date.now()-start)/1000)+" / "+timeout/1000+" s)\n"+mib(total)+" collected; "+errors.length+" skipped");
      update();
      const ticker=setInterval(update,1000);
      const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(timeout)]);
      let r;
      try {
        r=await fetch(u,{credentials:"same-origin",signal:requestSignal,cache:"no-store",referrerPolicy:"same-origin"});
      } catch(e) {
        if(e.name==="TimeoutError")throw Error("Connection timed out after "+timeout/1000+" seconds");
        throw e;
      } finally {clearInterval(ticker);}
      responseTimeouts.set(r,timeout);
      if(!r.ok || !url(r.url) || /\/login\//.test(new URL(r.url).pathname)){
        if(r.body)void r.body.cancel().catch(()=>{});
        throw Error("Unavailable or sign-in required (HTTP "+r.status+")");
      }
      return r;
    }
    async function page(u){
      const r=await request(u);
      if(!(r.headers.get("content-type")||"").includes("text/html")){
        if(r.body)void r.body.cancel().catch(()=>{});
        throw Error("Expected an HTML page");
      }
      const d=new DOMParser().parseFromString(new TextDecoder().decode(await readBytes(r,8*1048576)),"text/html");
      if(d.querySelector('form#login, input[name="password"]')) throw Error("Sign in required");
      return d;
    }
    async function readBytes(r,limit=MAX_FILE){
      const expected=Number(r.headers.get("content-length")||0);
      const max=Math.min(limit,MAX_TOTAL-total-65536);
      if(max<=0||expected>max){
        if(r.body)void r.body.cancel().catch(()=>{});
        throw Error("File exceeds export limit");
      }
      if(!r.body) throw Error("Empty response");
      const reader=r.body.getReader(),chunks=[];let size=0,last=0,complete=false;
      try{
        while(true){
          check();
          const {done,value}=await reader.read().catch(e=>{
            if(e.name==="TimeoutError"||e.name==="AbortError"&&!signal.aborted)
              throw Error("Response timed out (limit "+(responseTimeouts.get(r)||REQUEST_TIMEOUT)/1000+" s; received "+mib(size)+")");
            throw e;
          });
          if(done){complete=true;break;}
          size+=value.length;
          if(size>max)throw Error("File exceeds export limit");
          chunks.push(value);
          if(Date.now()-last>=180){
            last=Date.now();
            log("Exporting "+count+": "+activeTitle+"\nReceiving: "+mib(size)+(expected?" / "+mib(expected):"")+"\n"+mib(total)+" collected; "+errors.length+" skipped");
          }
        }
      }finally{
        if(!complete)void reader.cancel().catch(()=>{});
        else reader.releaseLock();
      }
      const out=new Uint8Array(size);let i=0;
      for(const c of chunks){out.set(c,i);i+=c.length;}
      return out;
    }
    async function attach(f,folder,index,label){
      const r=await request(f,RESOURCE_TIMEOUT);
      const type=r.headers.get("content-type")||"";
      if(/text\/html/i.test(type)){
        if(r.body)void r.body.cancel().catch(()=>{});
        throw Error("File returned HTML; skipped");
      }
      const final=new URL(r.url);
      const filePath=final.searchParams.get("file")||final.pathname;
      let name=filePath.split("/").pop()||label||"attachment";
      try{name=decodeURIComponent(name);}catch{}
      const relative="files/"+String(index).padStart(3,"0")+"-"+safe(name);
      put(folder+"/"+relative,await readBytes(r));return relative;
    }
    async function writePage(d,a,folder){
      const root=a.kind==="assign"?(d.querySelector("#intro, .activity-description, .activity-information .description")||main(d)):main(d);
      const local=new Map();let i=0;
      if(mode!=="text"){
        for(const [f,label] of files(root,a.url)){
          check();
          if(i>=50){errors.push({source:a.url,error:"Attachment count limit reached"});break;}
          try{local.set(f,await attach(f,folder,++i,label));}catch(e){check();errors.push({source:a.url,error:"Attachment skipped: "+e.message});}
        }
      }
      let content=markdown(root,a.url,local);
      if(a.kind==="assign"){
        const dates=d.querySelector(".activity-dates, [data-region=activity-dates]");
        const status=d.querySelector(".submissionstatustable");
        if(dates&&!root.contains(dates))content+="\n\n## Dates\n"+markdown(dates,a.url,local);
        if(status&&!root.contains(status)){
          const rows=[...status.querySelectorAll("tr")].map(tr=>[...tr.querySelectorAll("th,td")].map(td=>clean(td.textContent))).filter(row=>row.length===2&&/^(Submission status|Grading status|Time remaining|Last modified|Attempt number)$/i.test(row[0]));
          if(rows.length)content+="\n\n## Submission status (private)\n\n| Field | Value |\n| --- | --- |\n"+rows.map(r=>"| "+r.map(x=>x.replace(/\|/g,"\\|")).join(" | ")+" |").join("\n");
        }
      }
      const name=assignmentTitle(d,a);
      put(folder+"/README.md","# "+name+"\n\nSource: "+a.url+"\n\n"+content+"\n");
      records.push({kind:a.kind,id:a.id,title:name,source:a.url,path:folder+"/README.md",attachments:local.size,section:a.section??null,dates:a.dates??{},due:dueISO(a.dates?.due)});
    }
    async function handle(a,folder){
      check();
      if(++count>MAX_ACTIVITIES){errors.push({source:a.url,error:"Activity limit reached"});return;}
      activeTitle=a.title; log("Exporting "+count+": "+a.title+"\n"+mib(total)+" collected");
      try{
        if(a.inlineOnly){
          const name=a.title||a.kind;
          const content=markdown(a.inlineNode,a.url,new Map());
          const dates=Object.entries(a.dates||{}).map(([k,v])=>"- "+k+": "+v).join("\n");
          const note=a.restricted?"**Restricted activity:** only the description already visible on the course page was exported. The assignment page and hidden attachments were not accessed.":"Visible course announcement.";
          const path=folder+"/README.md";
          put(path,"# "+name+"\n\nSource: "+a.url+"\n\n"+note+"\n\n"+dates+"\n\n"+content+"\n");
          records.push({kind:a.kind,id:a.id,title:name,source:a.url,path,section:a.section,dates:a.dates,due:dueISO(a.dates?.due),inlineOnly:true,restricted:a.restricted,attachments:0});
          return;
        }
        if(a.kind==="resource"){
          if(mode!=="all")return;
          // A Moodle resource may redirect to a file or return a page with a file link.
          const r=await request(a.url,RESOURCE_TIMEOUT);
          if((r.headers.get("content-type")||"").includes("text/html")){
            const d=new DOMParser().parseFromString(new TextDecoder().decode(await readBytes(r,8*1048576)),"text/html");
            if(d.querySelector('form#login, input[name="password"]'))throw Error("Sign in required");
            const root=main(d);
            const candidates=new Set();
            for(const el of root.querySelectorAll("object[data],embed[src],iframe[src],a[href]")){
              const raw=el.getAttribute("data")||el.getAttribute("src")||el.getAttribute("href");
              const f=fileUrl(raw,r.url);
              if(f)candidates.add(f);
            }
            if(!candidates.size)throw Error("Resource page did not expose a downloadable Moodle file");
            let i=0;
            for(const f of candidates){
              check();
              if(i>=20)break;
              try{
                const path=await attach(f,folder,++i,a.title);
                records.push({kind:a.kind,id:a.id,title:a.title,source:a.url,path:folder+"/"+path,section:a.section??null});
              }catch(e){check();errors.push({source:a.url,error:e.name==="TimeoutError"?"File request timed out after 45 seconds":e.message});}
            }
          }else{
            const final=new URL(r.url);
            if(!/^\/pluginfile\.php(?:\/|$)/.test(final.pathname))throw Error("Unsupported resource response");
            let n=(final.searchParams.get("file")||final.pathname).split("/").pop()||"resource";
            try{n=decodeURIComponent(n);}catch{}
            const path=folder+"/"+safe(n);put(path,await readBytes(r));
            records.push({kind:a.kind,id:a.id,title:a.title,source:a.url,path,section:a.section??null});
          }
        }else if(["assign","page","folder","book","url","label"].includes(a.kind)){
          const d=a.url===activity(location.href)?.url?document:await page(a.url);
          await writePage(d,a,folder);
        }
      }catch(e){check();errors.push({source:a.url,error:e.name==="TimeoutError"?"Request timed out after 45 seconds":e.message});}
    }
    $("#run").disabled=true;$("#cancel").disabled=false;
    try{
      const current=activity(location.href);
      const courseLinks=links(document,location.href).filter(x=>x.kind==="course").slice(0,MAX_COURSES);
      let courses=scope==="visible"?courseLinks:current?.kind==="course"?[{...current,title:heading(document)}]:[];
      if(scope==="visible"&&current?.kind==="course"&&!courses.some(x=>x.id===current.id))courses=[{...current,title:heading(document)},...courses].slice(0,MAX_COURSES);
      if(scope==="visible"&&courses.length===0&&current?.kind!=="course")throw Error("No course links found. Open a course or dashboard.");
      if(courses.length){
        for(const c of courses){
          check();if(count>=MAX_ACTIVITIES)break;
          try{
            activeTitle=c.title;log("Scanning "+c.title);
            const d=c.url===current?.url?document:await page(c.url);
            const folder="courses/"+c.id+"-"+safe(heading(d)||c.title);
            const discovered=courseActivities(d,c.url);
            const list=discovered.filter(a=>{
              if(week==="current"&&!a.current)return false;
              if(week==="teaching"&&a.section?.number==="0")return false;
              if(mode!=="all"&&a.kind!=="assign"&&a.kind!=="label")return false;
              if(mode==="overdue"){
                if(a.kind==="label")return true;
                const due=dueISO(a.dates?.due);
                if(!due||Date.parse(due)>=Date.now())return false;
              }
              return true;
            });
            put(folder+"/course.json",JSON.stringify({id:c.id,title:heading(d),source:c.url,activities:list,discoveredCount:discovered.length},null,2));
            if(!list.length)errors.push({source:c.url,error:"No activities matched the selected filters"});
            for(const a of list){
              if(count>=MAX_ACTIVITIES){errors.push({source:c.url,error:"Activity limit reached"});break;}
              const section=a.section?(a.section.number==="0"?"general":safe(a.section.name)):"unsectioned";
              await handle(a,folder+"/"+section+"/"+a.kind+"-"+a.id+"-"+safe(a.title));
            }
          }catch(e){check();errors.push({source:c.url,error:e.message});}
        }
      }else if(current&&current.kind!=="course"){
        if(mode!=="all"&&current.kind!=="assign")throw Error("Choose course materials to export this activity.");
        const title=assignmentTitle(document,current); await handle({...current,title},"activity-"+current.id+"-"+safe(title));
      }else throw Error("Open an LMS course or assignment, or choose visible courses.");
      check();
      if(!records.length) throw Error("No activities exported. "+(errors[0]?.error||"Try choosing Assignments + course materials or a different week."));
      put("CONTEXT.md","# AITU study pack\n\nExported "+new Date().toISOString()+" from the student's own Moodle session. This pack is a bounded snapshot, not a complete LMS backup. Assignment status may be private. Review before sharing.\n\nSee manifest.json for included and skipped activities. Dates and status are copied as displayed, not interpreted.\n");
      put("manifest.json",JSON.stringify({version:3,exportedAt:new Date().toISOString(),mode,week,records,errors},null,2));
      const blob=globalThis.aituZip.zip(entries), objectUrl=URL.createObjectURL(blob);
      const a=document.createElement("a");a.href=objectUrl;a.download="AITU-study-pack-"+new Date().toISOString().slice(0,10)+".zip";a.click();setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
      log("ZIP prepared: "+records.length+" records, "+entries.size+" files, "+errors.length+" skipped. Review manifest.json."+(errors.length?"\n"+errors.slice(0,5).map(e=>e.error).join("\n"):""));
    }catch(e){log(signal.aborted?"Export cancelled.":e.message);}
    finally{controller=null;$("#run").disabled=false;$("#cancel").disabled=true;}
  };
})();
