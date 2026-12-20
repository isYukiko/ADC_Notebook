export {
  buildOutlineItems,
  deleteBlockWithTx,
  deleteSectionWithTx,
  insertSectionWithTx,
  moveSectionWithTx,
  setAllSectionsCollapsed,
  toggleSectionCollapsed,
  type CascadeImpact,
  type DeleteGuardContext,
  type InsertSectionInput,
  type OutlineItem,
  type OutlineOpResult,
} from './outline-tree';
export { applyDocumentPatch, TransactionUndoStack } from './transaction-undo';
