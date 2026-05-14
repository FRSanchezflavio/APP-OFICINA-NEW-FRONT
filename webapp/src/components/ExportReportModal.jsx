import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../styles/ExportReportModal.css';

const DEFAULT_SELECTION = {
  mapa: true,
  cuadroReferencia: true,
  comodin: true,
  graficoTipoDelito: true,
  graficoModalidad: true,
  graficoComparativoSemanal: true,
  graficoFranjaHoraria: true,
  graficoDiaSemana: true,
  graficoAmbitoOcurrencia: true,
  graficoMedioMovilidad: true,
  graficoComisariaAfectada: true,
  graficoUnidadRegionalAfectada: true,
  graficoArmaUtilizada: true,
  graficoElementoSustraido: true,
  tablaDescripcionesVehiculos: true,
  tablaMencionados: true,
  tablaAprehendidos: true
};

const PRESET_LAYOUTS = {
  solo_jurisdiccion: {
    mainLayout: { left: 0.02, top: 0.02, width: 0.96, height: 0.72 },
    secondaryLayout: { left: 0.02, top: 0.76, width: 0.56, height: 0.22 },
    cuadroLayout: { left: 0.60, top: 0.76, width: 0.38, height: 0.22 },
    comodinLayout: { left: 0.02, top: 0.76, width: 0.56, height: 0.22 }
  },
  jurisdiccion_barrio: {
    mainLayout: { left: 0.02, top: 0.02, width: 0.96, height: 0.66 },
    secondaryLayout: { left: 0.02, top: 0.70, width: 0.56, height: 0.28 },
    cuadroLayout: { left: 0.60, top: 0.70, width: 0.38, height: 0.28 },
    comodinLayout: { left: 0.67, top: 0.03, width: 0.30, height: 0.18 }
  }
};

const DEFAULT_PORTADA_IMAGE = 'http://localhost:3001/public/portada.jpeg';
const DEFAULT_PORTADA_LOGO = '/LOGOANALISIS.png';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const normalizeLayout = (candidate, fallback) => {
  const src = candidate && typeof candidate === 'object' ? candidate : fallback;
  let left = Number.isFinite(src.left) ? src.left : fallback.left;
  let top = Number.isFinite(src.top) ? src.top : fallback.top;
  let width = Number.isFinite(src.width) ? src.width : fallback.width;
  let height = Number.isFinite(src.height) ? src.height : fallback.height;

  width = clamp(width, 0.08, 1);
  height = clamp(height, 0.08, 1);
  left = clamp(left, 0, 1 - width);
  top = clamp(top, 0, 1 - height);

  return { left, top, width, height };
};

const enforceTopFloor = (layout, minTop = 0) => {
  if (!layout || typeof layout !== 'object') return layout;
  const maxTop = Math.max(0, 1 - (Number(layout.height) || 0));
  const floor = Math.min(Math.max(0, Number(minTop) || 0), maxTop);
  return {
    ...layout,
    top: clamp(Number(layout.top) || 0, floor, maxTop)
  };
};

const getPresetTopFloor = (reportType, layer) => {
  const preset = PRESET_LAYOUTS[reportType] || PRESET_LAYOUTS.solo_jurisdiccion;
  if (layer === 'main') return Number(preset?.mainLayout?.top) || 0;
  if (layer === 'secondary') return Number(preset?.secondaryLayout?.top) || 0;
  return 0;
};

const fileToDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

const trimWhitespaceDataUrl = (dataUrl, options = {}) => new Promise((resolve) => {
  if (!dataUrl || typeof dataUrl !== 'string') {
    resolve(dataUrl);
    return;
  }

  const img = new Image();
  img.onload = () => {
    try {
      const width = img.naturalWidth || img.width || 0;
      const height = img.naturalHeight || img.height || 0;
      if (!width || !height) {
        resolve(dataUrl);
        return;
      }

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = width;
      srcCanvas.height = height;
      const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!srcCtx) {
        resolve(dataUrl);
        return;
      }

      srcCtx.drawImage(img, 0, 0, width, height);
      const pixels = srcCtx.getImageData(0, 0, width, height).data;

      const whiteThreshold = Number.isFinite(options.whiteThreshold) ? options.whiteThreshold : 245;
      const alphaThreshold = Number.isFinite(options.alphaThreshold) ? options.alphaThreshold : 8;
      const padding = Number.isFinite(options.padding) ? options.padding : 2;

      let minX = width;
      let minY = height;
      let maxX = -1;
      let maxY = -1;

      const hasContent = (r, g, b, a) => {
        if (a <= alphaThreshold) return false;
        return !(r >= whiteThreshold && g >= whiteThreshold && b >= whiteThreshold);
      };

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = (y * width + x) * 4;
          const r = pixels[idx];
          const g = pixels[idx + 1];
          const b = pixels[idx + 2];
          const a = pixels[idx + 3];

          if (!hasContent(r, g, b, a)) continue;

          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }

      if (maxX < minX || maxY < minY) {
        resolve(dataUrl);
        return;
      }

      minX = Math.max(0, minX - padding);
      minY = Math.max(0, minY - padding);
      maxX = Math.min(width - 1, maxX + padding);
      maxY = Math.min(height - 1, maxY + padding);

      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      if (cropW <= 0 || cropH <= 0 || (cropW === width && cropH === height)) {
        resolve(dataUrl);
        return;
      }

      const outCanvas = document.createElement('canvas');
      outCanvas.width = cropW;
      outCanvas.height = cropH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        resolve(dataUrl);
        return;
      }

      outCtx.drawImage(srcCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
      resolve(outCanvas.toDataURL('image/png'));
    } catch (e) {
      resolve(dataUrl);
    }
  };

  img.onerror = () => resolve(dataUrl);
  img.src = dataUrl;
});

const labelForTarget = (target) => {
  if (target === 'jurisdiccion') return 'Jurisdiccion';
  if (target === 'barrio') return 'Barrio';
  if (target === 'cuadro') return 'Cuadro de referencia';
  if (target === 'comodin') return 'Captura comodin';
  return 'Captura';
};

const targetOrder = (tipo, mainMap) => {
  if (tipo === 'jurisdiccion_barrio') {
    if (mainMap === 'barrio') return ['barrio', 'jurisdiccion', 'cuadro', 'comodin'];
    return ['jurisdiccion', 'barrio', 'cuadro', 'comodin'];
  }
  return ['jurisdiccion', 'cuadro', 'comodin'];
};

