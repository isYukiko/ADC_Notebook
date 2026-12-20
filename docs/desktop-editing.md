# Desktop editing guide

## Closing menus and dialogs

Press Esc to dismiss the frontmost menu or dialog. You can also click an empty area outside it. For a modal dialog, use the shaded background. Clicking padding inside the dialog or dragging from the inside to the outside keeps it open. Closing follows the normal Cancel or Close action. Document properties still save valid edits and keep invalid input open. Use Save or Insert before leaving forms that require explicit submission. Search closes on an empty workspace click and clears its highlights. Windows file and folder pickers use the system Cancel action.

## Text and cell formatting

Choose **Larger**, **Normal** (default) or **Smaller** for text, headings, conclusions and table cells. These sizes use 80%, 100% and 120% of the default for that element, rounded to whole pixels. Normal removes a text size override. Previously saved sizes are retained until you change them. Selected buttons indicate active text styles. A pale underline indicates mixed formatting. Click an active effect to remove it without changing the other styles. The editor shows source text while typing and renders the formatted selection after applying a change or leaving the field. TeX keeps its own typography. PDF keeps the 19.5 pt body spacing for ordinary text and allows extra height for large inline text.

The centered toolbar keeps the text selected as you apply successive styles. Click the size name directly to open the list. The toolbar starts with the same size selector, bold, italic, strikethrough, underline, text color and highlight controls for both text and cells. Click an inactive paint tool to reuse its color, or right-click to choose one of 11 preset colors. In the cell menu, **More → Automatic Text Color** and **More → No Fill** reset those colors independently. Hover a chevron item to open a submenu alongside the parent. Each action occupies one left-aligned row. Both right-click menus start with Copy, Cut, Paste and Select All.

## Quick tags and drag gestures

- In Text or Conclusion, press `/` at the start or after whitespace. Search by name, use ↑ or ↓ and Enter, or click an option. Esc cancels. Press `/` twice for a literal slash. Expressions such as `kT/C` keep their slash.
- The picker includes headings, content, IC Design records and saved Tag Groups. Math uses the current caret. In Text, headings split at the caret. Other blocks are inserted after the current block. Choosing Conclusion in an empty Text block converts it in place.
- Click a block's colored bar, then Ctrl+click additional bars or Shift+click the end of a range. Drag any selected bar or its right margin to move the set in reading order. Drop on an outline row to append. Select content separately from headings.
- Hold Ctrl when releasing the pointer to copy instead of moving. The drag label shows the mode. Copies get independent block IDs and use the same managed image files. The existing clipboard is unchanged. A single Ctrl+Z undoes the whole drop.
- Ctrl+drag an expanded heading to copy only the heading. Collapse it first to copy its contents and subheadings too. Levels are preserved and numbers follow the new location.
- Right-click a single tag and choose **Change Type**. Text and Conclusion retain formatting when switching between them. Plain text can become Code. Code can become Text or Conclusion when the source can be preserved. A single-line Text block can become a heading. On a heading, choose another level. Use Undo to recover the original type and its specific settings.

## Workspace controls

