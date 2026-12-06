import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {readFileSync} from 'node:fs';
import {validateCatalog} from './validation.js';
const realFetch=globalThis.fetch;
const origin='https://admin.example.org';
const url='http://127.0.0.1:39878';
const catalog=JSON.parse(readFileSync(new URL('../data/products.json',import.meta.url)));
let commits=[], editorId=1, permitted=true;
before(async()=>{
  Object.assign(process.env,{ADMIN_ORIGIN:origin,GITHUB_CLIENT_ID:'test',GITHUB_CLIENT_SECRET:'test',EDITOR_IDS:'1',PORT:'39878'});
  globalThis.fetch=async(path,opts={})=>{
    const target=new URL(path);
    if(target.hostname==='github.com') return Response.json({access_token:'fixture'});
    assert.equal(target.hostname,'api.github.com');
    assert.equal(opts.headers.Authorization,'Bearer fixture');
    if(target.pathname==='/user') return Response.json({id:editorId});
    if(target.pathname.endsWith('/Website')) return Response.json({permissions:{push:permitted}});
    assert.ok(target.pathname.endsWith('/contents/data/products.json'));
    if(opts.method==='PUT') {
      const body=JSON.parse(opts.body);
      if(body.sha!=='a'.repeat(40)) return Response.json({}, {status:409});
      commits.push(body);
      return Response.json({content:{sha:'b'.repeat(40)}});
    }
    return Response.json({sha:'a'.repeat(40),content:Buffer.from(JSON.stringify(catalog)).toString('base64')});
  };
});
after(()=>{globalThis.fetch=realFetch});
test('Catalog sign-in, permissions, revision checks and logout', async()=>{
  const {server}=await import('./server.js');
  try {
    assert.ok(validateCatalog(catalog));
    assert.equal((await realFetch(url+'/api/products')).status,401);
    const login=async()=>{
      const begin=await realFetch(url+'/login',{redirect:'manual'});
      const state=new URL(begin.headers.get('location')).searchParams.get('state');
      return realFetch(url+'/callback?code=fixture&state='+state,{redirect:'manual',headers:{Cookie:begin.headers.getSetCookie()[0].split(';')[0]}});
    };
    editorId=2;
    assert.equal((await login()).status,403);
    editorId=1;
    const signed=await login();
    assert.equal(signed.status,302);
    const Cookie=signed.headers.getSetCookie().find(c=>c.startsWith('__Host-session=')).split(';')[0];
    const result=await realFetch(url+'/api/products',{headers:{Cookie}});
    assert.deepEqual(await result.json(),catalog);
    const headers={Cookie,Origin:origin,'Content-Type':'application/json','X-Catalog-Version':result.headers.get('X-Catalog-Version')};
    const post=(body,overrides={})=>realFetch(url+'/api/products',{method:'POST',headers:{...headers,...overrides},body:JSON.stringify(body)});
    assert.equal((await post(catalog,{Origin:'https://example.com'})).status,403);
    assert.equal((await post({})).status,400);
    assert.equal((await post(catalog,{'X-Catalog-Version':'c'.repeat(40)})).status,409);
    assert.equal((await post(catalog)).status,200);
    assert.equal(commits.length,1);
    permitted=false;
    assert.equal((await post(catalog)).status,403);
    await realFetch(url+'/logout',{method:'POST',headers:{Cookie,Origin:origin},redirect:'manual'});
    assert.equal((await realFetch(url+'/api/products',{headers:{Cookie}})).status,401);
  } finally {server.close();}
});
