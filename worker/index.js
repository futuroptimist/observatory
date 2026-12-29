import {handleRelay} from './offline-relay.js';
// Standalone demo Worker serves only bundled scene assets and inert relay status.
export function createWorker(assets) {
  const headers = {
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
  return {
    async fetch(request) {
      const url=new URL(request.url), path=url.pathname;
      if(path.startsWith('/api/relay/'))return handleRelay(request);
      if(request.method!=='GET'&&request.method!=='HEAD')
        return new Response('Method not allowed',{status:405,headers:{...headers,Allow:'GET, HEAD'}});
      const asset=Object.hasOwn(assets,path==='/'?'/index.html':path)?assets[path==='/'?'/index.html':path]:null;
      if(!asset)return new Response('Not found',{status:404,headers});
      const body=asset.base64?Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0)):asset.text;
      const responseHeaders={...headers,'Content-Type':asset.type};
      if(path==='/server-clock.txt')responseHeaders.Date=new Date().toUTCString();
      return new Response(request.method==='HEAD'?null:body,{headers:responseHeaders});
    },
  };
}
