import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import * as zlib from 'node:zlib';
import {DesktopSessionController} from '../../src/shell/desktop-session';
import {texToOmml} from '../../src/print/tex-omml';
import {writeWord} from '../../src/print/word';
import {officePicture} from '../../src/shell/word-images';
import {wordParts,xml,all,child} from '../../src/shell/word-package';

const crc32=require('buffer-crc32') as {unsigned(data:Buffer):number};

function makeStoredZip(entries:Record<string,Buffer>):Buffer{
  const locals:Buffer[]=[];
  const centrals:Buffer[]=[];
  let offset=0;
  for(const [name,data] of Object.entries(entries)){
    const nameBuf=Buffer.from(name,'utf8');
    const crc=crc32.unsigned(data);
    const local=Buffer.alloc(30+nameBuf.length);
    local.writeUInt32LE(0x04034b50,0);
    local.writeUInt16LE(20,4);
    local.writeUInt32LE(crc,14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(data.length,22);
    local.writeUInt16LE(nameBuf.length,26);
    nameBuf.copy(local,30);
    locals.push(local,data);
    const central=Buffer.alloc(46+nameBuf.length);
    central.writeUInt32LE(0x02014b50,0);
    central.writeUInt16LE(20,4);
    central.writeUInt16LE(20,6);
    central.writeUInt32LE(crc,16);
    central.writeUInt32LE(data.length,20);
    central.writeUInt32LE(data.length,24);
    central.writeUInt16LE(nameBuf.length,28);
    central.writeUInt32LE(offset,42);
    nameBuf.copy(central,46);
    centrals.push(central);
    offset+=local.length+data.length;
  }
  const cd=Buffer.concat(centrals);
  const count=Object.keys(entries).length;
  const eocd=Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50,0);
  eocd.writeUInt16LE(count,8);
  eocd.writeUInt16LE(count,10);
  eocd.writeUInt32LE(cd.length,12);
  eocd.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,cd,eocd]);
}

test('Office clipboard preserves single image bytes and respects cropped or composite artwork',async()=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+uoAAAAASUVORK5CYII=','base64');
  const sample=(extra='',more='')=>officePicture(makeStoredZip({
    'clipboard/drawings/drawing1.xml':Buffer.from(
      '<a:graphic><a:pic><a:blip/><a:prstGeom prst="rect"/>'+extra+'</a:pic>'+more+'</a:graphic>'),
    'clipboard/media/image1.png':png,
  }));
  assert.deepEqual(await sample(),{format:'png',data:png});
  assert.equal(await sample('<a:srcRect l="50000"/>'),undefined);
  assert.equal(await sample('<a:xfrm rot="5400000"/>'),undefined);
  assert.equal(await sample('','<a:sp/>'),undefined);
  assert.equal(await sample('','<a:pic/>'),undefined);
});

test('Word import preserves headings, formatting, Office math, merged cells and managed images on reopen',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-word-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.createProject('Word');
  const file=path.join(root,'导入测试.docx');
  fs.copyFileSync(path.resolve('tests/fixtures/word-import.docx'),file);
  const first=await s.importWord(file);
  assert.ok(first.ok,first.message);
  const id=first.state.activeDocumentId!;
  assert.deepEqual(first.state.outline.map(s=>s.number),['1','1.1']);
  assert.equal(first.state.outline[0]?.titleText,'增益测试');
  const para=first.state.sections[0]!.blocks[0]!;
  assert.equal(para.alignment,'center');
  assert.match(para.html,/<strong>Bold /);
  assert.match(para.html,/katex/);
  const doc=s.getActiveDocumentAndProject()!.document;
  const parts=Object.values(doc.blocks);
  assert.ok(parts.some(b=>b.kind==='math'&&b.tex==='[\\sqrt{y}]'));
  assert.match(para.text,/\(x\)/);
  assert.ok(parts.some(b=>b.kind==='paragraph'&&b.nodes.some(n=>n.kind==='text'&&n.text.includes('正文（保留）'))));
  const images=parts.filter(b=>b.kind==='image');
  assert.equal(images.length,process.platform==='win32'?3:2);
  for(const image of images)assert.equal(fs.readFileSync(s.imagePath(id,image.id)!).subarray(1,4).toString(),'PNG');
  const table=parts.find(b=>b.kind==='table')!;
  assert.equal(table.spans?.['-1:0']?.cols,2);
  assert.equal(table.spans?.['0:0']?.rows,2);
  assert.equal(table.rows[0]?.[1]?.text,'67 dB');
  const second=await s.importWord(file);
  assert.ok(second.state.documents.some(d=>d.name==='导入测试 (2)'));
  fs.writeFileSync(file,'Invalid ZIP');
  assert.equal((await s.importWord(file)).ok,false);
  assert.equal((await s.importWord(file.slice(0,-1))).ok,false);
  assert.equal(s.getState().documents.length,2);
  await s.reopenLibrary();
  assert.ok(s.openDocument(id).ok);
  assert.equal(fs.readFileSync(s.imagePath(id)!).subarray(1,4).toString(),'PNG');
});

