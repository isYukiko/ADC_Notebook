import type {RendererApi, WindowWithNotebook} from './contracts.js';

import {editorStore} from './editor-store.js';

export const win = window as WindowWithNotebook;

const maybeApi = win.adcNotebook;

export const api: RendererApi = {...maybeApi!};

export const t = UiI18n.t;

export const pick = UiI18n.pick;

// Window modes share the editor. Only template-specific capabilities differ.
const documentPolicy={levels:[1,2,3,4],extensions:true,placeholders:false,browse:true,projectSearch:true} as const;
const templatePolicy={levels:[2,3,4],extensions:false,placeholders:true,browse:false,projectSearch:false} as const;
export const editorPolicy=(state=sessionState.currentState)=>state?.extensionEditor?templatePolicy:documentPolicy;

export const {leaveField}=EditorFocus;

export const {chord,documentCommand,plainDelete}=EditorInput;

// Feature modules can read the current view and update chrome. All command
// responses go through editor-commit, including local patches and rollbacks.
export const sessionState:Pick<typeof editorStore,
  'currentState'|'generation'|'sameView'|'browseMode'|'extraStatusNote'|
  'setBrowseMode'|'setStatusNote'|'setZoom'|'setSaveStatus'|'repaint'>=editorStore;

export const unlockedDocs = new Set<string>();
export const tabKey=(project:string|null,doc:string)=>JSON.stringify([project,doc]);

export const isBrowseMode = () => sessionState.browseMode && sessionState.currentState?.layout.activeView === 'document';

export const interaction=new EditorCommands.Interaction(()=>!!sessionState.currentState?.readOnly||isBrowseMode());

export const isDocReadOnly=()=>interaction.readOnly;

export const pendingDraftFlushes = new Map<string, () => Promise<void>>();

export const activeIdleTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const inputNewProject = document.getElementById('input-new-project') as HTMLInputElement | null;

export const inputNewDoc = document.getElementById('input-new-doc') as HTMLInputElement | null;

export const outlineList = document.getElementById('outline-list');

export const homeView = document.getElementById('home-view');

export const docView = document.getElementById('doc-view');

export const btnZoom = document.getElementById('btn-zoom');

export const offlineStatus = document.querySelector<HTMLButtonElement>('#adcn-offline-status');

export const contextMenuEl = document.getElementById('adcn-context-menu');

export const el = (id: string) => document.getElementById(id)!;

// Preserve the editor nodes across zoom, selection and IME changes.
export const pagePane=el('pane-center'),sheet=el('doc-view');

// A mounted document can still contain deferred rows after an undo or deletion.
export function windowedView(){return sheet.classList.contains('large-doc')}

export function initializeLocale(){
  UiI18n.applyStatic();
}
