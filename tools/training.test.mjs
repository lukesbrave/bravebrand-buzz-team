import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,symlinkSync,statSync,readdirSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {installTraining,trainingOf,unpack,writeTar,readTar,fingerprint} from './training.js';
import {testHost} from './training-host.mjs';
const CLAUDE='buzz.claude-code/claude-code',CODEX='buzz.codex/codex',GOOSE='buzz.goose/goose';
const bytes=v=>typeof v==='string'?new TextEncoder().encode(v):new Uint8Array(v);
const hash=v=>createHash('sha256').update(v).digest('hex');
const skill=(version,body='')=>`---\nname: x\n${version?`version: ${version}\n`:''}---\n${body}`;
const pack=files=>new Uint8Array(gzipSync(writeTar(Object.entries(files).map(([path,v])=>({path,mode:path.endsWith('.sh')?0o755:0o644,bytes:bytes(v)})))));
const url='https://home.bravebrand.com/'+'1'.repeat(24)+'/bob/training.tar.gz';
const card=archive=>`Instructions.\n\nURL: ${url}\nSHA-256: ${hash(archive)}\n\nThe exact digest above.`;
const setup=t=>{
  const home=realpathSync(mkdtempSync(join(tmpdir(),'bb-training-')));t.after(()=>rmSync(home,{recursive:true,force:true}));
  const at=p=>join(home,'.claude/skills',p);
  return {home,at,write:(p,v)=>{mkdirSync(dirname(at(p)),{recursive:true});writeFileSync(at(p),v);},read:p=>readFileSync(at(p),'utf8'),
    install:(files,{type=CLAUDE,known=new Set(),hooks}={})=>{const a=pack(files);const host=testHost(home,()=>({status:200,body:a}),hooks);return installTraining(host,type,card(a),known);}};
};
const V1={'bob/SKILL.md':skill('2026-01-01.1'),'bob/references/a.md':'Old é ✓\n','bob/run.sh':'echo 1\n','team/SKILL.md':skill('2026-01-01.1','t1')};
const V2={...V1,'bob/SKILL.md':skill('2026-01-01.10'),'bob/references/a.md':'New\n','bob/b.png':[0,255,137,80,13,10,0]};

