// CargoPlus intern demo-server. Geen installatie van pakketten nodig: alleen Node.js (versie 18 of nieuwer).
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const PORT=+process.env.PORT||8080,HOST=process.env.HOST||'0.0.0.0';
const DIR=__dirname,DATA_DIR=path.join(DIR,'data'),DATA=path.join(DATA_DIR,'cargoplus-data.json'),BK=path.join(DATA_DIR,'backups');
fs.mkdirSync(BK,{recursive:true});
let store={};try{store=JSON.parse(fs.readFileSync(DATA,'utf8'))}catch(e){if(fs.existsSync(DATA)){console.error('Kan '+DATA+' niet lezen. Controleer het bestand of zet een back-up terug uit data/backups.');process.exit(1)}}
const clients=new Set();let timer=null,lastBk=0;
const merge=(a,b)=>{const r={...a};for(const k in b){const v=b[k];if(v&&typeof v=='object'&&!Array.isArray(v)&&r[k]&&typeof r[k]=='object'&&!Array.isArray(r[k]))r[k]=merge(r[k],v);else r[k]=v}return r};
function flush(){timer=null;const tmp=DATA+'.tmp';fs.writeFileSync(tmp,JSON.stringify(store));fs.renameSync(tmp,DATA);
 if(Date.now()-lastBk>10*60*1000){lastBk=Date.now();const f=path.join(BK,'cargoplus-'+new Date().toISOString().slice(0,10)+'.json');fs.copyFileSync(DATA,f);
  const old=fs.readdirSync(BK).filter(x=>/^cargoplus-\d{4}-\d\d-\d\d\.json$/.test(x)).sort().slice(0,-30);old.forEach(x=>fs.unlinkSync(path.join(BK,x)))}}
const saveSoon=()=>{if(!timer)timer=setTimeout(flush,300)};
const okPath=p=>typeof p=='string'&&p.length<1000&&/^[A-Za-z0-9_.~:@+-]+(\/[A-Za-z0-9_.~:@+-]+)*$/.test(p)&&p.split('/').length%2==0&&!p.split('/').some(s=>s=='.'||s=='..');
function apply(op,p,d){if(!okPath(p))return{code:'invalid_argument',message:'Ongeldig pad'};
 if(op=='set'||op=='update'){if(!d||typeof d!='object'||Array.isArray(d))return{code:'invalid_argument',message:'Ongeldige gegevens'};
  if(op=='update'&&!store[p])return{code:'invalid_argument',message:'Document bestaat niet'};
  store[p]=op=='set'?d:merge(store[p],d)}
 else if(op=='delete')delete store[p];else return{code:'invalid_argument',message:'Onbekende bewerking'};
 const msg='data: '+JSON.stringify({p,d:store[p]===undefined?null:store[p]})+'\n\n';clients.forEach(r=>r.write(msg));saveSoon();return null}
const send=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
http.createServer((req,res)=>{const u=req.url.split('?')[0];
 if(req.method=='GET'&&(u=='/'||u=='/index.html')){try{const pf=[path.join(DIR,'public','index.html'),path.join(DIR,'index.html')].find(f=>fs.existsSync(f));const h=fs.readFileSync(pf);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(h)}catch(e){return send(res,500,{message:'public/index.html ontbreekt'})}}
 if(req.method=='GET'&&u=='/api/snapshot')return send(res,200,{store});
 if(req.method=='GET'&&u=='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store',Connection:'keep-alive'});res.write('retry: 2000\n\n');clients.add(res);const ka=setInterval(()=>res.write(': ka\n\n'),25000);req.on('close',()=>{clearInterval(ka);clients.delete(res)});return}
 if(req.method=='POST'&&u=='/api/op'){let b='',big=false;req.on('data',c=>{b+=c;if(b.length>5e6){big=true;req.destroy()}});req.on('end',()=>{if(big)return;let j;try{j=JSON.parse(b)}catch(e){return send(res,400,{code:'invalid_argument',message:'Ongeldige JSON'})}
  const err=apply(j.op,j.p,j.d);if(err)return send(res,400,err);send(res,200,{ok:true,d:store[j.p]===undefined?null:store[j.p]})});return}
 send(res,404,{message:'Niet gevonden'})}).listen(PORT,HOST,()=>{console.log('CargoPlus draait. Open in de browser:');console.log('  http://localhost:'+PORT);
 Object.values(os.networkInterfaces()).flat().filter(i=>i&&i.family=='IPv4'&&!i.internal).forEach(i=>console.log('  http://'+i.address+':'+PORT+'   (voor collega\'s op het netwerk)'));console.log('Gegevens: '+DATA_DIR+'\nStoppen: Ctrl+C')});
process.on('SIGINT',()=>{if(timer)flush();process.exit(0)});process.on('SIGTERM',()=>{if(timer)flush();process.exit(0)});
