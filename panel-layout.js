// One gallery belongs to the download flow, including when old HTML is cached.
const GALLERY_SELECTOR = 'details[id="imagesPanel"]';
const GALLERY_FLOW = 'line-image-download';

export function prepareImagePanel(doc = document) {
 const panels = [...doc.querySelectorAll(GALLERY_SELECTOR)];
 if (!panels.length) return null;

 const gallery = panels.find(panel => !panel.closest('#automationPanel')) || panels[0];
 for (const panel of panels) {
  if (panel !== gallery) panel.remove();
 }

 const automation = doc.getElementById('automationPanel');
 const body = automation?.querySelector('.automation-body');
 if (!body) return null;

 gallery.dataset.flow = GALLERY_FLOW;
 gallery.className = 'automation-row';
 gallery.open = false;
 body.append(gallery);
 return gallery;
}
