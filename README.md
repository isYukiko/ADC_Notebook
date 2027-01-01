# ADC Notebook

ADC Notebook is an offline Windows notebook for analog and mixed-signal IC engineers. Keep testbench settings, equations, waveforms, measurement tables and design decisions together in a portable project.

[Download the latest Windows x64 release](https://github.com/isYukiko/ADC_Notebook/releases/latest) · [All releases](https://github.com/isYukiko/ADC_Notebook/releases)

## Quick start

1. Download the Windows x64 ZIP from **Assets**. Extract the entire folder and run **ADC-Notebook.exe** on Windows 10 or 11. No Office or Python installation is required.
2. Choose **New Project → Browse** and select a parent folder outside the application directory. Check the proposed project location before creating it.
3. Create a document and add a **Text** or **Heading** Tag. Drag Tags from **Tools** to place them in the document.
4. Press **Ctrl+S** to save. Use **Show in Explorer** on the project menu to locate your files.

## Record a simulation

Choose **Simulation** in **Tools** to insert a group of ordinary Tags. Fill in the library, cellview and testbench path, then record the process corner, supply voltage and temperature. Add an Image Tag for a waveform or a Table Tag for measurements.

Right-click an Extension and choose **Edit Template** to customize its headings, layout and Annotation defaults. The five built-in templates are **Spec**, **Meeting**, **Simulation**, **Layout** and **Debug**. Editing a template leaves existing documents unchanged.

## Editing

- **Tags** organize text, headings, equations, images, code and tables. Single-click a Text Tag to select it, then press Enter or double-click to edit.
- **Keyboard navigation** uses three states. Press Esc to move from Editing to Selected, then Esc again to return to Idle. Use the arrow keys to move between selected Tags.
- **Equations** support inline and display math, numbering and references. Configure **Equation Auto Wrap** in Settings.
- **Tables** support Excel paste, merged cells, engineering notation, formulas and conditional formatting.
- **Documents** support Markdown and Word import and export, plus PDF export. Keep the original project for editable extensions and formatting.
- **View controls** include Ctrl+mouse wheel to zoom and Ctrl+0 to reset. Open **Help → Customize Shortcuts** to review key bindings.

## Saving, recovery and upgrades

Save each document explicitly. Local recovery drafts can help after an unexpected exit, but the most recent changes may not have reached disk. Keep independent backups of important projects.

Close the app before copying or moving a project. Copy the complete project folder, including its attachments, then choose **Open Project** and select the folder containing `library.meta.json`. For legacy projects that share a library, back up the whole library. If you launch with `--library`, keep the same library path when upgrading.

To upgrade, extract the new application into a separate folder. Leave your project directories intact.

## Build from source

Use Windows x64, Node.js 22 or later and npm. Install dependencies from the lockfile. The Windows build also uses the .NET Framework C# compiler for native helpers.

```sh
npm ci
npm run build
npm run test:all
npm start
```

Run `npm run test:architecture` to check renderer imports, dependency cycles and editor state updates without opening Electron. The checks also run in the regular and P0 test suites.

Run `npm run test:p0` for the [editor state, keyboard and randomized interaction tests](docs/p0-tests.md). These desktop checks require Playwright and an interactive Windows session.

Run `npm run package:portable` with an empty output directory to create a portable build.

## Documentation

The following guides are primarily in Chinese.

- [Editing and shortcuts](docs/desktop-editing.md) · [IC workflow](docs/ic-workflow.md) · [Project storage](docs/project-storage.md)
- [Desktop maintenance](docs/desktop-maintenance.md) · [Regression testing](docs/editor-regression.md) · [Data contracts](docs/CONTRACTS.md)
- [Requirements](docs/PRD.md) · [Development plan](docs/PLAN.md) · [Task history](ISSUES.md)
