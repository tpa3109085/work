// One gallery belongs to the download flow, including when old HTML is cached.
export function prepareImagePanel(doc=document){
 const panels=[...doc.querySelectorAll('details[id="imagesPanel"]')];
 const gallery=panels.find(panel=>!panel.closest('#automationPanel'))||panels[0];
 if(!gallery)return null;
 for(const panel of panels)if(panel!==gallery)panel.remove();
 const body=doc.getElementById('automationPanel')?.querySelector('.automation-body');
 if(!body)return null;
 gallery.dataset.flow='line-image-download';gallery.className='automation-row';
 gallery.open=false;
 body.append(gallery);
 return gallery;
}
