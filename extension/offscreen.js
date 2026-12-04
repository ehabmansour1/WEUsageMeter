// Reports when the hidden my.te.eg frame has loaded (shown in Settings → Diagnostics).
const frame = document.querySelector('iframe');
frame.addEventListener('load', () => chrome.runtime.sendMessage({ type: 'trace', m: 'hidden frame loaded' }));