test('Word import converts Visio OLE EMF and EMZ previews with display sizes and alignment',async t=>{
  if(process.platform!=='win32')return;
  const fixtureParts=await wordParts(path.resolve('tests/fixtures/word-import.docx'));
  const emf=fixtureParts.get('word/media/diagram.emf');
  assert.ok(emf,'fixture should contain synthetic diagram.emf');
  const emz=zlib.gzipSync(emf);
  const docXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:v="urn:schemas-microsoft-com:vml"
  xmlns:o="urn:schemas-microsoft-com:office:office">
  <w:body>
    <w:p><w:r><w:t>Visio schematic test</w:t></w:r></w:p>
    <w:p>
      <w:pPr><w:jc w:val="center"/></w:pPr>
      <w:r>
        <w:object w:dxaOrig="3195" w:dyaOrig="4425">
          <v:shape style="width:160pt;height:221pt"><v:imagedata r:id="rId1"/></v:shape>
          <o:OLEObject ProgID="Visio.Drawing.15" r:id="rId2"/>
        </w:object>
      </w:r>
      <w:r>
        <w:object w:dxaOrig="3600" w:dyaOrig="2400">
          <v:shape><v:imagedata r:id="rId3"/></v:shape>
          <o:OLEObject ProgID="Visio.Drawing.15" r:id="rId4"/>
        </w:object>
      </w:r>
    </w:p>
  </w:body>
</w:document>`;
  const relsXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/visio1.emf"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="embeddings/visio1.vsdx"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/visio2.emz"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="embeddings/visio2.vsdx"/>
</Relationships>`;
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-visio-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.createProject('Visio');
  const docxPath=path.join(root,'visio-test.docx');
  fs.writeFileSync(docxPath,makeStoredZip({
    'word/document.xml':Buffer.from(docXml,'utf8'),
    'word/_rels/document.xml.rels':Buffer.from(relsXml,'utf8'),
    'word/media/visio1.emf':emf,
    'word/media/visio2.emz':emz,
  }));
  const res=await s.importWord(docxPath);
  assert.ok(res.ok,res.message);
  const doc=s.getActiveDocumentAndProject()!.document;
  const blocks=Object.values(doc.blocks);
  assert.equal(blocks.some(b=>b.kind==='paragraph'&&b.nodes.some(n=>n.kind==='text'&&n.text.includes('[Image]'))),false);
  const images=blocks.filter((b):b is Extract<typeof b,{kind:'image'}>=>b.kind==='image');
  assert.equal(images.length,2);
  assert.equal(images[0]!.widthPx,213);
  assert.equal(images[0]!.heightPx,295);
  assert.equal(images[0]!.alignment,'center');
  assert.equal(images[1]!.widthPx,240);
  assert.equal(images[1]!.heightPx,160);
  assert.equal(images[1]!.alignment,'center');
  for(const img of images){
    const imgPath=s.imagePath(doc.id,img.id);
    assert.ok(imgPath);
    assert.equal(fs.readFileSync(imgPath).subarray(1,4).toString(),'PNG');
  }
});

