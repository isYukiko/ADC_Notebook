// Loaded as a local classic script before grid-tools.js, table-editor.js and renderer.js.
namespace UiI18n {
  export type Lang = 'en' | 'zh-CN';
  const STORAGE_KEY = 'adc:ui-lang';
  let current: Lang = readSavedLang();

  function readSavedLang(): Lang {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'zh-CN' ? 'zh-CN' : 'en';
    } catch {
      return 'en';
    }
  }

  export function getLang(): Lang {
    return current;
  }

  export function isZh(): boolean {
    return current === 'zh-CN';
  }

  export function pick(en: string, zh: string): string {
    return current === 'zh-CN' ? zh : en;
  }

  export function setLang(next: Lang): boolean {
    const normalized: Lang = next === 'zh-CN' ? 'zh-CN' : 'en';
    const changed = normalized !== current;
    current = normalized;
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage failures in restricted profiles.
    }
    applyStatic();
    return changed;
  }

  const ZH: Record<string, string> = {
    // Header & top-level navigation
    'New Project': '新建项目',
    'Open Project': '打开项目',
    'Project Home': '项目首页',
    'The destination document is no longer available.': '目标文档已不可用。',
    'Search': '搜索',
    'Settings': '设置',
    'Language': '语言',
    'Export': '导出',
    'Outline': '大纲',
    'Files': '文件',
    'Tools': '工具',
    'Properties': '属性',
    'Projects': '项目',
    'Recycle Bin': '回收站',

    // Header / Nav tooltips & menus
    'Find and replace or search project': '查找替换或搜索项目',
    'New Document Options': '新建文档选项',
    'Font Size': '字号',
    'Center Text': '居中对齐',
    'Bold (Ctrl+B)': '加粗 (Ctrl+B)',
    'Italic (Ctrl+I)': '斜体 (Ctrl+I)',
    'Strikethrough (Alt, H, 4)': '删除线 (Alt, H, 4)',
    'Underline (Ctrl+U)': '下划线 (Ctrl+U)',
    'Text color': '文字颜色',
    'Text color (Ctrl+Shift+C) · Right-click to choose': '文字颜色 (Ctrl+Shift+C) · 右键选色',
    'Highlight': '高亮背景',
    'Highlight (Ctrl+Shift+H) · Right-click to choose': '高亮背景 (Ctrl+Shift+H) · 右键选色',
    'Superscript (Ctrl+Shift+=)': '上标 (Ctrl+Shift+=)',
    'Subscript (Ctrl+=)': '下标 (Ctrl+=)',
    'Undo Ctrl+Z': '撤销 Ctrl+Z',
    'Browse Mode': '浏览模式',
    'Exit Browse Mode': '退出浏览模式',
    'Browse mode enabled': '已进入浏览模式',
    'Browse mode exited': '已退出浏览模式',
    'Redo (Ctrl+Y or Ctrl+Shift+Z)': '重做 (Ctrl+Y 或 Ctrl+Shift+Z)',
    'Redo': '重做',
    'Undo': '撤销',
    'Re-render and Save All Equations': '重新渲染并保存全部公式',
    'Could not re-render document.': '无法重新渲染文档。',
    'Save Ctrl+S': '保存 Ctrl+S',
    'Save Options': '保存选项',
    'Save': '保存',
    'Save as Template…': '另存为模板…',
    'Save as Template': '另存为模板',
    'Blank Document': '空白文档',
    'From Template': '从模板创建',
    'Import Word': '导入 Word',
    'Save the Word file as .docx first.': '请先将 Word 文档另存为 .docx 格式。',
    'Cannot read this Word document. Choose a valid, unencrypted .docx file.': '无法读取 Word 文档，请选择有效且未加密的 .docx 文件。',
    'Choose a Word document up to 64 MB.': '请选择不超过 64 MB 的 Word 文档。',
    'Word document exceeds import limits.': 'Word 文档超出导入限制。',
    'No supported content found in this Word document.': '该 Word 文档中没有可导入的内容。',
    'Import Markdown': '导入 Markdown',
    'Restore Default Workspace': '恢复默认工作区',
    'Help': '帮助',
    'Markdown Math Reference': 'Markdown 公式参考',
    'Search formulas or TeX…': '搜索公式名称或代码…',
    'Copied': '已复制',
    'Sort Projects': '排序项目',
    'Sort Documents': '排序文档',
    'Filter by Tag': '按标签筛选',
    'No tags to filter': '暂无可筛选的标签',
    'Close': '关闭',
    'Cancel': '取消',
    'Apply': '应用',
    'Delete': '删除',
    'Edit': '编辑',
    'Duplicate': '复制一份',
    'Rename': '重命名',
    'Restore': '恢复',
    'Browse…': '浏览…',
    'Drag to resize. Double-click to reset.': '拖动调整宽度，双击重置。',
    'Resize Outline and Files': '调整大纲与文件栏宽度',
    'Zoom out (Ctrl + wheel down)': '缩小 (Ctrl + 向下滚轮)',
    'Zoom out': '缩小',
    'Zoom in (Ctrl + wheel up)': '放大 (Ctrl + 向上滚轮)',
    'Zoom in': '放大',
    'Reset to 100% (Ctrl+0) or switch to 125%': '重置为 100% 或切换至 125%',
    'Paste tags after selection': '在选中项后粘贴标签',

    // Find & replace
    'Search and replace': '查找与替换',
    'Document': '当前文档',
    'Project': '整个项目',
    'Find and replace (Ctrl+F)': '查找和替换 (Ctrl+F)',
    'Search project (Ctrl+K)': '搜索整个项目 (Ctrl+K)',
    'Close (Esc)': '关闭 (Esc)',
    'Close search': '关闭搜索',
    'Find in document': '在当前文档中查找',
    'Search this project': '在当前项目中搜索',
    'Previous (Shift+Enter)': '上一个 (Shift+Enter)',
    'Next (Enter)': '下一个 (Enter)',
    'Replace with': '替换为',
    'Replace': '替换',
    'Replace All': '全部替换',
    'Searching…': '搜索中…',
    'No matches': '无匹配结果',
    'Search failed. Try again.': '搜索失败，请重试。',

    // Create project & document dialogs
    'Project Name': '项目名称',
    'A project with this name already exists.': '已有同名项目，请换一个名称。',
    'Example: ADC_24bit': '例如：ADC_24bit',
    'Storage Location': '存储位置',
    'Choose a parent folder': '选择一个父文件夹',
    'Create Project': '创建项目',
    'New Document': '新建文档',
    'Document Name': '文档名称',
    'Example: presim': '例如：presim',
    'Create Document': '创建文档',
    'Choose a folder outside the application. Keep the entire project folder together when moving or backing it up.': '请选择程序目录以外的文件夹。移动或备份时请保留整个项目文件夹完整。',

    // Home view & project list
    'Manual Order': '手动排序',
    'Name A–Z': '名称 A–Z',
    'Name Z–A': '名称 Z–A',
    'Recently Updated': '最近修改',
    'Newest First': '最新创建',
    'Unavailable locations': '不可用的位置',
    'Reconnect…': '重新关联…',
    'Remove link': '移除记录',
    'Remove unavailable location': '移除不可用位置',
    'Retry': '重试',
    'Show in Explorer': '在资源管理器中显示',
    'Change storage location…': '更改存储位置…',
    'Rename project': '重命名项目',
    'Move to Recycle Bin': '移至回收站',
    'Restore project': '恢复项目',
    'Empty deleted projects': '清空已删除项目',
    'Empty Recycle Bin': '清空回收站',
    'Moved to the Windows Recycle Bin.': '已移至 Windows 回收站。',
    'Unable to read the Recycle Bin.': '无法读取回收站。',
    'Workspace  / Documents': '工作区 / 文档',
    'Create your first project': '创建你的第一个项目',
    'Choose New Project to start, or Open Project to use an existing or copied project folder.': '点击“新建项目”开始，或点击“打开项目”关联已有或复制的项目文件夹。',
    'Start with a document': '从预设文档开始',
    'Pre-layout': '前仿',
    'Post-layout': '后仿',
    'Measurement': '测试',
    'Debug': '调试',
    'Design note': '设计笔记',
    'Grid View': '网格视图',
    'List View': '列表视图',
    'Document view': '文档视图',
    'Name': '名称',
    'Sections': '章节数',
    'Last Modified': '最后修改',
    'Show project in Explorer': '在资源管理器中显示项目',
    'Create a document, choose a template or drop a Markdown or Word (.docx) file here.': '新建文档、从模板创建，或将 Markdown 或 Word (.docx) 文件拖放到此处。',
    'Close Tab': '关闭标签页',
    'Open document': '打开文档',
    'Duplicate document': '复制文档',
    'Star': '标星',
    'Unstar': '取消标星',
    'Starred': '已标星',
    'Move Up': '上移',
    'Move Down': '下移',
    'Move Left': '左移',
    'Move Right': '右移',
    'Save image as…': '另存原图…',
    'Save Image As…': '另存原图…',
    'Document Properties': '文档属性',
    'Delete document…': '删除文档…',
    'Delete document': '删除文档',
    'Delete documents': '删除文档',
    'No items to display': '暂无可显示的项目',

    // Toolbox & Tags
    'Headings': '标题',
    'Content': '内容',
    'IC Design': 'IC 设计',
    'Text': '正文',
    'Math': '公式',
    'Image': '图片',
    'Table': '表格',
    'Code': '代码',
    'Annotation': '注释',
    'Enter an annotation...': '输入注释…',
    'Conclusion': '结论',
    'Simulation': '仿真',
    'PVT': 'PVT',
    'Script': '脚本',
    'Path': '路径',
    'Spec': '指标',
    'Custom fields': '自定义字段',
    'Find a Tag': '查找标签',
    'No tags found': '未找到匹配标签',

    // Properties & media sizing
    'Select a section or block.': '请选择一个章节或内容块。',
    'Heading Level': '标题级别',
    'Exceeds H4': '超过 H4 级别',
    'Labels': '标签',
    'Show Equation Number': '显示公式编号',
    'Equation Auto Wrap': '公式自动换行',
    'Row Numbers & Column Letters': '显示行号与列标',
    'Show Labels Above': '在上方显示题注',
    'Show Labels Below': '在下方显示题注',
    'Size (px)': '尺寸 (px)',
    'Width': '宽度',
    'Height': '高度',
    'Lock Aspect Ratio': '锁定纵横比',
    'Column': '列',
    'Column Width': '列宽',
    'Row': '行',
    'Row Height': '行高',
    'Header': '表头',
    'AutoFit': '自动适应',
    'AutoFit Contents': '自动适应内容',
    'Fit Widths': '适应列宽',
    'Fit Heights': '适应行高',
    'Reset Size': '重置尺寸',
    'Alignment': '对齐方式',
    'Align left': '左对齐',
    'Center': '居中',
    'Align right': '右对齐',
    'Resize column': '调整列宽',
    'Resize row': '调整行高',
    'Resize image': '调整图片大小',
    'Resize table': '调整表格大小',

    // Editor & Context menus
    'Copy': '复制',
    'Cut': '剪切',
    'Paste': '粘贴',
    'Select All': '全选',
    'Inline Equation…': '行内公式…',
    'Equation Reference…': '公式引用…',
    'Tag Actions': '标签操作',
    'Copy Tag': '复制标签',
    'Copy Tags': '复制多个标签',
    'Cut Tag': '剪切标签',
    'Cut Tags': '剪切多个标签',
    'Merge Text Tags': '合并文本标签',
    'Split by Paragraph': '按段落拆分',
    'Paste Here': '粘贴到此',
    'Cancel Cut': '取消剪切',
    'Change Type': '更改类型',
    'Copy Path': '复制路径',
    'Copy Results': '复制结果',
    'Edit Equation': '编辑公式',
    'Insert Equation': '插入公式',
    'Save Equation': '保存公式',
    'Inline': '行内',
    'Display': '独立公式',
    'Markdown Math': 'Markdown 公式',
    'Copy TeX': '复制 TeX',
    'Copy Code': '复制代码',
    'Change Language': '切换语言',
    'Copy Table as TSV': '复制表格 (TSV)',
    'Resize…': '调整尺寸…',
    'Subheading': '子标题',
    'Insert Tag': '插入标签',
    'Expand Section': '展开章节',
    'Collapse Section': '折叠章节',
    'More': '更多',
    'Delete Selected Tags': '删除所选标签',
    'Delete Block': '删除块',
    'Delete Heading': '删除标题',
    'Delete Section': '删除章节',
    'Delete section?': '删除章节？',
    'Delete Selected Tags?': '删除所选标签？',
    'Add heading': '添加标题',
    'Paste tags here': '在此粘贴标签',
    'Add content': '添加内容',
    'Add section': '添加章节',
    'Choose H1 to start writing.': '点击右侧 H1 开始编写。',
    'Loading image…': '正在加载图片…',
    'Image unavailable': '图片不可用',
    'Choose file…': '选择文件…',
    'Paste an image': '粘贴图片',
    'Insert code': '插入代码',
    'Insert table': '插入表格',
    'Insert equation reference': '插入公式引用',
    'Templates': '模板',
    'Template Name': '模板名称',
    'Save Template': '保存模板',
    'Template Saved': '模板已保存',
    'Script versions': '脚本版本',
    'Compare with previous': '与上一版本对比',
    'Import file…': '导入文件…',
    'Plain text': '纯文本',
    'Spectre netlist': 'Spectre 网表',

    // Table editor & Grid tools
    'Larger': '放大',
    'Normal': '标准',
    'Smaller': '缩小',
    'Left': '左对齐',
    'Right': '右对齐',
    'Text Alignment': '文字对齐',
    'Text Color': '文字颜色',
    'Borders': '边框',
    'Merge': '合并',
    'Split': '拆分',
    'Merge Cells': '合并单元格',
    'Split Cells': '拆分单元格',
    'Cell Actions': '单元格操作',
    'Insert': '插入',
    'Row Above': '上方插入行',
    'Row Below': '下方插入行',
    'Column Left': '左侧插入列',
    'Column Right': '右侧插入列',
    'Clear Contents': '清除内容',
    'Delete Rows': '删除行',
    'Delete Columns': '删除列',
    'Engineering Notation': '工程计数法',
    'Conditional Formatting…': '条件格式…',
    'Conditional Formatting': '条件格式',
    'Copy Values': '仅复制数值',
    'Transpose Table': '转置表格',
    'Fill…': '填充…',
    'Automatic Text Color': '自动文字颜色',
    'Select Table': '全选表格',
    'Highlight Cells If': '当单元格满足以下条件时高亮',
    'Value or Reference': '数值或引用',
    'Upper Bound': '上限值',
    'Fill': '填充',
    'Remove Rule': '移除规则',
    'Less Than': '小于',
    'At Most': '小于等于',
    'Greater Than': '大于',
    'At Least': '大于等于',
    'Equal To': '等于',
    'Not Equal To': '不等于',
    'Between': '介于之间',
    'Outside': '超出范围',
    'Minimum': '最小值',
    'Maximum': '最大值',

    // Color names
    'Dark Red': '深红',
    'Red': '红色',
    'Gold': '\u91d1\u9ec4',
    'Teal': '\u9752\u7eff',
    'Pink White': '\u7c89\u767d\u8272',
    'Rose': '\u73ab\u7ea2',
    'Slate': '\u84dd\u7070',
    'Orange': '橙色',
    'Yellow': '黄色',
    'Light Green': '浅绿',
    'Green': '绿色',
    'Light Blue': '浅蓝',
    'Blue': '蓝色',
    'Black': '\u9ed1\u8272',
    'Dark Blue': '深蓝',
    'Purple': '紫色',
    'Light Gray': '浅灰',
    'Gray': '灰色',

    // Status bar & footer
    'Ready': '就绪',
    'Saved': '已保存',
    'Saving': '保存中',
    'Unsaved': '未保存',
    'Save failed': '保存失败',
    'Read only': '只读',

    // Common notices / messages
    'Drag to move': '拖动移动',
    'Document copied.': '文档已复制。',
    'Unable to save local preferences.': '无法保存本地偏好设置。',
    'Check the document name.': '请检查文档名称。',
    'Could not update properties.': '无法更新属性。',
    'Save failed. Press Ctrl+S to retry.': '保存失败，请按 Ctrl+S 重试。',
    'Add a parent heading first.': '请先添加上级标题。',
    'Add a section first.': '请先添加一个章节。',
    'Check the formula syntax.': '请检查公式语法。',
    'Enable Number equation in the properties of a display equation first.': '请先在独立公式的属性中开启“显示公式编号”。',
    'Place the cursor outside equations and references.': '请将光标放在公式和引用外部。',
    'Unable to insert image.': '无法插入图片。',
    'Could not insert the image. Try again.': '无法插入图片，请重试。',
    'Could not update layout.': '无法更新布局。',
    'Could not save layout.': '无法保存布局。',
    'Could not insert clipboard content.': '无法插入剪贴板内容。',
    'Could not change storage.': '无法更改存储位置。',
    'Project saved in the new location.': '项目已保存至新位置。',
    'Cannot open this project.': '无法打开该项目。',
    'Could not import this file. Please try Import Markdown again.': '无法导入该文件，请重试“导入 Markdown”。',
    'Select a project first.': '请先选择一个项目。',
    'Drop one Markdown or Word (.docx) file at a time.': '每次请拖放一个 Markdown 或 Word (.docx) 文件。',
    'Save failed. Your draft is still in the editor.': '保存失败，草稿仍保留在编辑器中。',
    'Check unsaved changes first.': '请先检查未保存的修改。',
    'Copied to clipboard.': '已复制到剪贴板。',
    'Could not copy to the clipboard.': '无法复制到剪贴板。',
    'Could not redo this text edit.': '无法重做此文本编辑。',
    'Select text first.': '请先选中文字。',
    'Cannot transfer tags.': '无法移动或复制标签。',
    'Tags pasted · Ctrl+Z to undo': '已粘贴标签 · Ctrl+Z 撤销',
    'Could not transfer tags. Check the document and try again.': '无法移动或复制标签，请检查文档后重试。',
    'Cannot drop here.': '无法放置在此处。',
    'Could not update cells.': '无法更新单元格。',
    'Could not delete selection.': '无法删除所选内容。',
    'Could not update zoom.': '无法更新缩放比例。',
    'Paste six columns.': '请粘贴六列数据。',
    'Enter a path or import a file.': '请输入路径或导入文件。',
    'Check input.': '请检查输入。',
    'Copy a smaller range.': '请复制更小的区域。',
    'Split merged cells before deleting a partial range.': '删除部分行列前请先拆分合并单元格。',
    'Use the keyboard shortcut to copy cells.': '请使用快捷键复制单元格。',
    'Use Ctrl+V to paste cells.': '请使用 Ctrl+V 粘贴单元格。',
    'Open storage folder': '打开存储文件夹',
    'Go to problem': '定位到问题处',
    'Dismiss': '关闭',
    'Open file and show in Explorer': '打开文件并在资源管理器中显示',
    'Check the destination and try again.': '请检查目标路径并重试。',
    'Could not prepare the document. Check attachments and try again.': '无法生成文档，请检查附件后重试。',
    'Could not open the export.': '无法打开导出的文件。',
    'New section': '新章节',
    'Drag the heading only, or collapse first to move its contents.': '直接拖动仅移动标题；先折叠再拖动可连同内容一起移动。',
    'Click to jump to section. Drag to move. Collapse first to include contents.': '点击跳转至章节，拖动调整顺序，先折叠再拖动可包含内容。',
    'Open': '待处理',
    'Investigating': '排查中',
    'Resolved': '已解决',
    'Extension': '扩展',
    'Saving…': '保存中…',
    'Tag Saved': '标签已保存',
    'Save Tag': '保存标签',
    'Add to TagLib': '添加到 TagLib',
    'Restore Heading': '恢复标题',
    'Sort TagLib': '排序 TagLib',
    'Allows Images': '允许添加图片',
    'Create Tag': '创建标签',
    'New Tag Name': '新标签名称',
    'Remove Screenshot': '移除截图',
    'Could not save the selected tag.': '无法保存所选标签。',
    'Enter a unique tag name.': '请输入不重复的标签名称。',
    'Could not read the screenshot.': '无法读取截图。',
    'Auto': '自动',
    'Color': '颜色',
    'Unsaved Changes': '有未保存的更改',
    'Save your changes before closing?': '关闭前是否保存更改？',
    'Keep Editing': '继续编辑',
    'Discard': '放弃更改',
    'New Extension': '新建扩展',
    'Extension Properties': '扩展属性',
    'IC Icons': 'IC 图标',
    'Office Icons': '办公图标',
    'Reset': '重置',
    'Remove from Tools': '从工具栏移除',
    'Copy an image or screenshot, then press Ctrl+V.': '请先复制图片或截图，再按 Ctrl+V。',
    'Could not read the clipboard image.': '无法读取剪贴板中的图片。',
    'The image placeholder changed.': '图片占位已变更，请重新选择。',
    'Use the Image tool to add a placeholder.': '请使用图片工具添加占位。',
    'Unable to open this template.': '无法打开此模板。',
    'Unable to insert this template. Check the insertion point and template.': '无法插入此模板，请检查插入位置和模板。',
    'Right-click the extension and choose Edit Template to create its structure.': '请右键单击此扩展，选择“编辑模板”来创建标签结构。',
    'Enter an extension name.': '请输入扩展名称。',
    'This name is already in use.': '此名称已被使用。',
    'Extension Name': '扩展名称',
    'Create': '创建',
    'Overwrite': '覆盖',
    'Delete All Tags?': '删除全部标签？',
    'This will remove all headings and content from the document. Continue?': '此操作将移除本文档中的全部标题和内容。是否继续？',
    'Undo (Ctrl+Z)': '撤销（Ctrl+Z）',
    'Verified': '已验证',
  };

  export function t(text: string): string {
    if (current === 'en') return text;
    return ZH[text] ?? text;
  }

  function setButtonLabel(id: string, text: string, leadingSpace = false): void {
    const btn = document.getElementById(id);
    if (!btn) return;
    const prefix = leadingSpace ? ' ' : '';
    for (const node of Array.from(btn.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        node.textContent = prefix + text;
        return;
      }
    }
    btn.append(document.createTextNode(prefix + text));
  }

  function setText(selector: string, text: string): void {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) el.textContent = text;
  }

  function setAttr(id: string, attr: string, value: string): void {
    document.getElementById(id)?.setAttribute(attr, value);
  }

  function setTitle(id: string, value: string, alsoAria = false): void {
    const el = document.getElementById(id);
    if (!el) return;
    el.title = value;
    if (alsoAria) el.setAttribute('aria-label', value);
  }

  export function applyStatic(): void {
    document.documentElement.lang = current;
    document.getElementById('adcn')?.setAttribute('data-lang', current);

    // Header
    setButtonLabel('new-project', t('New Project'), true);
    setButtonLabel('open-project', t('Open Project'), false);
    setTitle('project-home', t('Project Home'), true);
    setButtonLabel('search', t('Search'), true);
    setTitle('search', t('Find and replace or search project'));
    setTitle('settings', t('Settings'), true);

    // Nav & format bar
    setTitle('new-tab', t('New Document Options'), true);
    setTitle('text-size', t('Font Size'), true);
    setTitle('center-text', t('Text Alignment'), true);
    const fmtTitles: Record<string, string> = {
      bold: 'Bold (Ctrl+B)',
      italic: 'Italic (Ctrl+I)',
      strike: 'Strikethrough (Alt, H, 4)',
      underline: 'Underline (Ctrl+U)',
      superscript: 'Superscript (Ctrl+Shift+=)',
      subscript: 'Subscript (Ctrl+=)',
    };
    for (const [key, label] of Object.entries(fmtTitles)) {
      const btn = document.querySelector<HTMLElement>('#format-bar [data-format="' + key + '"]');
      if (btn) btn.title = t(label);
    }
    setTitle('ink', t('Text color (Ctrl+Shift+C) · Right-click to choose'));
    setAttr('ink', 'aria-label', t('Text color'));
    setTitle('shade', t('Highlight (Ctrl+Shift+H) · Right-click to choose'));
    setAttr('shade', 'aria-label', t('Highlight'));
    const browseBtn = document.getElementById('btn-browse');
    if (browseBtn) {
      const label = t(browseBtn.getAttribute('aria-pressed') === 'true' ? 'Exit Browse Mode' : 'Browse Mode');
      browseBtn.title = label;
      browseBtn.setAttribute('aria-label', label);
    }
    setTitle('btn-undo', t('Undo Ctrl+Z'));
    setAttr('btn-undo', 'aria-label', t('Undo'));
    setTitle('btn-redo', t('Redo (Ctrl+Y or Ctrl+Shift+Z)'));
    setAttr('btn-redo', 'aria-label', t('Redo'));
    setTitle('btn-save', t('Save Ctrl+S'));
    setTitle('render-document', t('Re-render and Save All Equations'), true);
    setTitle('save-menu', t('Save Options'), true);
    const exportBtn = document.getElementById('export-menu');
    if (exportBtn) {
      exportBtn.textContent = t('Export');
      exportBtn.setAttribute('aria-label', t('Export'));
    }

    // Find panel
    setAttr('find-panel', 'aria-label', t('Search and replace'));
    const scopeDoc = document.getElementById('scope-document');
    if (scopeDoc) {
      scopeDoc.textContent = t('Document');
      scopeDoc.title = t('Find and replace (Ctrl+F)');
    }
    const scopeProj = document.getElementById('scope-project');
    if (scopeProj) {
      scopeProj.textContent = t('Project');
      scopeProj.title = t('Search project (Ctrl+K)');
    }
    setTitle('find-close', t('Close (Esc)'));
    setAttr('find-close', 'aria-label', t('Close search'));
    const findQ = document.getElementById('find-q') as HTMLInputElement | null;
    if (findQ) {
      findQ.setAttribute('aria-label', t('Search'));
      findQ.placeholder = t(scopeProj?.getAttribute('aria-pressed') === 'true' ? 'Search this project' : 'Find in document');
    }
    setTitle('find-prev', t('Previous (Shift+Enter)'));
    setTitle('find-next', t('Next (Enter)'));
    const findTo = document.getElementById('find-to') as HTMLInputElement | null;
    if (findTo) {
      findTo.placeholder = t('Replace with');
      findTo.setAttribute('aria-label', t('Replace with'));
    }
    setText('#find-one', t('Replace'));
    setText('#find-all', pick('Replace All','全部替换')+' (0)');

    // Sidebar & panes
    const projectsLabel = document.querySelector<HTMLElement>('.projects > .label');
    if (projectsLabel?.firstChild?.nodeType === Node.TEXT_NODE) {
      projectsLabel.firstChild.textContent = t('Projects');
    }
    setAttr('project-sort', 'aria-label', t('Sort Projects'));
    setText('#recycle-bin', t('Recycle Bin'));
    setText('#outline-tab', t('Outline'));
    setText('#files-tab', t('Files'));
    setTitle('tag-filter', t('Filter by Tag'), true);
    setTitle('outline-resizer', t('Drag to resize. Double-click to reset.'));
    setAttr('outline-resizer', 'aria-label', t('Resize Outline and Files'));
    setText('#tools-tab', t('Tools'));
    setText('#properties-tab', t('Properties'));

    // Footer
    setTitle('paste-tags', t('Paste tags after selection'));
    setTitle('zoom-out', t('Zoom out (Ctrl + wheel down)'));
    setAttr('zoom-out', 'aria-label', t('Zoom out'));
    setTitle('btn-zoom', t('Reset to 100% (Ctrl+0) or switch to 125%'));
    setTitle('zoom-in', t('Zoom in (Ctrl + wheel up)'));
    setAttr('zoom-in', 'aria-label', t('Zoom in'));

    // Dialogs
    setText('#create-project h2', t('New Project'));
    setText('#create-project label[for="input-new-project"]', t('Project Name'));
    const inputNewProj = document.getElementById('input-new-project') as HTMLInputElement | null;
    if (inputNewProj) inputNewProj.placeholder = t('Example: ADC_24bit');
    setText('#create-project label[for="storage-path"]', t('Storage Location'));
    const storagePath = document.getElementById('storage-path') as HTMLInputElement | null;
    if (storagePath) storagePath.placeholder = t('Choose a parent folder');
    setText('#choose-storage', t('Browse…'));
    setText('#create-project [data-close]', t('Cancel'));
    setText('#btn-new-project', t('Create Project'));

    setText('#create-doc h2', t('New Document'));
    setText('#create-doc label[for="input-new-doc"]', t('Document Name'));
    const inputNewDoc = document.getElementById('input-new-doc') as HTMLInputElement | null;
    if (inputNewDoc) inputNewDoc.placeholder = t('Example: presim');
    setText('#create-doc [data-close]', t('Cancel'));
    setText('#btn-new-doc', t('Create Document'));

    const panelClose = document.querySelector<HTMLElement>('#panel [data-close]');
    if (panelClose) panelClose.title = t('Close');
  }
}
