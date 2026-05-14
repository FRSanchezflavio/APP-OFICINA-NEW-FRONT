// Utility to launch the preview page with a saved draft in localStorage
export function openReportPreview(draft = {}) {
  try {
    const cfg = {
      titulo: draft.titulo || 'Informe de Zona',
      tipo: draft.tipo || 'solo_jurisdiccion',
      seleccion: draft.seleccion || {},
      periodos: draft.periodos || [],
      comparar: draft.comparar || false,
      capturas: draft.capturas || [],
      // include pasted image slots so preview can show them
      mapaJurisdiccion: draft.mapaJurisdiccion || null,
      mapaBarrio: draft.mapaBarrio || null,
      cuadroRef: draft.cuadroRef || null,
      operador: draft.operador || ''
    };
    // Copy any captured chart images (keys starting with 'chart') or raw data (keys starting with 'raw' or 'data') into the cfg
    try {
      Object.keys(draft || {}).forEach(k => {
        if (k.startsWith && (k.startsWith('chart') || k.startsWith('raw') || k.startsWith('data') || k === 'htmlGraficos')) {
          cfg[k] = draft[k];
        }
      });
    } catch (e) {
      console.warn('openReportPreview: error copying chart/raw keys', e);
    }
    localStorage.setItem('reportDraft', JSON.stringify(cfg));
    const url = '/report-preview.html?ts=' + Date.now();
    window.open(url, '_blank');
  } catch (e) {
    console.error('openReportPreview error', e);
  }
}
