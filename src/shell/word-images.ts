import {createHash} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import {all,child,xml,readOfficeParts,type Xml} from './word-package';

const MAX_IMAGE_BYTES=32*1024*1024;

function nativePhoto(data:Buffer){
  return data.subarray(0,8).toString('hex')==='89504e470d0a1a0a'||data.subarray(0,3).toString('hex')==='ffd8ff';
}

// Office can wrap a downsampled bitmap in SVG. Only take the embedded
// original for a single unmodified picture, never a crop or a composite.
export async function officePicture(bytes:Buffer){
  if(bytes.length<4||bytes.length>MAX_IMAGE_BYTES||bytes.readUInt32LE(0)!==0x04034b50)return;
  const parts=await readOfficeParts(bytes,/^clipboard\/(?:drawings\/drawing\d+\.xml|media\/[^/]+)$/i);
  const drawings=[...parts.keys()].filter(k=>k.startsWith('clipboard/drawings/'));
  const media=[...parts.keys()].filter(k=>k.startsWith('clipboard/media/'));
  if(drawings.length!==1||media.length!==1)return;
  const data=parts.get(media[0]!)!;
  if(!nativePhoto(data))return;
  const root=xml(parts.get(drawings[0]!));
  const pictures=all(root,'a:pic');
  if(pictures.length!==1||all(root,'a:blip').length!==1)return;
  const pic=pictures[0]!;
  if(all(pic,'a:prstGeom')[0]?.attr.prst!=='rect')return;
  if(['a:sp','a:grpSp','a:cxnSp','a:custGeom','a:tile','a:effectLst','a:ln','asvg:svgBlip'].some(tag=>all(root,tag).length))return;
  if(all(root,'a:xfrm').some(n=>n.attr.rot||n.attr.flipH||n.attr.flipV))return;
  if(['a:srcRect','a:fillRect'].some(tag=>all(pic,tag).some(n=>Object.values(n.attr).some(v=>Number(v)!==0))))return;
  if(all(pic,'a:blip')[0]!.children.some(n=>n.tag!=='a:extLst'))return;
  return {format:data[0]===137?'png' as const:'jpg' as const,data};
}

function isGzip(data:Buffer){
  return data.length>=2&&data[0]===0x1f&&data[1]===0x8b;
}

function convertibleMagic(data:Buffer){
  if(data.length>=44&&data.readUInt32LE(0)===1&&data.subarray(40,44).toString('ascii')===' EMF')return true;
  if(data.length>=22&&data.subarray(0,4).toString('hex')==='d7cdc69a')return true;
  if(data.length>=18&&data.subarray(0,4).toString('hex')==='01000900')return true;
  if(data.length>=6&&(data.subarray(0,6).toString('ascii')==='GIF87a'||data.subarray(0,6).toString('ascii')==='GIF89a'))return true;
  if(data.length>=2&&data.subarray(0,2).toString('ascii')==='BM')return true;
  if(data.length>=4&&(data.subarray(0,4).toString('hex')==='49492a00'||data.subarray(0,4).toString('hex')==='4d4d002a'))return true;
  return false;
}

function prepareInput(data:Buffer,key:string):Buffer|undefined{
  let payload=data;
  if((/\.(?:emz|wmz)$/i.test(key)||isGzip(data))&&isGzip(data)){
    try{payload=zlib.gunzipSync(data,{maxOutputLength:MAX_IMAGE_BYTES})}
    catch{return undefined}
  }
  if(nativePhoto(payload))return payload;
  if(/\.(?:gif|bmp|tiff?|wmf|emf|emz|wmz|dib)$/i.test(key)||convertibleMagic(payload))return payload;
  return undefined;
}

