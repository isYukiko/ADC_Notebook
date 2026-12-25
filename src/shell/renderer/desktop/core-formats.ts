import {type DesktopViewStateLike} from './contracts.js';
import {type DraftField} from './core-history.js';

export type FormatRuns=[number,number,readonly string[]][];

export const refreshFormat=new WeakMap<DraftField,(state:DesktopViewStateLike)=>void>();

export const formatsByField=new WeakMap<Element,FormatRuns>();
