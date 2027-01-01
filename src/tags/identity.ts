import type {TagMetadata} from '../contracts/model';

// A field shares the paragraph editor and storage format. Its logical identity
// governs commands, discovery and exports; never persist that derived kind.
type Source={readonly kind:string;readonly tags:Pick<TagMetadata,'field'>};
export function annotation(block:Source){
  return block.kind==='paragraph'?block.tags.field:undefined;
}

export function tagKind<T extends Source>(block:T):T['kind']|'field'{
  return annotation(block)?'field':block.kind;
}

export function listedInFiles(block:Source){
  return tagKind(block)!=='paragraph';
}

export function mergeableText(block:Source){
  return tagKind(block)==='paragraph';
}

export const conversionTargets=['paragraph','field','code'] as const;
export function convertible(kind:string):kind is typeof conversionTargets[number]|'conclusion'{
  // Old documents may still contain a conclusion. Do not offer it for creation.
  return kind==='conclusion'||conversionTargets.some(k=>k===kind);
}

export function canConvert<T extends Source>(block:T):block is T & {kind:'paragraph'|'code'|'conclusion'}{
  return convertible(tagKind(block));
}
