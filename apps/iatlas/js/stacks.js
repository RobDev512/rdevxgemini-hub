/**
 * =========================================================================
 * IATLAS v2.0 · ASISTENTE RECOMENDADOR DE STACKS IA Y FLUJOS EXPORTABLES
 * - Recomendador multi-factor (7 objetivos, 4 presupuestos, 4 prioridades)
 *   usando las 25 IAs vivas, AA Index, tarifas reales y las 10 herramientas
 * - Constructor y biblioteca de flujos de trabajo con guardado local y nube
 * - Exportacion a Markdown (.md), JSON (.json + importacion), enlace (#stack=)
 *   y tarjeta visual PNG HD (2x Canvas)
 * - Cero emojis en UI: exclusivamente iconos SVG inline
 * =========================================================================
 */
(function () {
  'use strict';

  const STACKS_STORAGE_KEY = 'atlas_ia_stacks_v1';
  const MAX_STEPS = 12;
  const MAX_SAVED_STACKS = 30;

  const SVG_ARROW_UP = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
  const SVG_ARROW_DOWN = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
  const SVG_TRASH = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
  const SVG_CHECK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const SVG_LINK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
  const SVG_ZAP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';
  const SVG_COPY = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const SVG_LAYERS = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>';
  const SVG_CALC = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/></svg>';

  const STACK_GOALS = [
    {
      id: 'dev',
      label: 'Desarrollo & Software',
      desc: 'Arquitectura, codigo agéntico, depuracion y despliegue',
      slots: [
        { role: 'IA Principal (Arquitectura y codigo)', refType: 'ai', candidates: ['claude', 'chatgpt', 'gemini', 'deepseek', 'qwen'], prompt: 'Disena la arquitectura, divide tareas y revisa los cambios criticos.' },
        { role: 'Copiloto en editor', refType: 'ai', candidates: ['github-copilot', 'cursor', 'deepseek', 'qwen', 'lechat'], prompt: 'Asiste autocompletado, refactors rapidos y pruebas unitarias.' },
        { role: 'Entorno IDE', refType: 'tool', candidates: ['tool_vscode', 'tool_antigravity', 'tool_lmstudio'], prompt: 'Conecta el proyecto mediante extensiones y servidores MCP.' },
        { role: 'Apoyo visual / Investigacion', refType: 'tool', candidates: ['tool_antigravity', 'tool_figma', 'tool_knowledge'], prompt: 'Coordina interfaz, documentacion y pruebas en el flujo.' }
      ]
    },
    {
      id: 'study',
      label: 'Estudio & Investigacion',
      desc: 'Fuentes verificables, PDFs largos, tesis y notas conectadas',
      slots: [
        { role: 'Buscador con fuentes', refType: 'ai', candidates: ['perplexity', 'gemini', 'chatgpt', 'kimi'], prompt: 'Ubica fuentes actualizadas y resume puntos clave con citas.' },
        { role: 'Analisis de documentos', refType: 'ai', candidates: ['notebooklm', 'gemini', 'kimi', 'claude'], prompt: 'Sube PDFs y genera guias de estudio, preguntas y comparativas.' },
        { role: 'Redaccion y sintesis', refType: 'ai', candidates: ['claude', 'chatgpt', 'deepseek', 'lechat'], prompt: 'Redacta conclusiones claras y corrige rigor y estructura.' },
        { role: 'Segundo cerebro', refType: 'tool', candidates: ['tool_knowledge', 'tool_vscode'], prompt: 'Organiza fichas, citas bibliograficas y mapas de temas.' }
      ]
    },
    {
      id: 'design',
      label: 'Diseño & Contenido Visual',
      desc: 'Identidad visual, tipografia exacta, UI/UX e ilustracion',
      slots: [
        { role: 'Direccion creativa / Prompts', refType: 'ai', candidates: ['claude', 'chatgpt', 'gemini', 'muse'], prompt: 'Define concepto, paleta de color y prompts consistentes.' },
        { role: 'Generacion visual principal', refType: 'ai', candidates: ['ideogram', 'midjourney'], prompt: 'Genera piezas graficas, portadas y conceptos de alta calidad.' },
        { role: 'Segunda herramienta grafica', refType: 'ai', candidates: ['midjourney', 'ideogram', 'chatgpt', 'gemini'], prompt: 'Refina tipografia exacta o crea variantes complementarias.' },
        { role: 'Diseno UI / Ilustracion', refType: 'tool', candidates: ['tool_figma', 'tool_krita', 'tool_comfyui'], prompt: 'Maqueta layouts finales o retoca capas antes de publicar.' }
      ]
    },
    {
      id: 'media',
      label: 'Video, Audio & Produccion',
      desc: 'Guion, clips 4K, narracion profesional, musica y montaje',
      slots: [
        { role: 'Guion y storyboard', refType: 'ai', candidates: ['chatgpt', 'claude', 'gemini', 'kimi'], prompt: 'Estructura escenas, tiempos, camaras y guion de narracion.' },
        { role: 'Generacion de video', refType: 'ai', candidates: ['kling', 'runway'], prompt: 'Convierte fotogramas y guiones en tomas fluidas de video.' },
        { role: 'Voz / Soundtrack', refType: 'ai', candidates: ['elevenlabs', 'suno'], prompt: 'Produce locucion limpia, efectos SFX o pista original.' },
        { role: 'Suite de montaje', refType: 'tool', candidates: ['tool_davinci', 'tool_figma'], prompt: 'Une video, color, subtitulos y mezcla de audio final.' }
      ]
    },
    {
      id: '3d',
      label: 'Modelado 3D & Blender',
      desc: 'Concepto 2D, mallas PBR, rigging y automatizacion bpy/MCP',
      slots: [
        { role: 'Concepto 2D / Referencias', refType: 'ai', candidates: ['ideogram', 'midjourney', 'chatgpt', 'gemini'], prompt: 'Genera vistas frontales y laterales limpias del objeto o personaje.' },
        { role: 'Generacion de malla 3D', refType: 'ai', candidates: ['hunyuan3d', 'meshy', 'hyper3d', 'tripo'], prompt: 'Convierte la referencia en malla 3D con texturas PBR.' },
        { role: 'Scripts Python / MCP', refType: 'ai', candidates: ['claude', 'chatgpt', 'deepseek', 'qwen'], prompt: 'Automatiza materiales, iluminacion y escena con scripts bpy.' },
        { role: 'Suite 3D principal', refType: 'tool', candidates: ['tool_blender', 'tool_engines', 'tool_comfyui'], prompt: 'Realiza retopologia, rigging, ajustes finos y render.' }
      ]
    },
    {
      id: 'office',
      label: 'Productividad & Empresa',
      desc: 'Documentos, hojas de calculo, reportes y automatizacion diaria',
      slots: [
        { role: 'Asistente corporativo', refType: 'ai', candidates: ['ms-copilot', 'chatgpt', 'claude', 'gemini'], prompt: 'Redacta minutas, presentaciones y analisis de hojas de calculo.' },
        { role: 'Analisis y estrategia', refType: 'ai', candidates: ['claude', 'gemini', 'chatgpt', 'perplexity'], prompt: 'Revisa contratos, reportes largos y propuestas comerciales.' },
        { role: 'Base de fuentes', refType: 'ai', candidates: ['notebooklm', 'perplexity', 'kimi'], prompt: 'Centraliza manuales, normativas y datos verificados.' },
        { role: 'Conocimiento y notas', refType: 'tool', candidates: ['tool_knowledge', 'tool_figma'], prompt: 'Documenta procesos, decisiones y plantillas reutilizables.' }
      ]
    },
    {
      id: 'local',
      label: 'Privacidad / Local Offline',
      desc: 'Modelos open-weight en tu GPU, cero cuotas y control total',
      slots: [
        { role: 'Modelo principal abierto', refType: 'ai', candidates: ['deepseek', 'qwen', 'lechat', 'meta-ai'], prompt: 'Ejecuta razonamiento, codigo y resumen directo en tu equipo.' },
        { role: 'Motor de ejecucion GPU', refType: 'tool', candidates: ['tool_lmstudio'], prompt: 'Sirve el modelo en localhost con API compatible con OpenAI.' },
        { role: 'Nodos / 3D local', refType: 'tool', candidates: ['tool_comfyui', 'tool_krita', 'tool_blender'], prompt: 'Procesa imagen, video o mallas 3D sin subir archivos a la nube.' },
        { role: 'Apoyo open-weight 3D / IA', refType: 'ai', candidates: ['hunyuan3d', 'qwen', 'lechat', 'meta-ai'], prompt: 'Complementa generacion 3D o tareas ligeras de texto offline.' }
      ]
    }
  ];

  const STACK_BUDGETS = [
    { id: 'free', label: '$0 Gratis / Open Source', maxUsd: 0 },
    { id: 'starter', label: 'Hasta $20/mes', maxUsd: 20 },
    { id: 'pro', label: 'Hasta $50/mes', maxUsd: 50 },
    { id: 'unlimited', label: 'Pro / Sin limite', maxUsd: Infinity }
  ];

  const STACK_PRIORITIES = [
    { id: 'intelligence', label: 'Maxima inteligencia' },
    { id: 'value', label: 'Mejor costo-beneficio' },
    { id: 'privacy', label: 'Privacidad / Local' },
    { id: 'desktop', label: 'App de escritorio + MCP' }
  ];

  const STACK_TEMPLATES = [
    {
      id: 'tpl_fullstack',
      goal: 'dev',
      title: 'App Web Full-Stack + MCP',
      desc: 'Arquitectura limpia, diseno de interfaz y desarrollo agentico multi-archivo.',
      steps: [
        { refType: 'ai', refId: 'claude', role: 'Arquitectura y codigo', prompt: 'Define estructura de modulos, datos y criterios de prueba.' },
        { refType: 'tool', refId: 'tool_figma', role: 'UI / Diseño', prompt: 'Prototipa vistas responsivas y exporta especificaciones via MCP.' },
        { refType: 'tool', refId: 'tool_vscode', role: 'Edicion + Copilot', prompt: 'Implementa y depura componentes con apoyo multi-modelo.' },
        { refType: 'tool', refId: 'tool_antigravity', role: 'Agentes MCP', prompt: 'Ejecuta validaciones, pruebas en navegador y despliegue.' }
      ]
    },
    {
      id: 'tpl_research',
      goal: 'study',
      title: 'Estudio e Investigacion con Fuentes',
      desc: 'Busqueda verificada, lectura profunda de PDFs y archivo estructurado de notas.',
      steps: [
        { refType: 'ai', refId: 'perplexity', role: 'Busqueda con citas', prompt: 'Recopila articulos y referencias primarias sobre el tema.' },
        { refType: 'ai', refId: 'notebooklm', role: 'Cuaderno de fuentes', prompt: 'Cruza PDFs y genera guia de estudio con citas exactas.' },
        { refType: 'ai', refId: 'claude', role: 'Sintesis y redaccion', prompt: 'Convierte los hallazgos en un informe claro y estructurado.' },
        { refType: 'tool', refId: 'tool_knowledge', role: 'Archivo de notas', prompt: 'Guarda resumenes enlazados en Obsidian o Notion.' }
      ]
    },
    {
      id: 'tpl_3d_blender',
      goal: '3d',
      title: 'Produccion 3D para Blender',
      desc: 'Del concepto 2D a una malla PBR refinada y automatizada con scripts bpy.',
      steps: [
        { refType: 'ai', refId: 'midjourney', role: 'Concepto 2D', prompt: 'Crea vistas limpias de frente y perfil con fondo neutro.' },
        { refType: 'ai', refId: 'meshy', role: 'Malla PBR', prompt: 'Convierte la imagen en geometria texturizada exportable .glb.' },
        { refType: 'tool', refId: 'tool_blender', role: 'Retopo y render', prompt: 'Limpia topologia, materiales PBR, camara e iluminacion.' },
        { refType: 'ai', refId: 'claude', role: 'Scripts bpy / MCP', prompt: 'Automatiza colecciones, animaciones y presets de render.' }
      ]
    },
    {
      id: 'tpl_video_4k',
      goal: 'media',
      title: 'Video 4K, Voz y Soundtrack',
      desc: 'Produccion completa de clips cortos con guion, locucion realista y montaje.',
      steps: [
        { refType: 'ai', refId: 'chatgpt', role: 'Guion y escenas', prompt: 'Escribe el guion por planos con duracion y estilo visual.' },
        { refType: 'ai', refId: 'kling', role: 'Tomas 4K', prompt: 'Genera clips coherentes para cada plano clave.' },
        { refType: 'ai', refId: 'elevenlabs', role: 'Voz y SFX', prompt: 'Graba narracion con pausas naturales y efectos ambientales.' },
        { refType: 'ai', refId: 'suno', role: 'Soundtrack', prompt: 'Crea musica original ajustada al ritmo de edicion.' },
        { refType: 'tool', refId: 'tool_davinci', role: 'Montaje final', prompt: 'Ensambla, etalona y exporta el video terminado.' }
      ]
    },
    {
      id: 'tpl_local_gpu',
      goal: 'local',
      title: 'Laboratorio 100% Gratis / Local',
      desc: 'Flujo privado en GPU local sin suscripciones mensuales ni subida a la nube.',
      steps: [
        { refType: 'ai', refId: 'deepseek', role: 'Modelo abierto', prompt: 'Usa pesos locales para razonamiento, codigo y analisis.' },
        { refType: 'tool', refId: 'tool_lmstudio', role: 'Servidor local', prompt: 'Levanta API localhost compatible con OpenAI.' },
        { refType: 'tool', refId: 'tool_comfyui', role: 'Nodos locales', prompt: 'Encadena flujos de imagen, upscaling y 3D en tu GPU.' },
        { refType: 'ai', refId: 'hunyuan3d', role: '3D open-weight', prompt: 'Genera mallas base de forma local o abierta.' },
        { refType: 'tool', refId: 'tool_blender', role: 'Acabado final', prompt: 'Refina geometria, UVs y renderizado.' }
      ]
    }
  ];

  const DEFAULT_WIZARD = {
    goal: 'dev',
    budget: 'starter',
    priority: 'intelligence',
    preferOwned: true,
    onlyDesktop: false
  };

  let clearArmedId = null;
  let clearArmTimer = null;
  let subMode = 'wizard'; // 'wizard' | 'builder'

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function getApi() {
    return window.IATLAS_API || null;
  }

  function getPlatforms() {
    const api = getApi();
    if (api && typeof api.getPlatforms === 'function') return api.getPlatforms();
    return (window.IATLAS_DATA && Array.isArray(window.IATLAS_DATA.DEFAULT_PLATFORMS))
      ? window.IATLAS_DATA.DEFAULT_PLATFORMS
      : [];
  }

  function getTools() {
    return (window.IATLAS_TOOLS && Array.isArray(window.IATLAS_TOOLS.AI_TOOLS))
      ? window.IATLAS_TOOLS.AI_TOOLS
      : [];
  }

  function getWorkflowsFromTools() {
    return (window.IATLAS_TOOLS && Array.isArray(window.IATLAS_TOOLS.WORKFLOWS))
      ? window.IATLAS_TOOLS.WORKFLOWS
      : [];
  }

  function findPlatform(id) {
    return getPlatforms().find(function (p) { return p.id === id; }) || null;
  }

  function findTool(id) {
    return getTools().find(function (t) { return t.id === id; }) || null;
  }

  function getEffectivePricing(aiId) {
    const api = getApi();
    if (api && typeof api.getEffectivePricing === 'function') {
      return api.getEffectivePricing(aiId);
    }
    const p = findPlatform(aiId);
    if (!p || !p.apiPricing) return null;
    const inp = typeof p.apiPricing.inputPerM === 'number' ? p.apiPricing.inputPerM : 0;
    const out = typeof p.apiPricing.outputPerM === 'number' ? p.apiPricing.outputPerM : 0;
    return {
      inputPerM: inp,
      outputPerM: out,
      blendedPerM: Number((inp * 0.75 + out * 0.25).toFixed(4)),
      subMonthlyUsd: typeof p.apiPricing.subMonthlyUsd === 'number' ? p.apiPricing.subMonthlyUsd : 0,
      subLabel: p.apiPricing.subLabel || p.priceText || ''
    };
  }

  function inferSubCostUsd(plat) {
    if (!plat) return 0;
    if (plat.pricingType === 'Gratis' || plat.pricingType === 'Open Source') return 0;
    const ep = getEffectivePricing(plat.id);
    if (ep && typeof ep.subMonthlyUsd === 'number' && ep.subMonthlyUsd > 0) return ep.subMonthlyUsd;
    const txt = String(plat.priceText || '');
    const m = txt.match(/\$(\d+(?:\.\d+)?)/);
    if (m) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val) && val > 0 && val <= 300) return val;
    }
    return plat.pricingType === 'De pago' ? 15 : 0;
  }

  function isOwned(id) {
    const api = getApi();
    if (api && typeof api.isOwned === 'function') return Boolean(api.isOwned(id));
    return false;
  }

  function sanitizeText(raw, maxLen) {
    return String(raw == null ? '' : raw)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function sanitizeWizard(raw) {
    if (!raw || typeof raw !== 'object') return Object.assign({}, DEFAULT_WIZARD);
    const goalOk = STACK_GOALS.some(function (g) { return g.id === raw.goal; });
    const budOk = STACK_BUDGETS.some(function (b) { return b.id === raw.budget; });
    const priOk = STACK_PRIORITIES.some(function (p) { return p.id === raw.priority; });
    return {
      goal: goalOk ? raw.goal : DEFAULT_WIZARD.goal,
      budget: budOk ? raw.budget : DEFAULT_WIZARD.budget,
      priority: priOk ? raw.priority : DEFAULT_WIZARD.priority,
      preferOwned: raw.preferOwned !== false,
      onlyDesktop: Boolean(raw.onlyDesktop)
    };
  }

  function sanitizeStep(step) {
    if (!step || typeof step !== 'object') return null;
    const refType = step.refType === 'tool' ? 'tool' : 'ai';
    const refId = String(step.refId || '').trim();
    if (!refId) return null;
    if (refType === 'ai' && !findPlatform(refId)) return null;
    if (refType === 'tool' && !findTool(refId)) return null;
    return {
      refType: refType,
      refId: refId,
      role: sanitizeText(step.role || (refType === 'ai' ? 'Asistencia IA' : 'Herramienta'), 48),
      prompt: sanitizeText(step.prompt || '', 220)
    };
  }

  function sanitizeWorkflow(raw, fallbackId) {
    if (!raw || typeof raw !== 'object') return null;
    const steps = [];
    if (Array.isArray(raw.steps)) {
      raw.steps.forEach(function (st) {
        const clean = sanitizeStep(st);
        if (clean && steps.length < MAX_STEPS) steps.push(clean);
      });
    }
    const goalOk = STACK_GOALS.some(function (g) { return g.id === raw.goal; });
    return {
      id: sanitizeText(raw.id || fallbackId || ('wf_' + Date.now()), 60),
      title: sanitizeText(raw.title || 'Flujo sin titulo', 80) || 'Flujo sin titulo',
      goal: goalOk ? raw.goal : 'dev',
      desc: sanitizeText(raw.desc || '', 260),
      steps: steps,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now()
    };
  }

  function buildDefaultDraft() {
    const tpl = STACK_TEMPLATES[0];
    return sanitizeWorkflow({
      id: 'draft_' + Date.now(),
      title: tpl.title,
      goal: tpl.goal,
      desc: tpl.desc,
      steps: tpl.steps
    }, 'draft_init');
  }

  function loadStore() {
    const raw = readJson(STACKS_STORAGE_KEY, null);
    const wizard = sanitizeWizard(raw && raw.wizard);
    const savedStacks = [];
    const seenIds = new Set();
    if (raw && Array.isArray(raw.savedStacks)) {
      raw.savedStacks.forEach(function (item) {
        const clean = sanitizeWorkflow(item);
        if (clean && !seenIds.has(clean.id) && savedStacks.length < MAX_SAVED_STACKS) {
          seenIds.add(clean.id);
          savedStacks.push(clean);
        }
      });
    }
    const activeDraft = (raw && raw.activeDraft && sanitizeWorkflow(raw.activeDraft)) || buildDefaultDraft();
    const savedSubMode = raw && raw.subMode === 'builder' ? 'builder' : 'wizard';
    return { wizard: wizard, savedStacks: savedStacks, activeDraft: activeDraft, subMode: savedSubMode };
  }

  const store = loadStore();
  subMode = store.subMode;

  function persistStore(triggerCloud) {
    writeJson(STACKS_STORAGE_KEY, store);
    if (triggerCloud) {
      const api = getApi();
      if (api && typeof api.triggerCloudAutoSave === 'function') {
        api.triggerCloudAutoSave();
      }
    }
  }

  function formatMoneyUsd(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return '$0/mes';
    return '$' + (n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)) + '/mes';
  }

  function formatApiEst(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return '$0.00';
    return '$' + (n < 1 ? n.toFixed(2) : n.toFixed(2));
  }

  function slugify(str) {
    return String(str || 'flujo')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42) || 'flujo';
  }

  function scoreAiCandidate(plat, cfg, slotIndex, budgetMeta) {
    let score = Math.max(0, 20 - slotIndex * 4);
    const aa = typeof plat.aaIndex === 'number' ? plat.aaIndex : 40;
    const ep = getEffectivePricing(plat.id);
    const subUsd = inferSubCostUsd(plat);
    const isFree = plat.pricingType === 'Gratis' || plat.pricingType === 'Open Source';
    const isPaidOnly = plat.pricingType === 'De pago';
    const isOpen = plat.pricingType === 'Open Source';

    // Presupuesto
    if (cfg.budget === 'free') {
      if (isPaidOnly) score -= 120;
      else if (isFree) score += 34;
      else score += 6; // Freemium usable en capa gratuita
    } else if (cfg.budget === 'starter') {
      if (subUsd > 25 && isPaidOnly) score -= 45;
      else if (subUsd <= 20) score += 10;
    } else if (cfg.budget === 'pro') {
      if (subUsd <= 50) score += 8;
    } else {
      score += 4;
    }

    // Prioridad principal
    if (cfg.priority === 'intelligence') {
      score += aa * 0.65;
    } else if (cfg.priority === 'value') {
      if (isFree) score += 18;
      if (ep && ep.blendedPerM > 0) {
        const valueRatio = Math.min(80, aa / Math.max(0.25, ep.blendedPerM));
        score += valueRatio * 0.5;
      } else if (plat.pricingType === 'Freemium') {
        score += 12;
      }
      score += aa * 0.25;
    } else if (cfg.priority === 'privacy') {
      if (isOpen) score += 46;
      else if (plat.desktopApp) score += 10;
      if (plat.id === 'deepseek' || plat.id === 'qwen' || plat.id === 'hunyuan3d' || plat.id === 'lechat') score += 20;
    } else if (cfg.priority === 'desktop') {
      score += plat.desktopApp ? 32 : -8;
      score += aa * 0.25;
    }

    if (cfg.onlyDesktop) {
      score += plat.desktopApp ? 24 : -26;
    }

    if (cfg.preferOwned && isOwned(plat.id)) {
      score += 18;
    }

    if (budgetMeta && budgetMeta.maxUsd === 0 && plat.id === 'midjourney') {
      score -= 200;
    }

    return score;
  }

  function scoreToolCandidate(tool, cfg, slotIndex) {
    let score = Math.max(0, 18 - slotIndex * 4);
    if (cfg.priority === 'privacy') {
      if (tool.id === 'tool_lmstudio' || tool.id === 'tool_comfyui' || tool.id === 'tool_blender' || tool.id === 'tool_krita') {
        score += 22;
      }
    }
    if (cfg.priority === 'desktop' || cfg.onlyDesktop) {
      if (tool.id === 'tool_vscode' || tool.id === 'tool_blender' || tool.id === 'tool_antigravity' || tool.id === 'tool_davinci' || tool.id === 'tool_lmstudio') {
        score += 10;
      }
    }
    return score;
  }

  function recommendStack(overrideCfg) {
    const cfg = sanitizeWizard(overrideCfg || store.wizard);
    const goalMeta = STACK_GOALS.find(function (g) { return g.id === cfg.goal; }) || STACK_GOALS[0];
    const budgetMeta = STACK_BUDGETS.find(function (b) { return b.id === cfg.budget; }) || STACK_BUDGETS[1];
    const priorityMeta = STACK_PRIORITIES.find(function (p) { return p.id === cfg.priority; }) || STACK_PRIORITIES[0];

    const usedIds = new Set();
    const items = [];
    let paidSubTotal = 0;
    let apiEstMonthly = 0;
    let ownedCount = 0;
    let desktopCount = 0;

    goalMeta.slots.forEach(function (slot) {
      const pool = slot.candidates
        .filter(function (id) { return !usedIds.has(slot.refType + ':' + id); })
        .map(function (id, idx) {
          if (slot.refType === 'ai') {
            const p = findPlatform(id);
            if (!p) return null;
            return { refType: 'ai', id: id, data: p, score: scoreAiCandidate(p, cfg, idx, budgetMeta) };
          }
          const t = findTool(id);
          if (!t) return null;
          return { refType: 'tool', id: id, data: t, score: scoreToolCandidate(t, cfg, idx) };
        })
        .filter(Boolean)
        .sort(function (a, b) { return b.score - a.score; });

      const chosen = pool[0];
      if (!chosen) return;
      usedIds.add(chosen.refType + ':' + chosen.id);

      if (chosen.refType === 'ai') {
        const p = chosen.data;
        const owned = isOwned(p.id);
        const ep = getEffectivePricing(p.id);
        const rawSub = inferSubCostUsd(p);
        const hasDesktop = Boolean(p.desktopApp);
        if (owned) ownedCount += 1;
        if (hasDesktop) desktopCount += 1;

        let effectiveSub = 0;
        if (cfg.budget === 'free') {
          effectiveSub = 0;
        } else if (cfg.budget === 'unlimited') {
          effectiveSub = rawSub;
        } else if (rawSub > 0 && paidSubTotal + rawSub <= budgetMeta.maxUsd) {
          effectiveSub = rawSub;
        }
        paidSubTotal += effectiveSub;

        if (ep && typeof ep.inputPerM === 'number' && typeof ep.outputPerM === 'number') {
          // Referencia ligera de 1M entrada + 0.25M salida al mes
          apiEstMonthly += ep.inputPerM * 1.0 + ep.outputPerM * 0.25;
        }

        items.push({
          refType: 'ai',
          refId: p.id,
          name: p.name,
          model: p.model || '',
          company: p.company || '',
          category: p.category || '',
          pricingType: p.pricingType || '',
          priceText: p.priceText || '',
          aaIndex: typeof p.aaIndex === 'number' ? p.aaIndex : null,
          desktopApp: hasDesktop,
          alreadyOwned: owned,
          subUsd: effectiveSub,
          rawSubUsd: rawSub,
          role: slot.role,
          prompt: slot.prompt,
          url: p.url || '#',
          brandColor: p.brandColor || '#38bdf8'
        });
      } else {
        const t = chosen.data;
        desktopCount += 1;
        items.push({
          refType: 'tool',
          refId: t.id,
          name: t.name,
          model: t.typeLabel || t.category || 'Herramienta',
          company: t.domain || '',
          category: t.category || '',
          pricingType: 'Herramienta',
          priceText: t.typeLabel || '',
          aaIndex: null,
          desktopApp: true,
          alreadyOwned: false,
          subUsd: 0,
          rawSubUsd: 0,
          role: slot.role,
          prompt: slot.prompt,
          url: t.url || '#',
          brandColor: '#f59e0b',
          connection: t.connection || ''
        });
      }
    });

    // Calcular sinergias reales (herramientas conectadas a IAs del stack)
    const aiSet = new Set(items.filter(function (i) { return i.refType === 'ai'; }).map(function (i) { return i.refId; }));
    const synergies = [];
    items.forEach(function (item) {
      if (item.refType !== 'tool') return;
      const toolObj = findTool(item.refId);
      if (!toolObj || !Array.isArray(toolObj.aiLinks)) return;
      const matched = toolObj.aiLinks
        .filter(function (id) { return aiSet.has(id); })
        .map(function (id) { const p = findPlatform(id); return p ? p.name : id; });
      if (matched.length > 0) {
        synergies.push(item.name + ' se integra directo con ' + matched.join(', ') + '.');
      }
    });

    const summary = 'Stack de ' + goalMeta.label + ' optimizado para ' + priorityMeta.label.toLowerCase() +
      ' con presupuesto ' + budgetMeta.label + '.';

    return {
      cfg: cfg,
      goalLabel: goalMeta.label,
      budgetLabel: budgetMeta.label,
      priorityLabel: priorityMeta.label,
      title: 'Stack ' + goalMeta.label + ' (' + budgetMeta.label + ')',
      desc: summary,
      items: items,
      steps: items.map(function (i) {
        return { refType: i.refType, refId: i.refId, role: i.role, prompt: i.prompt };
      }),
      estimatedSubMonthlyUsd: Number(paidSubTotal.toFixed(2)),
      estimatedApiMonthlyUsd: Number(apiEstMonthly.toFixed(2)),
      ownedCount: ownedCount,
      desktopCount: desktopCount,
      synergies: synergies
    };
  }

  function estimateWorkflowCost(wf) {
    let subTotal = 0;
    let apiEst = 0;
    let aiCount = 0;
    let toolCount = 0;
    (wf && Array.isArray(wf.steps) ? wf.steps : []).forEach(function (st) {
      if (st.refType === 'ai') {
        aiCount += 1;
        const p = findPlatform(st.refId);
        if (p) {
          subTotal += inferSubCostUsd(p);
          const ep = getEffectivePricing(p.id);
          if (ep && typeof ep.inputPerM === 'number' && typeof ep.outputPerM === 'number') {
            apiEst += ep.inputPerM * 1.0 + ep.outputPerM * 0.25;
          }
        }
      } else {
        toolCount += 1;
      }
    });
    return {
      subTotal: Number(subTotal.toFixed(2)),
      apiEst: Number(apiEst.toFixed(2)),
      aiCount: aiCount,
      toolCount: toolCount
    };
  }

  function buildWorkflowMarkdown(wf) {
    const clean = sanitizeWorkflow(wf) || store.activeDraft;
    const goalMeta = STACK_GOALS.find(function (g) { return g.id === clean.goal; });
    const cost = estimateWorkflowCost(clean);
    const lines = [
      '# ' + clean.title,
      '',
      clean.desc || 'Flujo de trabajo creado en IAtlas v2.0.',
      '',
      '- **Perfil:** ' + (goalMeta ? goalMeta.label : clean.goal),
      '- **Piezas:** ' + cost.aiCount + ' IAs + ' + cost.toolCount + ' herramientas',
      '- **Suscripcion ref. (suma planes pago):** ' + formatMoneyUsd(cost.subTotal),
      '- **API ref. ligera (1M in / 0.25M out c/u):** ' + formatApiEst(cost.apiEst) + '/mes',
      '',
      '## Pasos del flujo',
      ''
    ];

    clean.steps.forEach(function (st, idx) {
      if (st.refType === 'ai') {
        const p = findPlatform(st.refId);
        const name = p ? p.name : st.refId;
        const model = p && p.model ? p.model : 'N/D';
        const url = p && p.url ? p.url : '';
        lines.push((idx + 1) + '. **' + name + '** (`' + model + '`) — *' + (st.role || 'IA') + '*');
        if (st.prompt) lines.push('   - Guia: ' + st.prompt);
        if (url) lines.push('   - Sitio: ' + url);
      } else {
        const t = findTool(st.refId);
        const name = t ? t.name : st.refId;
        const kind = t && t.typeLabel ? t.typeLabel : 'Herramienta';
        const url = t && t.url ? t.url : '';
        lines.push((idx + 1) + '. **' + name + '** (' + kind + ') — *' + (st.role || 'Herramienta') + '*');
        if (st.prompt) lines.push('   - Guia: ' + st.prompt);
        if (url) lines.push('   - Sitio: ' + url);
      }
    });

    lines.push('');
    lines.push('---');
    lines.push('Generado con **IAtlas v2.0 · RDev x Gemini Hub**.');
    return lines.join('\n');
  }

  function bytesToBase64Url(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const b64 = typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function base64UrlToBytes(b64u) {
    const padded = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const b64 = padded + '='.repeat(padLen);
    if (typeof atob === 'function') {
      const binary = atob(b64);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    const enc = unescape(encodeURIComponent(str));
    const arr = new Uint8Array(enc.length);
    for (let i = 0; i < enc.length; i++) arr[i] = enc.charCodeAt(i);
    return arr;
  }

  function decodeUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    let str = '';
    for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(str));
  }

  function encodeStackHash(wf) {
    const clean = sanitizeWorkflow(wf) || store.activeDraft;
    const compact = {
      t: clean.title,
      g: clean.goal,
      d: clean.desc,
      s: clean.steps.map(function (st) {
        return [st.refType === 'tool' ? 1 : 0, st.refId, st.role || '', st.prompt || ''];
      })
    };
    return '#stack=' + bytesToBase64Url(encodeUtf8(JSON.stringify(compact)));
  }

  function decodeStackHash(hashStr) {
    try {
      const h = String(hashStr || '');
      if (h.indexOf('#stack=') !== 0) return null;
      const encoded = h.slice('#stack='.length).split('&')[0];
      if (!encoded) return null;
      const jsonStr = decodeUtf8(base64UrlToBytes(encoded));
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.s)) return null;
      const steps = parsed.s.map(function (tuple) {
        if (!Array.isArray(tuple) || tuple.length < 2) return null;
        return {
          refType: tuple[0] === 1 ? 'tool' : 'ai',
          refId: String(tuple[1]),
          role: String(tuple[2] || ''),
          prompt: String(tuple[3] || '')
        };
      }).filter(Boolean);
      return sanitizeWorkflow({
        id: 'shared_' + Date.now(),
        title: parsed.t || 'Flujo compartido',
        goal: parsed.g || 'dev',
        desc: parsed.d || '',
        steps: steps
      });
    } catch (_) {
      return null;
    }
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copyText(text, successMsg) {
    const api = getApi();
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        if (api && api.showToast) api.showToast(successMsg);
      }).catch(function () {
        if (api && api.showToast) api.showToast('No se pudo copiar automaticamente.');
      });
    } else if (api && api.showToast) {
      api.showToast('Portapapeles no disponible en este navegador.');
    }
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      } else {
        current = test;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  }

  function exportWorkflowPng(wfOverride) {
    const api = getApi();
    const wf = sanitizeWorkflow(wfOverride || store.activeDraft);
    if (!wf || !wf.steps.length) {
      if (api && api.showToast) api.showToast('Agrega al menos un paso para exportar PNG.');
      return false;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (api && api.showToast) api.showToast('Canvas 2D no disponible.');
      return false;
    }

    const grad = ctx.createLinearGradient(0, 0, 1600, 900);
    grad.addColorStop(0, '#050914');
    grad.addColorStop(0.55, '#0b142a');
    grad.addColorStop(1, '#091124');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1600, 900);

    // Glows sutiles
    const glow1 = ctx.createRadialGradient(240, 120, 20, 240, 120, 460);
    glow1.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    glow1.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, 1600, 900);

    const glow2 = ctx.createRadialGradient(1360, 760, 20, 1360, 760, 460);
    glow2.addColorStop(0, 'rgba(99, 102, 241, 0.22)');
    glow2.addColorStop(1, 'rgba(99, 102, 241, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, 1600, 900);

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // Marco superior
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('IATLAS v2.0  ·  ARQUITECTURA DE FLUJO IA', 80, 86);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 46px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(wf.title.slice(0, 42), 80, 148);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 22px system-ui, -apple-system, Segoe UI, sans-serif';
    const descLines = wrapCanvasText(ctx, wf.desc || 'Flujo exportable de IAs y herramientas conectadas.', 1020, 2);
    descLines.forEach(function (line, i) { ctx.fillText(line, 80, 188 + i * 30); });

    const cost = estimateWorkflowCost(wf);
    roundRect(1200, 74, 320, 108, 22);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 16px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('COSTE REF. / MES', 1230, 110);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '800 32px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(formatMoneyUsd(cost.subTotal), 1230, 152);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 14px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(cost.aiCount + ' IAs · ' + cost.toolCount + ' herr.', 1402, 150);

    // Dibujar tarjetas de pasos (1 fila si <= 4, 2 filas si 5-8, truncar vista visual a 8)
    const drawSteps = wf.steps.slice(0, 8);
    const cols = drawSteps.length <= 4 ? drawSteps.length : Math.ceil(drawSteps.length / 2);
    const rows = drawSteps.length <= 4 ? 1 : 2;
    const padX = 80;
    const gapX = 42;
    const cardW = Math.floor((1600 - padX * 2 - gapX * (cols - 1)) / cols);
    const cardH = rows === 1 ? 340 : 230;
    const startY = rows === 1 ? 330 : 282;
    const gapY = 58;

    drawSteps.forEach(function (st, idx) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = padX + c * (cardW + gapX);
      const y = startY + r * (cardH + gapY);

      const isTool = st.refType === 'tool';
      const obj = isTool ? findTool(st.refId) : findPlatform(st.refId);
      const name = obj ? obj.name : st.refId;
      const sub = isTool ? ((obj && obj.typeLabel) || 'Herramienta') : ((obj && obj.model) || 'IA');
      const accent = isTool ? '#f59e0b' : ((obj && obj.brandColor) || '#38bdf8');

      roundRect(x, y, cardW, cardH, 24);
      ctx.fillStyle = 'rgba(14, 22, 41, 0.94)';
      ctx.fill();
      ctx.strokeStyle = isTool ? 'rgba(245, 158, 11, 0.55)' : 'rgba(56, 189, 248, 0.48)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Barra de acento superior
      roundRect(x, y, cardW, 10, 5);
      ctx.fillStyle = accent;
      ctx.fill();

      // Numero + tipo
      ctx.fillStyle = isTool ? '#fde68a' : '#7dd3fc';
      ctx.font = '800 17px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText('PASO ' + (idx + 1) + '  ·  ' + (isTool ? 'HERRAMIENTA' : 'IA'), x + 26, y + 48);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 28px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(String(name).slice(0, 22), x + 26, y + 92);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(String(sub).slice(0, 28), x + 26, y + 124);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 18px system-ui, -apple-system, Segoe UI, sans-serif';
      const roleLines = wrapCanvasText(ctx, st.role || 'Rol', cardW - 52, 2);
      roleLines.forEach(function (rl, ri) { ctx.fillText(rl, x + 26, y + 168 + ri * 24); });

      if (rows === 1 && st.prompt) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 16px system-ui, -apple-system, Segoe UI, sans-serif';
        const pLines = wrapCanvasText(ctx, st.prompt, cardW - 52, 4);
        pLines.forEach(function (pl, pi) { ctx.fillText(pl, x + 26, y + 230 + pi * 22); });
      }

      // Flecha conectora horizontal al siguiente paso en la misma fila
      if (idx < drawSteps.length - 1 && c < cols - 1) {
        const ax1 = x + cardW + 8;
        const ax2 = x + cardW + gapX - 8;
        const ay = y + cardH / 2;
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ax1, ay);
        ctx.lineTo(ax2, ay);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax2 - 9, ay - 7);
        ctx.lineTo(ax2, ay);
        ctx.lineTo(ax2 - 9, ay + 7);
        ctx.stroke();
      }
    });

    if (wf.steps.length > 8) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 17px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText('+' + (wf.steps.length - 8) + ' pasos adicionales en la exportacion Markdown / JSON.', 80, 815);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('IAtlas v2.0 · Stacks & Flujos  |  RDev x Gemini Hub', 80, 855);

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'iatlas_flujo_' + slugify(wf.title) + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (api && api.showToast) api.showToast('Tarjeta PNG HD descargada.');
      return true;
    } catch (_) {
      if (api && api.showToast) api.showToast('No se pudo exportar la imagen PNG.');
      return false;
    }
  }

  function getEl(id) {
    return document.getElementById(id);
  }

  function setSubMode(mode, opts) {
    subMode = mode === 'builder' ? 'builder' : 'wizard';
    store.subMode = subMode;
    if (!(opts && opts.skipPersist)) {
      persistStore(false);
    }
    const wizBtn = getEl('stacks-mode-wizard');
    const bldBtn = getEl('stacks-mode-builder');
    const wizView = getEl('stacks-wizard-view');
    const bldView = getEl('stacks-builder-view');

    if (wizBtn) {
      wizBtn.classList.toggle('is-active', subMode === 'wizard');
      wizBtn.setAttribute('aria-selected', String(subMode === 'wizard'));
    }
    if (bldBtn) {
      bldBtn.classList.toggle('is-active', subMode === 'builder');
      bldBtn.setAttribute('aria-selected', String(subMode === 'builder'));
    }
    if (wizView) wizView.classList.toggle('hidden', subMode !== 'wizard');
    if (bldView) bldView.classList.toggle('hidden', subMode !== 'builder');
  }

  function renderWizard() {
    const goalBox = getEl('stack-goal-pills');
    const budgetBox = getEl('stack-budget-pills');
    const priBox = getEl('stack-priority-pills');
    const ownedCb = getEl('stack-opt-owned');
    const deskCb = getEl('stack-opt-desktop');
    const resultBox = getEl('stack-result-container');

    if (goalBox) {
      goalBox.innerHTML = STACK_GOALS.map(function (g) {
        const cls = store.wizard.goal === g.id ? ' active-cyan' : '';
        return '<button type="button" class="chip' + cls + '" data-stack-goal="' + escapeHtml(g.id) + '" title="' + escapeHtml(g.desc) + '">' + escapeHtml(g.label) + '</button>';
      }).join('');
    }

    if (budgetBox) {
      budgetBox.innerHTML = STACK_BUDGETS.map(function (b) {
        const cls = store.wizard.budget === b.id ? ' active-emerald' : '';
        return '<button type="button" class="chip' + cls + '" data-stack-budget="' + escapeHtml(b.id) + '">' + escapeHtml(b.label) + '</button>';
      }).join('');
    }

    if (priBox) {
      priBox.innerHTML = STACK_PRIORITIES.map(function (p) {
        const cls = store.wizard.priority === p.id ? ' active-violet' : '';
        return '<button type="button" class="chip' + cls + '" data-stack-priority="' + escapeHtml(p.id) + '">' + escapeHtml(p.label) + '</button>';
      }).join('');
    }

    if (ownedCb) ownedCb.checked = store.wizard.preferOwned;
    if (deskCb) deskCb.checked = store.wizard.onlyDesktop;

    if (!resultBox) return;
    const rec = recommendStack();
    const firstAi = rec.items.find(function (i) { return i.refType === 'ai'; });
    const unownedAiIds = rec.items.filter(function (i) { return i.refType === 'ai' && !i.alreadyOwned; }).map(function (i) { return i.refId; });

    resultBox.innerHTML =
      '<div class="stack-res-head">' +
        '<div>' +
          '<h3 class="stack-res-title">' + escapeHtml(rec.title) + '</h3>' +
          '<p class="calc-card-meta">' + escapeHtml(rec.desc) + '</p>' +
        '</div>' +
        '<div class="stack-kpi-pills">' +
          '<div class="stack-kpi-pill"><span class="wl-label">Suscripcion est.</span><strong class="emerald">' + escapeHtml(formatMoneyUsd(rec.estimatedSubMonthlyUsd)) + '</strong></div>' +
          '<div class="stack-kpi-pill"><span class="wl-label">API ligera ref.</span><strong class="cyan">' + escapeHtml(formatApiEst(rec.estimatedApiMonthlyUsd)) + '/mes</strong></div>' +
        '</div>' +
      '</div>' +

      '<div class="stack-slots-grid">' +
        rec.items.map(function (item, idx) {
          const isTool = item.refType === 'tool';
          const statusBadge = isTool
            ? '<span class="stack-badge is-tool">Herramienta</span>'
            : (item.alreadyOwned
              ? '<span class="stack-badge is-owned">' + SVG_CHECK + '<span>Ya la tienes</span></span>'
              : '<span class="stack-badge is-suggested">Sugerida</span>');
          const priceMeta = isTool
            ? item.priceText
            : (item.subUsd > 0 ? formatMoneyUsd(item.subUsd) + ' · ' + item.pricingType : item.pricingType);

          return (
            '<article class="stack-slot-card' + (isTool ? ' is-tool' : '') + '">' +
              '<div class="stack-slot-top">' +
                '<span class="stack-slot-num">0' + (idx + 1) + '</span>' +
                '<span class="stack-slot-role">' + escapeHtml(item.role) + '</span>' +
                statusBadge +
              '</div>' +
              '<div class="stack-slot-main">' +
                '<span class="stack-brand-dot" style="background:' + escapeHtml(item.brandColor) + ';"></span>' +
                '<div class="stack-slot-info">' +
                  '<strong>' + escapeHtml(item.name) + '</strong>' +
                  '<span>' + escapeHtml(item.model) + (typeof item.aaIndex === 'number' ? ' · AA ' + item.aaIndex : '') + '</span>' +
                '</div>' +
                '<button type="button" class="btn-secondary calc-est-btn" ' +
                  (isTool ? 'data-stack-jump-tool="' : 'data-open-detail="') + escapeHtml(item.refId) + '">Ver</button>' +
              '</div>' +
              '<div class="stack-slot-foot">' +
                '<span>' + escapeHtml(priceMeta) + '</span>' +
                (item.desktopApp ? '<span class="stack-desktop-pill">Escritorio</span>' : '') +
              '</div>' +
            '</article>'
          );
        }).join('') +
      '</div>' +

      (rec.synergies.length
        ? '<div class="stack-synergy-box">' +
            '<strong>' + SVG_ZAP + '<span>Sinergias detectadas</span></strong>' +
            '<ul>' + rec.synergies.map(function (s) { return '<li>' + escapeHtml(s) + '</li>'; }).join('') + '</ul>' +
          '</div>'
        : '') +

      '<div class="stack-res-actions">' +
        '<button type="button" class="btn-primary wf-action-btn" data-stack-action="load-builder">' + SVG_LAYERS + '<span>Cargar en Constructor</span></button>' +
        '<button type="button" class="btn-secondary wf-action-btn" data-stack-action="mark-owned"' + (unownedAiIds.length === 0 ? ' disabled' : '') + '>' + SVG_CHECK + '<span>' + (unownedAiIds.length ? ('Marcar stack en mi lista (+' + unownedAiIds.length + ')') : 'Ya tienes todas') + '</span></button>' +
        (firstAi ? '<button type="button" class="btn-secondary wf-action-btn" data-calc-platform="' + escapeHtml(firstAi.refId) + '">' + SVG_CALC + '<span>Abrir en Costos API</span></button>' : '') +
        '<button type="button" class="btn-secondary wf-action-btn" data-stack-action="copy-md">' + SVG_COPY + '<span>Copiar Markdown</span></button>' +
      '</div>';
  }

  function populateGoalSelect() {
    const sel = getEl('wf-goal-select');
    if (!sel) return;
    sel.innerHTML = STACK_GOALS.map(function (g) {
      return '<option value="' + escapeHtml(g.id) + '">' + escapeHtml(g.label) + '</option>';
    }).join('');
    sel.value = store.activeDraft.goal || 'dev';
  }

  function populateAddRefSelect() {
    const typeSel = getEl('wf-add-type');
    const refSel = getEl('wf-add-ref');
    if (!refSel) return;
    const kind = typeSel ? typeSel.value : 'ai';
    if (kind === 'tool') {
      refSel.innerHTML = getTools().map(function (t) {
        return '<option value="' + escapeHtml(t.id) + '">' + escapeHtml(t.name + ' · ' + (t.typeLabel || t.category)) + '</option>';
      }).join('');
    } else {
      refSel.innerHTML = getPlatforms().map(function (p) {
        return '<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.name + ' (' + (p.model || p.category) + ')') + '</option>';
      }).join('');
    }
  }

  function renderBuilder() {
    const titleEl = getEl('wf-title-input');
    const descEl = getEl('wf-desc-input');
    const goalSel = getEl('wf-goal-select');
    const budgetEl = getEl('wf-budget-summary');
    const stepsCountEl = getEl('wf-steps-count');
    const stepsListEl = getEl('wf-steps-list');
    const savedCountEl = getEl('wf-saved-count');
    const savedListEl = getEl('wf-saved-list');
    const tplListEl = getEl('wf-templates-list');

    const draft = store.activeDraft;
    if (titleEl && document.activeElement !== titleEl) titleEl.value = draft.title;
    if (descEl && document.activeElement !== descEl) descEl.value = draft.desc;
    if (goalSel) {
      if (!goalSel.options.length) populateGoalSelect();
      goalSel.value = draft.goal || 'dev';
    }

    const cost = estimateWorkflowCost(draft);
    if (budgetEl) {
      budgetEl.textContent = cost.aiCount + ' IAs · ' + cost.toolCount + ' herr. · Ref. ' + formatMoneyUsd(cost.subTotal);
    }
    if (stepsCountEl) {
      stepsCountEl.textContent = draft.steps.length + (draft.steps.length === 1 ? ' paso' : ' pasos') + ' (max. ' + MAX_STEPS + ')';
    }

    if (stepsListEl) {
      if (!draft.steps.length) {
        stepsListEl.innerHTML = '<div class="history-empty">Aun no hay pasos en este flujo. Usa la barra de abajo para agregar IAs o herramientas.</div>';
      } else {
        stepsListEl.innerHTML = draft.steps.map(function (st, idx) {
          const isTool = st.refType === 'tool';
          const obj = isTool ? findTool(st.refId) : findPlatform(st.refId);
          const name = obj ? obj.name : st.refId;
          const sub = isTool ? ((obj && obj.typeLabel) || 'Herramienta') : ((obj && obj.model) || 'IA');
          const accent = isTool ? '#f59e0b' : ((obj && obj.brandColor) || '#38bdf8');
          const url = obj && obj.url ? obj.url : '#';

          return (
            '<div class="wf-step-card' + (isTool ? ' is-tool' : '') + '" data-wf-step-idx="' + idx + '">' +
              '<div class="wf-step-top">' +
                '<div class="wf-step-id">' +
                  '<span class="wf-step-num">' + (idx + 1) + '</span>' +
                  '<span class="stack-brand-dot" style="background:' + escapeHtml(accent) + ';"></span>' +
                  '<div class="wf-step-title-wrap">' +
                    '<strong>' + escapeHtml(name) + '</strong>' +
                    '<span>' + escapeHtml(isTool ? 'Herramienta · ' + sub : 'IA · ' + sub) + '</span>' +
                  '</div>' +
                '</div>' +
                '<div class="wf-step-controls">' +
                  '<button type="button" class="wf-icon-btn" data-wf-move="up" data-idx="' + idx + '" title="Subir"' + (idx === 0 ? ' disabled' : '') + '>' + SVG_ARROW_UP + '</button>' +
                  '<button type="button" class="wf-icon-btn" data-wf-move="down" data-idx="' + idx + '" title="Bajar"' + (idx === draft.steps.length - 1 ? ' disabled' : '') + '>' + SVG_ARROW_DOWN + '</button>' +
                  '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" class="wf-icon-btn" title="Abrir sitio oficial">' + SVG_LINK + '</a>' +
                  '<button type="button" class="wf-icon-btn is-danger" data-wf-remove="' + idx + '" title="Quitar paso">' + SVG_TRASH + '</button>' +
                '</div>' +
              '</div>' +
              '<div class="wf-step-inputs">' +
                '<input type="text" maxlength="48" class="field-input wf-inline-input" data-wf-edit="role" data-idx="' + idx + '" value="' + escapeHtml(st.role) + '" placeholder="Rol en el flujo..." />' +
                '<input type="text" maxlength="220" class="field-input wf-inline-input" data-wf-edit="prompt" data-idx="' + idx + '" value="' + escapeHtml(st.prompt) + '" placeholder="Guia o prompt breve para este paso..." />' +
              '</div>' +
            '</div>'
          );
        }).join('');
      }
    }

    if (savedCountEl) savedCountEl.textContent = String(store.savedStacks.length);
    if (savedListEl) {
      if (!store.savedStacks.length) {
        savedListEl.innerHTML = '<div class="wf-lib-empty">Aun no guardas flujos propios. Presiona "Guardar flujo" para conservarlo.</div>';
      } else {
        savedListEl.innerHTML = store.savedStacks.map(function (wf) {
          const isArmed = clearArmedId === wf.id;
          return (
            '<div class="wf-saved-item">' +
              '<div class="wf-saved-info">' +
                '<strong>' + escapeHtml(wf.title) + '</strong>' +
                '<span>' + wf.steps.length + ' pasos</span>' +
              '</div>' +
              '<div class="wf-saved-actions">' +
                '<button type="button" class="btn-secondary calc-est-btn" data-wf-load-saved="' + escapeHtml(wf.id) + '">Cargar</button>' +
                '<button type="button" class="btn-ghost calc-est-btn' + (isArmed ? ' is-armed' : '') + '" data-wf-del-saved="' + escapeHtml(wf.id) + '">' + (isArmed ? 'Confirmar' : 'Borrar') + '</button>' +
              '</div>' +
            '</div>'
          );
        }).join('');
      }
    }

    if (tplListEl) {
      tplListEl.innerHTML = STACK_TEMPLATES.map(function (tpl) {
        return (
          '<div class="wf-template-item">' +
            '<div class="wf-saved-info">' +
              '<strong>' + escapeHtml(tpl.title) + '</strong>' +
              '<span>' + escapeHtml(tpl.desc) + '</span>' +
            '</div>' +
            '<button type="button" class="btn-secondary calc-est-btn" data-wf-load-tpl="' + escapeHtml(tpl.id) + '">Usar</button>' +
          '</div>'
        );
      }).join('');
    }
  }

  function refresh() {
    renderWizard();
    renderBuilder();
  }

  function setWizardState(patch) {
    if (!patch || typeof patch !== 'object') return;
    store.wizard = sanitizeWizard(Object.assign({}, store.wizard, patch));
    persistStore(false);
    renderWizard();
  }

  function setActiveDraft(wf) {
    const clean = sanitizeWorkflow(wf);
    if (!clean) return false;
    store.activeDraft = clean;
    persistStore(false);
    renderBuilder();
    return true;
  }

  function saveCurrentDraft() {
    const draft = sanitizeWorkflow(store.activeDraft);
    if (!draft || !draft.steps.length) {
      const api = getApi();
      if (api && api.showToast) api.showToast('Agrega al menos un paso antes de guardar.');
      return null;
    }
    const existingIdx = store.savedStacks.findIndex(function (s) { return s.id === draft.id; });
    const isNewId = !draft.id || draft.id.indexOf('draft_') === 0 || draft.id.indexOf('shared_') === 0;
    const savedCopy = Object.assign({}, draft, {
      id: (existingIdx >= 0 && !isNewId) ? draft.id : ('stack_' + Date.now() + '_' + Math.floor(Math.random() * 100)),
      updatedAt: Date.now()
    });
    if (existingIdx >= 0 && !isNewId) {
      store.savedStacks[existingIdx] = savedCopy;
    } else {
      store.savedStacks.unshift(savedCopy);
      if (store.savedStacks.length > MAX_SAVED_STACKS) store.savedStacks = store.savedStacks.slice(0, MAX_SAVED_STACKS);
    }
    store.activeDraft = Object.assign({}, savedCopy, { steps: savedCopy.steps.map(function (s) { return Object.assign({}, s); }) });
    persistStore(true);
    renderBuilder();
    const api = getApi();
    if (api && api.showToast) api.showToast('Flujo guardado: ' + savedCopy.title);
    return savedCopy;
  }

  function deleteSavedStack(id) {
    const prevLen = store.savedStacks.length;
    store.savedStacks = store.savedStacks.filter(function (s) { return s.id !== id; });
    if (store.savedStacks.length === prevLen) return false;
    persistStore(true);
    renderBuilder();
    return true;
  }

  function loadTemplate(tplId) {
    const tpl = STACK_TEMPLATES.find(function (t) { return t.id === tplId; });
    if (!tpl) return false;
    setActiveDraft({
      id: 'draft_' + Date.now(),
      title: tpl.title,
      goal: tpl.goal,
      desc: tpl.desc,
      steps: tpl.steps
    });
    setSubMode('builder');
    const api = getApi();
    if (api && api.showToast) api.showToast('Plantilla cargada: ' + tpl.title);
    return true;
  }

  function loadWorkflowFromTools(wfId) {
    const wf = getWorkflowsFromTools().find(function (w) { return w.id === wfId; });
    if (!wf) return false;
    setActiveDraft({
      id: 'draft_' + Date.now(),
      title: sanitizeText(String(wf.title || 'Flujo').replace(/^[^\p{L}\p{N}]+/u, ''), 80),
      goal: wf.id.indexOf('3d') !== -1 ? '3d' : wf.id.indexOf('video') !== -1 ? 'media' : wf.id.indexOf('local') !== -1 ? 'local' : 'dev',
      desc: wf.desc || '',
      steps: (wf.steps || []).map(function (st) {
        return { refType: st.refType, refId: st.refId, role: st.role || '', prompt: '' };
      })
    });
    setSubMode('builder');
    const api = getApi();
    if (api && typeof api.setActiveTab === 'function') api.setActiveTab('stacks');
    if (api && api.showToast) api.showToast('Flujo cargado en Constructor.');
    return true;
  }

  function getCloudData() {
    return { savedStacks: store.savedStacks.slice(0, MAX_SAVED_STACKS) };
  }

  function applyCloudData(data) {
    if (!data || !Array.isArray(data.savedStacks)) return false;
    const seen = new Set(store.savedStacks.map(function (s) { return s.id; }));
    let added = 0;
    data.savedStacks.forEach(function (item) {
      const clean = sanitizeWorkflow(item);
      if (clean && !seen.has(clean.id) && store.savedStacks.length < MAX_SAVED_STACKS) {
        seen.add(clean.id);
        store.savedStacks.push(clean);
        added += 1;
      }
    });
    if (added > 0) {
      persistStore(false);
      renderBuilder();
    }
    return added > 0;
  }

  function tryLoadSharedHash() {
    try {
      const h = window.location ? window.location.hash : '';
      if (!h || h.indexOf('#stack=') !== 0) return false;
      const decoded = decodeStackHash(h);
      if (!decoded || !decoded.steps.length) return false;
      store.activeDraft = decoded;
      persistStore(false);
      setSubMode('builder');
      refresh();
      const api = getApi();
      if (api && typeof api.setActiveTab === 'function') {
        api.setActiveTab('stacks', { preserveScroll: true, keepHash: true, skipPersist: true });
      }
      if (api && api.showToast) api.showToast('Flujo compartido cargado: ' + decoded.title);
      return true;
    } catch (_) {
      return false;
    }
  }

  function bindEvents() {
    const section = getEl('stacks-section');
    if (!section) return;

    section.addEventListener('click', function (ev) {
      const modeBtn = ev.target.closest('[data-stacks-submode]');
      if (modeBtn) {
        setSubMode(modeBtn.dataset.stacksSubmode);
        return;
      }

      const goalBtn = ev.target.closest('[data-stack-goal]');
      if (goalBtn) {
        setWizardState({ goal: goalBtn.dataset.stackGoal });
        return;
      }

      const budBtn = ev.target.closest('[data-stack-budget]');
      if (budBtn) {
        setWizardState({ budget: budBtn.dataset.stackBudget });
        return;
      }

      const priBtn = ev.target.closest('[data-stack-priority]');
      if (priBtn) {
        setWizardState({ priority: priBtn.dataset.stackPriority });
        return;
      }

      const jumpTool = ev.target.closest('[data-stack-jump-tool]');
      if (jumpTool) {
        const api = getApi();
        if (api && typeof api.jumpToTool === 'function') api.jumpToTool(jumpTool.dataset.stackJumpTool);
        return;
      }

      const stackAct = ev.target.closest('[data-stack-action]');
      if (stackAct) {
        const act = stackAct.dataset.stackAction;
        const rec = recommendStack();
        const api = getApi();
        if (act === 'load-builder') {
          setActiveDraft({
            id: 'draft_' + Date.now(),
            title: rec.title,
            goal: rec.cfg.goal,
            desc: rec.desc,
            steps: rec.steps
          });
          setSubMode('builder');
          if (api && api.showToast) api.showToast('Stack cargado en el Constructor de Flujos.');
        } else if (act === 'mark-owned') {
          const aiIds = rec.items.filter(function (i) { return i.refType === 'ai'; }).map(function (i) { return i.refId; });
          if (api && typeof api.addOwnedIds === 'function') {
            const added = api.addOwnedIds(aiIds);
            renderWizard();
            if (api.showToast) {
              api.showToast(added > 0 ? ('Se agregaron ' + added + ' IAs a tu lista.') : 'Esas IAs ya estaban en tu lista.');
            }
          }
        } else if (act === 'copy-md') {
          copyText(buildWorkflowMarkdown({ title: rec.title, goal: rec.cfg.goal, desc: rec.desc, steps: rec.steps }), 'Markdown del stack copiado.');
        }
        return;
      }

      const moveBtn = ev.target.closest('[data-wf-move]');
      if (moveBtn) {
        const idx = parseInt(moveBtn.dataset.idx, 10);
        const dir = moveBtn.dataset.wfMove;
        const steps = store.activeDraft.steps;
        if (dir === 'up' && idx > 0) {
          const tmp = steps[idx - 1];
          steps[idx - 1] = steps[idx];
          steps[idx] = tmp;
          persistStore(false);
          renderBuilder();
        } else if (dir === 'down' && idx >= 0 && idx < steps.length - 1) {
          const tmp = steps[idx + 1];
          steps[idx + 1] = steps[idx];
          steps[idx] = tmp;
          persistStore(false);
          renderBuilder();
        }
        return;
      }

      const rmBtn = ev.target.closest('[data-wf-remove]');
      if (rmBtn) {
        const idx = parseInt(rmBtn.dataset.wfRemove, 10);
        if (idx >= 0 && idx < store.activeDraft.steps.length) {
          store.activeDraft.steps.splice(idx, 1);
          persistStore(false);
          renderBuilder();
        }
        return;
      }

      const loadSaved = ev.target.closest('[data-wf-load-saved]');
      if (loadSaved) {
        const found = store.savedStacks.find(function (s) { return s.id === loadSaved.dataset.wfLoadSaved; });
        if (found) {
          setActiveDraft({
            id: found.id,
            title: found.title,
            goal: found.goal,
            desc: found.desc,
            steps: found.steps.map(function (s) { return Object.assign({}, s); })
          });
          const api = getApi();
          if (api && api.showToast) api.showToast('Flujo cargado: ' + found.title);
        }
        return;
      }

      const delSaved = ev.target.closest('[data-wf-del-saved]');
      if (delSaved) {
        const id = delSaved.dataset.wfDelSaved;
        if (clearArmedId !== id) {
          clearArmedId = id;
          renderBuilder();
          clearTimeout(clearArmTimer);
          clearArmTimer = setTimeout(function () {
            clearArmedId = null;
            renderBuilder();
          }, 3500);
          return;
        }
        clearTimeout(clearArmTimer);
        clearArmedId = null;
        if (deleteSavedStack(id)) {
          const api = getApi();
          if (api && api.showToast) api.showToast('Flujo eliminado.');
        }
        return;
      }

      const loadTpl = ev.target.closest('[data-wf-load-tpl]');
      if (loadTpl) {
        loadTemplate(loadTpl.dataset.wfLoadTpl);
      }
    });

    section.addEventListener('input', function (ev) {
      const target = ev.target;
      if (target.id === 'wf-title-input') {
        store.activeDraft.title = target.value.slice(0, 80);
        persistStore(false);
        return;
      }
      if (target.id === 'wf-desc-input') {
        store.activeDraft.desc = target.value.slice(0, 260);
        persistStore(false);
        return;
      }
      const field = target.dataset && target.dataset.wfEdit;
      if (field === 'role' || field === 'prompt') {
        const idx = parseInt(target.dataset.idx, 10);
        if (idx >= 0 && idx < store.activeDraft.steps.length) {
          store.activeDraft.steps[idx][field] = target.value.slice(0, field === 'role' ? 48 : 220);
          persistStore(false);
        }
      }
    });

    const ownedCb = getEl('stack-opt-owned');
    if (ownedCb) ownedCb.addEventListener('change', function () { setWizardState({ preferOwned: ownedCb.checked }); });
    const deskCb = getEl('stack-opt-desktop');
    if (deskCb) deskCb.addEventListener('change', function () { setWizardState({ onlyDesktop: deskCb.checked }); });

    const goalSel = getEl('wf-goal-select');
    if (goalSel) {
      goalSel.addEventListener('change', function () {
        store.activeDraft.goal = goalSel.value;
        persistStore(false);
      });
    }

    const addType = getEl('wf-add-type');
    if (addType) addType.addEventListener('change', populateAddRefSelect);

    const addBtn = getEl('wf-add-btn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        const api = getApi();
        if (store.activeDraft.steps.length >= MAX_STEPS) {
          if (api && api.showToast) api.showToast('Maximo ' + MAX_STEPS + ' pasos por flujo.');
          return;
        }
        const typeEl = getEl('wf-add-type');
        const refEl = getEl('wf-add-ref');
        const roleEl = getEl('wf-add-role');
        if (!refEl || !refEl.value) return;
        const clean = sanitizeStep({
          refType: typeEl ? typeEl.value : 'ai',
          refId: refEl.value,
          role: roleEl && roleEl.value.trim() ? roleEl.value.trim() : (typeEl && typeEl.value === 'tool' ? 'Herramienta' : 'Asistencia IA'),
          prompt: ''
        });
        if (!clean) return;
        store.activeDraft.steps.push(clean);
        if (roleEl) roleEl.value = '';
        persistStore(false);
        renderBuilder();
      });
    }

    const saveBtn = getEl('wf-save-btn');
    if (saveBtn) saveBtn.addEventListener('click', saveCurrentDraft);

    const newBtn = getEl('wf-new-btn');
    if (newBtn) {
      newBtn.addEventListener('click', function () {
        setActiveDraft({
          id: 'draft_' + Date.now(),
          title: 'Nuevo flujo personalizado',
          goal: store.wizard.goal,
          desc: '',
          steps: []
        });
      });
    }

    const expMdBtn = getEl('wf-export-md-btn');
    if (expMdBtn) {
      expMdBtn.addEventListener('click', function () {
        const md = buildWorkflowMarkdown(store.activeDraft);
        downloadFile('iatlas_flujo_' + slugify(store.activeDraft.title) + '.md', md, 'text/markdown;charset=utf-8;');
        const api = getApi();
        if (api && api.showToast) api.showToast('Markdown (.md) descargado.');
      });
    }

    const copyMdBtn = getEl('wf-copy-md-btn');
    if (copyMdBtn) {
      copyMdBtn.addEventListener('click', function () {
        copyText(buildWorkflowMarkdown(store.activeDraft), 'Markdown del flujo copiado.');
      });
    }

    const expJsonBtn = getEl('wf-export-json-btn');
    if (expJsonBtn) {
      expJsonBtn.addEventListener('click', function () {
        const payload = {
          app: 'IAtlas',
          version: 'v2.0',
          type: 'workflow',
          exportedAt: new Date().toISOString(),
          workflow: sanitizeWorkflow(store.activeDraft)
        };
        downloadFile('iatlas_flujo_' + slugify(store.activeDraft.title) + '.json', JSON.stringify(payload, null, 2), 'application/json');
        const api = getApi();
        if (api && api.showToast) api.showToast('Flujo JSON descargado.');
      });
    }

    const impJsonBtn = getEl('wf-import-json-btn');
    const impJsonFile = getEl('wf-import-json-file');
    if (impJsonBtn && impJsonFile) {
      impJsonBtn.addEventListener('click', function () {
        impJsonFile.value = '';
        impJsonFile.click();
      });
      impJsonFile.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          const api = getApi();
          try {
            const parsed = JSON.parse(String(reader.result || ''));
            const wfObj = parsed && parsed.workflow ? parsed.workflow : parsed;
            const clean = sanitizeWorkflow(wfObj, 'draft_' + Date.now());
            if (!clean || !clean.steps.length) {
              if (api && api.showToast) api.showToast('JSON invalido o sin pasos reconocibles.');
              return;
            }
            setActiveDraft(clean);
            if (api && api.showToast) api.showToast('Flujo importado: ' + clean.title);
          } catch (_) {
            if (api && api.showToast) api.showToast('No se pudo leer el archivo JSON.');
          }
        };
        reader.readAsText(file);
      });
    }

    const shareBtn = getEl('wf-share-link-btn');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        const hash = encodeStackHash(store.activeDraft);
        const baseUrl = window.location ? (window.location.origin + window.location.pathname) : '';
        const fullUrl = baseUrl + hash;
        copyText(fullUrl, 'Enlace compartible del flujo copiado.');
      });
    }

    const pngBtn = getEl('wf-export-png-btn');
    if (pngBtn) {
      pngBtn.addEventListener('click', function () { exportWorkflowPng(store.activeDraft); });
    }
  }

  window.IATLAS_STACKS = {
    STACK_GOALS: STACK_GOALS,
    STACK_BUDGETS: STACK_BUDGETS,
    STACK_PRIORITIES: STACK_PRIORITIES,
    STACK_TEMPLATES: STACK_TEMPLATES,
    recommendStack: recommendStack,
    getWizardState: function () { return Object.assign({}, store.wizard); },
    setWizardState: setWizardState,
    getActiveDraft: function () { return sanitizeWorkflow(store.activeDraft); },
    setActiveDraft: setActiveDraft,
    getSavedStacks: function () { return store.savedStacks.slice(); },
    saveCurrentDraft: saveCurrentDraft,
    deleteSavedStack: deleteSavedStack,
    loadTemplate: loadTemplate,
    loadWorkflowFromTools: loadWorkflowFromTools,
    buildWorkflowMarkdown: buildWorkflowMarkdown,
    encodeStackHash: encodeStackHash,
    decodeStackHash: decodeStackHash,
    exportWorkflowPng: exportWorkflowPng,
    getCloudData: getCloudData,
    applyCloudData: applyCloudData,
    setSubMode: setSubMode,
    refresh: refresh
  };

  function initStacks() {
    populateGoalSelect();
    populateAddRefSelect();
    bindEvents();
    setSubMode(store.subMode, { skipPersist: true });
    refresh();
    tryLoadSharedHash();
    window.addEventListener('hashchange', function () { tryLoadSharedHash(); });
    window.addEventListener('iatlas:updated', function () { refresh(); });
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initStacks);
  } else {
    initStacks();
  }
})();
