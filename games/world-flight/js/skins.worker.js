// skins.worker.js — makes the materials of skins.js off the page's own thread.
import { makeSkins } from './skins.js?v=wf40';
self.onmessage = (e) => { const s = makeSkins(e.data.size); self.postMessage({ data: s, size: e.data.size }, [s.buffer]); };
