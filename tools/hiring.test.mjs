import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Window} from 'happy-dom';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {mkdtempSync,readFileSync as read,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeTar} from './training.js';
import {testHost} from './training-host.mjs';
import {flushSync} from 'react-dom';
const source=readFileSync(process.env.HIRING_TEST_ARTIFACT || new URL('../dist/plugin.js',import.meta.url),'utf8');
const wait=async fn=>{for(let i=0;i<800;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error('Expected lifecycle state did not arrive');};
const defaults=Object.freeze({model:'',effort:'',instructions:'',workspace:'~/.buzz',scope:'thread'});
const claude={key:'buzz.claude-code/claude-code',title:'Claude',remote:false,defaults:()=>({config:defaults})};
async function fixture(options={}) {
 const window=new Window({url:'https://fixture.invalid'});
 for(const name of ['window','document','localStorage','navigator','HTMLElement','HTMLCanvasElement'])Object.defineProperty(globalThis,name,{configurable:true,value:window[name]});
 globalThis.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});
 globalThis.ResizeObserver=class{observe(){}disconnect(){}};
 Object.defineProperty(window.HTMLElement.prototype,'clientWidth',{configurable:true,get:()=>options.mobile?800:1400});
 window.HTMLCanvasElement.prototype.getContext=()=>({clearRect(){}});
 const card={definition:{name:options.cardName??'Simon — Digital Home Manager',systemPrompt:options.prompt??'Unchanged fixture instructions.\nRetain exact bytes.',model:'opus'}};
 let saved=options.records ?? (options.names ? options.names.map(name=>({name})) : options.existing?[{name:card.definition.name}]:[]);
 let page,requests=0,manifestDone=false;const calls=[],subscribers=[],seen=[];
 const ctx={react:React,pages:{register:p=>page=p},agents:{snapshot:()=>({agents:saved}),subscribe:fn=>{subscribers.push(fn);return()=>{};},types:()=>options.types??[claude],port:async input=>{calls.push(input);if(options.portError)throw Error('Fixture hire failed');saved.push({name:input.name});subscribers.forEach(fn=>fn());return{notes:[]};}},host:{...options.host,request:async({url})=>{
   requests++;if(options.offline)throw Error('Fixture offline');if(options.refused)return{status:403,body:'{}'};
   const path=new URL(url).pathname;seen.push(path);
   if(options.gordy){
     // '1'×24 is an older Premium link with no Gordy; '9'×24 is Gordy's own folder, which names '1'×24 as the team's.
     const slug=path.split('/')[1],own='9'.repeat(24),team='1'.repeat(24);
     if(path.includes('/gordy-proposals/')){
       if(options.tier==='standard')throw Error('Unexpected Standard request for Gordy');
       if(slug!==own)return{status:404,body:''};
       if(path.endsWith('/manifest.json'))return{status:200,body:JSON.stringify({display:'Gordy',card:'1/gordy.agent.json'})};
       return{status:200,body:JSON.stringify({definition:{name:'Gordy',model:'claude-opus-5-5',systemPrompt:'Gordy instructions'},profile:{avatarUrl:'https://images.example/gordy.png'}})};
     }
     if(slug===own){
       if(path.endsWith('/membership.json'))return{status:200,body:JSON.stringify({tier:'premium',agent_updates:true,packs_from:team})};
       return{status:404,body:''};
     }
   }
   if(path.includes('/fred-design/')){
     if(options.tier === 'standard') throw Error('Unexpected Standard request for Fred');
     if(path.endsWith('/manifest.json'))return {status:200,body:JSON.stringify({display:'Fred',card:'1/fred.agent.json'})};
     return {status:200,body:JSON.stringify({definition:{name:'Fred',model:'claude-opus-5-5',systemPrompt:'Fred instructions'},profile:{avatarUrl:'https://images.example/buzz.png'}})};
   }
   if(options.upgrade){
     const premium=path.split('/')[1]==='2'.repeat(24);
     if(path.endsWith('/membership.json'))return{status:200,body:JSON.stringify({tier:premium?'premium':'standard'})};
     const bob=path.includes('/content-manager/');
     if(path.endsWith('/manifest.json')){manifestDone=true;return{status:200,body:JSON.stringify(bob&&!premium?{locked:true}:{card:'builder.agent.json',display:bob?'Bob — Content Manager':card.definition.name})};}
     return{status:200,body:JSON.stringify(bob?{definition:{...card.definition,name:'Bob — Content Manager'}}:card)};
   }
   if(path.endsWith('/membership.json'))return{status:200,body:JSON.stringify({tier:options.tier??'premium'})};
   if(path.endsWith('/manifest.json')){manifestDone=true;return{status:200,body:JSON.stringify({card:'builder.agent.json',display:path.includes('/blaze/')?'Blaze (Video Editor)':card.definition.name})};}
   return{status:200,body:JSON.stringify(card)};
 }}};
 localStorage.setItem('bravebrand.team.key','1'.repeat(24));
 const mod=await import('data:text/javascript;base64,'+Buffer.from((options.source ?? source)+'\n// '+Math.random()).toString('base64'));mod.apply(ctx);
 const container=document.createElement('div');document.body.append(container);const reactRoot=createRoot(container);
 flushSync(()=>reactRoot.render(React.createElement(page.component)));
 await wait(()=>container.firstChild?.shadowRoot);const root=container.firstChild.shadowRoot;
 const close=()=>{flushSync(()=>reactRoot.unmount());window.happyDOM.abort();window.close();};
 const hire=async()=>{
   await wait(()=>manifestDone&&root.querySelector('#tier').hidden===false);
   // Wait for manifest continuations to render the seat, rather than using a delay.
   root.querySelector('[aria-label^="Digital Home Manager"]').click();
   if(!saved.length){await wait(()=>root.querySelector('[data-hire="architect"]'));root.querySelector('[data-hire="architect"]').click();}
 };
 const reopen=async()=>{flushSync(()=>reactRoot.render(null));flushSync(()=>reactRoot.render(React.createElement(page.component)));await wait(()=>container.firstChild?.shadowRoot);return container.firstChild.shadowRoot;};
 const replacePlugin=async()=>{
   flushSync(()=>reactRoot.render(null));
   const next=await import('data:text/javascript;base64,'+Buffer.from(source+'\n// replacement '+Math.random()).toString('base64'));
   next.apply(ctx);
   return reopen();
 };
 return{root,calls,card,hire,close,reopen,replacePlugin,seen,requests:()=>requests};
}
for(const mobile of [false,true]) {
 for(const tier of ['standard','premium'])test(`${mobile?'narrow':'wide'} ${tier}: exact instructions and Opus, then no duplicate`,async()=>{
   const f=await fixture({mobile,tier});try{await f.hire();await wait(()=>f.root.querySelector('[aria-label*="on your team"]'));
     assert.equal(f.calls.length,1);assert.equal(f.calls[0].type,claude.key);assert.deepEqual(f.calls[0].config,{...defaults,model:'opus'});assert.equal(defaults.model,'');assert.equal(f.calls[0].instructions,f.card.definition.systemPrompt);
     await f.hire();assert.equal(f.calls.length,1);
   }finally{f.close();}
 });
 for(const key of ['buzz.goose/goose','buzz.codex/codex'])test(`${mobile?'narrow':'wide'}: hire on ${key} with its own defaults`,async()=>{
   const f=await fixture({mobile,types:[{key,title:key,remote:false}]});try{
     await f.hire();await wait(()=>f.root.querySelector('[aria-label*="on your team"]'));
     assert.equal(f.calls[0].type,key);assert.equal(Object.hasOwn(f.calls[0],'config'),false);
     assert.equal(f.calls[0].instructions,f.card.definition.systemPrompt);await f.hire();assert.equal(f.calls.length,1);
   }finally{f.close();}
 });
 test(`${mobile?'narrow':'wide'}: member can choose Goose alongside Claude`,async()=>{
   const goose={key:'buzz.goose/goose',title:'Goose',remote:false};
   const f=await fixture({mobile,types:[claude,goose]});try{
     await wait(()=>f.root.querySelector('#tier').hidden===false);
     f.root.querySelector('[aria-label^="Digital Home Manager"]').click();
     await wait(()=>f.root.querySelector('[data-type="buzz.goose/goose"]'));
     assert.equal(f.calls.length,0);f.root.querySelector('[data-type="buzz.goose/goose"]').click();
     await wait(()=>f.calls.length===1);assert.equal(f.calls[0].type,goose.key);assert.equal(Object.hasOwn(f.calls[0],'config'),false);
   }finally{f.close();}
 });
 for(const types of [[],[{key:'buzz.builderlab/builderlab',title:'Builderlab',remote:false}],[{...claude,remote:true}]])test(`${mobile?'narrow':'wide'}: refuses unsupported or remote setups ${JSON.stringify(types)}`,async()=>{
   const f=await fixture({mobile,types});try{await f.hire();await wait(()=>f.root.querySelector('#spotlight').classList.contains('open'));assert.match(f.root.querySelector('#spot-act').textContent,/Connect Goose/);assert.equal(f.calls.length,0);}finally{f.close();}
 });
 test(`${mobile?'narrow':'wide'}: import failure visible and retry available`,async()=>{
   const f=await fixture({mobile,portError:true});try{await f.hire();await wait(()=>f.root.querySelector('#spot-act').textContent.includes('Fixture hire failed'));assert.ok(f.root.querySelector('#spotlight').classList.contains('open'));assert.equal(f.root.querySelector('[data-hire="architect"]').disabled,false);}finally{f.close();}
 });
}
test('offline retries and preserves saved access',async()=>{const f=await fixture({offline:true});try{await wait(()=>f.root.textContent.includes("Couldn't reach BraveBrand"));assert.equal(f.requests(),3);assert.equal(localStorage.getItem('bravebrand.team.key'),'1'.repeat(24));assert.equal(f.calls.length,0);}finally{f.close();}});
test('refused access clears saved link without hiring',async()=>{const f=await fixture({refused:true});try{await wait(()=>f.root.textContent.includes("isn't recognised"));assert.equal(localStorage.getItem('bravebrand.team.key'),null);assert.equal(f.calls.length,0);}finally{f.close();}});
test('existing Simon is not imported again',async()=>{const f=await fixture({existing:true});try{await f.hire();assert.equal(f.calls.length,0);assert.match(f.root.querySelector('#spot-act').textContent,/on your team/);}finally{f.close();}});

