const assert=require('node:assert/strict');

module.exports=async function({p,tick,press,fixture,run,check,center}){
  const rows=96,cols=13,col=6;
  const table=p.locator('#doc-view .adcn-table');
  const cell=(r,c)=>table.locator('[data-address="'+r+':'+c+'"]');
  const menu=label=>p.getByText(label,{exact:true}).filter({visible:true}).first();
  const command=(target,group,label)=>async()=>{
    await target.click({button:'right'});
    await menu(group).hover();
    await menu(label).click();
  };
  async function seed(label){
    await fixture(label,false);
    await press('Control+0');
    await p.evaluate(async({rows,cols,col})=>{
      const a=window.adcNotebook,section=(await a.getState()).sections[0].id;
      const data=Array.from({length:rows},(_,i)=>Array.from({length:cols},(_,j)=>
        j===0?'DAC':j===col?'0':'R'+(i-1)+'C'+j).join('\t'));
      const result=await a.pasteExcelTable(section,data.join('\n'));
      if(!result.ok)throw Error(result.message);
      const block=result.state.sections[0].blocks.at(-1).id;
      for(const edit of [
        {action:'cells',keys:data.map((_,i)=>(i-1)+':0'),change:{op:'merge'}},
        {action:'resize',size:{kind:'table',columnWidthsPx:Array(cols).fill(112),rowHeightsPx:Array(rows).fill(104)}}
      ]){
        const out=await a.edit({section,block,...edit});
        if(!out.ok)throw Error(out.message);
      }
      await window.__adcnRenderFromMain();
    },{rows,cols,col});
    await tick(320);
  }

  for(const vertical of [true,false]){
    const axis=vertical?'row':'column',dr=Number(vertical),dc=1-dr;
    await run('locked merged grid '+axis+' history and wheel',async()=>{
      await seed('Merged grid '+axis);
      const verify=async(r,c,value,added=false)=>{
        const actual=await table.evaluate(grid=>{
          const picked=grid.querySelector('.cell-picked');
          return {
            rows:grid.rows.length,cols:grid.rows[0].cells.length,
            span:grid.rows[0].cells[0].rowSpan,firstColumn:grid.querySelectorAll('[data-col="0"]').length,
            selected:grid.querySelectorAll('.cell-picked').length,focused:!!picked?.matches(':focus,:has(> textarea[data-cell-ready]:focus)'),
            address:picked?.dataset.address,value:picked?.querySelector('textarea').value,
            locked:document.querySelector('#size-protect')?.checked
          };
        });
        const height=rows+(added?dr:0);
        assert.deepEqual(actual,{rows:height,cols:cols+(added?dc:0),span:height,firstColumn:1,
          selected:1,focused:true,address:r+':'+c,value,locked:true});
      };
      const row=vertical?24:66,source=cell(row,col);
      await center(source);
      assert.ok(await source.evaluate(n=>n.closest('.size-viewport').scrollLeft>0));
      const step=async(label,anchor,action,expected)=>{
        await check(axis+' '+label,anchor,action,320);
        await verify(...expected);
      };
      const key=k=>()=>p.keyboard.press(k);
      const zero=[row,col,'0'],blank=[row+dr,col+dc,'',true];
      await step('select zero',source,()=>source.click(),zero);
      await step('insert',source,command(source,'Insert',vertical?'Row Below':'Column Right'),blank);
      await step('undo insert',source,key('Control+z'),zero);
      await step('redo insert',source,key('Control+y'),blank);

      // Delete the inserted track. The next cell takes its address and focus.
      const next=[row+dr,col+dc,vertical?'0':'R'+row+'C'+(col+1)];
      await step('delete',source,command(cell(row+dr,col+dc),'Delete',vertical?'Delete Rows':'Delete Columns'),next);
      await step('undo delete',source,key('Control+z'),blank);
      await step('redo delete',source,key('Control+y'),next);
      assert.equal(await cell(row+1,col-1).locator('textarea').inputValue(),'R'+(row+1)+'C'+(col-1));

      // Finish deliberate navigation before arming the probe on the new screen.
      const pane=await p.locator('#pane-center').boundingBox(),box=await source.boundingBox();
      const x=box.x+box.width/2,y=pane.y+pane.height/2;
      await p.mouse.move(x,y);
      for(let i=0;i<3;i++)await p.mouse.wheel(0,vertical?840:-840);
      await tick(300);
      const old=await source.boundingBox();
      assert.ok(vertical?old.y+old.height<pane.y:old.y>pane.y+pane.height);
      const r=await p.evaluate(({x,y})=>Number(document.elementFromPoint(x,y)?.closest('[data-address]')?.dataset.row),{x,y});
      assert.ok(Number.isInteger(r)&&r>0&&r<rows-2,'wheel missed grid body');
      const target=cell(r,col),original=[r,col,'0'],inserted=[r,col,'',true];
      await step('select zero after wheel',target,()=>target.click(),original);
      // Above/left reindexes the source node. Follow a surviving neighbour instead.
      const anchor=cell(r-dr,col-dc);
      await step('insert after wheel',anchor,command(target,'Insert',vertical?'Row Above':'Column Left'),inserted);
      await step('undo after wheel',anchor,key('Control+z'),original);
      await step('redo after wheel',anchor,key('Control+y'),inserted);
      assert.equal(await cell(r+dr,col+dc).locator('textarea').inputValue(),'0');
    });
  }
};
