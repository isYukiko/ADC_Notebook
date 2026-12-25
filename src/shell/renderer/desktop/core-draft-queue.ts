import {pendingDraftFlushes, win} from './runtime.js';
import {tip} from './ui-dialogs.js';

async function flushAllPendingDrafts(): Promise<void> {
  if (pendingDraftFlushes.size === 0) {
    return;
  }
  const flushes = Array.from(pendingDraftFlushes.values());
  for (const fn of flushes) {
    await fn();
  }
}

export async function draftsReady(): Promise<boolean> {
  try {
    await flushAllPendingDrafts();
    if (pendingDraftFlushes.size === 0) return true;
  } catch {
    tip('Save failed. Your draft is still in the editor.');
    return false;
  }
  const key = pendingDraftFlushes.keys().next().value;
  const field = Array.from(document.querySelectorAll<HTMLElement>('[data-draft-key]'))
    .find(node => node.dataset.draftKey === key);
  field?.focus();
  tip('Check unsaved changes first.');
  return false;
}

export function bindCoreDrafts(){
  win.__adcnFlushDrafts = draftsReady;
}