for(const mobile of [false,true])test(`${mobile?'narrow':'wide'}: Standard to Premium unlock preserves Simon and hires Bob once`,async()=>{
 const f=await fixture({mobile,upgrade:true,existing:true});try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Standard');
  f.root.querySelector('[aria-label^="Content Manager"]').click();
  await wait(()=>f.root.querySelector('[data-premium-entry]'));
  assert.equal(f.root.querySelector('#spotlink'),null);
  assert.equal(f.root.querySelector('#spot-act .cta').textContent,'Upgrade to Premium in Skool');
  f.root.querySelector('[data-premium-entry]').click();
  assert.equal(f.root.querySelector('#spot-act a.cta'),null);
  f.root.querySelector('[data-premium-back]').click();
  assert.equal(f.root.querySelector('#spotlink'),null);
  f.root.querySelector('[data-premium-entry]').click();

  assert.match(f.root.querySelector('#spot-act').textContent,/Unlock your full team/);
  assert.equal(f.calls.length,0);
  const submit=value=>{f.root.querySelector('#spotlink').value=value;f.root.querySelector('form[data-unlock]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));};
  submit('not a link');assert.match(f.root.querySelector('#spot-act').textContent,/isn't a BraveBrand/);assert.equal(f.calls.length,0);
  submit('https://home.bravebrand.com/'+'2'.repeat(24)+'/');
  await wait(()=>f.root.querySelector('[data-hire="content"]'));
  assert.equal(f.root.querySelector('#tiername').textContent,'Premium');
  assert.equal(localStorage.getItem('bravebrand.team.key'),'2'.repeat(24));
  assert.equal(f.calls.length,0,'Switching access must not create or update any employee');
  f.root.querySelector('[data-hire="content"]').click();
  await wait(()=>f.calls.length===1);
  assert.equal(f.calls[0].name,'Bob — Content Manager');
  assert.equal(f.calls[0].instructions,f.card.definition.systemPrompt);
  assert.equal(f.calls[0].config.model,'opus');
  await wait(()=>!f.root.querySelector('#spotlight').classList.contains('open'));
  await f.hire();assert.equal(f.calls.length,1,'Existing Simon is retained without reimport');
  const reopened=await f.reopen();await wait(()=>reopened.querySelector('#tiername').textContent==='Premium');
  assert.equal(f.calls.length,1,'Reopening does not import employees');
  await wait(()=>reopened.querySelector('[aria-label^="Digital Home Manager"]').textContent.includes('Hired'));
  await wait(()=>reopened.querySelector('[aria-label^="Content Manager"]').textContent.includes('Hired'));
 }finally{f.close();}
});

test('footer Change access link upgrades in the same plugin without creating employees',async()=>{
 const f=await fixture({upgrade:true,existing:true});try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Standard');
  f.root.querySelector('#changelink').click();assert.equal(f.root.querySelector('#gate').hidden,false);
  f.root.querySelector('#gatelink').value='https://home.bravebrand.com/'+'2'.repeat(24)+'/';
  f.root.querySelector('#gate').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>f.root.querySelector('#tiername').textContent==='Premium');assert.equal(f.calls.length,0);
 }finally{f.close();}
});
test('offline upgrade retains the entered Premium link and recovers on reopening',async()=>{
 const options={upgrade:true,existing:true};const f=await fixture(options);try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Standard');
  f.root.querySelector('[aria-label^="Content Manager"]').click();await wait(()=>f.root.querySelector('[data-premium-entry]'));f.root.querySelector('[data-premium-entry]').click();
  options.offline=true;f.root.querySelector('#spotlink').value='2'.repeat(24);
  f.root.querySelector('form[data-unlock]').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>f.root.querySelector('#spot-act').textContent.includes("Couldn't reach BraveBrand"));
  assert.equal(localStorage.getItem('bravebrand.team.key'),'2'.repeat(24));assert.equal(f.calls.length,0);
  options.offline=false;const reopened=await f.reopen();await wait(()=>reopened.querySelector('#tiername').textContent==='Premium');assert.equal(f.calls.length,0);
 }finally{f.close();}
});