export default function ExportReportModal({ visible, initial = {}, onCancel, onConfirm, captureCharts }) {
  const initialTipo = initial.tipo || 'solo_jurisdiccion';
  const defaults = PRESET_LAYOUTS[initialTipo] || PRESET_LAYOUTS.solo_jurisdiccion;
  const defaultFechaHeader = useMemo(() => new Date().toLocaleString(), []);
  const pageIdRef = useRef(0);
  const captureIdRef = useRef(0);
  const createPageId = () => {
    pageIdRef.current += 1;
    return `page_${pageIdRef.current}`;
  };
  const createCaptureId = () => {
    captureIdRef.current += 1;
    return `extra_${captureIdRef.current}`;
  };
  const buildPageFromSeed = (seed = {}, reportType = initialTipo) => {
    const preset = PRESET_LAYOUTS[reportType] || PRESET_LAYOUTS.solo_jurisdiccion;
    const mainLayout = enforceTopFloor(
      normalizeLayout(seed.mainLayout || seed.mapLayout, preset.mainLayout),
      preset.mainLayout.top
    );
    const secondaryLayout = enforceTopFloor(
      normalizeLayout(seed.secondaryLayout, preset.secondaryLayout),
      preset.secondaryLayout.top
    );

    const seedExtras = Array.isArray(seed.extraCapturas) ? seed.extraCapturas : [];
    const extraCapturas = seedExtras.map((item, idx) => {
      const baseLayout = normalizeLayout(item?.layout || item?.comodinLayout || preset.comodinLayout, preset.comodinLayout);
      const offset = Math.min(0.12, 0.02 * (idx + 1));
      return {
        id: item?.id || createCaptureId(),
        src: item?.src || item?.captura || null,
        layout: {
          ...baseLayout,
          left: clamp(baseLayout.left + offset, 0, 1 - baseLayout.width),
          top: clamp(baseLayout.top + offset, 0, 1 - baseLayout.height)
        }
      };
    });

    return {
      id: seed.id || createPageId(),
      tituloHoja: seed.tituloHoja || seed.tituloMapa || '',
      mapaJurisdiccion: seed.mapaJurisdiccion || seed.mapaJur || null,
      mapaBarrio: seed.mapaBarrio || null,
      cuadroRef: seed.cuadroRef || null,
      capturaComodin: seed.capturaComodin || null,
      extraCapturas,
      mainLayout,
      secondaryLayout,
      cuadroLayout: normalizeLayout(seed.cuadroLayout, preset.cuadroLayout),
      comodinLayout: normalizeLayout(seed.comodinLayout, preset.comodinLayout),
      pasteTarget: seed.pasteTarget || null,
      activeLayer: seed.activeLayer || 'main'
    };
  };

  const [titulo, setTitulo] = useState(initial.titulo || 'Informe de Zona');
  const [usarPortada, setUsarPortada] = useState(initial.usarPortada !== false);
  const [subtituloPortada, setSubtituloPortada] = useState(initial.subtituloPortada || initial.periodoTexto || '');
  const [tipo, setTipo] = useState(initialTipo);
  const [mainMap, setMainMap] = useState(initial.mainMap || 'jurisdiccion');
  const [seleccion, setSeleccion] = useState({ ...DEFAULT_SELECTION, ...(initial.seleccion || {}) });
  const [mostrarFechaHeader, setMostrarFechaHeader] = useState(initial.mostrarFechaHeader !== false);
  const [fechaHeader, setFechaHeader] = useState(
    (typeof initial.fechaHeader === 'string' && initial.fechaHeader.trim())
      ? initial.fechaHeader
      : defaultFechaHeader
  );
  const [periodo, setPeriodo] = useState(initial.periodo || 'mes_actual');
  const [comparar, setComparar] = useState(initial.comparar || false);
  const [exportarWord, setExportarWord] = useState(initial.formatoExport === 'word');
  const [capturas] = useState(initial.capturas || []);
  const [pages, setPages] = useState(() => {
    const rawPages = Array.isArray(initial.mapPages) && initial.mapPages.length
      ? initial.mapPages
      : (Array.isArray(initial.paginasMapa) && initial.paginasMapa.length ? initial.paginasMapa : [initial]);
    return rawPages.map((seed) => buildPageFromSeed(seed, initialTipo));
  });
  const [activePageIndex, setActivePageIndex] = useState(0);

  const fileInputsRef = useRef({});
  const previewCanvasRefs = useRef({});
  const dragStateRef = useRef({
    active: false,
    pageIndex: null,
    layer: null,
    mode: 'move',
    startX: 0,
    startY: 0,
    startLeftPx: 0,
    startTopPx: 0,
    startWidthPx: 0,
    startHeightPx: 0
  });

  const targetKeyMap = {
    jurisdiccion: 'mapaJurisdiccion',
    barrio: 'mapaBarrio',
    cuadro: 'cuadroRef',
    comodin: 'capturaComodin'
  };
  const layoutKeyMap = {
    main: 'mainLayout',
    secondary: 'secondaryLayout',
    cuadro: 'cuadroLayout',
    comodin: 'comodinLayout'
  };

  const isExtraTarget = (target) => typeof target === 'string' && target.startsWith('extra:');
  const getExtraId = (target) => (typeof target === 'string' ? target.replace(/^extra:/, '') : '');
  const getExtraCaptures = (page) => (Array.isArray(page?.extraCapturas) ? page.extraCapturas : []);
  const getExtraTargets = (page) => getExtraCaptures(page).map((cap) => `extra:${cap.id}`);

  const getPageByIndex = (index) => {
    if (!pages.length) return null;
    const safeIndex = Math.max(0, Math.min(index, pages.length - 1));
    return pages[safeIndex];
  };

  const updatePage = (index, updater) => {
    setPages((prev) => prev.map((page, idx) => (idx === index ? updater(page) : page)));
  };

  const getSourceByTarget = (page, target) => {
    if (isExtraTarget(target)) {
      const extraId = getExtraId(target);
      const extra = getExtraCaptures(page).find((cap) => cap.id === extraId);
      return extra?.src || null;
    }
    const key = targetKeyMap[target];
    return key ? (page?.[key] || null) : null;
  };

  const setSourceByTarget = (pageIndex, target, src) => {
    if (isExtraTarget(target)) {
      const extraId = getExtraId(target);
      updatePage(pageIndex, (page) => ({
        ...page,
        extraCapturas: getExtraCaptures(page).map((cap) => (
          cap.id === extraId ? { ...cap, src } : cap
        ))
      }));
      return;
    }
    const key = targetKeyMap[target];
    if (!key) return;
    updatePage(pageIndex, (page) => ({ ...page, [key]: src }));
  };

  const setPasteTargetForPage = (pageIndex, target) => {
    updatePage(pageIndex, (page) => ({ ...page, pasteTarget: target }));
  };

  const setActiveLayerForPage = (pageIndex, layer) => {
    updatePage(pageIndex, (page) => ({ ...page, activeLayer: layer }));
  };

  const mainSlot = tipo === 'jurisdiccion_barrio' ? mainMap : 'jurisdiccion';
  const secondarySlot = tipo === 'jurisdiccion_barrio'
    ? (mainMap === 'jurisdiccion' ? 'barrio' : 'jurisdiccion')
    : null;

  const buildLayerList = (page) => {
    const mainSrc = getSourceByTarget(page, mainSlot);
    const secondarySrc = secondarySlot ? getSourceByTarget(page, secondarySlot) : null;
    const layers = [
      {
        key: 'main',
        label: mainSlot === 'jurisdiccion' ? 'Mapa principal: Jurisdiccion' : 'Mapa principal: Barrio',
        src: mainSrc,
        fit: 'contain',
        layout: page?.mainLayout
      }
    ];

    if (tipo === 'jurisdiccion_barrio') {
      layers.push({
        key: 'secondary',
        label: secondarySlot === 'jurisdiccion' ? 'Mapa secundario: Jurisdiccion' : 'Mapa secundario: Barrio',
        src: secondarySrc,
        fit: 'contain',
        layout: page?.secondaryLayout
      });
    }

    layers.push({
      key: 'cuadro',
      label: 'Cuadro de referencia',
      src: page?.cuadroRef || null,
      fit: 'contain',
      layout: page?.cuadroLayout
    });

    layers.push({
      key: 'comodin',
      label: 'Captura comodin',
      src: page?.capturaComodin || null,
      fit: 'contain',
      layout: page?.comodinLayout
    });

    const extraLayers = getExtraCaptures(page).map((cap, idx) => ({
      key: `extra:${cap.id}`,
      label: `Captura extra ${idx + 1}`,
      src: cap?.src || null,
      fit: 'contain',
      layout: cap?.layout || page?.comodinLayout
    }));

    return [...layers, ...extraLayers];
  };

  const getLayoutByLayer = (page, layer) => {
    if (isExtraTarget(layer)) {
      const extraId = getExtraId(layer);
      const extra = getExtraCaptures(page).find((cap) => cap.id === extraId);
      return extra?.layout || null;
    }
    const key = layoutKeyMap[layer];
    return key ? page?.[key] : null;
  };

  const getTopFloorByLayer = (layer, reportType = tipo) => getPresetTopFloor(reportType, layer);

  const setLayoutByLayer = (pageIndex, layer, nextLayout) => {
    if (isExtraTarget(layer)) {
      const extraId = getExtraId(layer);
      setPages((prev) => prev.map((page, idx) => {
        if (idx !== pageIndex) return page;
        const fallback = getLayoutByLayer(page, layer) || (page?.comodinLayout || PRESET_LAYOUTS[tipo]?.comodinLayout);
        const next = normalizeLayout(nextLayout, fallback || PRESET_LAYOUTS[tipo]?.comodinLayout || PRESET_LAYOUTS.solo_jurisdiccion.comodinLayout);
        return {
          ...page,
          extraCapturas: getExtraCaptures(page).map((cap) => (
            cap.id === extraId ? { ...cap, layout: next } : cap
          ))
        };
      }));
      return;
    }
    const key = layoutKeyMap[layer];
    if (!key) return;
    setPages((prev) => prev.map((page, idx) => {
      if (idx !== pageIndex) return page;
      const fallback = getLayoutByLayer(page, layer);
      let next = normalizeLayout(nextLayout, fallback);

      if (layer === 'main' || layer === 'secondary') {
        next = enforceTopFloor(next, getTopFloorByLayer(layer));
      }

      return { ...page, [key]: next };
    }));
  };

  const hasSource = (page, target, overrides = {}) => {
    if (Object.prototype.hasOwnProperty.call(overrides, target)) return !!overrides[target];
    return !!getSourceByTarget(page, target);
  };

  const suggestPasteTarget = (page, overrides = {}) => {
    const order = [...targetOrder(tipo, mainMap), ...getExtraTargets(page)];
    for (const target of order) {
      if (!hasSource(page, target, overrides)) return target;
    }
    return order[0] || 'jurisdiccion';
  };

  const extractClipboardImage = async (ev) => {
    const cd = ev.clipboardData;
    if (!cd) return null;

    const fileList = Array.from(cd.files || []).filter((f) => f.type && f.type.startsWith('image/'));
    if (fileList.length > 0) return fileToDataUrl(fileList[0]);

    const items = Array.from(cd.items || []);
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) return fileToDataUrl(blob);
      }
    }

    const plain = cd.getData ? cd.getData('text/plain') : '';
    if (plain && /^data:image\//i.test(plain.trim())) return plain.trim();

    const html = cd.getData ? cd.getData('text/html') : '';
    if (html) {
      const m = html.match(/src=["'](data:image\/[^"']+)["']/i);
      if (m && m[1]) return m[1];
    }

    return null;
  };

  const applyImageToTarget = async (pageIndex, target, src) => {
    let nextSrc = src;
    if (target === 'cuadro' && src) {
      nextSrc = await trimWhitespaceDataUrl(src, { whiteThreshold: 245, alphaThreshold: 8, padding: 1 });
    }

    setSourceByTarget(pageIndex, target, nextSrc);
    let layer = 'main';
    if (isExtraTarget(target)) layer = target;
    if (target === 'cuadro') layer = 'cuadro';
    else if (target === 'comodin') layer = 'comodin';
    else layer = target === mainSlot ? 'main' : 'secondary';
    setActiveLayerForPage(pageIndex, layer);
    updatePage(pageIndex, (page) => ({
      ...page,
      pasteTarget: suggestPasteTarget(page, { [target]: nextSrc })
    }));
    setActivePageIndex(pageIndex);
  };

  const handlePaste = async (ev) => {
    const page = getPageByIndex(activePageIndex);
    if (!page) return;
    const target = page.pasteTarget || suggestPasteTarget(page);
    if (!target) return;

    const src = await extractClipboardImage(ev);
    if (!src) return;

    ev.preventDefault();
    await applyImageToTarget(activePageIndex, target, src);
  };

  const handleFileChange = async (pageIndex, target, ev) => {
    try {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      if (!file.type || !file.type.startsWith('image/')) return;
      const src = await fileToDataUrl(file);
      await applyImageToTarget(pageIndex, target, src);
    } catch (e) {
      console.warn('No se pudo leer la imagen seleccionada', e);
    } finally {
      if (ev.target) ev.target.value = '';
    }
  };

  const clearTarget = (pageIndex, target) => {
    setSourceByTarget(pageIndex, target, null);
    updatePage(pageIndex, (page) => ({
      ...page,
      pasteTarget: suggestPasteTarget(page, { [target]: null })
    }));
  };

  const openFileDialog = (pageIndex, target) => {
    const page = getPageByIndex(pageIndex);
    const input = page ? fileInputsRef.current[page.id]?.[target] : null;
    if (input) input.click();
  };

  const startLayerInteraction = (ev, pageIndex, layer, mode) => {
    const page = getPageByIndex(pageIndex);
    const parent = page ? previewCanvasRefs.current[page.id] : null;
    if (!parent) return;
    ev.preventDefault();
    ev.stopPropagation();
    setActiveLayerForPage(pageIndex, layer);
    setActivePageIndex(pageIndex);

    const rect = parent.getBoundingClientRect();
    const layout = getLayoutByLayer(page, layer);

    dragStateRef.current = {
      active: true,
      pageIndex,
      layer,
      mode,
      startX: ev.clientX,
      startY: ev.clientY,
      startLeftPx: layout.left * rect.width,
      startTopPx: layout.top * rect.height,
      startWidthPx: layout.width * rect.width,
      startHeightPx: layout.height * rect.height
    };

    window.addEventListener('mousemove', onLayerMouseMove);
    window.addEventListener('mouseup', stopLayerInteraction);
  };

  const onLayerMouseMove = (ev) => {
    const state = dragStateRef.current;
    if (!state.active || !state.layer || state.pageIndex === null) return;

    const page = getPageByIndex(state.pageIndex);
    const parent = page ? previewCanvasRefs.current[page.id] : null;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();

    const dx = ev.clientX - state.startX;
    const dy = ev.clientY - state.startY;
    const minW = 60;
    const minH = 48;

    let nextLeft = state.startLeftPx;
    let nextTop = state.startTopPx;
    let nextWidth = state.startWidthPx;
    let nextHeight = state.startHeightPx;

    if (state.mode === 'resize') {
      nextWidth = clamp(state.startWidthPx + dx, minW, rect.width - state.startLeftPx);
      nextHeight = clamp(state.startHeightPx + dy, minH, rect.height - state.startTopPx);
    } else {
      nextLeft = clamp(state.startLeftPx + dx, 0, rect.width - state.startWidthPx);
      const maxTopPx = rect.height - state.startHeightPx;
      const floorTopRatio = getTopFloorByLayer(state.layer);
      const floorTopPx = floorTopRatio * rect.height;
      const minTopPx = Math.min(floorTopPx, maxTopPx);
      nextTop = clamp(state.startTopPx + dy, minTopPx, maxTopPx);
    }

    const fallback = getLayoutByLayer(page, state.layer);
    const nextLayout = normalizeLayout({
      left: nextLeft / rect.width,
      top: nextTop / rect.height,
      width: nextWidth / rect.width,
      height: nextHeight / rect.height
    }, fallback);

    setLayoutByLayer(state.pageIndex, state.layer, nextLayout);
  };

  const stopLayerInteraction = () => {
    dragStateRef.current.active = false;
    dragStateRef.current.layer = null;
    dragStateRef.current.pageIndex = null;
    window.removeEventListener('mousemove', onLayerMouseMove);
    window.removeEventListener('mouseup', stopLayerInteraction);
  };

  const resetLayouts = (pageIndex = activePageIndex) => {
    const preset = PRESET_LAYOUTS[tipo] || PRESET_LAYOUTS.solo_jurisdiccion;
    updatePage(pageIndex, (page) => ({
      ...page,
      mainLayout: enforceTopFloor(normalizeLayout(preset.mainLayout, preset.mainLayout), preset.mainLayout.top),
      secondaryLayout: enforceTopFloor(normalizeLayout(preset.secondaryLayout, preset.secondaryLayout), preset.secondaryLayout.top),
      cuadroLayout: normalizeLayout(preset.cuadroLayout, preset.cuadroLayout),
      comodinLayout: normalizeLayout(preset.comodinLayout, preset.comodinLayout)
    }));
  };

  const toggleSeleccion = (key) => setSeleccion((prev) => ({ ...prev, [key]: !prev[key] }));

  const renderCaptureCard = (page, pageIndex, target, title, description, previewSrc) => {
    const isActive = activePageIndex === pageIndex && page?.pasteTarget === target;
    return (
      <div
        key={target}
        className={`erm-capture-card ${isActive ? 'is-active' : ''}`}
        onClick={() => {
          setActivePageIndex(pageIndex);
          setPasteTargetForPage(pageIndex, target);
        }}
      >
        <div className="erm-capture-title">{title}</div>
        <div className="erm-capture-desc">{description}</div>

        <div
          className="erm-placeholder erm-placeholder--full"
          tabIndex={0}
          onFocus={() => {
            setActivePageIndex(pageIndex);
            setPasteTargetForPage(pageIndex, target);
          }}
        >
          {previewSrc
            ? <img src={previewSrc} alt={title} className="erm-placeholder-image" />
            : <div className="erm-placeholder-text">Selecciona destino y pega con Ctrl+V</div>}
        </div>

        <div className="erm-capture-actions">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActivePageIndex(pageIndex);
              setPasteTargetForPage(pageIndex, target);
            }}
            className="erm-mini-btn erm-mini-btn--primary"
          >
            Pegar aqui
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActivePageIndex(pageIndex);
              openFileDialog(pageIndex, target);
            }}
            className="erm-mini-btn erm-mini-btn--neutral"
          >
            Cargar archivo
          </button>
          <button
            type="button"
            disabled={!previewSrc}
            onClick={(e) => {
              e.stopPropagation();
              setActivePageIndex(pageIndex);
              clearTarget(pageIndex, target);
            }}
            className={`erm-mini-btn erm-mini-btn--danger ${!previewSrc ? 'is-disabled' : ''}`}
          >
            Limpiar
          </button>
        </div>

        <input
          ref={(el) => {
            if (!page) return;
            if (!fileInputsRef.current[page.id]) fileInputsRef.current[page.id] = {};
            fileInputsRef.current[page.id][target] = el;
          }}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(ev) => handleFileChange(pageIndex, target, ev)}
        />
      </div>
    );
  };

  const activePage = getPageByIndex(activePageIndex);

  const addPage = () => {
    const lastPage = pages[pages.length - 1] || null;
    const seed = lastPage ? {
      mainLayout: lastPage.mainLayout,
      secondaryLayout: lastPage.secondaryLayout,
      cuadroLayout: lastPage.cuadroLayout,
      comodinLayout: lastPage.comodinLayout
    } : {};
    const nextPage = buildPageFromSeed(seed, tipo);
    nextPage.tituloHoja = '';
    nextPage.mapaJurisdiccion = null;
    nextPage.mapaBarrio = null;
    nextPage.cuadroRef = null;
    nextPage.capturaComodin = null;
    nextPage.extraCapturas = [];
    nextPage.pasteTarget = suggestPasteTarget(nextPage);
    nextPage.activeLayer = 'main';
    setPages((prev) => [...prev, nextPage]);
    setActivePageIndex(pages.length);
  };

  const addExtraCapture = (pageIndex) => {
    const preset = PRESET_LAYOUTS[tipo] || PRESET_LAYOUTS.solo_jurisdiccion;
    updatePage(pageIndex, (page) => {
      const extraCapturas = getExtraCaptures(page);
      const baseLayout = normalizeLayout(page?.comodinLayout || preset.comodinLayout, preset.comodinLayout);
      const offset = Math.min(0.12, 0.02 * (extraCapturas.length + 1));
      const nextCapture = {
        id: createCaptureId(),
        src: null,
        layout: {
          ...baseLayout,
          left: clamp(baseLayout.left + offset, 0, 1 - baseLayout.width),
          top: clamp(baseLayout.top + offset, 0, 1 - baseLayout.height)
        }
      };
      return {
        ...page,
        extraCapturas: [...extraCapturas, nextCapture],
        pasteTarget: `extra:${nextCapture.id}`,
        activeLayer: `extra:${nextCapture.id}`
      };
    });
    setActivePageIndex(pageIndex);
  };

  const removePage = (index) => {
    if (index <= 0) return;
    setPages((prev) => prev.filter((_, idx) => idx !== index));
    setActivePageIndex((prev) => {
      if (index === prev) return Math.max(0, prev - 1);
      if (index < prev) return Math.max(0, prev - 1);
      return prev;
    });
  };

  const confirmar = async () => {
    const finalTitulo = titulo;

    const mapPages = pages.map((page) => ({
      tituloHoja: String(page.tituloHoja || '').trim(),
      mapaJurisdiccion: page.mapaJurisdiccion || null,
      mapaBarrio: page.mapaBarrio || null,
      cuadroRef: page.cuadroRef || null,
      capturaComodin: page.capturaComodin || null,
      extraCapturas: getExtraCaptures(page).map((cap) => ({
        id: cap.id,
        src: cap.src || null,
        layout: cap.layout || null
      })),
      mainLayout: page.mainLayout,
      secondaryLayout: page.secondaryLayout,
      cuadroLayout: page.cuadroLayout,
      comodinLayout: page.comodinLayout
    }));
    const firstPage = mapPages[0] || {};

    const draft = {
      titulo: finalTitulo,
      usarPortada,
      subtituloPortada: String(subtituloPortada || '').trim(),
      portadaUrl: DEFAULT_PORTADA_IMAGE,
      logoPortadaUrl: DEFAULT_PORTADA_LOGO,
      tipo,
      mainMap,
      seleccion,
      mostrarFechaHeader,
      fechaHeader: String(fechaHeader || '').trim(),
      periodo,
      comparar,
      formatoExport: exportarWord ? 'word' : 'pdf',
      capturas,
      mapPages,
      mapaJurisdiccion: firstPage.mapaJurisdiccion || null,
      mapaBarrio: firstPage.mapaBarrio || null,
      cuadroRef: firstPage.cuadroRef || null,
      capturaComodin: firstPage.capturaComodin || null,
      extraCapturas: firstPage.extraCapturas || [],
      mapLayout: firstPage.mainLayout || null,
      mainLayout: firstPage.mainLayout || null,
      secondaryLayout: firstPage.secondaryLayout || null,
      cuadroLayout: firstPage.cuadroLayout || null,
      comodinLayout: firstPage.comodinLayout || null
    };

    if (captureCharts) {
      try {
        console.log('ExportReportModal: invoking captureCharts()');
        const charts = await captureCharts();
        console.log('ExportReportModal: captureCharts returned keys=', Object.keys(charts || {}));
        Object.assign(draft, charts);
        try { localStorage.setItem('reportDraft_debug_before_open', JSON.stringify(draft)); } catch (e) { console.warn('Could not save debug draft', e); }
      } catch (e) {
        console.warn('captureCharts failed', e);
      }
    }

    if (onConfirm) onConfirm(draft);
  };

  useEffect(() => {
    if (!visible) return;
    const hasInitialLayout = !!(
      initial.mainLayout ||
      initial.mapLayout ||
      initial.secondaryLayout ||
      initial.cuadroLayout ||
      initial.comodinLayout ||
      (Array.isArray(initial.mapPages) && initial.mapPages.some((p) => p?.mainLayout || p?.mapLayout || p?.secondaryLayout || p?.cuadroLayout || p?.comodinLayout)) ||
      (Array.isArray(initial.paginasMapa) && initial.paginasMapa.some((p) => p?.mainLayout || p?.mapLayout || p?.secondaryLayout || p?.cuadroLayout || p?.comodinLayout))
    );
    if (hasInitialLayout) return;

    try {
      const raw = localStorage.getItem('exportPreviewLayout');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      setPages((prev) => {
        if (!prev.length) return prev;
        const base = prev[0];
        let nextBase = base;

        if (parsed.mainLayout || parsed.mapLayout) {
          nextBase = {
            ...nextBase,
            mainLayout: enforceTopFloor(
              normalizeLayout(parsed.mainLayout || parsed.mapLayout, defaults.mainLayout),
              defaults.mainLayout.top
            )
          };
        }
        if (parsed.secondaryLayout) {
          nextBase = {
            ...nextBase,
            secondaryLayout: enforceTopFloor(
              normalizeLayout(parsed.secondaryLayout, defaults.secondaryLayout),
              defaults.secondaryLayout.top
            )
          };
        }
        if (parsed.cuadroLayout) {
          nextBase = {
            ...nextBase,
            cuadroLayout: normalizeLayout(parsed.cuadroLayout, defaults.cuadroLayout)
          };
        }
        if (parsed.comodinLayout) {
          nextBase = {
            ...nextBase,
            comodinLayout: normalizeLayout(parsed.comodinLayout, defaults.comodinLayout)
          };
        }

        if (nextBase === base) return prev;
        return [nextBase, ...prev.slice(1)];
      });
    } catch (e) {
      console.warn('No se pudo cargar el layout guardado', e);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    try {
      const base = pages[0];
      if (!base) return;
      localStorage.setItem('exportPreviewLayout', JSON.stringify({
        mapLayout: base.mainLayout,
        mainLayout: base.mainLayout,
        secondaryLayout: base.secondaryLayout,
        cuadroLayout: base.cuadroLayout,
        comodinLayout: base.comodinLayout
      }));
    } catch (e) {
      // ignore
    }
  }, [visible, pages]);

  useEffect(() => {
    if (!visible) return;
    const listener = (ev) => { handlePaste(ev); };
    window.addEventListener('paste', listener);
    return () => window.removeEventListener('paste', listener);
  }, [visible, activePageIndex, pages, tipo, mainMap]);

  useEffect(() => {
    if (!visible) return;
    setPages((prev) => {
      let changed = false;
      const next = prev.map((page) => {
        let nextPage = page;
        if (!nextPage.pasteTarget) {
          const nextTarget = suggestPasteTarget(nextPage);
          if (nextTarget) {
            nextPage = { ...nextPage, pasteTarget: nextTarget };
            changed = true;
          }
        }
        if (tipo !== 'jurisdiccion_barrio' && nextPage.pasteTarget === 'barrio') {
          nextPage = { ...nextPage, pasteTarget: 'jurisdiccion' };
          changed = true;
        }
        return nextPage;
      });
      return changed ? next : prev;
    });
  }, [visible, tipo, mainMap]);

  useEffect(() => {
    if (tipo !== 'jurisdiccion_barrio') {
      setPages((prev) => {
        let changed = false;
        const next = prev.map((page) => {
          if (page.activeLayer !== 'secondary') return page;
          changed = true;
          return { ...page, activeLayer: 'main' };
        });
        return changed ? next : prev;
      });
    }
  }, [tipo]);

  useEffect(() => {
    if (activePageIndex >= pages.length) {
      setActivePageIndex(Math.max(0, pages.length - 1));
    }
  }, [activePageIndex, pages.length]);

  useEffect(() => () => {
    window.removeEventListener('mousemove', onLayerMouseMove);
    window.removeEventListener('mouseup', stopLayerInteraction);
  }, []);

  if (!visible) return null;

  return (
    <div className="erm-overlay">
      <div
        className="erm-modal erm-modal--wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="erm-header">
          <h3>Configurar exportacion (PDF / Word)</h3>
          <button onClick={onCancel}>x</button>
        </div>

        <div className="erm-body erm-body--scroll">
          <div className="erm-layout-grid">
            <div className="erm-side-panel">
              <label>Asunto (titulo del informe)</label>
              <textarea
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                rows={4}
                placeholder={[
                  'INFORME MAPA DELICTUAL',
                  'SOBRE ILICITOS OCURRIDOS EN',
                  'JURISDICCION DE COMISARIA...'
                ].join('\n')}
              />
              <div className="erm-help-line" style={{ marginTop: '-4px' }}>
                Usa Enter para separar lineas del asunto.
              </div>

              <label style={{ marginTop: '4px' }}>Portada PDF</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, marginBottom: '6px' }}>
                <input
                  type="checkbox"
                  checked={usarPortada}
                  onChange={(e) => setUsarPortada(e.target.checked)}
                />
                Incluir portada (hoja 1)
              </label>
              <label>Texto de periodo</label>
              <textarea
                value={subtituloPortada}
                onChange={(e) => setSubtituloPortada(e.target.value)}
                rows={2}
                placeholder="Ej: ENERO - 2026"
              />

              <label>Fecha en encabezado</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, marginBottom: '8px' }}>
                <input
                  type="checkbox"
                  checked={mostrarFechaHeader}
                  onChange={(e) => setMostrarFechaHeader(e.target.checked)}
                />
                Mostrar fecha en el header
              </label>
              {mostrarFechaHeader && (
                <>
                  <input
                    value={fechaHeader}
                    onChange={(e) => setFechaHeader(e.target.value)}
                    placeholder="Ej: 14/04/2026 11:35"
                  />
                  <button
                    type="button"
                    className="erm-mini-btn erm-mini-btn--neutral"
                    onClick={() => setFechaHeader(new Date().toLocaleString())}
                    style={{ marginTop: '6px', marginBottom: '6px', width: 'fit-content' }}
                  >
                    Usar fecha/hora actual
                  </button>
                </>
              )}

              <label>Tipo de informe</label>
              <div className="erm-radio-row">
                <label><input type="radio" name="tipo" checked={tipo === 'solo_jurisdiccion'} onChange={() => setTipo('solo_jurisdiccion')} /> Solo jurisdiccion</label>
                <label><input type="radio" name="tipo" checked={tipo === 'jurisdiccion_barrio'} onChange={() => setTipo('jurisdiccion_barrio')} /> Jurisdiccion + Barrio</label>
              </div>

              {tipo === 'jurisdiccion_barrio' && (
                <div>
                  <label>Mapa principal</label>
                  <select value={mainMap} onChange={(e) => setMainMap(e.target.value)}>
                    <option value="jurisdiccion">Jurisdiccion</option>
                    <option value="barrio">Barrio</option>
                  </select>
                </div>
              )}

              <label>Elementos a incluir</label>
              <div className="erm-checkboxes">
                <label><input type="checkbox" checked={seleccion.mapa} onChange={() => toggleSeleccion('mapa')} /> Mapa</label>
                <label><input type="checkbox" checked={seleccion.cuadroReferencia} onChange={() => toggleSeleccion('cuadroReferencia')} /> Cuadro de referencia</label>
                <label><input type="checkbox" checked={seleccion.comodin} onChange={() => toggleSeleccion('comodin')} /> Comodín</label>
                <label><input type="checkbox" checked={seleccion.graficoTipoDelito} onChange={() => toggleSeleccion('graficoTipoDelito')} /> Gráfico: Tipo de delito</label>
                <label><input type="checkbox" checked={seleccion.graficoModalidad} onChange={() => toggleSeleccion('graficoModalidad')} /> Gráfico: Modalidad</label>
                <label><input type="checkbox" checked={seleccion.graficoComparativoSemanal} onChange={() => toggleSeleccion('graficoComparativoSemanal')} /> Gráfico: Comparativo semanal (Delitos)</label>
                <label><input type="checkbox" checked={seleccion.graficoFranjaHoraria} onChange={() => toggleSeleccion('graficoFranjaHoraria')} /> Gráfico: Franja horaria</label>
                <label><input type="checkbox" checked={seleccion.graficoDiaSemana} onChange={() => toggleSeleccion('graficoDiaSemana')} /> Gráfico: Día de la semana</label>
                <label><input type="checkbox" checked={seleccion.graficoAmbitoOcurrencia} onChange={() => toggleSeleccion('graficoAmbitoOcurrencia')} /> Gráfico: Ámbito de ocurrencia</label>
                <label><input type="checkbox" checked={seleccion.graficoMedioMovilidad} onChange={() => toggleSeleccion('graficoMedioMovilidad')} /> Gráfico: Medio de movilidad</label>
                <label><input type="checkbox" checked={seleccion.graficoComisariaAfectada} onChange={() => toggleSeleccion('graficoComisariaAfectada')} /> Gráfico: Comisaría afectada</label>
                <label><input type="checkbox" checked={seleccion.graficoUnidadRegionalAfectada} onChange={() => toggleSeleccion('graficoUnidadRegionalAfectada')} /> Gráfico: Unidad Regional afectada</label>
                <label><input type="checkbox" checked={seleccion.graficoArmaUtilizada} onChange={() => toggleSeleccion('graficoArmaUtilizada')} /> Gráfico: Arma utilizada</label>
                <label><input type="checkbox" checked={seleccion.graficoElementoSustraido} onChange={() => toggleSeleccion('graficoElementoSustraido')} /> Gráfico: Elemento sustraído</label>
                <label><input type="checkbox" checked={seleccion.tablaDescripcionesVehiculos} onChange={() => toggleSeleccion('tablaDescripcionesVehiculos')} /> Listado: Descripciones de vehículos</label>
                <label><input type="checkbox" checked={seleccion.tablaMencionados} onChange={() => toggleSeleccion('tablaMencionados')} /> Listado: Mencionados</label>
                <label><input type="checkbox" checked={seleccion.tablaAprehendidos} onChange={() => toggleSeleccion('tablaAprehendidos')} /> Listado: Aprehendidos / Detenidos / Libres</label>
              </div>

              {/* <label>Periodo</label>
              <select value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                <option value="mes_actual">Mes actual</option>
                <option value="mes_anterior">Mes anterior</option>
                <option value="ultimas_4_semanas">Ultimas 4 semanas</option>
              </select> */}

              {/* <label><input type="checkbox" checked={comparar} onChange={(e) => setComparar(e.target.checked)} /> Agregar comparacion</label> */}

              <label style={{ marginTop: '6px' }}>Formato de salida</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, marginBottom: '8px' }}>
                <input
                  type="checkbox"
                  checked={exportarWord}
                  onChange={(e) => setExportarWord(e.target.checked)}
                />
                Exportar en Word (.docx) en lugar de PDF
              </label>

              <div className="erm-help-card">
                <div className="erm-help-title">Capturas</div>
                <div className="erm-help-line">1) Hace clic en un destino.</div>
                <div className="erm-help-line">2) Pega con Ctrl+V o carga archivo.</div>
                <div className="erm-help-line">3) Ajusta posicion y tamano en la hoja preview.</div>
                <div className="erm-help-active">
                  Destino activo (hoja {activePageIndex + 1}): {labelForTarget(activePage?.pasteTarget)}
                </div>
              </div>

              {pages.map((page, pageIndex) => (
                <div
                  key={page.id}
                  className={`erm-capture-section ${activePageIndex === pageIndex ? 'is-active' : ''}`}
                >
                  <div className="erm-capture-section-header">
                    <div className="erm-capture-section-title">Hoja {pageIndex + 1}</div>
                    <button
                      type="button"
                      className="erm-mini-btn erm-mini-btn--neutral"
                      onClick={() => addExtraCapture(pageIndex)}
                    >
                      + Agregar captura
                    </button>
                    {pageIndex > 0 && (
                      <button
                        type="button"
                        className="erm-mini-btn erm-mini-btn--danger"
                        onClick={() => removePage(pageIndex)}
                      >
                        Eliminar hoja
                      </button>
                    )}
                  </div>

                  <label className="erm-capture-section-label">Titulo de hoja</label>
                  <input
                    type="text"
                    value={page.tituloHoja || ''}
                    onChange={(e) => updatePage(pageIndex, (prev) => ({ ...prev, tituloHoja: e.target.value }))}
                    onFocus={() => setActivePageIndex(pageIndex)}
                    placeholder="Ej: MAPA ZONA NORTE"
                  />

                  {renderCaptureCard(page, pageIndex, 'jurisdiccion', 'Mapa jurisdiccion', 'Captura del mapa por jurisdiccion', page.mapaJurisdiccion)}
                  {tipo === 'jurisdiccion_barrio' && renderCaptureCard(page, pageIndex, 'barrio', 'Mapa barrio', 'Captura del mapa por barrio', page.mapaBarrio)}
                  {renderCaptureCard(page, pageIndex, 'cuadro', 'Cuadro de referencia', 'Captura del cuadro de referencia', page.cuadroRef)}
                  {renderCaptureCard(page, pageIndex, 'comodin', 'Captura comodin', 'Captura comodin para esta hoja', page.capturaComodin)}
                  {getExtraCaptures(page).map((cap, idx) => renderCaptureCard(
                    page,
                    pageIndex,
                    `extra:${cap.id}`,
                    `Captura extra ${idx + 1}`,
                    'Captura adicional para esta hoja',
                    cap.src
                  ))}
                </div>
              ))}
            </div>

            <div className="erm-preview-panel">
              <div className="erm-preview-toolbar">
                <label>{usarPortada ? 'Preview contenido (hojas)' : 'Preview A4 (arrastra y redimensiona)'}</label>
                <button type="button" className="erm-add-page-btn" onClick={addPage}>+ Agregar hoja</button>
              </div>

              {usarPortada && (
                <div className="erm-cover-shell">
                  <div className="erm-cover-title">Preview portada (hoja 1)</div>
                  <div className="erm-cover-preview">
                    <img
                      src={DEFAULT_PORTADA_IMAGE}
                      alt="Portada"
                      className="erm-cover-bg"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                    <div className="erm-cover-overlay">
                      <img
                        src={DEFAULT_PORTADA_LOGO}
                        alt="Logo Seccion Analisis"
                        className="erm-cover-logo"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                      <div className="erm-cover-text-block">
                        <div className="erm-cover-section">
                          <div className="erm-cover-fixed-label">ASUNTO</div>
                          <div className="erm-cover-report-title">{titulo || 'TITULO DEL INFORME'}</div>
                        </div>
                        <div className="erm-cover-section">
                          <div className="erm-cover-fixed-label">PERIODO</div>
                          <div className="erm-cover-report-subtitle">{subtituloPortada || 'PERIODO DEL INFORME'}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="erm-preview-list">
                {pages.map((page, pageIndex) => (
                  <div
                    key={page.id}
                    className={`erm-preview-shell ${activePageIndex === pageIndex ? 'is-active' : ''}`}
                  >
                    <div className="erm-preview-shell-header">
                      <div className="erm-preview-shell-title">Hoja {pageIndex + 1}</div>
                      <div className="erm-preview-shell-actions">
                        {pageIndex > 0 && (
                          <button
                            type="button"
                            className="erm-mini-btn erm-mini-btn--danger"
                            onClick={() => removePage(pageIndex)}
                          >
                            Eliminar hoja
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="erm-a4-wrap">
                      <div className="erm-a4-paper">
                        <div className="erm-a4-header">
                          <div className="erm-preview-logos">
                            <img src="/LOGOANALISIS.png" alt="logo" className="erm-preview-logo" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                          </div>
                          <div className="erm-preview-meta" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                            <div>Operador</div>
                            {mostrarFechaHeader && (
                              <div style={{ fontWeight: 700, fontSize: '11px' }}>
                                {String(fechaHeader || '').trim() || defaultFechaHeader}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="erm-a4-divider" />

                        <div className="erm-a4-content">
                          <div
                            ref={(el) => {
                              if (!page) return;
                              previewCanvasRefs.current[page.id] = el;
                            }}
                            id={`preview-canvas-${page.id}`}
                            onMouseDown={() => {
                              setActivePageIndex(pageIndex);
                              setActiveLayerForPage(pageIndex, null);
                            }}
                            className="erm-preview-canvas"
                          >
                            {String(page.tituloHoja || '').trim() && (
                              <div
                                className="erm-page-title-overlay"
                                style={{ top: '8px' }}
                              >{page.tituloHoja}</div>
                            )}
                            {buildLayerList(page).map((layer) => {
                              const selected = page.activeLayer === layer.key;
                              const missingText = layer.key === 'cuadro'
                                ? 'Cuadro de referencia'
                                : (layer.key === 'comodin'
                                  ? 'Captura comodin'
                                  : (layer.key.startsWith('extra:')
                                    ? 'Captura extra'
                                    : (layer.key === 'main' ? 'Mapa principal' : 'Mapa secundario')));

                              return (
                                <div
                                  key={layer.key}
                                  style={{
                                    position: 'absolute',
                                    left: (layer.layout.left * 100) + '%',
                                    top: (layer.layout.top * 100) + '%',
                                    width: (layer.layout.width * 100) + '%',
                                    height: (layer.layout.height * 100) + '%',
                                    border: selected ? '2px solid #1E88E5' : '1px solid #111',
                                    borderRadius: '6px',
                                    background: '#fff',
                                    overflow: 'hidden',
                                    cursor: 'move',
                                    boxSizing: 'border-box',
                                    boxShadow: selected ? '0 0 0 3px rgba(30,136,229,0.15)' : 'none'
                                  }}
                                  onMouseDown={(ev) => startLayerInteraction(ev, pageIndex, layer.key, 'move')}
                                >
                                  {layer.src ? (
                                    <img src={layer.src} alt={layer.label} style={{ width: '100%', height: '100%', objectFit: layer.fit, display: 'block' }} />
                                  ) : (
                                    <div className="erm-layer-empty">
                                      {missingText}
                                    </div>
                                  )}

                                  <div className="erm-layer-badge">
                                    {layer.label}
                                  </div>

                                  <div
                                    onMouseDown={(ev) => startLayerInteraction(ev, pageIndex, layer.key, 'resize')}
                                    className="erm-resize-handle"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="erm-actions-row" style={{ display: 'none'}}>
                <button className="btn-muted" onClick={() => resetLayouts(activePageIndex)}>Restablecer layout</button>
                <button
                  className="btn-muted"
                  onClick={() => {
                    try {
                      const base = getPageByIndex(activePageIndex);
                      if (!base) return;
                      localStorage.setItem('exportPreviewLayout', JSON.stringify({
                        mapLayout: base.mainLayout,
                        mainLayout: base.mainLayout,
                        secondaryLayout: base.secondaryLayout,
                        cuadroLayout: base.cuadroLayout,
                        comodinLayout: base.comodinLayout
                      }));
                      alert('Layout guardado');
                    } catch (e) {
                      console.warn('No se pudo guardar el layout', e);
                    }
                  }}
                >
                  Guardar layout
                </button>
              </div>

              <pre className="erm-layout-json" style={{ display: 'none'}}>
{JSON.stringify(activePage ? {
  mainLayout: activePage.mainLayout,
  secondaryLayout: activePage.secondaryLayout,
  cuadroLayout: activePage.cuadroLayout,
  comodinLayout: activePage.comodinLayout
} : null, null, 2)}
              </pre>
            </div>
          </div>
        </div>

        <div className="erm-footer">
          <button onClick={onCancel} className="btn-muted">Cancelar</button>
          <button onClick={confirmar} className="btn-primary">{exportarWord ? 'Exportar Word' : 'Exportar PDF'}</button>
        </div>
      </div>
    </div>
  );
}
