import {annotation} from '../tags/identity';
import {randomUUID} from 'node:crypto';
import type {
  Block, BlockId, Document, FileId, MediaAlignment, Project, ScriptLanguage,
  Section, SectionId, SectionLevel, TableBlock, TagMetadata, TransactionRecord
} from '../contracts';
import {flattenTags, insertTagSequence} from '../outline/drag-heading';
import {cleanCellStyle, coveredCells} from '../tables/excel-table';

const displayFlags=['showCoordinates','showLabels','numberTable','numberFigure','numberEquation','wrapEquation'] as const;
type DisplayFlags=Pick<TagMetadata,typeof displayFlags[number]>;
type TableLayout=Pick<TableBlock,'columnWidthsPx'|'rowHeightsPx'|'fitMode'|'cellStyles'|'spans'>;
type BlankBlock=
  | {kind:'paragraph';field?:TagMetadata['field'];alignment?:'center'|'right'}
  | {kind:'math'|'conclusion'}
  | {kind:'image';alignment?:MediaAlignment}
  | {kind:'code';language:ScriptLanguage}
  | ({kind:'table';rows:number;columns:number}&TableLayout);

/** Reading order only. Table row counts exclude the header. No instance or attachment IDs. */
export type ExtensionStructure=readonly (
  | {kind:'heading';level:SectionLevel;title:string}
  | (BlankBlock & {display?:DisplayFlags})
)[];

function display(source?:DisplayFlags):DisplayFlags{
  return Object.fromEntries(displayFlags.filter(k=>typeof source?.[k]==='boolean').map(k=>[k,source![k]]));
}

// Do not reuse a merge's split lengths after clearing the original cell text.
function tableLayout(source:TableLayout,rows:number,columns:number):TableLayout{
  const {columnWidthsPx,rowHeightsPx,fitMode,spans,cellStyles}=source;
  const validSizes=(sizes:readonly number[]|undefined,count:number,min:number)=>
    sizes===undefined||Array.isArray(sizes)&&sizes.length===count&&sizes.every(n=>Number.isInteger(n)&&n>=min&&n<=32768);
  if(!Number.isSafeInteger(rows)||rows<0||!Number.isSafeInteger(columns)||columns<1||
     (rows+1)*columns>250000||!validSizes(columnWidthsPx,columns,32)||!validSizes(rowHeightsPx,rows+1,24))
    throw Error('Invalid extension table dimensions.');
  return {
    ...(columnWidthsPx&&{columnWidthsPx:[...columnWidthsPx]}),
    ...(rowHeightsPx&&{rowHeightsPx:[...rowHeightsPx]}),
    ...(fitMode&&['both','row','col'].includes(fitMode)&&{fitMode}),
    ...(spans&&{spans:Object.fromEntries(Object.entries(spans).map(([k,s])=>[k,{rows:s.rows,cols:s.cols}]))}),
    ...(cellStyles&&{cellStyles:Object.fromEntries(Object.entries(cellStyles).map(([k,s])=>{
      const style=cleanCellStyle(s);
      if(style.rule){
        const {op,a,b,color}=style.rule;
        style.rule={op,a,b,color};
      }
      return [k,style];
    }))})
  };
}

function fieldSettings({name,width,color,defaultValue}:NonNullable<TagMetadata['field']>){
  return {name,width,color,defaultValue};
}

function captureBlock(b:Block):BlankBlock{
  switch(b.kind){
    case 'paragraph':{
      const field=annotation(b);
      const alignment=b.alignment??(b.centered?'center':undefined);
      return {kind:b.kind,...(field&&{field:fieldSettings(field)}),...(alignment&&{alignment})};
    }
    case 'math':case 'conclusion':return {kind:b.kind};
    case 'image':return {kind:b.kind,...(b.alignment&&{alignment:b.alignment})};
    case 'code':return {kind:b.kind,language:b.language};
    case 'table':return {kind:b.kind,rows:b.rows.length,columns:b.headers.length,
      ...tableLayout(b,b.rows.length,b.headers.length)};
    default:throw Error('Extensions support only headings, Text, Math, Image, Table, Code and Annotation.');
  }
}

// Older templates used H1 as their top level. Shift the whole hierarchy once,
// without rewriting the source file or any already inserted document headings.
function templateHeadings(tags:ExtensionStructure):ExtensionStructure{
  if(!tags.some(t=>t.kind==='heading'&&t.level===1))return tags;
  return tags.map(t=>t.kind==='heading'&&t.level>=1&&t.level<4
    ?{...t,level:(t.level+1) as SectionLevel}:t);
}