for (const name of ['Blaze (Video Editor & Ads Manager)', 'Blaze (Video Editor)', 'Blaze', 'Blaze (Unrelated Role)']) test('Blaze recognition: '+name,async()=>{
 const f=await fixture({names:[name]});try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Premium');
  f.root.querySelector('[aria-label^="Video Editor"]').click();
  await wait(()=>f.root.querySelector('[data-hire="adsmanager"]') || f.root.querySelector('#spot-act').textContent.includes('on your team'));
  const known=['Blaze (Video Editor & Ads Manager)','Blaze (Video Editor)'].includes(name);
  assert.equal(f.root.querySelector('#spot-act').textContent.includes('on your team'),known);
  assert.equal(!!f.root.querySelector('[data-hire="adsmanager"]'),!known);
  assert.equal(f.calls.length,0);
 }finally{f.close();}
});

test('published old plugin to corrected plugin preserves access and customised agents',async()=>{
 const old=execFileSync('git',['show','25a6ee94b6b9bded556ff5c64bfce853bbe93349:dist/plugin.js'],{encoding:'utf8'});
 const records=[
  {name:'Simon — Digital Home Manager',id:'existing-simon',instructions:'Owner-customised Simon instructions',config:{model:'owner-choice'},memory:{project:'Keep my Home'}},
  {name:'Blaze (Video Editor & Ads Manager)',id:'existing-blaze',instructions:'Keep customised Blaze',config:{model:'owner-choice'}}
 ];
 const before=structuredClone(records);
 const f=await fixture({source:old,records});try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Premium');
  const access=localStorage.getItem('bravebrand.team.key');
  const updated=await f.replacePlugin();
  await wait(()=>updated.querySelector('#tiername').textContent==='Premium');
  await wait(()=>updated.querySelector('[aria-label^="Video Editor"]').getAttribute('aria-label').includes('on your team'));
  assert.deepEqual(records,before);
  assert.equal(localStorage.getItem('bravebrand.team.key'),access);
  assert.equal(f.calls.length,0,'Plugin replacement never imports or rewrites an employee');
  updated.querySelector('[aria-label^="Digital Home Manager"]').click();
  await wait(()=>updated.querySelector('#spot-act').textContent.includes('on your team'));
  assert.equal(f.calls.length,0);
 }finally{f.close();}
});