// Only rasterize supported binary formats via isolated temp files (numeric IDs only).
// No filenames, document text or relationship targets are passed to PowerShell. One process per import.
const rasterize=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$dir=$env:ADC_IMG_DIR
if(-not $dir -or -not (Test-Path -LiteralPath $dir -PathType Container)){exit 1}
$files=Get-ChildItem -LiteralPath $dir -Filter '*.in' -File
foreach($file in $files){
  $inPath=$file.FullName
  $outPath=[IO.Path]::ChangeExtension($inPath,'.png')
  $bytes=$source=$image=$bitmap=$graphics=$output=$null
  try{
    $bytes=[IO.File]::ReadAllBytes($inPath)
    $isMeta=($bytes.Length -ge 44 -and $bytes[0] -eq 1 -and $bytes[1] -eq 0 -and $bytes[2] -eq 0 -and $bytes[3] -eq 0 -and $bytes[40] -eq 0x20 -and $bytes[41] -eq 0x45 -and $bytes[42] -eq 0x4D -and $bytes[43] -eq 0x46) -or ($bytes.Length -ge 22 -and $bytes[0] -eq 0xD7 -and $bytes[1] -eq 0xCD -and $bytes[2] -eq 0xC6 -and $bytes[3] -eq 0x9A) -or ($bytes.Length -ge 18 -and $bytes[0] -eq 1 -and $bytes[1] -eq 0 -and $bytes[2] -eq 9 -and $bytes[3] -eq 0)
    if($isMeta){
      try{$image=[Drawing.Imaging.Metafile]::new($inPath)}catch{$image=$null}
    }
    if($null -eq $image){
      $source=[IO.MemoryStream]::new($bytes)
      try{$image=[Drawing.Image]::FromStream($source,$false,$false)}catch{$image=$null}
    }
    if($null -eq $image){
      $image=[Drawing.Image]::FromFile($inPath)
    }
    $w=$image.Width
    $h=$image.Height
    if($w -lt 1 -or $h -lt 1 -or $w -gt 50000 -or $h -gt 50000){throw 'Invalid dimensions'}
    $scale=1.0
    if($image -is [Drawing.Imaging.Metafile]){$scale=3.0}
    $scale=[Math]::Min($scale,[Math]::Min(6144.0/[Math]::Max($w,$h),[Math]::Sqrt(16000000.0/([double]$w*$h))))
    $bitmap=[Drawing.Bitmap]::new([Math]::Max(1,[int][Math]::Round($w*$scale)),[Math]::Max(1,[int][Math]::Round($h*$scale)))
    $graphics=[Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode=[Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.CompositingQuality=[Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.TextRenderingHint=[Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $graphics.Clear([Drawing.Color]::White)
    $graphics.DrawImage($image,0,0,$bitmap.Width,$bitmap.Height)
    $output=[IO.MemoryStream]::new()
    $bitmap.Save($output,[Drawing.Imaging.ImageFormat]::Png)
    if($output.Length -gt 33554432){throw 'Image too large'}
    [IO.File]::WriteAllBytes($outPath,$output.ToArray())
  }catch{}
  finally{foreach($resource in @($graphics,$bitmap,$image,$output,$source)){if($null -ne $resource){$resource.Dispose()}}}
}
`;
const encodedRasterize=Buffer.from(rasterize,'utf16le').toString('base64');

export function isSvg(bytes:Buffer){
  if(bytes.length>MAX_IMAGE_BYTES||!/<svg[\s>]/i.test(bytes.toString('utf8',0,65536)))return false;
  try{
    // Only render as an isolated image; never mount SVG markup in the editor.
    const source=bytes.toString('utf8').replace(/<!DOCTYPE\s+svg\s+(?:PUBLIC|SYSTEM)\s+[^<>[\]]*>/i,'');
    if(/<!ENTITY|<script\b|<foreignObject\b|\son\w+\s*=/i.test(source))return false;
    const root=xml(Buffer.from(source));
    return root.tag==='svg'&&root.attr.xmlns==='http://www.w3.org/2000/svg';
  }catch{return false}
}
const previews=new Map<string,Buffer>();
const digest=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
function remember(data:Buffer,png:Buffer){
  if(png.length>8*1024*1024)return;
  if(previews.size>=4)previews.delete(previews.keys().next().value!);
  previews.set(digest(data),png);
}
export async function emfPreview(bytes:Buffer){
  if(bytes.length<88||bytes.length>MAX_IMAGE_BYTES||bytes.readUInt32LE(0)!==1||bytes.toString('ascii',40,44)!==' EMF')return;
  const cached=previews.get(digest(bytes));
  if(cached)return cached;
  const png=(await convert([bytes])).get(bytes);
  if(png)remember(bytes,png);
  return png;
}
export function writeVector(format:'svg'|'emf',original:Buffer,png:Buffer){
  if(original.length>MAX_IMAGE_BYTES||png.length>2*MAX_IMAGE_BYTES)return Promise.resolve(false);
  return new Promise<boolean>(resolve=>{
    const child=spawn(path.join(__dirname,'visio-reader.exe'),[format],{windowsHide:true,timeout:10000,stdio:['pipe','ignore','ignore']});
    child.on('error',()=>resolve(false));
    child.on('close',code=>resolve(code===0));
    child.stdin.on('error',()=>resolve(false));
    const lengths=Buffer.alloc(8);
    lengths.writeUInt32LE(original.length);lengths.writeUInt32LE(png.length,4);
    child.stdin.write(lengths);child.stdin.write(original);child.stdin.end(png);
  });
}
export async function clipboardDrawing(){
  const helper=path.join(__dirname,'visio-reader.exe');
  const result=await new Promise<Buffer|undefined>(resolve=>{
    execFile(helper,[],{windowsHide:true,timeout:10000,maxBuffer:2*MAX_IMAGE_BYTES+4,encoding:'buffer'},
      (error,stdout)=>resolve(error?undefined:stdout));
  });
  if(!result||result.length<4)return;
  const size=result.readUInt32LE(0);
  if(size<88||size>MAX_IMAGE_BYTES||size+28>result.length||result.toString('ascii',44,48)!==' EMF')return;
  const png=result.subarray(4+size);
  if(!nativePhoto(png))return;
  const original=result.subarray(4,4+size);
  // Do not retain the original EMF in the bounded preview cache.
  remember(original,Buffer.from(png));
  return original;
}
async function convert(inputs:Buffer[]){
  const outputs=new Map<Buffer,Buffer>();
  if(!inputs.length||process.platform!=='win32')return outputs;
  const sysRoot=process.env.SystemRoot||process.env.WINDIR;
  if(!sysRoot)return outputs;
  const exe=path.join(sysRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'adc-word-img-'));
  try{
    inputs.forEach((bytes,index)=>{
      fs.writeFileSync(path.join(dir,`${index}.in`),bytes);
    });
    const proc=spawn(exe,['-NoLogo','-NoProfile','-NonInteractive','-InputFormat','None','-EncodedCommand',encodedRasterize],
      {windowsHide:true,stdio:'ignore',timeout:60000,env:{...process.env,ADC_IMG_DIR:dir}});
    await new Promise<void>(resolve=>{
      proc.once('error',()=>resolve());
      proc.once('close',()=>resolve());
    });
    inputs.forEach((input,index)=>{
      const outPath=path.join(dir,`${index}.png`);
      if(!fs.existsSync(outPath))return;
      try{
        const stat=fs.statSync(outPath);
        if(!stat.isFile()||stat.size<8||stat.size>MAX_IMAGE_BYTES)return;
        const png=fs.readFileSync(outPath);
        if(nativePhoto(png))outputs.set(input,png);
      }catch{/* Skip unreadable rasterized image. */}
    });
  }finally{
    try{fs.rmSync(dir,{recursive:true,force:true})}catch{/* Best-effort temp cleanup. */}
  }
  return outputs;
}

export async function wordImages(parts:Map<string,Buffer>,relations:Xml,body:Xml){
  const ids=new Map<string,Buffer>();
  const needs=new Set<Buffer>();
  const keys=new Map([...parts.keys()].map(k=>[k.toLowerCase(),k]));
  for(const rel of relations.children){
    const {Id,Target,TargetMode,Type}=rel.attr;
    if(!Id||!Target||TargetMode?.toLowerCase()==='external'||!Type?.endsWith('/image'))continue;
    let target=Target.replace(/\\/g,'/');
    try{target=decodeURIComponent(target)}catch{/* Literal percent. */}
    const key=target.startsWith('/')?target.slice(1):path.posix.join('word',target);
    const data=parts.get(keys.get(key.toLowerCase())??'');
    if(!data||!/^word\/media\//i.test(key))continue;
    const prepared=prepareInput(data,key);
    if(!prepared)continue;
    ids.set(Id,prepared);
    if(!nativePhoto(prepared))needs.add(prepared);
  }
  const converted=await convert([...needs]);
  function image(n:Xml){
    const id=n.attr['r:embed']??n.attr['r:id']??n.attr['o:relid']??n.attr['r:link'];
    const data=id&&ids.get(id);
    return data?(nativePhoto(data)?data:converted.get(data)):undefined;
  }
  function pictures(n:Xml){
    return [
      ...all(n,'a:blip'),
      ...all(n,'v:imagedata'),
      ...all(n,'imagedata'),
      ...all(n,'o:imagedata'),
      ...all(n,'v:fill'),
    ].map(image).filter((b):b is Buffer=>!!b);
  }
  // A fallback is a second representation of the same drawing, not another picture.
  for(const alt of all(body,'mc:AlternateContent')){
    const usable=alt.children.find(c=>pictures(c).length);
    const branch=usable??child(alt,'mc:Choice')??child(alt,'mc:Fallback');
    alt.children=branch?.children??[];
  }
  return pictures;
}
