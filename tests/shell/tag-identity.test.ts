import test from 'node:test';
import assert from 'node:assert/strict';
import {annotation,canConvert,conversionTargets,listedInFiles,mergeableText,tagKind} from '../../src/tags/identity';

test('Annotation shares paragraph storage but has independent discovery and merge rules',()=>{
  const field={name:'Supply',width:33 as const,color:'#2769de',defaultValue:'1.8 V'};
  const text={kind:'paragraph',tags:{}};
  const item={kind:'paragraph',tags:{field}};
  assert.equal(tagKind(item),'field');
  assert.equal(annotation(item),field);
  assert.equal(item.kind,'paragraph');
  assert.deepEqual([text,item].map(listedInFiles),[false,true]);
  assert.deepEqual([text,item].map(mergeableText),[true,false]);
  assert.deepEqual([text,item].map(canConvert),[true,true]);
  assert.deepEqual(conversionTargets,['paragraph','field','code']);
  for(const kind of ['conclusion','image','table','code','math']){
    const block={kind,tags:{field}};
    assert.equal(tagKind(block),kind);
    assert.equal(annotation(block),undefined);
    assert.equal(listedInFiles(block),true);
    assert.equal(mergeableText(block),false);
    assert.equal(canConvert(block),kind==='conclusion'||kind==='code');
  }
});
