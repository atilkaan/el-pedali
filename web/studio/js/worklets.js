// The sound processors are a file of their own, so the page can refuse every script that is not one of its files (Content-Security-Policy in index.html)
export const loadWorklets = ac => ac.audioWorklet.addModule(new URL('./processors.js', import.meta.url));
