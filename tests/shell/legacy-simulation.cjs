// Seed a historical record only in the caller's temporary project.
module.exports=async function openLegacySimulation(page,index){
  const {id,sections}=await page.evaluate(async index=>{
    const api=window.adcNotebook,state=await api.getState();
    const section=state.sections[0]?.id??'intro-'+state.activeDocumentId;
    const png=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
    const result=await api.ic({action:'record',section,index,input:{type:'sim',fields:{Module:'ADC old',Corner:'SS',Variables:'CL=2p'},
      screenshots:[{key:'Variables',source:png}]}});
    if(!result.ok)throw Error(result.message);
    const sections=result.state.sections;
    await window.__adcnRenderFromMain();
    return {id:sections[0].blocks.at(index??-1).id,sections};
  },index);
  const row=page.locator('#doc-view .ic-record[data-block="'+id+'"]');
  await row.locator('.tag-gutter').click();
  return sections;
};
