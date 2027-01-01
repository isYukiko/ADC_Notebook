import assert from 'node:assert/strict';
import test from 'node:test';
import type {Block,Project} from '../../src/contracts';
import {readRecord,exportRecord} from '../../src/shell/ic-records';

test('legacy simulation preserves custom fields, extra runs and screenshot references on read and export',()=>{
  const block={kind:'simulation',name:'AMP',circuitRevision:'R1',conclusion:[],
    fieldLayout:[{key:'custom-note',label:'Bias voltage',custom:{owner:'Variables',value:'0.7 V'}}],
    additionalInteractives:[{process:'SS',analyses:[{analysis:'tran',options:'stop=10u',outputs:'Vout'}]}],
    fileRefs:[{screenshot:'Variables',fileId:'shot',alignment:'right'}]} as unknown as Block;
  const project={files:{}} as Project;
  const snapshot=JSON.stringify(block);
  const record=readRecord(block,project)!;
  assert.equal(record.fields['custom-note'],'0.7 V');
  assert.equal(record.fields['Interactive 2 · Outputs 1'],'Vout');
  const exported=exportRecord(block,project)!;
  assert.ok(Object.entries(exported.fields).some(([key,v])=>key.includes('Bias voltage')&&v==='0.7 V'));
  assert.equal(exported.screenshots?.[0]?.fileId,'shot');
  assert.equal(exported.screenshots?.[0]?.alignment,'right');
  assert.equal(JSON.stringify(block),snapshot);
});