test('Word import omits redundant braces around single-token math script bases',async t=>{
  const docXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    <w:p>
      <m:oMath>
        <m:sSub><m:e><m:r><m:t>V</m:t></m:r></m:e><m:sub><m:r><m:t>nominal</m:t></m:r></m:sub></m:sSub>
      </m:oMath>
      <w:r><w:t>, </w:t></w:r>
      <m:oMath>
        <m:sSup><m:e><m:r><m:t>T</m:t></m:r></m:e><m:sup><m:r><m:t>3</m:t></m:r></m:sup></m:sSup>
      </m:oMath>
      <w:r><w:t>, </w:t></w:r>
      <m:oMath>
        <m:sSubSup><m:e><m:r><m:t>n</m:t></m:r></m:e><m:sub><m:r><m:t>i</m:t></m:r></m:sub><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSubSup>
      </m:oMath>
      <w:r><w:t>, </w:t></w:r>
      <m:oMath>
        <m:sSub><m:e><m:r><m:t>α</m:t></m:r></m:e><m:sub><m:r><m:t>1</m:t></m:r></m:sub></m:sSub>
      </m:oMath>
      <w:r><w:t>, </w:t></w:r>
      <m:oMath>
        <m:sSub>
          <m:e><m:sSub><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sub><m:r><m:t>1</m:t></m:r></m:sub></m:sSub></m:e>
          <m:sub><m:r><m:t>2</m:t></m:r></m:sub>
        </m:sSub>
      </m:oMath>
      <w:r><w:t>, </w:t></w:r>
      <m:oMath>
        <m:nary>
          <m:naryPr><m:chr m:val="∫"/></m:naryPr>
          <m:sub><m:r><m:t>0</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>T</m:t></m:r></m:sup>
          <m:e><m:r><m:t>x</m:t></m:r></m:e>
        </m:nary>
      </m:oMath>
    </w:p>
  </w:body>
</w:document>`;
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-word-math-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.createProject('WordMath');
  const docxPath=path.join(root,'math-scripts.docx');
  fs.writeFileSync(docxPath,makeStoredZip({
    'word/document.xml':Buffer.from(docXml,'utf8'),
  }));
  const res=await s.importWord(docxPath);
  assert.ok(res.ok,res.message);
  const text=res.state.sections[0]!.blocks[0]!.text;
  assert.equal(text,'$V_{nominal}$, $T^{3}$, $n_{i}^{2}$, $α_{1}$, ${x_{1}}_{2}$, $\\int_{0}^{T}{x}$');
});

test('Word import converts eqArr piecewise cases and aligned multi-line equations without literal ampersands',async t=>{
  const docXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    <w:p>
      <m:oMathPara>
        <m:oMath>
          <m:r><m:t>h(t)=u(t)−u(t−</m:t></m:r>
          <m:sSub><m:e><m:r><m:t>T</m:t></m:r></m:e><m:sub><m:r><m:t>s</m:t></m:r></m:sub></m:sSub>
          <m:r><m:t>)=</m:t></m:r>
          <m:d>
            <m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr>
            <m:e>
              <m:eqArr>
                <m:e>
                  <m:r><m:t>&amp;1,&amp;</m:t></m:r>
                  <m:r><m:rPr><m:nor/></m:rPr><m:t>for </m:t></m:r>
                  <m:r><m:t>0≤t&lt;</m:t></m:r>
                  <m:sSub><m:e><m:r><m:t>T</m:t></m:r></m:e><m:sub><m:r><m:t>s</m:t></m:r></m:sub></m:sSub>
                </m:e>
                <m:e>
                  <m:r><m:t>&amp;0,&amp;</m:t></m:r>
                  <m:r><m:rPr><m:nor/></m:rPr><m:t>otherwise</m:t></m:r>
                </m:e>
              </m:eqArr>
            </m:e>
          </m:d>
        </m:oMath>
      </m:oMathPara>
    </w:p>
    <w:p>
      <m:oMathPara>
        <m:oMath>
          <m:r><m:t>y</m:t></m:r>
          <m:r><m:rPr><m:aln/></m:rPr><m:t>=ax+b</m:t></m:r>
        </m:oMath>
        <m:oMath>
          <m:r><m:rPr><m:aln/></m:rPr><m:t>=cx+d</m:t></m:r>
        </m:oMath>
      </m:oMathPara>
    </w:p>
  </w:body>
</w:document>`;
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-word-align-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.createProject('WordAlign');
  const docxPath=path.join(root,'align.docx');
  fs.writeFileSync(docxPath,makeStoredZip({
    'word/document.xml':Buffer.from(docXml,'utf8'),
  }));
  const res=await s.importWord(docxPath);
  assert.ok(res.ok,res.message);
  const blocks=res.state.sections[0]!.blocks;
  assert.equal(blocks[0]!.kind,'math');
  assert.equal(blocks[0]!.tex,'h(t)=u(t)-u(t-T_{s})=\\begin{cases}1,&\\text{for }0≤t<T_{s}\\\\0,&\\text{otherwise}\\end{cases}');
  assert.doesNotMatch(blocks[0]!.tex,/\\&/);
  assert.equal(blocks[1]!.kind,'math');
  assert.equal(blocks[1]!.tex,'\\begin{aligned}y&=ax+b\\\\&=cx+d\\end{aligned}');
});

