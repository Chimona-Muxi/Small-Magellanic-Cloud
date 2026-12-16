window.addEventListener("message", event => {
  if (event.source !== window || event.origin !== location.origin ||
      event.data?.type !== "smc-input" || !/^smc-[a-f0-9-]{36}$/.test(event.data.handle)) return;
  chrome.runtime.sendMessage(event.data).catch(() => {});
});