test('Premium can hire Fred once or recognise the manual import', async()=>{
 for(const names of [[],['Fred'],['Fred (Graphic Designer)']]){
  const f=await fixture({names});
  try{
   const button=f.root.querySelector('[data-seat="fred"]');
   await wait(()=>!button.hidden);
   button.click();
   if(!names.length){
    await wait(()=>f.root.querySelector('[data-hire="fred"]'));
    f.root.querySelector('[data-hire="fred"]').click();
    await wait(()=>f.calls.length===1);
    assert.equal(f.calls[0].config.model,'claude-opus-5-5');
    assert.equal(f.calls[0].picture,'https://images.example/buzz.png');
    assert.equal(f.calls[0].name,'Fred (Graphic Designer)');
    assert.equal(f.calls[0].instructions,'Fred instructions');
    button.click();
   }
   await wait(()=>f.root.querySelector('#spot-act').textContent.includes('on your team'));
   assert.equal(f.root.querySelector('[data-hire="fred"]'),null);
  } finally { f.close(); }
 }
});
test('Standard has no Fred hire action',async()=>{
 const f=await fixture({tier:'standard'});
 try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Standard');
  const button=f.root.querySelector('[data-seat="fred"]');
  assert.equal(button.hidden,false);
  assert.equal(button.nextElementSibling.dataset.seat,"salesrep");
  assert.equal(button.querySelector('.btext').textContent,'Graphic Designer');
  assert.match(button.querySelector('.fig img').src,/fred-studio-loop\.png$/);
  button.click();
  assert.deepEqual([...f.root.querySelectorAll('#spot-stats dt')].map(el=>el.textContent),['You get','They run','So you']);
  assert.match(f.root.querySelector('#spot-stats').textContent,/Three visual routes/);
  assert.equal(f.root.querySelector('#spot-name').textContent,'Graphic Designer');
  assert.equal(f.root.querySelector('[data-hire="fred"]'),null);
 } finally {f.close();}
});

