// Buzz's `host`, for tests: the real tar, in a throwaway home folder.
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
export const testHost=(home,download,hooks={})=>{
  const runs=[];
  return {runs,
    requestBytes:async input=>download(input.url),
    spawn:async(id,{args=[],cwd,env={},onStdout})=>{
      if(id!=='training')throw Error('Undeclared process '+id);
      if(args.length>256)throw Error('Invalid process arguments');
      if(!cwd.startsWith('~/'))throw Error('Outside the test home');
      const dir=join(home,cwd.slice(2));mkdirSync(dir,{recursive:true});runs.push({args,cwd});hooks.before?.(args,dir);
      const child=spawn(hooks.program??'tar',args,{cwd:dir,env:{...process.env,HOME:home,...env}});
      child.stdout.setEncoding('utf8');child.stdout.on('data',d=>onStdout?.(d));child.stderr.resume();child.stdin.on('error',()=>{});
      const exited=new Promise(r=>{child.on('close',code=>r(code));child.on('error',()=>r(null));});
      return {exited,kill:async()=>{child.kill();},end:(data='')=>new Promise((ok,no)=>child.stdin.end(data,e=>e?no(e):ok()))};
    }};
};