test('Word export matches bandgap设计.docx layout/styles and round-trips through Word import',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-word-export-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.createProject('ExportTest');
  s.createDocument('DesignNote');
  const h1=s.insertSection({parentSectionId:null,level:1,titleText:'Bandgap Architecture'}).state.outline[0]!.sectionId;
  const h2=s.insertSection({parentSectionId:h1,level:2,titleText:'Temperature Coefficient $TC$'}).state.outline[1]!.sectionId;
  s.insertParagraph(h1,'参考电压 $V_{nominal}$ 与增益 $A_0$ 的推导说明。');
  s.insertMathBlock(h1,'TC=\\frac{V_{max}-V_{min}}{V_{nominal}}\\times\\frac{1}{T_{max}-T_{min}}',undefined,true);
  s.insertMathBlock(h1,'h(t)=\\begin{cases}1,&\\text{for }0\\le t<T_s\\\\0,&\\text{otherwise}\\end{cases}');
  s.insertMathBlock(h2,'S(f)=\\sum_{n=-\\infty}^{+\\infty}\\frac{1}{T}\\int_{-\\frac{T}{2}}^{\\frac{T}{2}}x(t)dt');
  s.insertParagraph(h2,'1. 第一项\n2. 第二项');
  s.insertConclusion(h2,'满足目标温漂指标。');
  s.pasteExcelTable(h2,'Spec\tTarget\n$V_{ref}$\t1.2 V');
  // Embed synthetic PNG from existing fixture
  const fixtureParts=await wordParts(path.resolve('tests/fixtures/word-import.docx'));
  const png=fixtureParts.get('word/media/image1.png')!;
  s.insertImage(h2,'wave.png',undefined,png);

  const ctx=s.getActiveDocumentAndProject()!;
  const outDocx=path.join(root,'exported.docx');
  writeWord(ctx.document,ctx.project,outDocx,id=>s.imagePath(ctx.document.id,id));
  assert.ok(fs.existsSync(outDocx));

  // Verify OOXML styles and A4 page geometry match bandgap设计.docx
  const parts=await wordParts(outDocx);
  const docXml=xml(parts.get('word/document.xml'));
  const stylesXml=xml(parts.get('word/styles.xml'));
  const sectPr=all(docXml,'w:sectPr')[0]!;
  assert.equal(child(sectPr,'w:pgSz')?.attr['w:w'],'11906');
  assert.equal(child(sectPr,'w:pgSz')?.attr['w:h'],'16838');
  assert.equal(child(sectPr,'w:pgMar')?.attr['w:left'],'1800');
  assert.equal(child(sectPr,'w:pgMar')?.attr['w:right'],'1800');
  const normalStyle=all(stylesXml,'w:style').find(st=>st.attr['w:styleId']==='a');
  assert.equal(child(child(normalStyle,'w:rPr'),'w:rFonts')?.attr['w:ascii'],'Times New Roman');
  assert.equal(child(child(normalStyle,'w:rPr'),'w:rFonts')?.attr['w:eastAsia'],'宋体');
  assert.equal(child(child(normalStyle,'w:pPr'),'w:spacing')?.attr['w:line'],'360');
  assert.equal(child(child(normalStyle,'w:pPr'),'w:jc')?.attr['w:val'],'both');
  const h1Style=all(stylesXml,'w:style').find(st=>st.attr['w:styleId']==='1');
  assert.equal(child(child(h1Style,'w:rPr'),'w:sz')?.attr['w:val'],'32');
  const textRunsWithText=all(docXml,'w:r').filter(r=>child(r,'w:t'));
  assert.ok(textRunsWithText.length>0);
  for(const run of textRunsWithText){
    const rf=child(child(run,'w:rPr'),'w:rFonts')?.attr;
    assert.equal(rf?.['w:ascii'],'Times New Roman');
    assert.equal(rf?.['w:hAnsi'],'Times New Roman');
    assert.equal(rf?.['w:eastAsia'],'宋体');
  }
  assert.ok(all(docXml,'m:oMath').length>=4,'should emit native OMML equations');
  assert.ok(all(docXml,'m:eqArr').length>=1,'should emit OMML eqArr for cases');
  assert.ok(all(docXml,'m:nary').length>=2,'should emit OMML nary for sum and integral');

  for(const n of all(docXml,'m:nary'))assert.ok(child(n,'m:e')?.children.length);
  // Round-trip: import exported .docx back into ADC Notebook
  const reimported=await s.importWord(outDocx);
  assert.ok(reimported.ok,reimported.message);
  assert.deepEqual(reimported.state.outline.map(o=>o.number),['1','1.1']);
  assert.equal(reimported.state.outline[0]!.titleText,'Bandgap Architecture');
  const roundDoc=s.getActiveDocumentAndProject()!.document;
  const roundBlocks=Object.values(roundDoc.blocks);
  assert.ok(roundBlocks.some(b=>b.kind==='image'),'round-tripped document preserves embedded image');
  assert.ok(roundBlocks.some(b=>b.kind==='table'),'round-tripped document preserves table');
  assert.ok(roundBlocks.some(b=>b.kind==='math'&&b.tex.includes('\\begin{cases}')),'round-tripped cases equation');
  assert.ok(roundBlocks.some(b=>b.kind==='math'&&b.tex.includes('\\sum')&&b.tex.includes('\\int')),'round-tripped sum & integral');
});

