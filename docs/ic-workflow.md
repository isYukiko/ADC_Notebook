# Project sorting, headings and Extensions

Project data and managed files are stored in the selected project folder. Use Show in Explorer to locate it. Moving the folder requires keeping its projects and files directories together. See [Storage and recovery](project-storage.md) and [Editing shortcuts](desktop-editing.md).

Home supports manual order, ascending and descending names, recently updated and newest first. Dragging a project changes to manual order. Sort preferences live in the local application profile, keyed by library location. They do not travel with a copied project.

In the document, drag an expanded heading to move the heading alone. Fold it before dragging to move its section. Heading numbers follow document order.

## Extension

Use **+** next to Extension to create a template using H2–H4 headings and ordinary content tags. H1 is available in the main document. Older templates containing H1 shift down one level when opened or inserted, with H4 as the deepest level. Existing document headings stay unchanged. Right-click an Extension and choose **Edit Template** to change its structure. Click or drag it into the document to insert independent tags. One undo removes the entire insertion.

### Existing records

Older documents retain their [original record editor](desktop-editing.md#extension-records).

- **Simulation** records Testpath and Interactive setups. Use **+** beside Interactive for another setup and beside Analyses for another Analysis with Run Options and Outputs. The notebook stores observations locally and does not run Cadence.
- **Spec** groups measurement definitions, limits and conditions, and verification results. Enter the measurement expression, the measured value, margin and evidence.
- **Debug** tracks the issue, reproduction steps, root cause and fix.
- **Layout** covers Overview, Signal Flow, Ana-Dig Iso, Logic, Key Node, C+CC and R+C+CC.

Keep reusable fields in TagLib and save a template for a complete layout. These local preferences are separate from the records in a copied project. Open an existing record to review its stored fields and images.
