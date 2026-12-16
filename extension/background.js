chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !tab.url || new URL(tab.url).origin !== "https://lms.astanait.edu.kz") {
    await chrome.tabs.create({url:"https://lms.astanait.edu.kz/"});
    return;
  }
  try {
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:["zip.js","exporter.js"]});
  } catch (error) {
    console.warn("AITU Tools:", error.message);
  }
});


const LMS="https://lms.astanait.edu.kz", SITE="https://aitu.n29.kz";
let syncing=false;
async function lmsTabs(){
  return (await chrome.tabs.query({url:LMS+"/*"})).filter(t=>t.id&&t.url&&new URL(t.url).origin===LMS);
}
async function chooseTab(){
  const tabs=await lmsTabs();
  return tabs.find(t=>new URL(t.url).pathname==="/my/courses.php")||tabs.find(t=>t.active)||tabs[0];
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(msg?.type!=="aitu-dashboard"||!sender.tab||sender.frameId!==0||!sender.url||new URL(sender.url).origin!==SITE)return false;
  (async()=>{
    if(msg.action==="openLms"){const tab=await chrome.tabs.create({url:LMS+"/my/courses.php"});return {ok:true};}
    const tab=await chooseTab();
    if(msg.action==="status")return {ok:true,version:chrome.runtime.getManifest().version,lmsOpen:!!tab};
    if(!tab)return {ok:false,error:"Open My courses in LMS and sign in first."};
    if(msg.action==="export"){
      await chrome.tabs.update(tab.id,{active:true});
      await chrome.windows.update(tab.windowId,{focused:true});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:["zip.js","exporter.js"]});
      return {ok:true};
    }
    if(msg.action==="sync"){
      if(syncing)return {ok:false,error:"A sync is already running."};
      syncing=true;
      try{
        const known=(await lmsTabs()).map(t=>t.url);
        await chrome.scripting.executeScript({target:{tabId:tab.id},files:["dashboard-reader.js"]});
        const result=await chrome.scripting.executeScript({target:{tabId:tab.id},func:async urls=>globalThis.aituReadDashboard(urls),args:[known]});
        return result[0]?.result||{ok:false,error:"No data returned from LMS."};
      }finally{syncing=false;}
    }
    return {ok:false,error:"Unknown action"};
  })().then(reply,e=>reply({ok:false,error:String(e.message||e)}));
  return true;
});
