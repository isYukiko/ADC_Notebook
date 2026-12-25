import type {DesktopViewStateLike, FormatRuns} from './contracts.js';
import type {DraftField} from './core-history-log.js';

export const refreshFormat=new WeakMap<DraftField,(state:DesktopViewStateLike)=>void>();

export const formatsByField=new WeakMap<Element,FormatRuns>();