export function captureExtension(doc:Document):ExtensionStructure{
  return templateHeadings(flattenTags(doc).tags.map(tag=>{
    if('heading' in tag){
      const {level,title}=tag.heading;
      return {kind:'heading',level,title:title.map(node=>node.kind==='text'?node.text:'').join('')};
    }
    const block=doc.blocks[tag.block]!;
    const flags=display(block.tags);
    return {...captureBlock(block),...(Object.keys(flags).length&&{display:flags})};
  }));
}

export function defaultExtension(key:string):ExtensionStructure{
  const heading=(title:string,level:SectionLevel=2)=>({kind:'heading' as const,level,title});
  // Keep the old visual groups, shifted one level to fit inside a document H1.
  const field=(name:string,width:33|50|66|100,color:string,defaultValue='')=>({
    kind:'paragraph' as const,field:{name,width,color,defaultValue}
  });
  const tones=['#0070c0','#ea91a1','#00897b','#f97316','#db2777','#00897b'];
  const group=(title:string,rows:readonly (readonly [string,33|50|66|100,string])[],level:SectionLevel=2)=>[
    heading(title,level),...rows.map(([name,width,hint],i)=>field(name,width,tones[i%tones.length]!,hint))
  ];
  const conditions=[['Process',33,'TT / SS / FF'],['VDD',33,'1.8 V'],['Temperature',33,'27 °C']] as const;
  switch(key){
    case 'Simulation':return [
      heading('Testpath'),
      field('Module',50,'#0070c0','OTA'),field('Library',50,'#ea91a1','analogLib'),
      field('Testbench Path',100,'#00897b','lib / tb_ota / schematic'),
      field('Cellview',50,'#f97316','maestro'),field('Config',50,'#64748b','config'),
      heading('Interactive'),field('Comment',100,'#db2777','Nominal operating point'),
      field('Process',33,'#7030a0','TT'),field('VDD',33,'#0070c0','1.8 V'),field('Temperature',33,'#f97316','27 °C'),
      field('Design Variable',100,'#00897b','VDD=1.8, CL=2p'),
      heading('Analyses',3),
      field('Analysis',50,'#0070c0','tran'),field('Run Options',50,'#7030a0','stop=10u maxstep=1n'),field('Outputs',100,'#00897b','Gain, PM')
    ];
    case 'Spec':return [
      ...group('Measurement Definition',[
        ['Module',50,'ADC core'],['Testbench',50,'Library / cell / view'],['Parameter',66,'SNDR'],['Unit',33,'dB'],['Measurement Expression',100,'Calculator expression or measurement method']
      ]),
      ...group('Limits & Conditions',[
        ['Minimum',33,'Lower limit'],['Typical',33,'Design target'],['Maximum',33,'Upper limit'],...conditions,['Test Conditions',100,'Input amplitude, frequency, sample rate and load']
      ]),
      ...group('Verification Results',[
        ['Measured Value',33,'Result'],['Margin',33,'To nearest limit'],['Status',33,'Open / Fixed / Verified'],['Evidence',100,'Run ID, result or plot']
      ],3)
    ];
    case 'Debug':return [
      ...group('Issue Summary',[
        ['Issue',100,'Describe the failure'],['Module',33,'ADC core'],['Revision',33,'Design revision'],['Status',33,'Open / Fixed / Verified'],
        ['Expected Behavior',50,'Expected result'],['Observed Behavior',50,'Failure signature or plot']
      ]),
      ...group('Reproduction',[
        ['Testbench',50,'Library / cell / view'],['Run ID',50,'ADE history or run name'],...conditions,['Steps to Reproduce',100,'Stimulus, variables and sequence']
      ]),
      ...group('Root Cause & Fix',[['Root Cause',100,'What caused the failure?'],['Fix',100,'Circuit or configuration change'],['Regression Check',100,'Retested corners, results and remaining risks']],3)
    ];
    case 'Meeting':return [
      ...group('Meeting',[
        ['Topic',66,'Design review or project sync'],['Date',33,'YYYY-MM-DD'],
        ['Participants',100,'Names and teams']
      ]),
      ...group('Discussion & Decisions',[
        ['Relative File',100,'File name or path'],
        ['Decisions',100,'What was agreed and why?'],
        ['Question',100,'Unresolved issues or data still needed']
      ],3),
      ...group('Action Items',[
        ['Owner',33,'Name'],['Due Date',33,'YYYY-MM-DD'],['Status',33,'Open / In Progress / Done']
      ],3)
    ];
    case 'Layout':return [
      ...group('Floorplan',[['Overview',100,'Block placement, dimensions and orientation'],['Signal Flow',100,'Input and output paths, feedback and clock routing']]),
      ...group('Isolation & Routing',[['Ana-Dig Iso',100,'Analog and digital isolation, wells, guard rings and supplies'],['Logic',100,'Control logic, clock distribution and switching paths'],['Key Node',100,'Sensitive nets, matching and shielding']]),
      ...group('Parasitic Extraction',[['C+CC',100,'Ground and coupling capacitance by net'],['R+C+CC',100,'Extracted resistance, ground capacitance and coupling capacitance']],3)
    ];
    default:return [];
  }
}

