import type {EditorPoint} from './interaction-point.js';
import {el} from './runtime.js';

export const folded = new Set<string>();

export const tagFilter=new Set<string>();

export const shellState={
  draggedDoc: '',
  timer: 0,
  templateId: '',
  suggestedDoc: '',
};

export const documentDragType='application/x-adc-document';

export const renderButton=el('render-document') as HTMLButtonElement;

export const browseButton=el('btn-browse') as HTMLButtonElement;

export const browseState={
  browseReturn: (undefined) as EditorPoint|undefined,
};

export const savingEquations=new Set<string>();