- Click the project name to return to Home. The two panel icons at the right end of the editor toolbar hide and restore Outline/Files and Tools/Properties. The editor tab bar shows only currently opened documents; closing a tab switches to an adjacent open tab or returns to Home.
- Documents open in **Browse Mode** by default (eye icon highlighted in the editor toolbar) for safe read-only viewing. Double-click any heading or content tag in the document or click the eye icon to exit Browse Mode before editing, and click it again anytime to re-lock. In Browse Mode, headings, body text, equations, tables, code blocks, images, IC records, Properties, Tools, drag gestures, Delete, Undo/Redo, Save and Replace are disabled—even after selecting a tag. Reading, text selection/copying, outline navigation, section folding, equation-reference jumps, Find (Ctrl+F), zoom and Export remain available. Returning Home or closing a tab resets Browse Mode to on when reopened.
- On Home, use **Grid View** for image previews or **List View** for section counts and modification times. Single-click selects a document (with Ctrl/Shift multi-select and range selection); double-click opens it. Right-clicking any document opens its menu directly (or a batch menu when multiple documents are selected). Hovering shows the full document name. Use the **A→Z** button beside **Projects** or **Project Documents** to sort by Manual Order, Name A–Z, Name Z–A, Recently Updated or Newest First. Choose **Manual Order** to rearrange items. Automatic sorting still allows dragging a document onto a different project to copy it.
- On Home, click **New Document** for a blank document. Use the arrow beside it or click **+** in the editor to choose **Blank Document**, **From Template**, **Import Markdown**, or **Import Word**. PDF is available for export only. Existing Text Tags from earlier imports remain editable.
- Click the disk icon to save immediately, or use Ctrl+S. The arrow next to it includes **Save as Template…**. The footer shows **Saving…**, **Saved** or **Save Failed**. Click a failure to read the details. The tab dot stays visible while edits are pending or a save has failed.
- The gear opens **Settings** with **Language** (English default, Simplified Chinese / 简体中文), **Equation Auto Wrap**, **Restore Default Workspace**, **Help → Keyboard Shortcuts**, and **Help → Markdown Math Reference** (an offline live-rendered KaTeX reference with pinned search bar and one-click Copy).
- Use **Filter by Tag** beside Outline to select one or more content types present in the document. Counts cover the whole document. Matching blocks and their ancestor headings remain in both views, with existing folds respected. Choose **All Tags** to clear the filter. Switching documents clears it. Filtering does not change the document or its export.

## Import and export Word (.docx)

- **Import Word**: On Home, choose **New Document ▾ → Import Word**, or drop one `.docx` file on the project home page. From the editor, choose **+ → Import Word**. Word imports run completely offline (no Microsoft Word installation required), up to 64 MB per `.docx`.
- Headings, paragraphs, ordered lists, tables, images (including embedded Visio/OLE EMF, WMF, EMZ and WMZ previews converted to PNG with display dimensions and alignment), and Office Math (OMML) equations are converted into editable Notebook blocks. OMML big operators (`\sum`, `\int`, etc.), piecewise `cases`, aligned multi-line equations and matrices are preserved, and single-token script bases omit redundant braces (for example `$V_{nominal}$`).
- **Export Word**: Open **Export → Word (.docx)** to save an offline native `.docx` file using A4 page geometry, editable OMML equations, uniform **宋体** (Chinese) and **Times New Roman** (Latin/digits) fonts, heading styles, tables, managed images, captions, code blocks, conclusions and IC records.

## Import Markdown

On Home, choose **New Document ▾ → Import Markdown**, or drop one `.md` or `.markdown` file on the project home page. From the editor, choose **+ → Import Markdown**. The import creates and saves a new document. It never overwrites the source file or an existing document. Duplicate names get a suffix such as **(2)**.

Use UTF-8 or UTF-16 with a byte order mark for UTF-16. The file limit is 16 MB. A single leading `#` heading becomes the document name, matching Notebook exports. Otherwise the filename supplies the name. The remaining headings map to H1–H4, with deeper levels kept as H4. Paragraphs, ordered lists, basic emphasis, equations, fenced code and pipe tables are editable. This is a content import. Custom HTML, IC record metadata and exact table sizing may not round-trip.

Place each image on its own line. Relative PNG, JPEG, GIF and WebP files up to 32 MB in the same folder or a subfolder are copied into the project. Keep the images folder beside a Markdown export before importing. Missing, external and remote images remain as source text. No network download is attempted.

## Large documents

For documents over 80 blocks, the continuous view builds display equations near the viewport and releases distant equation nodes. Display equations use the same KaTeX HTML+MathML layout as small documents, Edit Equation and PDF so big operators (`\sum`, `\int`, etc.) render identically everywhere. The equation source is unchanged. Two-page view measures all equations to place page breaks, so switching to that view can take longer. Word, PDF and Markdown export always use the entire document.

Word count updates after a short pause in typing. Long jumps in the outline go directly to the heading. Scrolling or pressing a key cancels position correction.

## Home document actions

