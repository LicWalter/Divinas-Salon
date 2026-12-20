// Solo navegaciones del panel. Nunca se almacenan respuestas autenticadas.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const r=event.request;
 if(r.method!=="GET"||r.mode!=="navigate"||new URL(r.url).pathname!=="/agenda")return;
 event.respondWith(fetch(r,{signal:AbortSignal.timeout(9000)}).catch(()=>new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SalonYa sin conexión</title>
 <style>body{font:1rem/1.6 system-ui;color:#321d29;background:#fffafa;margin:6vh auto;padding:1rem;max-width:38rem}li{padding:1rem;background:white;border-bottom:1px solid #ead4dc}a{color:#80354d;display:block;padding:1rem 0}</style>
 <h1>Agenda sin conexión</h1><p id="info">No hay copia vigente para esta pestaña.</p><ol></ol><a href="/agenda">Volver a conectar</a><button>Borrar copia</button>
 <script>
 const key="salonya-day",clear=()=>{sessionStorage.removeItem(key);document.querySelector('ol').replaceChildren();document.querySelector('p').textContent="Copia eliminada."};
 document.querySelector('button').onclick=clear;
 new BroadcastChannel("salonya-exit").onmessage=clear;
 function show(){
 const d=JSON.parse(sessionStorage.getItem(key)||"null");
 if(!d)return;
 if(!document.cookie.split("; ").includes("salonya_view="+d.owner)||new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date())!==d.day||Date.now()-d.time>28800000){clear();return}
 document.querySelector('p').textContent=d.day+" · Solo lectura · "+d.rows.length+" turnos · Actualizado "+new Date(d.time).toLocaleTimeString("es-CO",{timeZone:"America/Bogota"});
 document.querySelector('ol').replaceChildren(...d.rows.map(row=>{const li=document.createElement("li");li.textContent=row;return li}))
 }
 show();setInterval(show,30000);
 </script></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
});
