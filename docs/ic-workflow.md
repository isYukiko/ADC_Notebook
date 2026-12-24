# Project sorting, headings and Extensions

Project data and managed files are stored in the selected project folder. Use Show in Explorer to locate it. Moving the folder requires keeping its projects and files directories together. See [Storage and recovery](project-storage.md) and [Editing shortcuts](desktop-editing.md).

Home supports manual order, ascending and descending names, recently updated and newest first. Dragging a project changes to manual order. Sort preferences and group definitions live in the local application profile, keyed by library location. They do not travel with a copied project.

In the document, drag an expanded heading to move the heading alone. Fold it before dragging to move its section. Heading numbers follow document order.

## Extension

Use **+** next to Extension to create a named record type. Right-click its tool to change the name, color or icon. The four built-in layouts share the [same editor and save controls](desktop-editing.md#extension-records).

- **Simulation** records Testpath and Interactive setups. Use **+** beside Interactive for another setup and beside Analyses for another Analysis with Run Options and Outputs. The notebook stores observations locally and does not run Cadence.
- **Spec** groups measurement definitions, limits and conditions, and verification results. Enter the measurement expression, the measured value, margin and evidence.
- **Debug** tracks the issue, reproduction steps, root cause and fix.
- **Layout** covers Overview, Signal Flow, Ana-Dig Iso, Logic, Key Node, C+CC and R+C+CC.

Keep reusable fields in TagLib and save a template for a complete layout. These local preferences are separate from the records in a copied project. Open an existing record to review its stored fields and images.

## Tag groups

Use **+** beside Tag groups or right-click a block and choose Save as tag group. Choose the number of adjacent blocks and review defaults. Use one Field=Value per line, select Custom fields to define text fields. Drag rows to reorder. Drop a group between blocks or click to append. Changes to the group do not alter previous insertions. Images and file attachments are excluded from capture. Delete removes a group from the toolbox. Undo deletion restores it before further group edits.