for(const [type,folder] of [[CLAUDE,'.claude/skills'],[CODEX,'.agents/skills'],[GOOSE,'.agents/skills']])test(`${type}: installs into ${folder} and nowhere else`,async t=>{
  const s=setup(t),r=await s.install(V2,{type});
  assert.deepEqual(r.added,['bob','team']);assert.equal(r.backup,null);
  for(const [p,v] of Object.entries(V2))assert.deepEqual(new Uint8Array(readFileSync(join(s.home,folder,p))),bytes(v));
  if(process.platform!=='win32')assert.equal(statSync(join(s.home,folder,'bob/run.sh')).mode&0o111,0o111);
  assert.deepEqual(readdirSync(s.home),[folder.split('/')[0]]);
});
test('a second hire leaves a shared skill alone and adds its own',async t=>{
  const s=setup(t);await s.install(V1);
  const r=await s.install({'lalie/SKILL.md':skill('2026-01-01.1'),'team/SKILL.md':V1['team/SKILL.md']});
  assert.deepEqual([r.added,r.same,r.kept],[['lalie'],['team'],[]]);
});
test('an untouched older version is updated, with a backup',async t=>{
  const s=setup(t);await s.install(V1);const r=await s.install(V2);
  assert.deepEqual([r.updated,r.same],[['bob'],['team']]);assert.equal(s.read('bob/references/a.md'),'New\n');
  assert.equal(readFileSync(join(s.home,r.backup.slice(2),'bob/references/a.md'),'utf8'),'Old é ✓\n');
});
test('training an agent downloaded itself is recognised by its published fingerprint',async t=>{
  const s=setup(t);for(const [p,v] of Object.entries(V1))s.write(p,v);
  const known=new Set(await Promise.all(Object.entries(V1).map(([p,v])=>fingerprint(p,hash(v)))));
  assert.deepEqual((await s.install(V2,{known})).updated,['bob']);
});
test('a skill its owner changed is left whole, and the rest still installs',async t=>{
  const s=setup(t);await s.install(V1);s.write('bob/references/a.md','Mine\n');
  const r=await s.install({...V2,'new/SKILL.md':skill('2026-01-01.1')});
  assert.deepEqual(r.kept,[{skill:'bob',reason:'changed'}]);assert.deepEqual(r.added,['new']);
  assert.equal(s.read('bob/references/a.md'),'Mine\n');assert.equal(s.read('bob/SKILL.md'),V1['bob/SKILL.md']);assert.equal(existsSync(s.at('bob/b.png')),false);
});
test('a newer skill is never taken back, comparing .10 after .9',async t=>{
  const s=setup(t);await s.install(V2);
  const r=await s.install({...V2,'bob/SKILL.md':skill('2026-01-01.9')});
  assert.deepEqual(r.kept,[{skill:'bob',reason:'newer'}]);assert.equal(s.read('bob/SKILL.md'),V2['bob/SKILL.md']);
});
test('a linked skill is left alone, and so is what it links to',async t=>{
  const s=setup(t),away=join(s.home,'mine');mkdirSync(away);writeFileSync(join(away,'SKILL.md'),'mine');
  mkdirSync(s.at(''),{recursive:true});symlinkSync(away,s.at('bob'));
  assert.deepEqual((await s.install(V1)).kept,[{skill:'bob',reason:'linked'}]);assert.deepEqual(readdirSync(away),['SKILL.md']);
});
test('a file that appears meanwhile is never written over, and is reported',async t=>{
  const s=setup(t);let done=false;
  await assert.rejects(s.install(V1,{hooks:{before:(args)=>{if(args[0]==='-xkf'&&!done){done=true;s.write('bob/references/a.md','Theirs');}}}}),/didn't save|Couldn't write/);
  assert.equal(s.read('bob/references/a.md'),'Theirs');
});
test('running it twice changes nothing',async t=>{
  const s=setup(t);await s.install(V1);const before=statSync(s.at('.bravebrand-training.json')).mtimeMs;
  assert.deepEqual((await s.install(V1)).same,['bob','team']);assert.equal(statSync(s.at('.bravebrand-training.json')).mtimeMs,before);
});
test('a wrong checksum, a refused download and no tar all install nothing',async t=>{
  const s=setup(t),a=pack(V1),off=pack(V2);
  await assert.rejects(installTraining(testHost(s.home,()=>({status:200,body:off})),CLAUDE,card(a)),/checksum/);
  await assert.rejects(installTraining(testHost(s.home,()=>({status:404,body:a})),CLAUDE,card(a)),/404/);
  await assert.rejects(installTraining({requestBytes(){}},CLAUDE,card(a)),/can't install/);
  await assert.rejects(s.install(V1,{hooks:{program:'no-such-tar'}}));
  assert.equal(existsSync(s.at('bob')),false);
});
test('unsafe archives are refused',async()=>{
  const plain=writeTar([{path:'bob/SKILL.md',mode:0o644,bytes:bytes('x')}]);
  const retype=c=>{const b=plain.slice();b[156]=c.charCodeAt(0);b.set(bytes('        '),148);const sum=b.subarray(0,512).reduce((x,y)=>x+y,0);b.set(bytes(sum.toString(8).padStart(6,'0')+'\0 '),148);return b;};
  for(const type of ['1','2','3'])await assert.rejects(unpack(new Uint8Array(gzipSync(retype(type)))),/shouldn't/);
  for(const path of ['../x/y','/etc/x','bob/../../x','loose.md','bob/.hidden','-rf/x','@a/x','bob/x.','bob\\x/y','C:/x'])await assert.rejects(unpack(pack({[path]:'x'})),/shouldn't/,path);
  await assert.rejects(unpack(pack({'bob/a.md':'1','bob/A.md':'2'})),/shouldn't/);
  const broken=plain.slice();broken[0]^=1;assert.throws(()=>readTar(broken),/damaged/);assert.throws(()=>readTar(plain.slice(0,512)),/cut short/);
});
test('a card names exactly one archive and one checksum',()=>{
  const a=pack(V1),two=url.replace('bob','eve');
  assert.deepEqual(trainingOf(card(a)),{url,sha256:hash(a)});
  assert.equal(trainingOf('No training'),null);assert.equal(trainingOf(card(a)+two),null);assert.equal(trainingOf(card(a)+' SHA-256: '+'0'.repeat(64)),null);
  assert.equal(trainingOf(card(a).replace('home.bravebrand.com','evil.example')),null);
});