Right-click a document card, list row or tab. **Duplicate document** inserts an independent copy next to the original. Copies start unstarred and use the same managed attachments. **Star** and **Unstar** change the gold star without changing the document order. **Delete document…** asks for confirmation. Select the original project and open **Recycle Bin** to restore a document. Deleted documents are stored in that project, separately from deleted projects.

To copy a document across projects, drag its Home card or **List View** row onto another project in the left sidebar. Release when **+ Copy** appears. The original stays in place. The destination gets an unstarred copy at the end of its list. Name conflicts add **- Copy**, **- Copy 2**, and so on. Dragging onto another document in the same project still reorders the list.

The copy includes managed images and script versions. External links and Linux paths remain references. If a managed attachment is missing or fails its integrity check, the copy is canceled. Check the original files before retrying.

Right-click a project and choose **Change storage location…** to save it under another parent folder. Keep the original as a backup. If a drive goes offline, see the [storage and recovery guide](project-storage.md) before closing the window.

## Page zoom and two-page view

Hold **Ctrl** and roll the mouse wheel up to enlarge the document or down to shrink it. Zoom follows 10% steps from 20% to 300%. The footer **−** and **+** buttons use the same steps. Click the percentage to return to 100%, or click it at 100% to switch to 125%. Press **Ctrl+0** to reset to 100%. The wheel alone scrolls. Zoom leaves sidebars and toolbars at their normal size.

During continuous scrolling with **Ctrl** held down, the editor previews the new scale around the pointer. Pause briefly to let the pages settle. Text selection and unsaved edits stay in place. For an exact step from 125%, scroll up to 130% or down to 120%.

Below 100%, the editor shows consecutive pages side by side when both fit the available space. Read from left to right, then scroll down to the next pair. Resizing the window or toggling a sidebar changes how much space is available. Short documents stay centered if they only fill one page. The editor keeps each tag together and lets oversized tags extend the page. Page zoom affects only the editor. Word, Markdown and PDF exports keep their own layout.

## Documents and tags

Properties save automatically. Menus and checkboxes apply immediately. Labels and document names save after a short typing pause or on blur. Ctrl+S and the toolbar Save button flush pending edits including properties. Correct invalid names before closing Document properties.

Click a heading to edit it. Select any part of its text to use the same formatting toolbar and shortcuts as a paragraph. The automatic section number is separate. Select a whole inline equation or leave it outside the selection.

Click the colored bar of a heading and choose **Heading level** (H1–H4) in **Properties**. Promotion moves the section after its enclosing branch. Demotion nests it under the preceding branch. Subheadings move with it and numbering updates automatically. Disabled levels require a missing parent or would put a descendant below H4. Undo restores the previous hierarchy.

Use New Project and choose a parent folder, or use Open Project to reconnect an existing project folder. See the [storage and recovery guide](project-storage.md). A document card previews its first image. Right-click a card or tab to change its properties.

Click a paragraph to edit and click outside to preview. Start a line with one to four # characters followed by Space or Enter to create a heading. Create the parent level first. Click an outline title to jump to that heading without changing its folded state. Click the arrow on the right of the outline row or the heading number in the document to collapse or expand the section. Drag a heading, its right margin, colored bar or outline row. An expanded heading moves alone. Collapse it first to include all its content and deeper headings. Drop between tags at the blue line. Levels stay fixed and numbering updates automatically. Each block belongs to the nearest preceding heading. Text before the first heading stays unnumbered. Missing levels use zero in the number (for example, H2 before any H1 is 0.1). Drop a content tag on an outline row to append it to that section. Use the wheel or hover near the pane edge to scroll, or press Esc to cancel.

Start a line with a number, an English period and a space, for example **1. Gain**. Enter continues the list. Enter on an empty item ends it. Shift+Enter inserts an ordinary line break. Preview uses the first number in each consecutive list. A decimal such as 1.25 stays ordinary text.

Use **Add content** at the bottom to append a blank Text tag to the last section, even if you previously selected a different section. Its parent headings expand and the cursor moves to the new paragraph. Use **Add section** first in an empty document.

