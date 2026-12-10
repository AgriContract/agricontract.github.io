'use strict';
(() => {
  const base = '/';
  // Where the app's scripts and demo data are downloaded from (a CDN copy when published).
  const assets = new URL(base, location.href).href;
  const networkFetch = window.fetch.bind(window);
  const workerSource = 'self.AGRI_ASSETS=' + JSON.stringify(assets) + ';importScripts(' + JSON.stringify(assets + 'browser-worker.js') + ');';
  const worker = new Worker(URL.createObjectURL(new Blob([workerSource], {type:'text/javascript'})));
  const pending = new Map();
  let nextId = 1;
  let showProgress = () => {};
  worker.onmessage = ({data}) => {
    if (data.progress) { showProgress(data.progress); return; }
    const entry = pending.get(data.id); if (!entry) return;
    pending.delete(data.id);
    data.error ? entry.reject(new Error(data.error)) : entry.resolve(data);
  };
  worker.onerror = error => {
    for (const entry of pending.values()) entry.reject(new Error(error.message));
    pending.clear();
  };
  function call(type, payload) {
    return new Promise((resolve, reject) => {
      const id = nextId++; pending.set(id, {resolve,reject}); worker.postMessage({id,type,payload});
    });
  }
  function encode(bytes) {
    let text=''; for(let i=0;i<bytes.length;i+=32768) text += String.fromCharCode(...bytes.subarray(i,i+32768));
    return btoa(text);
  }
  function decode(value) { return Uint8Array.from(atob(value), c=>c.charCodeAt(0)); }
  const database = new Promise((resolve,reject) => {
    const request = indexedDB.open('agricontract-browser-demo-v1',1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  async function storage(mode,value) {
    const db = await database;
    return new Promise((resolve,reject) => {
      const transaction = db.transaction('state',mode);
      const store = transaction.objectStore('state');
      const request = mode==='readonly' ? store.get('current') : store.put(value,'current');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }
  let serial = Promise.resolve();
  function serialize(task) {
    const result = serial.then(task); serial=result.catch(()=>{}); return result;
  }
  const ready = call('init');
  window.fetch = async (input, options={}) => {
    const path = new URL(typeof input==='string'?input:input.url,location.href);
    let apiPath = path.pathname;
    if(apiPath.startsWith(base)) apiPath='/' + apiPath.slice(base.length);
    if(path.origin!==location.origin || !apiPath.startsWith('/api/')) return networkFetch(input,options);
    const method = (options.method || (input instanceof Request && input.method) || 'GET').toUpperCase();
    let bytes = new Uint8Array();
    if(options.body instanceof Blob) bytes=new Uint8Array(await options.body.arrayBuffer());
    else if(options.body) bytes=new TextEncoder().encode(options.body);
    const task=async()=> {
      await ready;
      const state=await storage('readonly');
      const {result}=await call('request',{method,path:apiPath+path.search,body:encode(bytes),state});
      await storage('readwrite',result.state);
      return new Response(decode(result.response.body),{status:result.response.status,headers:{'Content-Type':result.response.mime}});
    };
    return serialize(()=>navigator.locks ? navigator.locks.request('agricontract-demo-state',task) : task());
  };
  window.agriBrowserReady = ready;
  async function start() {
    const loading=document.createElement('div');
    loading.style.cssText='position:fixed;inset:0;background:#f5f3ec;z-index:9999;display:grid;place-content:center;text-align:center;padding:24px;font:18px/1.6 system-ui;color:#174632';
    loading.innerHTML='<h1>AgriContract</h1><p>Opening the app…</p><div style="width:min(260px,70vw);height:8px;margin:6px auto 10px;background:#dfe9df;border-radius:4px;overflow:hidden"><div id="demo-progress" style="height:100%;width:8%;background:#2e7d4f;border-radius:4px;transition:width .6s ease"></div></div><small id="demo-step">Downloading (1/3)</small>';
    document.body.append(loading);
    const steps={1:['8%','Downloading (1/3)'],2:['55%','Preparing (2/3)'],3:['85%','Starting (3/3)']};
    showProgress=step=>{const bar=loading.querySelector('#demo-progress'),label=loading.querySelector('#demo-step'); if(bar&&steps[step]){bar.style.width=steps[step][0];label.textContent=steps[step][1];}};
    // Download the app's own scripts while Python loads; they run in order once it is ready.
    for(const src of (document.body.dataset.demoScripts||'').split(',').filter(Boolean)) {
      const link=document.createElement('link');link.rel='preload';link.as='script';link.href=assets+src;document.head.append(link);
    }
    try {
      await ready; await database;
      for(const src of (document.body.dataset.demoScripts||'').split(',').filter(Boolean)) {
        await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=assets+src;script.onload=resolve;script.onerror=reject;document.body.append(script);});
      }
      if(document.body.dataset.printKind) {
        const kind=document.body.dataset.printKind;
        loadData(kind).then(data=>document.querySelector('main').replaceChildren(kind==='contract'?contractCard(data):bankPack(data))).catch(fail);
      }
      loading.remove(); document.documentElement.dataset.demoReady='true';
    } catch(error) {
      console.error(error);
      loading.replaceChildren();
      const title=document.createElement('h1');title.textContent='The demo could not start';
      const detail=document.createElement('p');detail.textContent=String(error.message||error);
      const retry=document.createElement('button');retry.textContent='Try again';retry.onclick=()=>location.reload();
      const backup=document.createElement('a');backup.href=base+'demo.mp4';backup.textContent='Watch the recorded demo';
      loading.append(title,detail,retry,backup);
    }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
})();
