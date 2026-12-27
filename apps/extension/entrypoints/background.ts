export default defineBackground(() => {
  // Background service worker kept lightweight and privacy-first.
  // All user preferences and optional BYOK keys stay in chrome.storage.local.
});
