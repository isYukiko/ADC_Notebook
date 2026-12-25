import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {buildSync} from 'esbuild';

// Use the same resolver and type erasure as the desktop bundle. Include even modules
// not yet reachable from the startup entry. No build output is written to the app.
function graph(root:string){
  const entries=readdirSync(root,{recursive:true,encoding:'utf8'})
    .filter(name=>/\.[cm]?[jt]sx?$/.test(name)&&!name.endsWith('.d.ts'));
  const {metafile}=buildSync({
    absWorkingDir:root,entryPoints:entries,platform:'browser',format:'iife',target:'chrome134',
    bundle:true,treeShaking:false,metafile:true,write:false,outdir:'out',logLevel:'silent'
  });
  const edges=new Map<string,string[]>();
  for(const [name,file] of Object.entries(metafile.inputs)){
    edges.set(name,file.imports.filter(edge=>!edge.external).map(edge=>edge.path));
  }
  return edges;
}

function check(edges:Map<string,string[]>){
  const done=new Set<string>(),stack:string[]=[];
  const visit=(name:string)=>{
    if(done.has(name))return;
    const start=stack.indexOf(name);
    if(start!==-1)assert.fail('Renderer cycle: '+[...stack.slice(start),name].join(' -> '));
    stack.push(name);
    const imports=edges.get(name);
    assert.ok(imports,'Missing module '+name);
    for(const target of imports)visit(target);
    stack.pop();
    done.add(name);
  };
  for(const name of edges.keys())visit(name);
  for(const [name,imports] of edges){
    for(const target of imports){
      assert.notEqual(target,'renderer.ts',name+' imports the startup entry');
      if(target==='desktop/render-document.ts')
        assert.equal(name,'renderer.ts',name+' bypasses the editor store');
      if(target==='desktop/editor-store.ts')
        assert.ok(['renderer.ts','desktop/runtime.ts','desktop/editor-commit.ts'].includes(name),
          name+' must commit through editor-commit.ts');
      if(name==='desktop/runtime.ts')
        assert.equal(target,'desktop/editor-store.ts','Runtime imports '+target);
      if(name==='desktop/editor-store.ts'||name==='desktop/contracts.ts')
        assert.fail(name+' must be independent of runtime modules, found '+target);
    }
  }
}

test('renderer dependencies are acyclic and only the entry connects document rendering',()=>{
  const edges=graph(path.resolve('src/shell/renderer'));
  check(edges);
  assert.ok(edges.get('renderer.ts')?.includes('desktop/render-document.ts'));
  assert.ok(edges.get('desktop/runtime.ts')?.includes('desktop/editor-store.ts'));
  assert.ok(edges.get('desktop/editor-commit.ts')?.includes('desktop/editor-store.ts'));
  assert.ok(edges.has('desktop/contracts.ts'));
});

test('the guard reports the complete cycle but permits type-only references',t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'adc-architecture-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(path.join(dir,'desktop'));
  const write=(name:string,source:string)=>writeFileSync(path.join(dir,'desktop',name+'.ts'),source);
  write('a',"export {b} from './b.js'; export type T=string;");
  write('b',"export const b=()=>import('./c.js');");
  write('c',"import type {T} from './a.js'; export const value:T='ok';");
  check(graph(dir));
  write('c',"export const value=require('./a.js');");
  assert.throws(()=>check(graph(dir)),/Renderer cycle: (desktop\/\w\.ts) -> desktop\/\w\.ts -> desktop\/\w\.ts -> \1/);
  write('c',"import './c.js';");
  assert.throws(()=>check(graph(dir)),/desktop\/c.ts -> desktop\/c.ts/);
});

test('the guard blocks reverse imports even without a cycle',()=>{
  for(const [source,target] of [
    ['desktop/editor-store.ts','desktop/ui-status.ts'],
    ['desktop/runtime.ts','desktop/core-commands.ts'],
    ['desktop/core-history.ts','desktop/editor-store.ts'],
    ['desktop/tags-table.ts','desktop/render-document.ts'],
    ['desktop/ui-tools.ts','renderer.ts']
  ] as const){
    assert.throws(()=>check(new Map([[source,[target]],[target,[]]])),assert.AssertionError);
  }
});
