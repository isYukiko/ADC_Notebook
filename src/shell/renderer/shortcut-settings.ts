namespace ShortcutSettings {
  const pick=UiI18n.pick;
  const shortcutNames:Record<string,string>={
    'Ctrl+S':pick('Save','保存'),'Ctrl+F':pick('Find and replace','查找和替换'),'Ctrl+K':pick('Search project','搜索项目'),
    'Ctrl+0':pick('Reset zoom','重置缩放'),'Ctrl+Z':pick('Undo','撤销'),'Ctrl+Y':pick('Redo','重做'),
    'Ctrl+Shift+Z':pick('Redo (alternate)','重做（备用）'),
    'Ctrl+C':pick('Copy','复制'),'Ctrl+X':pick('Cut','剪切'),'Ctrl+V':pick('Paste','粘贴'),'Ctrl+A':pick('Select all','全选'),
    'Alt+Enter':pick('Insert Text Below','在下方插入正文'),
    'Alt+Shift+Enter':pick('Insert Text Above','在上方插入正文'),
    'Ctrl+M':pick('Merge Text tags','合并文本标签'),'Delete':pick('Delete selection','删除选中项'),
    'Tab':pick('Indent text','正文缩进'),'/':pick('Quick tags','快捷标签'),
    'Ctrl+B':pick('Bold','加粗'),'Ctrl+I':pick('Italic','斜体'),'Ctrl+U':pick('Underline','下划线'),
    'Ctrl+Shift+X':pick('Strikethrough','删除线'),'Ctrl+Shift+=':pick('Superscript','上标'),
    'Ctrl+=':pick('Subscript','下标'),'Ctrl+Shift+-':pick('Subscript (alternate)','下标（备用）'),
    'Ctrl+Shift+C':pick('Text color','文字颜色'),'Ctrl+Shift+H':pick('Highlight','高亮'),
    'Alt+=':pick('Insert equation','插入公式'),'Ctrl+Alt+R':pick('Insert equation reference','插入公式引用'),
    'Alt+ArrowLeft':pick('Move document left','文档左移'),'Alt+ArrowRight':pick('Move document right','文档右移')
  };
  export const shortcutStore='adc:shortcuts:v1',commands=Object.keys(shortcutNames);
  const validBinding=(id:string,key:string)=>key===id||(
    /^(?:(?:Ctrl\+(?:Alt\+)?|Alt\+)(?:Shift\+)?(?:[A-Z0-9=/-]|ArrowLeft|ArrowRight|Enter)|(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?F(?:[1-9]|1[012]))$/.test(key)
    &&!['Alt+F4','Ctrl+Alt+F4','Ctrl+R','Ctrl+Shift+R','Ctrl+W','Ctrl+Shift+I','Ctrl+Shift+J','Alt+Tab'].includes(key));
  export function loadShortcuts(){
    try{
      const saved=JSON.parse(localStorage.getItem(shortcutStore)||'{}');
      const result=new Map<string,string>();
      for(const id of commands){
        const key=saved[id]??id;
        if(typeof key!=='string'||!validBinding(id,key))throw new Error('Invalid shortcut preferences');
        result.set(id,key);
      }
      if(new Set(result.values()).size===commands.length)return result;
    }catch{/* A damaged preference must not prevent opening documents. */}
    return new Map(commands.map(id=>[id,id]));
  }
  const notes:Record<string,string>={
    'Ctrl+A':pick('Selected: all Tags · Editing: text · Browse without selection: document text','选中时全选标签，编辑时全选文字，浏览时未选中标签则全选文档文字'),
    'Ctrl+C':pick('Copy text or selected Tags, including in Browse Mode','复制文字或选中的标签，浏览模式也可使用'),
    'Ctrl+V':pick('Paste copied Tags across documents','支持跨文档粘贴标签'),
    'Alt+Enter':pick('One selected Tag or a Text Tag being edited','单选任意标签或编辑正文时'),
    'Alt+Shift+Enter':pick('Text Tags only','仅正文标签')
  };
  type Entry=string|[string,string];
  const groups:[string,Entry[]][]=[
    [pick('Document','文档'),['Ctrl+S','Ctrl+F','Ctrl+K','Ctrl+0','Ctrl+Z','Ctrl+Y','Ctrl+Shift+Z',
      ['Ctrl + Wheel',pick('Zoom in or out','放大或缩小')]]],
    [pick('Tags & Selection','标签和选区'),[
      ['Click',pick('Select a Text Tag','选中正文标签')],
      ['Double-click',pick('Edit a Text Tag at the pointer','在双击位置编辑正文')],
      'Ctrl+C','Ctrl+X','Ctrl+V','Ctrl+A','Delete','Ctrl+M','Alt+Enter','Alt+Shift+Enter',
      ['Enter × 2',pick('Idle · Append and edit a Text Tag','未选中 · 在末尾添加正文并直接编辑')],
      ['Ctrl+↑ / Ctrl+↓',pick('Idle or Selected · Jump to document start or end','未选中或已选中 · 跳转到文档开头或末尾')],
      ['↑ / ↓',pick('Selected · Previous or next Tag','已选中 · 上一个或下一个标签')],
      ['Enter',pick('Selected · Edit the selected Tag','已选中 · 编辑当前标签')],
      ['Esc',pick('Editing → Selected → Idle','编辑 → 选中 → 未选中')],
      ['Ctrl + Click',pick('Toggle a Tag in the selection','增减选中的标签')],
      ['Shift + Click',pick('Select a range of Tags','连续选择标签')],
      ['Ctrl + Drag',pick('Copy Tags while dragging','拖动复制标签')]]],
    [pick('Text & Equations','正文和公式'),['Tab','/','Ctrl+B','Ctrl+I','Ctrl+U','Ctrl+Shift+X','Ctrl+Shift+=','Ctrl+=','Ctrl+Shift+-','Ctrl+Shift+C','Ctrl+Shift+H','Alt+=','Ctrl+Alt+R']],
    [pick('Equation Input','公式输入'),[
      ['Enter',pick('Insert or save the equation','插入或保存公式')],
      ['Alt+Enter',pick('New line in the source','公式源码换行')],
      ['Esc',pick('Focus Cancel, then dismiss','聚焦取消，再按关闭')],
      ['↑',pick('Return from the buttons to the equation','从按钮返回公式输入框')],
    ]],
    [pick('Browse Mode','浏览模式'),[
      ['Click',pick('Select a Text Tag without editing','选中正文标签，不进入编辑')],
      ['Double-click',pick('Exit Browse Mode','退出浏览模式')]]],
    [pick('Table Cells','表格单元格'),[
      ['Shift+Space',pick('Commit and select the entire row','提交并选中整行')],
      ['Ctrl+Space',pick('Commit and select the entire column','提交并选中整列')],
      ['Typing',pick('Replace the selected cell value','覆盖单选单元格的内容')],
      ['F2',pick('Edit at the end of the selected cell','在单元格内容末尾编辑')],
      ['Delete',pick('Clear selected cells','清空选中单元格')],
      ['Enter',pick('Whole table selected · Edit last cell or top-left cell','整表选中 · 编辑上次操作的单元格，默认左上角')],
      ['Alt+Enter',pick('New line while editing a cell','单元格内换行')],
      ['Enter / Shift+Enter',pick('Commit and select the cell below or above','提交并选中下方或上方单元格')],
      ['Tab / Shift+Tab',pick('Commit and select the next or previous cell','提交并选中下一个或上一个单元格')],
      ['Esc',pick('Leave editing and select the cell','退出编辑并选中单元格')]]],
    [pick('Extension','扩展'),[
      ['Tab / Shift+Tab',pick('Select next or previous Tag','选中下一个或上一个标签')],
      ['Ctrl / Shift + Click',pick('Toggle or extend selection','切换选中或连续选择')],
      ['Enter',pick('Edit selected field or heading name','编辑选中字段或标题名称')],
      ['↑ / ↓',pick('Previous or next visible Tag','上一个或下一个可见标签')],
      ['Alt+↑ / Alt+↓',pick('Reorder a field within its group','组内移动字段')],
      ['Esc',pick('Leave editing or clear selection','退出编辑或取消选中')]]],
    [pick('Project Home','项目首页'),['Alt+ArrowLeft','Alt+ArrowRight']]
  ];
  type ButtonFactory=(parent:HTMLElement,html:string,action:()=>void,cls?:string,hint?:string)=>HTMLButtonElement;
  export function render(root:HTMLElement,footer:HTMLElement,bindings:Map<string,string>,
      button:ButtonFactory,commit:(draft:Map<string,string>)=>void){
    root.innerHTML='<div class="shortcut-head"><input id="shortcut-search" type="search" autocomplete="off"><div id="shortcut-status" role="status"></div></div><div id="shortcut-list"></div><p id="shortcut-empty" hidden></p>';
    const draft=new Map(bindings),rows=new Map<string,HTMLButtonElement>();
    const status=root.querySelector<HTMLElement>('#shortcut-status')!;
    const list=root.querySelector<HTMLElement>('#shortcut-list')!;
    const search=root.querySelector<HTMLInputElement>('#shortcut-search')!;
    search.placeholder=pick('Find an action or shortcut','搜索操作或快捷键');
    search.setAttribute('aria-label',search.placeholder);
    const empty=root.querySelector<HTMLElement>('#shortcut-empty')!;
    empty.textContent=pick('No matching shortcuts','没有匹配的快捷键');
    function filter(){
      const clean=(s:string)=>s.toLowerCase().replace(/\s/g,'');
      const query=clean(search.value);
      let found=false;
      for(const group of list.querySelectorAll('section')){
        const title=group.querySelector('h3')!.textContent!;
        let matches=false;
        for(const row of group.querySelectorAll<HTMLElement>('.shortcut-row')){
          row.hidden=!clean(title+row.textContent).includes(query);
          if(!row.hidden)matches=true;
        }
        group.hidden=!matches;
        if(matches)found=true;
      }
      empty.hidden=found;
    }
    search.oninput=filter;
    const instructions=pick('Click a shortcut and press a new combination. Esc cancels recording. Gray keys are fixed.','点击快捷键后按下新组合，Esc 取消录入。灰色按键为固定操作。');
    function message(text=instructions){
      status.textContent=text;status.classList.toggle('error',text!==instructions);
    }
    function update(){
      message();
      for(const [id,node] of rows){
        node.textContent=draft.get(id)!;
        (node.nextElementSibling as HTMLButtonElement).disabled=draft.get(id)===id;
      }
      filter();
    }
    function assign(id:string,key:string){
      if(key==='F2'){
        message(pick('F2 is reserved for editing table cells.','F2 已保留用于编辑表格单元格。'));return;
      }
      const conflict=commands.find(other=>other!==id&&draft.get(other)===key);
      if(conflict){message(key+pick(' is assigned to ',' 已分配给 ')+shortcutNames[conflict]);return}
      draft.set(id,key);update();
    }
    for(const [title,entries] of groups){
      const section=document.createElement('section');list.append(section);
      const heading=document.createElement('h3');heading.textContent=title;section.append(heading);
      for(const entry of entries){
        const row=document.createElement('div');row.className='shortcut-row';section.append(row);
        if(typeof entry!=='string'){
          const [combo,description]=entry;
          const text=document.createElement('span');text.textContent=description;
          const fixed=document.createElement('kbd');fixed.textContent=combo;
          row.append(text,fixed);continue;
        }
        const id=entry;
        const label=document.createElement('span');label.textContent=shortcutNames[id]!;row.append(label);
        if(notes[id]){
          const note=document.createElement('small');note.className='shortcut-note';
          note.textContent=notes[id]!;label.append(note);
        }
        const key=button(row,'',()=>{
          update();key.focus({preventScroll:true});key.dataset.recording='true';
          key.textContent=pick('Press keys…','请按键…');
        },'outline',pick('Default: ','默认值：')+id);
        rows.set(id,key);
        key.setAttribute('aria-label',shortcutNames[id]!);
        key.onblur=()=>{delete key.dataset.recording;key.textContent=draft.get(id)!};
        key.onkeydown=e=>{
          if(!key.dataset.recording)return;
          e.stopImmediatePropagation();e.preventDefault();
          if(e.repeat||['Control','Shift','Alt','Meta'].includes(e.key))return;
          if(e.key==='Escape'){delete key.dataset.recording;update();return}
          const next=EditorInput.chord(e);
          if(e.metaKey||!validBinding(id,next)){
            message(pick('Use Ctrl or Alt with a letter, digit, Enter, ←, →, =, / or -. Function keys also work.','请使用 Ctrl 或 Alt 加字母、数字、Enter、←、→、=、/、- 或功能键。'));return;
          }
          delete key.dataset.recording;key.textContent=draft.get(id)!;assign(id,next);
        };
        button(row,pick('Reset','重置'),()=>assign(id,id),'outline');
      }
    }
    update();
    search.focus({preventScroll:true});
    button(footer,pick('Restore Defaults','恢复默认'),()=>{for(const id of commands)draft.set(id,id);update()},'outline');
    button(footer,pick('Save','保存'),()=>{
      try{localStorage.setItem(shortcutStore,JSON.stringify(Object.fromEntries(draft)))}
      catch{message(pick('Could not save shortcuts.','无法保存快捷键。'));return}
      commit(draft);
    },'solid');
  }
}
