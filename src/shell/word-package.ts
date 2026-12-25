import * as fs from 'node:fs';
import type {Readable} from 'node:stream';

interface Entry{fileName:string;uncompressedSize:number;crc32:number}
interface Archive extends NodeJS.EventEmitter{
  entryCount:number;
  readEntry():void;
  openReadStream(entry:Entry,cb:(err:Error|null,stream:Readable)=>void):void;
}
const zip=require('yauzl') as {
  fromBuffer(data:Buffer,options:{lazyEntries:boolean},cb:(err:Error|null,archive:Archive)=>void):void;
};
const checksum=require('buffer-crc32') as {unsigned(data:Buffer):number};
const MB=1024*1024;
export class WordError extends Error{}

// Read only document parts, never extract paths or resolve external relations.
export async function wordParts(file:string){
  if(!/\.docx$/i.test(file))throw new WordError('Save the Word file as .docx first.');
  const stat=await fs.promises.stat(file);
  if(!stat.isFile()||stat.size>64*MB)throw new WordError('Choose a Word document up to 64 MB.');
  return readOfficeParts(await fs.promises.readFile(file),/^word\/(?:(?:document|styles|numbering)\.xml|_rels\/document\.xml\.rels|media\/[^/]+\.(?:png|jpe?g|jfif|gif|bmp|tiff?|emf|wmf|emz|wmz|dib))$/i);
}

export function readOfficeParts(bytes:Buffer,allowed:RegExp){
  return new Promise<Map<string,Buffer>>((resolve,reject)=>{
    zip.fromBuffer(bytes,{lazyEntries:true},(err,archive)=>{
      if(err)return reject(err);
      const parts=new Map<string,Buffer>();
      let total=0;
      const limit=()=>reject(new WordError('Word document exceeds import limits.'));
      if(archive.entryCount>4096)return limit();
      archive.on('error',reject);
      archive.on('end',()=>resolve(parts));
      archive.on('entry',(entry:Entry)=>{
        const key=entry.fileName;
        if(!allowed.test(key))
          return archive.readEntry();
        if(parts.has(key)||entry.uncompressedSize>32*MB||(total+=entry.uncompressedSize)>128*MB)return limit();
        archive.openReadStream(entry,(error,stream)=>{
          if(error)return reject(error);
          let size=0;
          const chunks:Buffer[]=[];
          stream.on('error',reject);
          stream.on('data',(chunk:Buffer)=>{
            if((size+=chunk.length)>entry.uncompressedSize){stream.destroy();limit();return}
            chunks.push(chunk);
          });
          stream.on('end',()=>{
            const data=Buffer.concat(chunks);
            if(size!==entry.uncompressedSize||checksum.unsigned(data)!==entry.crc32)return reject(Error('Bad Word part'));
            parts.set(key,data);
            archive.readEntry();
          });
        });
      });
      archive.readEntry();
    });
  });
}

export interface Xml{tag:string;attr:Record<string,string>;text:string;children:Xml[]}
export const child=(node:Xml|undefined,tag:string)=>node?.children.find(c=>c.tag===tag);
export const val=(node?:Xml)=>node?.attr['w:val']??node?.attr['m:val'];
export function all(node:Xml,tag:string):Xml[]{
  const result:Xml[]=[];
  function walk(n:Xml){if(n.tag===tag)result.push(n);else n.children.forEach(walk)}
  walk(node);
  return result;
}
export function xml(data?:Buffer):Xml{
  const root:Xml={tag:'root',attr:{},text:'',children:[]};
  if(!data)return root;
  const source=new TextDecoder(data[0]===255?'utf-16le':data[0]===254?'utf-16be':'utf-8',{fatal:true}).decode(data);
  if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Unsupported XML');
  const parser=require('sax').parser(true,{strictEntities:true});
  const stack=[root];
  let count=0;
  parser.onopentag=({name,attributes}:{name:string;attributes:Record<string,string>})=>{
    if(++count>350000||stack.length>96)throw new WordError('Word document exceeds import limits.');
    const n:Xml={tag:name,attr:attributes,text:'',children:[]};
    stack.at(-1)!.children.push(n);
    stack.push(n);
  };
  parser.ontext=parser.oncdata=(text:string)=>{if(stack.at(-1)!.tag.endsWith(':t'))stack.at(-1)!.text+=text};
  parser.onclosetag=()=>stack.pop();
  parser.write(source).close();
  return root.children[0]??root;
}