test('hiring uses defaults directly even when provider model controls are available',async()=>{
 let rendered=0;
 const CreateModel=()=>{rendered++;return React.createElement('button',null,'Choose model');};
 const f=await fixture({types:[{...claude,CreateModel}]});
 try{
  await f.hire();await wait(()=>f.calls.length===1);
  assert.equal(rendered,0);
  assert.equal(document.querySelector('[data-hire-review]'),null);
  assert.deepEqual(f.calls[0].config,{...defaults,model:'opus'});
  assert.equal(f.calls[0].instructions,f.card.definition.systemPrompt);
 }finally{f.close();}
});

test('an older Premium link shows Gordy locked; the current link unlocks him and keeps the team', async()=>{
 const f=await fixture({gordy:true});
 const own='9'.repeat(24),team='1'.repeat(24);
 try{
  const seat=f.root.querySelector('[data-seat="salesrep"]');
  await wait(()=>f.seen.includes(`/${team}/gordy-proposals/manifest.json`));
  seat.click();
  await wait(()=>f.root.querySelector('#spot-act').textContent.includes('Gordy needs your latest link'));
  assert.equal(f.root.querySelector('[data-hire="salesrep"]'),null);
  assert.equal(f.root.querySelector('#spot-act a.cta'),null,'a Premium member is not sent to upgrade');
  f.root.querySelector('#spotlink').value=`https://home.bravebrand.com/?key=${own}`;
  f.root.querySelector('#spot-act form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>f.root.querySelector('[data-hire="salesrep"]'));
  assert.equal(localStorage.getItem('bravebrand.team.key'),own);
  assert.equal(f.root.querySelector('#tiername').textContent,'Premium');
  f.root.querySelector('[data-hire="salesrep"]').click();
  await wait(()=>f.calls.length===1);
  assert.equal(f.calls[0].name,'Gordy');
  assert.equal(f.calls[0].instructions,'Gordy instructions');
  assert.equal(f.calls[0].picture,'https://images.example/gordy.png');
  assert.equal(f.calls[0].config.model,'claude-opus-5-5');
  assert.ok(f.seen.includes(`/${own}/gordy-proposals/1/gordy.agent.json`));
  // everyone else is still read from the team's folder, never from Gordy's
  assert.deepEqual(f.seen.filter(p=>p.startsWith(`/${own}/`)&&!p.includes('/gordy-proposals/')),[`/${own}/membership.json`]);
  assert.ok(f.seen.filter(p=>p===`/${team}/architect/manifest.json`).length>=2);
  f.root.querySelector('[data-seat="architect"]').click();
  await wait(()=>f.root.querySelector('[data-hire="architect"]'));
  f.root.querySelector('[data-hire="architect"]').click();
  await wait(()=>f.calls.length===2);
  assert.equal(f.calls[1].instructions,f.card.definition.systemPrompt);
  assert.ok(f.seen.includes(`/${team}/architect/builder.agent.json`));
 } finally { f.close(); }
});
test('Standard sees Gordy as a Premium upgrade and never asks for his files',async()=>{
 const f=await fixture({gordy:true,tier:'standard'});
 try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Standard');
  f.root.querySelector('[data-seat="salesrep"]').click();
  await wait(()=>f.root.querySelector('#spot-act').textContent.includes('Want the full team?'));
  assert.equal(f.root.querySelector('[data-hire="salesrep"]'),null);
  assert.doesNotMatch(f.root.querySelector('#spot-act').textContent,/latest link/);
  assert.equal(f.seen.some(p=>p.includes('gordy')),false);
 } finally { f.close(); }
});

