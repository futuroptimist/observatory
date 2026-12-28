// Public source demo: deliberately no credentials, bindings, identity or external requests.
export async function handleRelay(request){
 const path=new URL(request.url).pathname;
 const allowed=['/api/relay/config','/api/relay/send','/api/relay/status','/api/relay/history'];
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 if(!allowed.includes(path))return new Response(JSON.stringify({error:'not_found'}),{status:404,headers});
 return new Response(JSON.stringify({configured:false,connected:false,error:'relay_not_configured'}),{status:503,headers});
}
