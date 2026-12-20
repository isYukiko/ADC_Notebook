# Project sorting, headings and IC Design

Project data and managed files are stored in the selected project folder. Use Show in Explorer to locate it. Moving the folder requires keeping its projects and files directories together. See [Storage and recovery](project-storage.md) and [Editing shortcuts](desktop-editing.md).

Home supports manual order, ascending and descending names, recently updated and newest first. Dragging a project changes to manual order. Sort preferences and group definitions live in the local application profile, keyed by library location. They do not travel with a copied project.

Drag a heading in the outline or on the sheet to move its subtree before or after another heading. Hold Shift while dropping to nest under the destination. Moves beyond H4 and cycles are rejected. The word counter includes heading and field content, treating each Han character and each contiguous alphanumeric token as one word.

The IC Design tools insert editable records. Paths are text only. Import version in Script copies a local file into the library. Versions previews text and compares adjacent copies without running code. Simulation stores conditions, run, history, result path and conclusion. PVT accepts six tab-separated columns in this order: Parameter, Unit, Min, Max, Value, Corner. Blank bounds are optional on one side. Lowest margin is grouped by parameter and unit. Counts reflect result rows. Spec and Debug are manual records.

Use New group or right-click a block and choose Save as tag group. Choose the number of adjacent blocks and review defaults. Use one Field=Value per line, select Custom fields to define text fields. Drag rows to reorder. Drop a group between blocks or click to append. Changes to the group do not alter previous insertions. Images and file attachments are excluded from capture. Delete removes a group from the toolbox. Undo deletion restores it before further group edits.