const trainingFor=(t,body='One\n')=>{
 const home=mkdtempSync(join(tmpdir(),'bb-hire-'));t.after(()=>rmSync(home,{recursive:true,force:true}));
 const archive=new Uint8Array(gzipSync(writeTar([{path:'simon/SKILL.md',mode:0o644,bytes:new TextEncoder().encode(body)}])));
 const prompt=`Work.\n\nURL: https://home.bravebrand.com/${'1'.repeat(24)}/architect/t.tar.gz\nSHA-256: ${createHash('sha256').update(archive).digest('hex')}\n`;
 return{archive,prompt,file:join(home,'.claude/skills/simon/SKILL.md'),host:testHost(home,()=>({status:200,body:archive}))};
};
test('hiring installs the training before the employee joins',async t=>{
 const s=trainingFor(t),f=await fixture({prompt:s.prompt,host:s.host});try{
  await f.hire();await wait(()=>f.calls.length===1);
  assert.equal(read(s.file,'utf8'),'One\n');assert.equal(f.calls[0].instructions,s.prompt);
  await wait(()=>f.root.querySelector('#pulse').textContent.includes('Training is in place.'));
 }finally{f.close();}
});
test('a failed training install still hires, with the card as the backup',async t=>{
 const s=trainingFor(t),f=await fixture({prompt:s.prompt,host:{...s.host,requestBytes:async()=>({status:200,body:new Uint8Array([1])})}});try{
  await f.hire();await wait(()=>f.calls.length===1);
  assert.equal(existsSync(s.file),false);assert.equal(f.calls[0].instructions,s.prompt);
  await wait(()=>f.root.querySelector('#pulse').textContent.includes('Training gets added on the first job.'));
 }finally{f.close();}
});
test('Update training adds it for an employee already hired, keeps the owner’s changes, and hires nobody',async t=>{
 const s=trainingFor(t),name='Simon — Digital Home Manager';
 const f=await fixture({prompt:s.prompt,host:s.host,records:[{name,type:claude.key,place:'here'}]});try{
  await f.hire();const button=()=>f.root.querySelector('[data-train]'),said=text=>wait(()=>f.root.querySelector('#spot-act').textContent.includes(text));
  button().click();await said('training is updated');assert.equal(read(s.file,'utf8'),'One\n');
  button().click();await said('already up to date');
  writeFileSync(s.file,'Mine\n');button().click();await said('your own changes, so they were left as they are: simon');
  assert.equal(read(s.file,'utf8'),'Mine\n');assert.equal(f.calls.length,0);
 }finally{f.close();}
});
for(const [why,record,host] of [['an employee on another computer',{type:claude.key,place:'elsewhere'},true],['an older Buzz',{type:claude.key},false]])test(`no Update training for ${why}`,async t=>{
 const s=trainingFor(t),f=await fixture({prompt:s.prompt,host:host?s.host:{},records:[{name:'Simon — Digital Home Manager',...record}]});try{
  await f.hire();assert.match(f.root.querySelector('#spot-act').textContent,/on your team/);assert.equal(f.root.querySelector('[data-train]'),null);
 }finally{f.close();}
});
test('Blaze, whose card says only his first name, shows as hired afterwards',async()=>{
 const f=await fixture({cardName:'Blaze'});try{
  await wait(()=>f.root.querySelector('#tiername').textContent==='Premium');f.root.querySelector('[aria-label^="Video Editor"]').click();
  await wait(()=>f.root.querySelector('[data-hire="adsmanager"]'));f.root.querySelector('[data-hire="adsmanager"]').click();
  await wait(()=>f.calls.length===1);assert.equal(f.calls[0].name,'Blaze (Video Editor)');await wait(()=>f.root.querySelector('[aria-label="Video Editor, on your team"]'));
 }finally{f.close();}
});
