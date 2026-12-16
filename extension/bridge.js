// Only the official dashboard can request these narrow, read-only actions.
(() => {
  const SITE="https://aitu.n29.kz", allowed=new Set(["status","sync","openLms","export","cache","clear"]);
  if(location.origin!==SITE||window.top!==window)return;
  window.addEventListener("message", async e=>{
    if(e.source!==window||e.origin!==SITE||e.data?.source!=="aitu-dashboard"||!allowed.has(e.data.action)||typeof e.data.id!=="string"||e.data.id.length>80)return;
    try {
      const result=await chrome.runtime.sendMessage({type:"aitu-dashboard",action:e.data.action});
      window.postMessage({source:"aitu-extension",id:e.data.id,result},SITE);
    } catch {
      window.postMessage({source:"aitu-extension",id:e.data.id,result:{ok:false,error:"Reload the dashboard after updating the extension."}},SITE);
    }
  });
})();