const languages:readonly ScriptLanguage[]=['systemverilog','verilog','bash','tcl','spectre','matlab','python',
  'veriloga','verilogams','skill','ocean','shell','text'];

function blankBlock(item:BlankBlock & {display?:DisplayFlags},timestamp:string):Block{
  const base={id:randomUUID() as BlockId,revision:1,createdAt:timestamp,updatedAt:timestamp,
    tags:{labels:[],...display(item.display)}};
  switch(item.kind){
    case 'paragraph':{
      const field=item.field;
      if(field&&(![25,33,50,66,75,100].includes(field.width)||
        ![field.name,field.defaultValue,field.color].every(v=>typeof v==='string')||
        !/^#[a-f0-9]{6}$/i.test(field.color)))throw Error('Invalid Annotation settings.');
      return {...base,kind:item.kind,tags:field?{...base.tags,field:fieldSettings(field)}:base.tags,
        nodes:[],
        alignment:item.alignment==='center'||item.alignment==='right'?item.alignment:undefined};
    }
    case 'conclusion':return {...base,kind:item.kind,nodes:[]};
    case 'math':return {...base,kind:item.kind,tex:''};
    case 'image':return {...base,kind:item.kind,fileId:'' as FileId,
      alignment:item.alignment&&['left','center','right'].includes(item.alignment)?item.alignment:undefined};
    case 'code':
      if(!languages.includes(item.language))throw Error('Invalid extension code language.');
      return {...base,kind:item.kind,code:'',language:item.language};
    case 'table':{
      const layout=tableLayout(item,item.rows,item.columns);
      const table:TableBlock={...base,kind:item.kind,...layout,headers:Array(item.columns).fill(''),
        rows:Array.from({length:item.rows},()=>Array.from({length:item.columns},()=>({id:randomUUID(),text:''})))};
      coveredCells(table);
      return table;
    }
    default:throw Error('Unknown extension tag.');
  }
}

export function insertExtension(project:Project,doc:Document,structure:ExtensionStructure,before:string|null):
  {document:Document;transaction:TransactionRecord;inserted:string[]}{
  if(project.id!==doc.projectId)throw Error('The destination project changed.');
  if(!Array.isArray(structure)||!structure.length)throw Error('Add a tag to the extension first.');
  const timestamp=new Date().toISOString();
  const newSection=()=>randomUUID() as SectionId;
  const added=new Map<BlockId,Block>();
  const inserted:string[]=[];
  const items=templateHeadings(structure).map((item:ExtensionStructure[number])=>{
    if(item.kind==='heading'){
      if(![2,3,4].includes(item.level)||typeof item.title!=='string')throw Error('Invalid extension heading.');
      const heading:Section={id:newSection(),documentId:doc.id,parentSectionId:null,level:item.level,
        title:[{kind:'text',text:item.title}],revision:1,tags:{labels:[]},childSectionIds:[],blockIds:[]};
      inserted.push(heading.id);
      return {heading};
    }
    const block=blankBlock(item,timestamp);
    added.set(block.id,block);
    inserted.push(block.id);
    return {block:block.id};
  });
  const {document,operations,inverseOperations}=insertTagSequence(doc,{before},items,added,newSection);
  const transaction:TransactionRecord={id:randomUUID() as TransactionRecord['id'],projectId:project.id,
    documentId:doc.id,targetId:inserted[0]!,baseRevision:doc.revision,resultRevision:document.revision,
    operations,inverseOperations,timestamp:document.updatedAt,label:'Insert extension'};
  return {document,transaction,inserted};
}
