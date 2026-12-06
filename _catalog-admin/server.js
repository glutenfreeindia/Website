import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import {rateLimit} from 'express-rate-limit';
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {validateCatalog} from './validation.js';

const origin = new URL(process.env.ADMIN_ORIGIN || process.env.RENDER_EXTERNAL_URL).origin;
const {GITHUB_CLIENT_ID:client,GITHUB_CLIENT_SECRET:secret,EDITOR_IDS:ids} = process.env;
if (!origin.startsWith('https://') || !client || !secret || !/^\d+(,\d+)*$/.test(ids || '')) throw Error('Configure HTTPS, GitHub credentials and numeric editor IDs.');
const repo = '/repos/glutenfreeindia/Website';
const catalog = 'data/products.json';
const callback = origin + '/callback';
const random = () => randomBytes(32).toString('base64url');
const app = express();
app.disable('x-powered-by');
const sessions = new Map(), flows = new Map();
const cookie = {secure:true,httpOnly:true,sameSite:'strict',path:'/'};
const readCookie = (req,key) => (req.headers.cookie || '').split('; ').find(pair=>pair.startsWith(key+'='))?.slice(key.length+1);
const fail = (status,message) => Object.assign(Error(message),{status});
setInterval(() => {
  for (const map of [sessions,flows]) for (const [key,v] of map) if (v.until <= Date.now()) map.delete(key);
},60000).unref();
app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Strict-Transport-Security':'max-age=31536000','X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' https://glutenfreeindia.com https://www.glutenfreeindia.com; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"});
  if (req.method !== 'GET' && req.get('origin') !== origin) return res.sendStatus(403);
  next();
});
app.get('/health',(_,res)=>res.sendStatus(200));
app.get('/login',rateLimit({windowMs:60000,limit:60,keyGenerator:()=> 'service'}),(req,res)=>{
  const state=random(), verifier=random(), browser=random();
  flows.set(browser,{state,verifier,until:Date.now()+600000});
  res.cookie('__Host-flow',browser,{...cookie,sameSite:'lax',maxAge:600000});
  const params=new URLSearchParams({client_id:client,redirect_uri:callback,state,
    code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
  res.redirect('https://github.com/login/oauth/authorize?'+params);
});
async function github(token,path,options={}) {
  const response=await fetch('https://api.github.com'+path,{...options,signal:AbortSignal.timeout(20000),
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'GFI-Catalog-Admin','Content-Type':'application/json'}});
  if (!response.ok) throw fail([401,403,404,409,422].includes(response.status)?response.status:502,
    response.status===409?'The catalog changed. Reload before editing.':'GitHub declined the request.');
  return response.json();
}
async function authorize(token) {
  const user=await github(token,'/user');
  if (!ids.split(',').includes(String(user.id))) throw fail(403,'Editor access required.');
  const repository=await github(token,repo);
  if (!repository.permissions?.push) throw fail(403,'Repository write access required.');
}
app.get('/callback',async(req,res)=>{
  const browser=readCookie(req,'__Host-flow'), flow=flows.get(browser);
  flows.delete(browser);
  res.clearCookie('__Host-flow',{...cookie,sameSite:'lax'});
  if (!flow || flow.until<=Date.now() || req.query.state!==flow.state || typeof req.query.code!=='string') throw fail(403,'Sign-in expired. Start again.');
  const exchange=await fetch('https://github.com/login/oauth/access_token',{method:'POST',signal:AbortSignal.timeout(15000),
    headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({client_id:client,client_secret:secret,
      code:req.query.code,redirect_uri:callback,code_verifier:flow.verifier})});
  const {access_token:token}=await exchange.json();
  if (!exchange.ok || !token) throw fail(403,'GitHub sign-in failed.');
  await authorize(token);
  const sid=random(), maxAge=1800000;
  sessions.delete(readCookie(req,'__Host-session'));
  sessions.set(sid,{token,until:Date.now()+maxAge});
  res.cookie('__Host-session',sid,{...cookie,maxAge}).redirect('/');
});
app.post('/logout',(req,res)=>{
  sessions.delete(readCookie(req,'__Host-session'));
  res.clearCookie('__Host-session',cookie).redirect(303,'/');
});
app.use(async(req,res,next)=>{
  const session=sessions.get(readCookie(req,'__Host-session'));
  if (!session || session.until<=Date.now()) {
    if(req.path==='/') return res.type('html').send('<title>Catalog sign-in</title><h1>Gluten Free India catalog</h1><a href="/login">Sign in with GitHub</a>');
    throw fail(401,'Sign in again to continue.');
  }
  if (!req.path.startsWith('/images/')) await authorize(session.token);
  req.token=session.token;
  next();
});
app.get('/',(_,res)=>res.sendFile(fileURLToPath(new URL('./editor.html',import.meta.url)),{cacheControl:false}));
app.get('/images/:name',(req,res)=>{
  if (!/^[\w.-]+\.(?:webp|png|jpe?g)$/i.test(req.params.name)) return res.sendStatus(404);
  res.redirect('https://glutenfreeindia.com/images/'+req.params.name);
});
app.get('/api/products',async(req,res)=>{
  const file=await github(req.token,repo+'/contents/'+catalog+'?ref=main');
  res.set('X-Catalog-Version',file.sha).json(JSON.parse(Buffer.from(file.content,'base64')));
});
async function commit(req,path,bytes,message,sha) {
  return github(req.token,repo+'/contents/'+path,{method:'PUT',body:JSON.stringify({
    message,branch:'main',content:bytes.toString('base64'),sha
  })});
}
app.post('/api/products',express.json({limit:'700kb'}),async(req,res)=>{
  const sha=req.get('X-Catalog-Version');
  if (!/^[a-f0-9]{40}$/.test(sha||'') || !validateCatalog(req.body)) throw fail(400,'Invalid catalog or revision.');
  const result=await commit(req,catalog,Buffer.from(JSON.stringify(req.body,null,2)+'\n'),'Update website catalog',sha);
  res.set('X-Catalog-Version',result.content.sha).json({success:true});
});
const upload=multer({limits:{fileSize:8*1024*1024,files:1,fields:2,parts:4}});
app.post('/api/upload',upload.single('image'),async(req,res)=>{
  if (!req.file) throw fail(400,'Choose an image.');
  let bytes;
  try {
    const img=sharp(req.file.buffer,{limitInputPixels:16000000});
    if (!['jpeg','png','webp'].includes((await img.metadata()).format)) throw Error();
    bytes=await img.resize({width:2000,height:2000,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer();
  } catch {throw fail(400,'Use a PNG, JPEG or WebP image under 16 megapixels.');}
  const path='images/catalog-'+randomUUID()+'.webp';
  await commit(req,path,bytes,'Add catalog image');
  res.json({success:true,path});
});
app.use((err,req,res,next)=>{
  const status=err instanceof multer.MulterError?400:err.status || 500;
  res.status(status).json({error:status>=500?'Admin service unavailable.':err.message});
});
export const server = app.listen(process.env.PORT || 3000);

