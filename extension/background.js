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