Select text in a heading, paragraph or conclusion to display the formatting toolbar. The stripe under the **A** and marker icons shows the current text color and highlight. Right-click either icon and choose one of the ten Word standard colors or Light Gray (#D9D9D9) to apply it immediately. Left-click or use the shortcut to reuse the color. The app remembers both choices separately for this library.

| Operation | Shortcut |
|---|---|
| Bold, italic, underline | Ctrl+B, Ctrl+I, Ctrl+U |
| Superscript | Ctrl+Shift+= |
| Subscript | Ctrl+= or Ctrl+Shift+Minus |
| Strikethrough | Alt, then H, then 4, or Ctrl+Shift+X |
| Text color, highlight | Ctrl+Shift+C, Ctrl+Shift+H |
| Find and replace | Ctrl+F, Enter or Shift+Enter, Esc |
| Search the project | Ctrl+K |
| Insert equation, insert equation reference | Alt+=, Ctrl+Alt+R |
| Save, undo | Ctrl+S, Ctrl+Z |
| Redo | Ctrl+Y or Ctrl+Shift+Z |

Use **Search** at the top right. Switch between **Project** (Ctrl+K) and **Document** (Ctrl+F) without retyping the query. Home opens project search. Replacement only affects the open document. Find highlights matches in headings, paragraphs, conclusions, tables and code. The current match is orange and other matches are pale yellow. Search temporarily expands matching headings. Closing search restores folds and filters, keeping the current passage or its visible parent in view. **Replace All** displays the count, asks for confirmation at 10 or more matches and can be undone in one step. In a table cell containing `Gain $Gain$ Gain`, replacing `Gain` with `DC` produces `DC $Gain$ DC`. If a match is stale, run Find again. The whole batch is rejected. Submitting unchanged text keeps the redo history. Formulas and equation reference tokens are excluded. The find panel leaves the document visible. Insertion dialogs also keep the page sharp.

## Moving content

Click a colored bar or its right margin to select a tag. Drag there to move it (the hand cursor grasps while holding the left mouse button). Right-click the tag outside an editable field for tag actions. Press Esc to close the menu, then Esc to deselect. Double-click an equation or IC record to edit it. Right-click a heading, IC Design or tag group item in Tools to insert or manage it (`Content` toolbox buttons do not open a right-click menu).

The tag menu starts with **Copy Tag** and **Cut Tag**. **Paste Here** is disabled until you copy or cut a tag. The common actions follow the same order on every tag. Type-specific commands are below **Properties** or in **More**. Use **Change Type** for compatible types and **Insert Tag** for new content, inline equations or references. Tables can be copied as TSV, equations as TeX, and code as plain text. **More** groups secondary actions such as **Reset Size** and **Save as Tag Group…**. A single secondary action appears directly. Move back to another parent item to switch submenus. Use Right and Left to navigate by keyboard.

Right-click inside an editable field for **Copy**, **Cut**, **Paste**, **Select All**, undo and redo. Use **Delete Block** or **Delete Section** directly. Choose **Tag Actions** there to work with the whole tag. Click a paragraph, heading or code field to edit it. Double-click a table cell to edit it.

Ctrl+click toggles individual tags. Shift+click selects a range. Heading selections include their subtrees. Use Ctrl+C or Ctrl+X, switch documents, select the destination bar and press Ctrl+V. Content follows the selected block. Clicking a heading instead appends content to its section. On an empty page, plain blocks go into a Notes section. The footer and right-click menu also provide paste actions.

Cut marks the selection until paste succeeds. Esc cancels. Moving tags between documents in the same project can be undone from either document after undoing any newer edits. Keep file-backed copies and cuts within the same project. The tag clipboard is local to this session. Text fields retain their normal editing shortcuts.

Select one or more colored bars with Ctrl+click or Shift+click. Press **Delete** or right-click a selected tag and choose **Delete Selected Tags**. In a text field, Delete edits text. Selected headings include all descendants, even if folded or filtered. Selecting both a heading and one of its children counts the child only once. The app asks for confirmation if the combined selection includes at least three sections or ten content blocks, or a collapsed heading with any content or subheadings.

Click **Undo** in the ten-second notice or press Ctrl+Z to restore the whole selection in its original order. Ctrl+Y reapplies the deletion in one step. Newer edits must be undone first.

Use **Show labels above** for tables or **Show labels below** for images and code. Showing a table or image label also enables its optional prefix. Uncheck the prefix for plain text. Hiding the label disables the prefix. Numbered tables use TABLE I., TABLE II., and so on. Images use Fig. 1., Fig. 2., and so on. Empty labels can show the number alone.

Click **Borders** to toggle the selection’s grid. The button is highlighted when every selected cell has all borders. A mixed selection gets all borders on the first click. Visible borders share one blue stroke in the editor. PDF uses black lines and preserves the chosen edges. PDF formulas use the original KaTeX fonts and layout, including inside tables.

Click a PDF or Markdown success notification to open the file and select it in Explorer. The close button dismisses the notification without opening the file.

## Equations, code and export

- Type $V_{ref}$ or $$x^2$$ in a table header or cell. Click a rendered cell to edit its source. Leave the cell to see the result. PDF renders formulas and Markdown retains the TeX.
- Drag the title bar of an equation or code dialog to move it. Use the wheel over the page to scroll behind it. Scrollable input areas take priority.
- Long tab names are shortened. Hover over a tab to read its full name. Ctrl+S saves without reloading the library.
- The offline KaTeX fonts render equations consistently across the editor, Edit Equation dialog and PDF. **Equation Auto Wrap** is enabled by default for all display equations: short equations stay on a single line, while long equations automatically wrap and align at top-level `=`, `\approx` or `\equiv` (or `+`/`-` fallback) without modifying the underlying TeX source. Use **Settings → Equation Auto Wrap** to change all display equations across projects. This local preference persists across restarts and applies to previews, Word and PDF exports. Unwrapped wide display equations scroll horizontally on hover.
- The Insert/Edit Equation dialog includes a 4-tab preset inserter (**Greek (a–z)**, **Greek (A–Z)**, **Sum · Integral · Matrix · Braces**, and **Common** including `\vec{x}` and set/logic symbols `\in`, `\notin`, `\subset`, `\subseteq`, `\supset`, `\supseteq`, `\cup`, `\cap`, `\emptyset`, `\forall`, `\exists`, `\land`, `\lor`, `\neg`, `\Rightarrow`, `\Leftrightarrow`). Preset insertions record onto the editor's native undo stack (`Ctrl+Z` / `Ctrl+Y`).
- Chinese punctuation typed inside display equations or inline `$...$` equations (in Text, headings, conclusions or tables) is automatically normalized to ASCII math punctuation without altering surrounding Chinese prose.
- Open **Export** and choose **Word (.docx)**, **Markdown (.md)** or **PDF (.pdf)**, then select a destination file. Keep the generated image directory beside a Markdown export. Math, HTML styles, anchor links and strikethrough depend on reader support.

Click a Word, PDF or Markdown export notification to open the file and reveal it in Explorer. Enable **Show labels below** in Properties to include labels for an image, table or code block. No automatic figure or table label is added.

- Use $A_0$ inline. Enter a standalone $$x^2$$ and press Enter, or insert a display equation. Numbering is off by default. Enable **Show Equation Number** at the top of Properties or in the equation dialog. In a paragraph or conclusion, choose **Insert Tag → Equation Reference…** from the tag menu. Numbering restarts at each H1. Subheadings continue the sequence, such as (2.1) and (2.2). Before the first H1 the chapter is zero. Click a rendered reference to jump to its formula. Broken reference means the original formula is no longer numbered or present.
- Right-click an image or the image on its Home document card and choose **Save image as…**. Pick a filename and folder. This saves the original PNG or JPEG at full resolution, including when you start from a scaled preview.
- Paste screenshots, Excel or Markdown tables, display equations and fenced code directly into a paragraph. Drag Image into a section and press Ctrl+V to fill an empty image slot.
- Type three backticks and a language on a line, then press Enter. Close code with three backticks on a separate line and Enter. Languages include MATLAB, SystemVerilog, Verilog, Verilog-A, Verilog-AMS, Python, Bash, Tcl, SKILL, OCEAN and Spectre. Highlighting is offline. The application never executes the snippet.
- PDF body text uses fixed 19.5 pt line spacing, including conclusions and numbered lists. Headings and standalone equations keep their own spacing. This does not change the editor or Markdown output.
- Settings → Restore Default Workspace restores both sidebars and the default zoom.

## Editing table cells

- Click a cell or header to select it. Double-click to edit its text. Typing on a selection does not replace its contents. Use the arrow keys to navigate. Enter moves down and Shift+Enter inserts a line while editing. Tab and Shift+Tab move between visible cells. Rows expand to accommodate text. Double-click a formula to edit its TeX and leave the cell to preview it.
- Right-click a cell and choose **Insert** to add one full row above or below, or one full column to the left or right. Inserting above the header creates a blank header and moves the previous header into the first data row. An insertion through another merged region expands it. Undo reverses the entire insertion.
- Drag across cells or Shift+click the opposite corner to select a rectangle. Ctrl+click toggles individual cells. Use Ctrl+C to copy a selection as tab-separated text. Use the tag menu’s **Copy Table as TSV** to include the full grid.
- Use the top toolbar to change font size, bold, italic, underline, strikethrough, text color, shading and text alignment. Choose **Left**, **Center** or **Right** in **Text Alignment**. Text stays vertically centered. Ctrl+B, Ctrl+I and Ctrl+U apply to the selected cells. Formatting affects whole cells. **More → No Fill** removes only shading.
- Choose **Merge** or right-click and choose **Merge Cells** for a rectangle of unmerged cells. Header and data cells may be combined. Text is joined in reading order with line breaks. Select a merged cell and choose **Split** to restore its original grid. This does not insert new columns or rows.
- Splitting restores the original text positions unless you edited the merged text. After an edit, the top-left cell keeps the new text and the other cells become empty. Formatting applied to a merged cell carries over to the whole range. Use Undo to restore a prior change.
- PDF includes spans and colors. Markdown uses inline HTML for formatted or merged tables. External viewers may strip styles. ADC Notebook reads the exported grid on import. Use the native project to preserve all individual formatting under merged cells.

### Working with grid data

- In table **Properties**, turn on **Row Numbers & Column Letters**. This is saved per table and hidden in print. The header is row 1 and the first data cell is A2. Click an axis label to select a row or column, Shift+click to extend, Ctrl+click to toggle. Click the top-left corner or press Ctrl+A in selection mode for the entire grid.
- Select a cell and press Ctrl+V to paste a rectangular range from Excel or another table. The table grows right and down as needed. Ctrl+C and Ctrl+X transfer tab-separated contents with quoted line breaks. The destination retains its formatting. **More → Copy Values** copies calculated results. Use **Delete** on the keyboard to clear contents while retaining formatting. The right-click **Delete** submenu removes rows or columns. Split a merge before deleting part of it.
- **More → Transpose Table** swaps all rows and columns, including the header, and resets manual sizing. Insertion, deletion and transposition update references. Undo reverses a complete operation. The toolbar ellipsis opens the same actions as right-click.
- Right-click selected cells to toggle **More → Engineering Notation**. Initially, units are literal. Enabling recognition converts prefixes f, p, n, u, µ, μ, m, k, K, M, Meg, G and T to base quantities for calculation. For example, 500uA and 1mA add up to 0.0015 A. M and Meg mean mega, m means milli. Original text stays intact. Enable it on the input cells and on any formula or rule containing prefixed literals.
- Numeric selections show count, average, min, max, sum, population standard deviation (σ), peak-to-peak and median in the footer. Different units form separate groups. Hover for the full summary.
- **More → Conditional Formatting** sets one rule per selected cell. Choose a comparison, an inclusive interval, outside an interval, or the minimum or maximum of the bounding rectangle. Use a number, a quantity, or a reference such as $B2. Relative references are applied from the top-left cell. A matching rule temporarily overrides the fill. Remove Rule restores the underlying color.
- Double-click to enter a local formula starting with =. Examples include =AVERAGE(B2:F2), =20*LOG10(B2), =ABS(B2-C2), and =(B2-C2)/C2*100. Use +, -, *, /, ^, parentheses, A1 references, $A$1, ranges, SUM, COUNT, AVERAGE, MIN, MAX, MEDIAN, STDEV (sample), ABS and LOG10. In-app copies shift relative references. Only same-table references are supported. A formula shows its result until edited. Dollar-delimited TeX remains separate.
- #REF! indicates a missing reference, #CYCLE! a circular reference, #UNIT! incompatible units, and #DIV/0! division by zero. The evaluator does not run scripts, macros or links. PDF uses results and rule fills. Markdown preserves formula source and stores cell settings in HTML data attributes for reimport. Other Markdown readers may ignore them.

## Resizing images and tables

Select the tag using its colored bar. Drag the bottom-right corner or open **Properties → Size (px)**. Right-click **Resize…** to open the same controls. Press Enter or leave a field to apply it. Escape cancels a drag. **Reset size** restores automatic layout. Each completed drag or size change can be undone.

- Images keep their aspect ratio by default. Clear **Lock aspect ratio** for independent dimensions. The original image file is unchanged.
- Select **AutoFit → AutoFit Contents** on the cell toolbar or in Properties, or **AutoFit Contents** in the table tag menu to resize the entire table once. Column widths follow the rendered contents, including formulas and merged cells. Long text wraps within the available width when the column minimums fit. Heights follow the wrapped lines.
- In the **AutoFit** menu, **Fit Widths** keeps the existing row height settings and **Fit Heights** keeps column widths. Double-click a column or row resize handle to fit just that track, or the corner to fit both axes. Rows may expand above the saved minimum to show text. Run AutoFit again after edits to shrink unused space. Undo restores the previous sizing.
- Drag the right edge of a header to change its column width or the lower edge of the first cell to change its row height. Select a column or row in Properties for precise values. Header is separate from data row 1. Overall resizing scales columns and rows proportionally within the minimums of 32 px per column and 24 px per row.
- Oversized content scrolls horizontally in the editor. Print layout fits the available page width and may expand rows to fit text. Markdown uses inline HTML for manually sized media. Readers that strip HTML or inline styles can ignore sizing.

## Aligning images and tables

Wide tables reveal their horizontal scrollbar on hover. PDF export scales oversized tables to fit the printable page, leaving the stored dimensions unchanged. Tables are always centered, including previously saved tables. A full-width table fills the page. AutoFit or reduce its width to see the margins. The cell toolbar positions the text inside each cell independently.

For images, use **Properties → Alignment** or the three alignment icons in the tag's context menu. Images start centered. Choose **Align left**, **Center**, or **Align right**.

Right-aligned content has its resize handle at the bottom left. Resetting the size preserves alignment. Explicit alignment is saved with the tag and exported to PDF and Markdown. Markdown alignment requires a reader that honors embedded HTML and CSS.

## Document refresh behavior

Opening a different document builds its editor. Returning Home releases the editor and loads cover previews near the viewport. Opening the editor releases those previews. Saving and toggling sidebars update the workspace without replacing content. Insert, paste, delete, reorder, replace, undo and redo still reconcile the document in reading order. They reuse unchanged headings and blocks within each section, including while Find is open. Moving a block to another section recreates that block. Crossing the 80-block threshold switches the display-math rendering mode. Cell edits refresh the affected table, while inline formatting and label changes update the corresponding fields in place.

Copying tags between documents creates independent copies. Existing references from older versions remain readable.

## Project archives

On Home, right-click a project for **Export Project…** or **Check Integrity**. Open index.html in a browser to read a complete archive offline. Keep Markdown and Native together for relative links. Select the complete archive folder (containing manifest.json) in **Open Project** to verify it, choose a destination outside the archive and open a new editable copy. Opening the internal Native directory is blocked. Use **Settings → Project Recovery** to verify an archive or restore a separate working copy. See [project storage](project-storage.md) for scope, manual backups and recovery steps.
