// Scaffold service worker — no remote code execution; no credential collection.
chrome.runtime.onInstalled.addListener(() => {
  console.info("Kiorly Migration Assistant scaffold installed");
});