test('Word n-ary operands never leave an editable placeholder',()=>{
  const parse=(s:string)=>xml(Buffer.from(texToOmml(s)));
  const ops='sum prod coprod bigcap bigcup bigvee bigwedge bigoplus bigotimes bigodot int iint iiint oint oiint oiiint';
  for(const op of ops.split(' ')){
    const eq=parse('(\\'+op+'_{i=0}^{N-1}2^i C_u+C_a)');
    const body=child(all(eq,'m:nary')[0],'m:e')!;
    assert.deepEqual(all(body,'m:t').map(n=>n.text),['2','i'],op);
    assert.equal(all(eq,'m:t').filter(n=>n.text==='+').length,1);
  }
  for(const tex of ['\\int\\,\\frac{1}{x}dx','\\sum\\limits_{j=0}^n{x_j+y_j}','\\sum_i\\prod_j a_{ij}','\\int\\!\\sqrt{x}dx']){
    const body=child(all(parse(tex),'m:nary')[0],'m:e')!;
    assert.ok(all(body,'m:t').some(n=>n.text.trim()),tex);
    assert.doesNotMatch(texToOmml(tex),/<m:e\s*\/>/);
  }
  assert.equal(all(parse('\\left(\\sum_i\\right)'),'m:nary').length,0);
});


test('Word export uses paragraphs for hard returns within tags',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'adc-returns-'));
  const s=await DesktopSessionController.open(root);
  t.after(async()=>{await s.shutdown(true);fs.rmSync(root,{recursive:true,force:true})});
  await s.createProject('Returns');s.createDocument('Test');
  const section=s.insertSection({parentSectionId:null,level:1,titleText:'Title'}).state.sections[0]!.id;
  const source='Alpha\n\nBeta $x$';
  const block=s.insertParagraph(section,source).state.sections[0]!.blocks[0]!.id;
  assert.ok((await s.edit({action:'format',block,source,start:0,end:11,format:'bold'})).ok);
  assert.ok((await s.edit({action:'centerText',block,section})).ok);
  s.insertParagraph(section,'One\nTwo');
  s.insertConclusion(section,'First\nSecond');
  assert.ok((await s.edit({action:'code',section,code:'a=1\nb=2',language:'python'})).ok);
  const ctx=s.getActiveDocumentAndProject()!;
  const dest=path.join(root,'returns.docx');
  writeWord(ctx.document,ctx.project,dest,()=>null);
  const doc=xml((await wordParts(dest)).get('word/document.xml'));
  assert.equal(all(doc,'w:br').length,0);
  const ps=all(doc,'w:p'),texts=ps.map(p=>all(p,'w:t').map(n=>n.text).join('').trim());
  const i=texts.indexOf('Alpha');
  assert.deepEqual(texts.slice(i,i+9),['Alpha','','Beta','One','Two','Conclusion: First','Second','a=1','b=2']);
  for(const p of ps.slice(i,i+3))assert.equal(child(child(p,'w:pPr'),'w:jc')?.attr['w:val'],'center');
  assert.ok(all(ps[i+2]!,'w:b').length);
  assert.equal(all(ps[i+2]!,'m:oMath').length,1);
});

