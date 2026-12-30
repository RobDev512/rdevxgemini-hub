/**
 * =========================================================================
 * PROYECTMAPG v2.0 · LÓGICA PRINCIPAL (HUB CENTRAL ROBDEV × G)
 * =========================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'proyectmapg_robdev_v1';
  const DATA = window.PMG_DATA;
  const UIAudio = window.PMG_AUDIO;

  const {
    STATUS_ORDER,
    STATUS_META,
    PRIORITY_META,
    DEFAULT_HUB_TITLE,
    DEFAULT_PROJECTS,
    DEFAULT_VERSIONS_BY_ID = {},
  } = DATA;

  const VERSION_STATUS_META = {
    done: {
      label: 'Completada',
      badgeCls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40',
      dotCls: 'bg-emerald-400',
    },
    in_progress: {
      label: 'En desarrollo',
      badgeCls: 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/45',
      dotCls: 'bg-cyan-400',
    },
    pending: {
      label: 'Pendiente',
      badgeCls: 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40',
      dotCls: 'bg-indigo-400',
    },
  };

  const state = {
    hubTitle: DEFAULT_HUB_TITLE,
    projects: [],
    view: 'kanban',
    treeScope: 'published',
    treeMode: 'list',
    treeShowDeps: true,
    specialFilter: 'none',
    savedFilters: [],
    activityLog: [],
    historyGroup: 'all',
    historySearch: '',
    confirmClearHistoryArmed: false,
    workspaces: [],
    activeWorkspaceId: 'ws_main',
    sharedProfileView: null,
    liveStatusById: {},
    isCheckingLive: false,
    confirmDeleteWsId: null,
    treeCollapsed: {},
    treeSelectedNode: null,
    search: '',
    category: 'all',
    priority: 'all',
    portfolioMode: false,
    soundEnabled: true,
    activeDetailId: null,
    draggedId: null,
    storageMode: 'local',
    hasUnsavedChanges: false,
    confirmDeleteArmed: false,
    confirmResetArmed: false,
  };

  const el = {
    toastContainer: document.getElementById('toast-container'),
    hubTitle: document.getElementById('hub-title'),
    btnNewProject: document.getElementById('btn-new-project'),
    btnSaveChanges: document.getElementById('btn-save-changes'),
    btnSaveLabel: document.getElementById('btn-save-label'),
    unsavedDot: document.getElementById('unsaved-dot'),
    btnPortfolioMode: document.getElementById('btn-portfolio-mode'),
    portfolioIcon: document.getElementById('portfolio-icon'),
    portfolioLabel: document.getElementById('portfolio-label'),
    portfolioBanner: document.getElementById('portfolio-banner'),
    btnExitPortfolio: document.getElementById('btn-exit-portfolio'),
    btnOpenData: document.getElementById('btn-open-data'),
    btnAuth: document.getElementById('rdev-auth-btn'),
    portfolioBannerText: document.getElementById('portfolio-banner-text'),
    btnSoundToggle: document.getElementById('btn-sound-toggle'),

    statPublished: document.getElementById('stat-published'),
    statProgress: document.getElementById('stat-progress'),
    statPending: document.getElementById('stat-pending'),
    statIdeas: document.getElementById('stat-ideas'),
    statGlobalPct: document.getElementById('stat-global-pct'),
    statGlobalBar: document.getElementById('stat-global-bar'),

    viewKanbanBtn: document.getElementById('view-kanban-btn'),
    viewRoadmapBtn: document.getElementById('view-roadmap-btn'),
    viewGridBtn: document.getElementById('view-grid-btn'),
    viewTreeBtn: document.getElementById('view-tree-btn'),
    viewStatsBtn: document.getElementById('view-stats-btn'),
    savedFiltersChips: document.getElementById('saved-filters-chips'),
    btnToggleSaveFilter: document.getElementById('btn-toggle-save-filter'),
    saveFilterForm: document.getElementById('save-filter-form'),
    savedFilterName: document.getElementById('saved-filter-name'),
    btnCancelSaveFilter: document.getElementById('btn-cancel-save-filter'),
    searchInput: document.getElementById('search-input'),
    filterCategory: document.getElementById('filter-category'),
    filterPriority: document.getElementById('filter-priority'),
    viewKanban: document.getElementById('view-kanban'),
    viewRoadmap: document.getElementById('view-roadmap'),
    viewGrid: document.getElementById('view-grid'),
    viewTree: document.getElementById('view-tree'),
    viewStats: document.getElementById('view-stats'),
    workspaceSelect: document.getElementById('workspace-select'),
    btnManageWorkspaces: document.getElementById('btn-manage-workspaces'),
    btnOpenProfile: document.getElementById('btn-open-profile'),
    btnLiveCheck: document.getElementById('btn-live-check'),
    liveStatusDot: document.getElementById('live-status-dot'),
    liveStatusLabel: document.getElementById('live-status-label'),
    sharedProfileBanner: document.getElementById('shared-profile-banner'),
    sharedProfileBannerText: document.getElementById('shared-profile-banner-text'),
    btnExitSharedProfile: document.getElementById('btn-exit-shared-profile'),
    workspaceModal: document.getElementById('workspace-modal'),
    wsCloseX: document.getElementById('ws-close-x'),
    wsList: document.getElementById('ws-list'),
    wsEditForm: document.getElementById('ws-edit-form'),
    wsEditPublic: document.getElementById('ws-edit-public'),
    wsEditName: document.getElementById('ws-edit-name'),
    wsEditAccent: document.getElementById('ws-edit-accent'),
    wsEditDesc: document.getElementById('ws-edit-desc'),
    wsEditHandle: document.getElementById('ws-edit-handle'),
    wsEditRole: document.getElementById('ws-edit-role'),
    wsEditBio: document.getElementById('ws-edit-bio'),
    wsEditWebsite: document.getElementById('ws-edit-website'),
    wsCreateForm: document.getElementById('ws-create-form'),
    wsNewName: document.getElementById('ws-new-name'),
    wsNewTemplate: document.getElementById('ws-new-template'),
    profileModal: document.getElementById('profile-modal'),
    profileCloseX: document.getElementById('profile-close-x'),
    profileModalBody: document.getElementById('profile-modal-body'),
    btnProfileCopyLink: document.getElementById('btn-profile-copy-link'),
    btnProfileExportPng: document.getElementById('btn-profile-export-png'),
    btnProfileLiveCheck: document.getElementById('btn-profile-live-check'),
    btnProfileEdit: document.getElementById('btn-profile-edit'),
    emptyFilterState: document.getElementById('empty-filter-state'),
    btnClearFilters: document.getElementById('btn-clear-filters'),

    detailModal: document.getElementById('detail-modal'),
    detailCloseX: document.getElementById('detail-close-x'),
    detailAccentBar: document.getElementById('detail-accent-bar'),
    detailEmoji: document.getElementById('detail-emoji'),
    detailStatusBadge: document.getElementById('detail-status-badge'),
    detailVersionBadge: document.getElementById('detail-version-badge'),
    detailDateBadge: document.getElementById('detail-date-badge'),
    detailTitle: document.getElementById('detail-title'),
    detailDesc: document.getElementById('detail-desc'),
    detailTags: document.getElementById('detail-tags'),
    detailUrlWrap: document.getElementById('detail-url-wrap'),
    detailUrlLink: document.getElementById('detail-url-link'),
    detailProgressPct: document.getElementById('detail-progress-pct'),
    detailProgressBar: document.getElementById('detail-progress-bar'),
    detailQuickStatus: document.getElementById('detail-quick-status'),
    detailTasksCount: document.getElementById('detail-tasks-count'),
    detailTasksList: document.getElementById('detail-tasks-list'),
    detailAddTaskForm: document.getElementById('detail-add-task-form'),
    detailNewTaskInput: document.getElementById('detail-new-task-input'),
    detailDepsList: document.getElementById('detail-deps-list'),
    detailDependentsWrap: document.getElementById('detail-dependents-wrap'),
    detailDependentsList: document.getElementById('detail-dependents-list'),
    detailDepSelect: document.getElementById('detail-dep-select'),
    detailAddDepBtn: document.getElementById('detail-add-dep-btn'),
    detailMsCount: document.getElementById('detail-ms-count'),
    detailMilestonesList: document.getElementById('detail-milestones-list'),
    detailAddMilestoneForm: document.getElementById('detail-add-milestone-form'),
    detailMsTitle: document.getElementById('detail-ms-title'),
    detailMsDate: document.getElementById('detail-ms-date'),
    detailMsStatus: document.getElementById('detail-ms-status'),
    detailDeleteBtn: document.getElementById('detail-delete-btn'),
    detailEditBtn: document.getElementById('detail-edit-btn'),

    editorModal: document.getElementById('editor-modal'),
    editorCloseX: document.getElementById('editor-close-x'),
    editorHeading: document.getElementById('editor-heading'),
    projectForm: document.getElementById('project-form'),
    formId: document.getElementById('form-id'),
    formEmoji: document.getElementById('form-emoji'),
    btnOpenIconPicker: document.getElementById('btn-open-icon-picker'),
    formIconPreview: document.getElementById('form-icon-preview'),
    iconPickerModal: document.getElementById('icon-picker-modal'),
    iconPickerCloseX: document.getElementById('icon-picker-close-x'),
    iconPickerCount: document.getElementById('icon-picker-count'),
    iconPickerSearch: document.getElementById('icon-picker-search'),
    iconPickerCats: document.getElementById('icon-picker-cats'),
    iconPickerGrid: document.getElementById('icon-picker-grid'),
    iconPickerShowing: document.getElementById('icon-picker-showing'),
    iconPickerLoadMore: document.getElementById('icon-picker-load-more'),
    formTitle: document.getElementById('form-title'),
    formStatus: document.getElementById('form-status'),
    formCategory: document.getElementById('form-category'),
    formVersion: document.getElementById('form-version'),
    formPriority: document.getElementById('form-priority'),
    formDate: document.getElementById('form-date'),
    formDesc: document.getElementById('form-desc'),
    formUrl: document.getElementById('form-url'),
    formTags: document.getElementById('form-tags'),
    formDepsList: document.getElementById('form-deps-list'),
    formProgress: document.getElementById('form-progress'),
    formProgressVal: document.getElementById('form-progress-val'),
    editorCancelBtn: document.getElementById('editor-cancel-btn'),

    dataModal: document.getElementById('data-modal'),
    dataCloseX: document.getElementById('data-close-x'),
    storageStatusPill: document.getElementById('storage-status-pill'),
    btnDownloadDataJs: document.getElementById('btn-download-datajs'),
    btnCopyDataJs: document.getElementById('btn-copy-datajs'),
    btnCopyDataJsLabel: document.getElementById('btn-copy-datajs-label'),
    btnExportJson: document.getElementById('btn-export-json'),
    btnImportJson: document.getElementById('btn-import-json'),
    inputImportJson: document.getElementById('input-import-json'),
    btnCopySummary: document.getElementById('btn-copy-summary'),
    btnResetDefaults: document.getElementById('btn-reset-defaults'),

    versionModal: document.getElementById('version-modal'),
    versionCloseX: document.getElementById('version-close-x'),
    versionModalHeading: document.getElementById('version-modal-heading'),
    versionProjectName: document.getElementById('version-project-name'),
    versionForm: document.getElementById('version-form'),
    versionProjId: document.getElementById('version-proj-id'),
    versionNodeId: document.getElementById('version-node-id'),
    versionInputVer: document.getElementById('version-input-ver'),
    versionInputStatus: document.getElementById('version-input-status'),
    versionInputNotes: document.getElementById('version-input-notes'),
    versionDeleteBtn: document.getElementById('version-delete-btn'),
    versionCancelBtn: document.getElementById('version-cancel-btn'),
  };

  function renderProjIconHtml(val, cls = 'w-5 h-5') {
    if (window.RDEV_ICONS && typeof window.RDEV_ICONS.renderIcon === 'function') {
      return window.RDEV_ICONS.renderIcon(val, cls);
    }
    return escapeHtml(val || '');
  }

  function setEditorIcon(val) {
    const clean = String(val || 'ico:rocket').trim() || 'ico:rocket';
    if (el.formEmoji) el.formEmoji.value = clean;
    if (el.formIconPreview) el.formIconPreview.innerHTML = renderProjIconHtml(clean, 'w-5 h-5 text-cyan-300');
  }

  const iconPickerState = {
    category: 'Todos',
    search: '',
    limit: 120,
  };

  function renderIconPickerCats() {
    if (!el.iconPickerCats || !window.RDEV_ICONS || typeof window.RDEV_ICONS.getGalleryCatalog !== 'function') return;
    const catalog = window.RDEV_ICONS.getGalleryCatalog();
    el.iconPickerCats.innerHTML = catalog.categories
      .map((cat) => {
        const active = iconPickerState.category === cat;
        return `<button type="button" data-icon-cat="${escapeHtml(cat)}" class="px-2.5 py-1 rounded-full text-[11px] font-bold transition border ${active ? 'bg-cyan-500/20 border-cyan-400/55 text-cyan-200' : 'bg-slate-900/80 border-slate-700/70 text-slate-400 hover:text-white'}">${escapeHtml(cat)}</button>`;
      })
      .join('');
  }

  function renderIconPickerGrid(resetLimit = false) {
    if (!el.iconPickerGrid || !window.RDEV_ICONS || typeof window.RDEV_ICONS.getGalleryCatalog !== 'function') return;
    if (resetLimit) iconPickerState.limit = 120;
    const catalog = window.RDEV_ICONS.getGalleryCatalog();
    const q = iconPickerState.search.trim().toLowerCase();
    const currentVal = (el.formEmoji && el.formEmoji.value) || 'ico:rocket';

    const filtered = catalog.items.filter((item) => {
      if (iconPickerState.category === 'Destacados' && !item.featured) return false;
      if (
        iconPickerState.category !== 'Todos' &&
        iconPickerState.category !== 'Destacados' &&
        item.category !== iconPickerState.category
      ) {
        return false;
      }
      if (q && item.searchText.indexOf(q) === -1) return false;
      return true;
    });

    if (el.iconPickerCount) el.iconPickerCount.textContent = `${catalog.total} SVG`;

    const slice = filtered.slice(0, iconPickerState.limit);
    if (!slice.length) {
      el.iconPickerGrid.innerHTML = '<p class="col-span-full py-10 text-center text-xs text-slate-400">No encontramos iconos con esa búsqueda.</p>';
    } else {
      el.iconPickerGrid.innerHTML = slice
        .map((item) => {
          const isSelected = currentVal === item.id;
          return `<button type="button" data-pick-icon="${escapeHtml(item.id)}" title="${escapeHtml(item.name)}" class="aspect-square rounded-xl border flex items-center justify-center transition active:scale-90 ${isSelected ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 ring-1 ring-cyan-400/50' : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-cyan-400/45 hover:text-cyan-200'}">${renderProjIconHtml(item.id, 'w-5 h-5')}</button>`;
        })
        .join('');
    }

    if (el.iconPickerShowing) {
      el.iconPickerShowing.textContent = `Mostrando ${slice.length} de ${filtered.length} iconos`;
    }
    if (el.iconPickerLoadMore) {
      el.iconPickerLoadMore.classList.toggle('hidden', filtered.length <= slice.length);
    }
  }

  function openIconPickerModal() {
    if (!el.iconPickerModal) return;
    iconPickerState.category = 'Todos';
    iconPickerState.search = '';
    iconPickerState.limit = 120;
    if (el.iconPickerSearch) el.iconPickerSearch.value = '';
    renderIconPickerCats();
    renderIconPickerGrid(true);
    el.iconPickerModal.classList.remove('hidden');
    el.iconPickerModal.classList.add('flex');
    setTimeout(() => { if (el.iconPickerSearch) el.iconPickerSearch.focus(); }, 60);
  }

  function closeIconPickerModal() {
    if (!el.iconPickerModal) return;
    el.iconPickerModal.classList.add('hidden');
    el.iconPickerModal.classList.remove('flex');
  }

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getProjectProgress(proj) {
    if (Array.isArray(proj.tasks) && proj.tasks.length > 0) {
      const done = proj.tasks.filter((t) => t.done).length;
      return Math.round((done / proj.tasks.length) * 100);
    }
    if (proj.status === 'published') return 100;
    const p = Number(proj.progress);
    return Number.isFinite(p) ? Math.max(0, Math.min(100, Math.round(p))) : 0;
  }

  function copyTextReliable(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function showToast(message, options = {}) {
    const { actionLabel = null, onAction = null, duration = 3400 } = options;
    const toast = document.createElement('div');
    toast.className =
      'pointer-events-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/80 text-slate-100 text-xs sm:text-sm font-medium shadow-2xl backdrop-blur-md transition-all duration-300 opacity-0 translate-y-2 w-full';

    const span = document.createElement('span');
    span.textContent = message;
    toast.appendChild(span);

    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 font-bold text-xs shrink-0 transition';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        onAction();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    el.toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('opacity-0', 'translate-y-2'));

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  function setUnsavedIndicator(flag) {
    state.hasUnsavedChanges = Boolean(flag);
    if (el.unsavedDot) el.unsavedDot.classList.toggle('hidden', !state.hasUnsavedChanges);
  }

  function detectStorageSupport() {
    try {
      localStorage.setItem('__pmg_test__', '1');
      localStorage.removeItem('__pmg_test__');
      state.storageMode = 'local';
    } catch (_) {
      state.storageMode = 'restricted';
    }
    updateStorageStatusUI();
  }

  function updateStorageStatusUI() {
    if (!el.storageStatusPill) return;
    if (state.storageMode === 'local') {
      el.storageStatusPill.textContent = '🟢 Guardado local automático activo (GitHub Pages / Navegador)';
      el.storageStatusPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-400/35';
    } else {
      el.storageStatusPill.textContent = '🟡 Almacenamiento restringido · Descarga js/data.js para fijar cambios';
      el.storageStatusPill.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-300 border border-amber-400/35';
    }
  }

  function loadState() {
    detectStorageSupport();
    let raw = null;
    try {
      if (state.storageMode === 'local') raw = localStorage.getItem(STORAGE_KEY);
    } catch (_) {}
    if (!raw) {
      try { raw = sessionStorage.getItem(STORAGE_KEY); } catch (_) {}
    }

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed.hubTitle === 'string' && parsed.hubTitle.trim()) state.hubTitle = parsed.hubTitle.trim();
        state.projects = Array.isArray(parsed.projects) && parsed.projects.length ? parsed.projects : cloneDeep(DEFAULT_PROJECTS);
        normalizeBuiltInProjects(state.projects);
        if (['kanban', 'roadmap', 'grid', 'tree', 'stats'].includes(parsed.view)) state.view = parsed.view;
        if (Array.isArray(parsed.savedFilters)) state.savedFilters = sanitizeSavedFilters(parsed.savedFilters);
        if (Array.isArray(parsed.activityLog)) state.activityLog = sanitizeActivityLog(parsed.activityLog);
        seedInitialActivityIfEmpty();
        if (['list', 'diagram'].includes(parsed.treeMode)) state.treeMode = parsed.treeMode;
        if (['published', 'all'].includes(parsed.treeScope)) state.treeScope = parsed.treeScope;
        if (typeof parsed.treeShowDeps === 'boolean') state.treeShowDeps = parsed.treeShowDeps;
        if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
        const healed = ensureWorkspacesLoaded(parsed);
        UIAudio.setEnabled(state.soundEnabled);
        if (healed) saveState(false);
        return;
      } catch (_) {}
    }

    state.hubTitle = DEFAULT_HUB_TITLE;
    state.projects = cloneDeep(DEFAULT_PROJECTS);
    normalizeBuiltInProjects(state.projects);
    seedInitialActivityIfEmpty();
    ensureWorkspacesLoaded(null);
    UIAudio.setEnabled(state.soundEnabled);
  }

  const historyStack = { undo: [], redo: [], lastSnap: null, restoring: false };

  function pushPmgHistory() {
    if (historyStack.restoring || state.portfolioMode) return;
    const cur = JSON.stringify({ hubTitle: state.hubTitle, projects: state.projects });
    if (historyStack.lastSnap && historyStack.lastSnap !== cur) {
      historyStack.undo.push(historyStack.lastSnap);
      if (historyStack.undo.length > 35) historyStack.undo.shift();
      historyStack.redo.length = 0;
    }
    historyStack.lastSnap = cur;
  }

  function applyPmgSnapshot(raw) {
    try {
      const snap = JSON.parse(raw);
      historyStack.restoring = true;
      state.hubTitle = snap.hubTitle || DEFAULT_HUB_TITLE;
      state.projects = Array.isArray(snap.projects) ? snap.projects : [];
      historyStack.lastSnap = raw;
      if (el.hubTitle) el.hubTitle.textContent = state.hubTitle;
      saveState(true);
      renderAll();
    } finally {
      historyStack.restoring = false;
    }
  }

  function undoPmg() {
    if (state.portfolioMode || !historyStack.undo.length) return;
    const cur = JSON.stringify({ hubTitle: state.hubTitle, projects: state.projects });
    historyStack.redo.push(cur);
    applyPmgSnapshot(historyStack.undo.pop());
    UIAudio.click();
    showToast('Cambio deshecho.');
  }

  function redoPmg() {
    if (state.portfolioMode || !historyStack.redo.length) return;
    const cur = JSON.stringify({ hubTitle: state.hubTitle, projects: state.projects });
    historyStack.undo.push(cur);
    applyPmgSnapshot(historyStack.redo.pop());
    UIAudio.click();
    showToast('Cambio rehecho.');
  }

  function buildRootCloudPayload() {
    syncActiveWorkspaceSnapshot();
    const mainWs = state.workspaces.find((w) => w.id === 'ws_main') || state.workspaces[0];
    return {
      hubTitle: (mainWs && mainWs.hubTitle) || state.hubTitle,
      projects: (mainWs && Array.isArray(mainWs.projects)) ? mainWs.projects : state.projects,
      savedFilters: (mainWs && Array.isArray(mainWs.savedFilters)) ? mainWs.savedFilters : state.savedFilters,
      activityLog: (mainWs && Array.isArray(mainWs.activityLog)) ? mainWs.activityLog : state.activityLog,
      workspaces: state.workspaces,
      activeWorkspaceId: state.activeWorkspaceId,
    };
  }

  function saveState(markUnsaved = true) {
    if (state.sharedProfileView) return false;
    syncActiveWorkspaceSnapshot();
    if (markUnsaved) pushPmgHistory();
    else if (!historyStack.lastSnap) {
      historyStack.lastSnap = JSON.stringify({ hubTitle: state.hubTitle, projects: state.projects });
    }
    const rootPayload = buildRootCloudPayload();
    const serialized = JSON.stringify(Object.assign({}, rootPayload, {
      view: state.view,
      treeMode: state.treeMode,
      treeScope: state.treeScope,
      treeShowDeps: state.treeShowDeps,
      soundEnabled: state.soundEnabled,
    }));

    let savedLocal = false;
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
      savedLocal = true;
      state.storageMode = 'local';
    } catch (_) {
      state.storageMode = 'restricted';
    }
    try { sessionStorage.setItem(STORAGE_KEY, serialized); } catch (_) {}

    updateStorageStatusUI();
    if (markUnsaved) {
      setUnsavedIndicator(true);
      if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.scheduleAutoSave === 'function' && window.RDEV_CLOUD.isAdmin()) {
        window.RDEV_CLOUD.scheduleAutoSave(
          'proyectmapg',
          buildRootCloudPayload,
          {
            onStart: () => {
              if (el.btnSaveLabel) el.btnSaveLabel.textContent = '☁️ Sync...';
            },
            onSuccess: () => {
              setUnsavedIndicator(false);
              if (el.btnSaveLabel) {
                el.btnSaveLabel.textContent = '☁️ Guardado';
                setTimeout(() => { el.btnSaveLabel.textContent = 'Guardar'; }, 1800);
              }
            },
            onError: () => {
              if (el.btnSaveLabel) el.btnSaveLabel.textContent = 'Guardar';
            },
          },
          2400
        );
      }
    }
    return savedLocal;
  }

  function buildUpdatedDataJsSource() {
    const exportObj = {
      DEFAULT_HUB_TITLE: state.hubTitle,
      STATUS_ORDER,
      STATUS_META,
      PRIORITY_META,
      DEFAULT_PROJECTS: state.projects,
    };
    return (
      '/**\n' +
      ' * PROYECTMAPG · DATOS BASE Y CATÁLOGO DE PROYECTOS (robdev × G)\n' +
      ' * Generado automáticamente el ' + new Date().toLocaleString('es-MX') + '\n' +
      ' */\n' +
      'window.PMG_DATA = ' + JSON.stringify(exportObj, null, 2) + ';\n'
    );
  }

  function downloadUpdatedDataJs() {
    const src = buildUpdatedDataJsSource();
    const blob = new Blob([src], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'data.js';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setUnsavedIndicator(false);
    UIAudio.save();
    showToast('data.js descargado · Reemplaza js/data.js en tu carpeta y haz push. ✓');
  }

  function copyUpdatedDataJs() {
    const src = buildUpdatedDataJsSource();
    if (copyTextReliable(src)) {
      setUnsavedIndicator(false);
      UIAudio.save();
      showToast('¡Código de js/data.js copiado! Pégalo en tu archivo.');
      if (el.btnCopyDataJsLabel) {
        const prev = el.btnCopyDataJsLabel.textContent;
        el.btnCopyDataJsLabel.textContent = '¡Copiado! ✓';
        setTimeout(() => { el.btnCopyDataJsLabel.textContent = prev; }, 2200);
      }
    } else {
      showToast('No se pudo copiar. Usa el botón de descargar data.js.');
    }
  }

    async function handleManualSaveClick() {
        saveState(false);

        // Si Google Sheets no está configurado, funciona igual que antes
        if (!window.PMG_CLOUD || !window.PMG_CLOUD.isConfigured()) {
        UIAudio.save();
        setUnsavedIndicator(false);
        el.btnSaveLabel.textContent = 'Guardado ✓';
        setTimeout(() => { el.btnSaveLabel.textContent = 'Guardar'; }, 1800);
        showToast('Guardado en tu navegador. Para subirlo a GitHub Pages, descarga js/data.js.', {
            actionLabel: 'Descargar data.js',
            duration: 4800,
            onAction: downloadUpdatedDataJs,
        });
        return;
        }

        // Pedir sesión Admin con el modal unificado si aún no está activa
        if (!isPmgAdmin()) {
          if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.openAuthModal === 'function') {
            window.RDEV_CLOUD.openAuthModal((isAdmin) => syncAdminAccessUI(isAdmin));
          }
          return;
        }

        el.btnSaveLabel.textContent = 'Subiendo...';
        el.btnSaveChanges.disabled = true;

        try {
        const resp = await window.PMG_CLOUD.saveCloudState(buildRootCloudPayload());

        if (resp && resp.ok) {
            setUnsavedIndicator(false);
            UIAudio.save();
            el.btnSaveLabel.textContent = '☁️ Guardado';
            setTimeout(() => { el.btnSaveLabel.textContent = 'Guardar'; }, 2200);
            showToast('☁️ ¡Guardado en Google Sheets! Ya está actualizado para todos.');
        } else {
            if (resp && (resp.authError || /usuario|contraseña|pin/i.test(String(resp.error || '')))) {
              window.PMG_CLOUD.clearSavedPin();
              togglePortfolioMode(true, true);
            }
            el.btnSaveLabel.textContent = 'Guardar';
            showToast('❌ ' + (resp && resp.error ? resp.error : 'No se pudo guardar en la nube.'));
        }
        } catch (err) {
        console.warn('Error guardando en la nube:', err);
        el.btnSaveLabel.textContent = 'Guardar';
        showToast('❌ Error de conexión con Google Sheets.');
        } finally {
        el.btnSaveChanges.disabled = false;
        }
    }

  function exportJSON() {
    const payload = {
      app: 'ProyectMapG',
      version: 'v2.0',
      exportedAt: new Date().toISOString(),
      hubTitle: state.hubTitle,
      projects: state.projects,
      savedFilters: state.savedFilters,
      activityLog: state.activityLog,
      workspaces: state.workspaces,
      activeWorkspaceId: state.activeWorkspaceId,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proyectmapg_robdev_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    UIAudio.save();
    showToast('Respaldo JSON descargado.');
  }

  function importJSONFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target.result || ''));
        const list = Array.isArray(parsed) ? parsed : parsed.projects;
        if (!Array.isArray(list) || !list.length) return showToast('El archivo JSON no contiene proyectos válidos.');
        if (typeof parsed.hubTitle === 'string' && parsed.hubTitle.trim()) {
          state.hubTitle = parsed.hubTitle.trim();
          el.hubTitle.textContent = state.hubTitle;
        }
        state.projects = list;
        if (Array.isArray(parsed.savedFilters)) state.savedFilters = sanitizeSavedFilters(parsed.savedFilters);
        if (Array.isArray(parsed.activityLog)) state.activityLog = sanitizeActivityLog(parsed.activityLog);
        recordActivity('import', 'system', 'Respaldo JSON importado', `${list.length} proyectos cargados`, '');
        saveState(true);
        renderAll();
        closeDataModal();
        UIAudio.save();
        showToast(`¡Se importaron ${list.length} proyectos!`);
      } catch (_) {
        showToast('No se pudo leer el archivo JSON.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function copyRoadmapSummary() {
    const lines = [`🗺️ *${state.hubTitle} · Roadmap robdev × G*`, ''];
    STATUS_ORDER.forEach((st) => {
      const items = state.projects.filter((p) => p.status === st);
      if (!items.length) return;
      const meta = STATUS_META[st];
      lines.push(`${meta.emoji} *${meta.label} (${items.length}):*`);
      items.forEach((p) => {
        const pct = getProjectProgress(p);
        const prefix = p.emoji && !String(p.emoji).startsWith('ico:') ? `${p.emoji} ` : '';
        lines.push(`• ${prefix}*${p.title}* (${p.version || 'v1.0'} · ${pct}%)${p.url ? ` — ${p.url}` : ''}`);
      });
      lines.push('');
    });
    if (copyTextReliable(lines.join('\n').trim())) {
      UIAudio.check();
      showToast('Roadmap copiado listo para WhatsApp o Notas.');
    }
  }

  const MAX_ACTIVITY_LOG = 80;
  const MAX_SAVED_FILTERS = 15;
  const HISTORY_GROUP_META = {
    all: { label: 'Todos', cls: 'grp-system' },
    project: { label: 'Proyecto', cls: 'grp-project' },
    task: { label: 'Tarea', cls: 'grp-task' },
    version: { label: 'Versión', cls: 'grp-version' },
    milestone: { label: 'Hito', cls: 'grp-milestone' },
    dep: { label: 'Dependencia', cls: 'grp-dep' },
    system: { label: 'Sistema', cls: 'grp-system' },
  };

  function sanitizeSavedFilters(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    list.forEach((f) => {
      if (!f || typeof f !== 'object') return;
      const id = String(f.id || '').trim() || ('flt_' + Date.now() + '_' + out.length);
      if (seen.has(id)) return;
      seen.add(id);
      const spec = (f.specialFilter === 'blocked' || f.specialFilter === 'open_milestones') ? f.specialFilter : 'none';
      out.push({
        id,
        name: String(f.name || 'Filtro').trim().slice(0, 32) || 'Filtro',
        search: String(f.search || '').slice(0, 80),
        category: String(f.category || 'all'),
        priority: String(f.priority || 'all'),
        specialFilter: spec,
      });
    });
    return out.slice(0, MAX_SAVED_FILTERS);
  }

  function sanitizeActivityLog(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    list.forEach((ev) => {
      if (!ev || typeof ev !== 'object' || !ev.title) return;
      const id = String(ev.id || '').trim() || ('act_' + out.length);
      if (seen.has(id)) return;
      seen.add(id);
      const grp = HISTORY_GROUP_META[ev.group] ? ev.group : 'system';
      out.push({
        id,
        ts: typeof ev.ts === 'number' ? ev.ts : Date.now(),
        kind: String(ev.kind || 'update'),
        group: grp,
        title: String(ev.title).slice(0, 140),
        detail: String(ev.detail || '').slice(0, 180),
        projectId: String(ev.projectId || ''),
      });
    });
    out.sort((a, b) => b.ts - a.ts);
    return out.slice(0, MAX_ACTIVITY_LOG);
  }

  function seedInitialActivityIfEmpty() {
    if (Array.isArray(state.activityLog) && state.activityLog.length > 0) return;
    const now = Date.now();
    state.activityLog = [
      { id: 'act_seed_v15', ts: now, kind: 'version', group: 'version', title: 'ProyectMapG v1.5 publicado', detail: 'Estadísticas de productividad, historial de cambios y filtros guardados', projectId: 'proj_proyectmapg' },
      { id: 'act_seed_v14', ts: now - 3600000, kind: 'version', group: 'version', title: 'ProyectMapG v1.4 completado', detail: 'Dependencias entre proyectos, hitos clave y exportación PNG HD del árbol', projectId: 'proj_proyectmapg' },
      { id: 'act_seed_ia20', ts: now - 7200000, kind: 'version', group: 'version', title: 'IAtlas v2.0 finalizado', detail: 'Stacks & Flujos exportables y navegación por pestañas', projectId: 'proj_iatlas' },
    ];
  }

  function recordActivity(kind, group, title, detail, projectId) {
    if (!Array.isArray(state.activityLog)) state.activityLog = [];
    const safeGroup = HISTORY_GROUP_META[group] ? group : 'system';
    state.activityLog.unshift({
      id: 'act_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      ts: Date.now(),
      kind: String(kind || 'update'),
      group: safeGroup,
      title: String(title || 'Cambio registrado').slice(0, 140),
      detail: String(detail || '').slice(0, 180),
      projectId: String(projectId || ''),
    });
    if (state.activityLog.length > MAX_ACTIVITY_LOG) {
      state.activityLog = state.activityLog.slice(0, MAX_ACTIVITY_LOG);
    }
  }

  function formatActivityTime(ts) {
    try {
      const d = new Date(ts);
      const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} · ${hh}:${mm}`;
    } catch (_) {
      return 'Reciente';
    }
  }

  function buildAutoFilterName() {
    const parts = [];
    if (state.specialFilter === 'blocked') parts.push('Bloqueados');
    if (state.specialFilter === 'open_milestones') parts.push('Hitos pendientes');
    if (state.category !== 'all') parts.push(state.category);
    if (state.priority !== 'all') parts.push('Prioridad ' + state.priority);
    if (state.search.trim()) parts.push('"' + state.search.trim().slice(0, 16) + '"');
    return (parts.join(' · ') || 'Filtro').slice(0, 32);
  }

  function saveFilterPreset(rawName) {
    const hasCriteria = Boolean(
      state.search.trim() ||
      state.category !== 'all' ||
      state.priority !== 'all' ||
      state.specialFilter !== 'none'
    );
    if (!hasCriteria) return { ok: false, reason: 'empty' };
    const name = String(rawName || '').trim().slice(0, 32) || buildAutoFilterName();
    const preset = {
      id: 'flt_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      name,
      search: state.search,
      category: state.category,
      priority: state.priority,
      specialFilter: state.specialFilter,
    };
    state.savedFilters.unshift(preset);
    if (state.savedFilters.length > MAX_SAVED_FILTERS) {
      state.savedFilters = state.savedFilters.slice(0, MAX_SAVED_FILTERS);
    }
    saveState(true);
    renderSavedFiltersBar();
    return { ok: true, preset };
  }

  function applyFilterPreset(id) {
    const preset = state.savedFilters.find((f) => f.id === id);
    if (!preset) return false;
    state.search = preset.search || '';
    state.category = preset.category || 'all';
    state.priority = preset.priority || 'all';
    state.specialFilter = preset.specialFilter || 'none';
    if (el.searchInput) el.searchInput.value = state.search;
    if (el.filterCategory) el.filterCategory.value = state.category;
    if (el.filterPriority) el.filterPriority.value = state.priority;
    if (state.view === 'stats') state.view = 'kanban';
    renderAll();
    return true;
  }

  // =========================================================================
  // v2.0 · MULTI-ESPACIO, PERFILES PÚBLICOS Y MONITOR DE ESTADO EN VIVO
  // =========================================================================
  const MAX_WORKSPACES = 10;

  function slugifyWs(raw) {
    return String(raw || 'espacio')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'espacio';
  }

  function createDefaultMainWorkspace(projects, savedFilters, activityLog, hubTitle) {
    return {
      id: 'ws_main',
      slug: 'principal',
      name: 'RDev Hub Principal',
      desc: 'Ecosistema principal de apps web e IA en GitHub Pages.',
      accent: '#22d3ee',
      hubTitle: hubTitle || DEFAULT_HUB_TITLE,
      isPublic: true,
      profile: {
        handle: '@RobDev512',
        role: 'Desarrollador Web e IA',
        bio: 'Construyendo utilidades web interactivas, simuladores 3D y herramientas modulares.',
        website: 'https://robdev512.github.io/rdevxgemini-hub/',
      },
      projects: Array.isArray(projects) ? projects : cloneDeep(DEFAULT_PROJECTS),
      savedFilters: Array.isArray(savedFilters) ? savedFilters : [],
      activityLog: Array.isArray(activityLog) ? activityLog : [],
      updatedAt: Date.now(),
    };
  }

  function sanitizeWorkspace(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const prof = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
    return {
      id: String(raw.id).slice(0, 48),
      slug: slugifyWs(raw.slug || raw.name || raw.id),
      name: String(raw.name || 'Espacio').trim().slice(0, 48) || 'Espacio',
      desc: String(raw.desc || '').trim().slice(0, 160),
      accent: /^#[0-9a-fA-F]{6}$/.test(String(raw.accent || '')) ? raw.accent : '#22d3ee',
      hubTitle: String(raw.hubTitle || raw.name || DEFAULT_HUB_TITLE).trim().slice(0, 60) || DEFAULT_HUB_TITLE,
      isPublic: raw.isPublic !== false,
      profile: {
        handle: String(prof.handle || '@RobDev512').trim().slice(0, 40),
        role: String(prof.role || '').trim().slice(0, 60),
        bio: String(prof.bio || '').trim().slice(0, 220),
        website: String(prof.website || '').trim().slice(0, 160),
      },
      projects: Array.isArray(raw.projects) ? raw.projects : [],
      savedFilters: sanitizeSavedFilters(raw.savedFilters),
      activityLog: sanitizeActivityLog(raw.activityLog),
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    };
  }

  function ensureWorkspacesLoaded(parsed) {
    const incoming = parsed && Array.isArray(parsed.workspaces) ? parsed.workspaces : [];
    const list = [];
    const seen = new Set();
    let healed = false;
    incoming.forEach((rawWs) => {
      const clean = sanitizeWorkspace(rawWs);
      if (clean && !seen.has(clean.id) && list.length < MAX_WORKSPACES) {
        seen.add(clean.id);
        list.push(clean);
      }
    });

    if (!list.some((w) => w.id === 'ws_main')) {
      list.unshift(createDefaultMainWorkspace(state.projects, state.savedFilters, state.activityLog, state.hubTitle));
    } else {
      const mainWs = list.find((w) => w.id === 'ws_main');
      if (mainWs) {
        if (!Array.isArray(mainWs.projects) || mainWs.projects.length === 0) {
          mainWs.projects = (parsed && Array.isArray(parsed.projects) && parsed.projects.length) ? parsed.projects : cloneDeep(DEFAULT_PROJECTS);
          mainWs.hubTitle = DEFAULT_HUB_TITLE;
          healed = true;
        }
        normalizeBuiltInProjects(mainWs.projects);
      }
    }

    state.workspaces = list;
    const reqId = parsed && typeof parsed.activeWorkspaceId === 'string' ? parsed.activeWorkspaceId : 'ws_main';
    const active = list.find((w) => w.id === reqId) || list[0];
    state.activeWorkspaceId = active.id;
    state.hubTitle = active.hubTitle || DEFAULT_HUB_TITLE;
    state.projects = Array.isArray(active.projects) ? active.projects : [];
    state.savedFilters = sanitizeSavedFilters(active.savedFilters);
    state.activityLog = sanitizeActivityLog(active.activityLog);
    seedInitialActivityIfEmpty();
    return healed;
  }

  function getActiveWorkspace() {
    return state.workspaces.find((w) => w.id === state.activeWorkspaceId) || state.workspaces[0] || null;
  }

  function syncActiveWorkspaceSnapshot() {
    if (state.sharedProfileView) return;
    const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
    if (!ws) return;
    ws.hubTitle = state.hubTitle;
    ws.projects = state.projects;
    ws.savedFilters = state.savedFilters;
    ws.activityLog = state.activityLog;
    ws.updatedAt = Date.now();
  }

  function switchWorkspace(wsId, opts) {
    if (state.sharedProfileView) return false;
    const target = state.workspaces.find((w) => w.id === wsId || w.slug === wsId);
    if (!target) return false;
    const skipSync = !!(opts && opts.skipSync);
    const markUnsaved = !!(opts && opts.markUnsaved);
    if (!skipSync) syncActiveWorkspaceSnapshot();
    state.activeWorkspaceId = target.id;
    state.hubTitle = target.hubTitle || target.name || DEFAULT_HUB_TITLE;
    state.projects = Array.isArray(target.projects) ? target.projects : [];
    state.savedFilters = sanitizeSavedFilters(target.savedFilters);
    state.activityLog = sanitizeActivityLog(target.activityLog);
    state.search = '';
    state.category = 'all';
    state.priority = 'all';
    state.specialFilter = 'none';
    if (el.hubTitle) el.hubTitle.textContent = state.hubTitle;
    if (el.searchInput) el.searchInput.value = '';
    if (el.filterCategory) el.filterCategory.value = 'all';
    if (el.filterPriority) el.filterPriority.value = 'all';
    state.liveStatusById = {};
    saveState(markUnsaved);
    renderAll();
    renderWorkspaceModal();
    if (typeof fetch === 'function' && state.projects.some((p) => p && p.status === 'published' && p.url)) {
      checkLiveStatus(false);
    }
    return true;
  }

  function buildTemplateProjects(template, wsName) {
    if (template === 'clone') {
      return cloneDeep(state.projects);
    }
    if (template === 'webapp') {
      return [
        { id: 'proj_' + Date.now() + '_1', emoji: 'ico:layout', title: 'Frontend & UI', version: 'v0.1', status: 'in_progress', category: 'Herramienta', priority: 'alta', targetDate: '2027', url: '', description: 'Maquetación responsiva y sistema de diseño de ' + wsName + '.', tags: ['UI', 'Responsive'], progress: 25, tasks: [{ id: 't1', text: 'Definir wireframe principal', done: true }, { id: 't2', text: 'Implementar vistas clave', done: false }] },
        { id: 'proj_' + Date.now() + '_2', emoji: 'ico:rocket', title: 'Publicación y dominio', version: 'v0.1', status: 'pending', category: 'Hub / IA', priority: 'media', targetDate: '2027', url: '', description: 'Despliegue en GitHub Pages o Vercel y monitoreo.', tags: ['Deploy', 'CI/CD'], progress: 0, tasks: [] },
      ];
    }
    if (template === 'study') {
      return [
        { id: 'proj_' + Date.now() + '_1', emoji: 'ico:book-open', title: 'Investigación inicial', version: 'v0.1', status: 'in_progress', category: 'Ingeniería', priority: 'alta', targetDate: '2027', url: '', description: 'Recopilación de fuentes y estado del arte para ' + wsName + '.', tags: ['Estudio', 'Fuentes'], progress: 20, tasks: [] },
        { id: 'proj_' + Date.now() + '_2', emoji: 'ico:file-text', title: 'Entrega final', version: 'v1.0', status: 'pending', category: 'Herramienta', priority: 'alta', targetDate: '2027', url: '', description: 'Redacción final, revisión y presentación.', tags: ['Documento'], progress: 0, tasks: [] },
      ];
    }
    return [];
  }

  function createWorkspace(opts) {
    const cleanName = String((opts && opts.name) || '').trim().slice(0, 48);
    if (!cleanName) return { ok: false, reason: 'name' };
    if (state.workspaces.length >= MAX_WORKSPACES) return { ok: false, reason: 'limit' };
    syncActiveWorkspaceSnapshot();
    const id = 'ws_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const baseSlug = slugifyWs(cleanName);
    const slug = state.workspaces.some((w) => w.slug === baseSlug) ? (baseSlug + '-' + state.workspaces.length) : baseSlug;
    const newWs = sanitizeWorkspace({
      id,
      slug,
      name: cleanName,
      hubTitle: cleanName,
      desc: (opts && opts.desc) || 'Espacio independiente en ProyectMapG v2.0.',
      accent: (opts && opts.accent) || '#38bdf8',
      isPublic: true,
      profile: {
        handle: (getActiveWorkspace() && getActiveWorkspace().profile && getActiveWorkspace().profile.handle) || '@RobDev512',
        role: 'Creador de proyectos',
        bio: '',
        website: '',
      },
      projects: buildTemplateProjects((opts && opts.template) || 'blank', cleanName),
      savedFilters: [],
      activityLog: [{
        id: 'act_ws_' + Date.now(),
        ts: Date.now(),
        kind: 'create',
        group: 'system',
        title: 'Espacio creado: ' + cleanName,
        detail: 'Plantilla: ' + ((opts && opts.template) || 'blank'),
        projectId: '',
      }],
    });
    state.workspaces.push(newWs);
    saveState(true);
    switchWorkspace(newWs.id);
    return { ok: true, workspace: newWs };
  }

  function deleteWorkspace(wsId) {
    if (!wsId || wsId === 'ws_main') return { ok: false, reason: 'protected' };
    const idx = state.workspaces.findIndex((w) => w.id === wsId);
    if (idx === -1) return { ok: false, reason: 'not_found' };
    const wasActive = state.activeWorkspaceId === wsId;
    state.workspaces.splice(idx, 1);
    state.confirmDeleteWsId = null;
    if (wasActive) {
      switchWorkspace('ws_main', { skipSync: true, markUnsaved: true });
    } else {
      saveState(true);
      renderWorkspaceBar();
      renderWorkspaceModal();
    }
    return { ok: true };
  }

  function renderWorkspaceBar() {
    if (el.workspaceSelect) {
      if (state.sharedProfileView) {
        el.workspaceSelect.innerHTML = `<option value="shared">${escapeHtml(state.sharedProfileView.name || 'Perfil compartido')}</option>`;
        el.workspaceSelect.disabled = true;
      } else {
        el.workspaceSelect.disabled = false;
        el.workspaceSelect.innerHTML = state.workspaces.map((w) =>
          `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)} (${(w.projects || []).length})</option>`
        ).join('');
        el.workspaceSelect.value = state.activeWorkspaceId;
      }
    }
    updateLiveHeaderPill();
  }

  function renderWorkspaceModal() {
    if (!el.wsList) return;
    const active = getActiveWorkspace();
    el.wsList.innerHTML = state.workspaces.map((w) => {
      const isAct = w.id === state.activeWorkspaceId;
      const armed = state.confirmDeleteWsId === w.id;
      const delBtn = w.id !== 'ws_main'
        ? `<button type="button" data-ws-del="${escapeHtml(w.id)}" class="px-2.5 py-1 rounded-lg ${armed ? 'bg-rose-500/25 border-rose-400/65 text-rose-200' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'} border text-[11px] font-bold transition">${armed ? 'Confirmar' : 'Borrar'}</button>`
        : '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">Principal</span>';
      return `<div class="pmg-ws-item${isAct ? ' is-active' : ''}">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-3 h-3 rounded-full shrink-0" style="background:${escapeHtml(w.accent || '#22d3ee')};"></span>
          <div class="min-w-0">
            <p class="text-xs font-black text-white truncate">${escapeHtml(w.name)}</p>
            <p class="text-[10px] text-slate-400 truncate">${(w.projects || []).length} proyectos · ${w.isPublic ? 'Público' : 'Privado'}</p>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${isAct ? '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">Activo</span>' : `<button type="button" data-ws-switch="${escapeHtml(w.id)}" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold transition">Abrir</button>`}
          ${delBtn}
        </div>
      </div>`;
    }).join('');

    if (active) {
      if (el.wsEditName) el.wsEditName.value = active.name || '';
      if (el.wsEditDesc) el.wsEditDesc.value = active.desc || '';
      if (el.wsEditAccent) el.wsEditAccent.value = active.accent || '#22d3ee';
      if (el.wsEditPublic) el.wsEditPublic.checked = active.isPublic !== false;
      const prof = active.profile || {};
      if (el.wsEditHandle) el.wsEditHandle.value = prof.handle || '';
      if (el.wsEditRole) el.wsEditRole.value = prof.role || '';
      if (el.wsEditBio) el.wsEditBio.value = prof.bio || '';
      if (el.wsEditWebsite) el.wsEditWebsite.value = prof.website || '';
    }
  }

  function openWorkspaceModal() {
    if (!el.workspaceModal || state.portfolioMode) return;
    state.confirmDeleteWsId = null;
    renderWorkspaceModal();
    el.workspaceModal.classList.remove('hidden');
    el.workspaceModal.classList.add('flex');
  }

  function closeWorkspaceModal() {
    if (!el.workspaceModal) return;
    el.workspaceModal.classList.add('hidden');
    el.workspaceModal.classList.remove('flex');
    state.confirmDeleteWsId = null;
  }

  // --- Codificación Base64URL UTF-8 para Perfil Público (#profile=...) ---
  function utf8ToB64Url(str) {
    let bytes;
    if (typeof TextEncoder !== 'undefined') {
      bytes = new TextEncoder().encode(str);
    } else {
      const enc = unescape(encodeURIComponent(str));
      bytes = new Uint8Array(enc.length);
      for (let i = 0; i < enc.length; i++) bytes[i] = enc.charCodeAt(i);
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function b64UrlToUtf8(b64u) {
    const padded = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const b64 = padded + '='.repeat(padLen);
    let bytes;
    if (typeof atob === 'function') {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = new Uint8Array(Buffer.from(b64, 'base64'));
    }
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    let str = '';
    for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(str));
  }

  function encodePublicProfileHash(wsOverride) {
    const ws = wsOverride || getActiveWorkspace();
    if (!ws) return '';
    const prof = ws.profile || {};
    const topProjects = (ws.projects || []).slice(0, 20).map((p) => ({
      i: p.id,
      t: String(p.title || '').slice(0, 64),
      v: String(p.version || 'v1.0').slice(0, 14),
      s: p.status || 'pending',
      c: String(p.category || 'Herramienta').slice(0, 24),
      u: String(p.url || '').slice(0, 120),
      d: String(p.description || '').slice(0, 160),
    }));
    const payload = {
      n: ws.name,
      a: ws.accent || '#22d3ee',
      ds: ws.desc || '',
      h: prof.handle || '',
      r: prof.role || '',
      b: prof.bio || '',
      w: prof.website || '',
      p: topProjects,
    };
    return '#profile=' + utf8ToB64Url(JSON.stringify(payload));
  }

  function decodePublicProfileHash(hashStr) {
    try {
      const h = String(hashStr || '');
      if (h.indexOf('#profile=') !== 0) return null;
      const raw = h.slice('#profile='.length).split('&')[0];
      if (!raw) return null;
      const data = JSON.parse(b64UrlToUtf8(raw));
      if (!data || typeof data !== 'object' || !Array.isArray(data.p)) return null;
      const projects = data.p.map((item, idx) => ({
        id: String(item.i || ('sh_' + idx)),
        emoji: 'ico:rocket',
        title: String(item.t || 'Proyecto'),
        version: String(item.v || 'v1.0'),
        status: STATUS_ORDER.includes(item.s) ? item.s : 'pending',
        category: String(item.c || 'Herramienta'),
        priority: 'media',
        targetDate: '',
        url: String(item.u || ''),
        description: String(item.d || ''),
        tags: [],
        progress: item.s === 'published' ? 100 : 0,
        tasks: [],
      }));
      return {
        id: 'ws_shared',
        slug: 'compartido',
        name: String(data.n || 'Perfil público'),
        accent: /^#[0-9a-fA-F]{6}$/.test(String(data.a || '')) ? data.a : '#22d3ee',
        desc: String(data.ds || ''),
        isPublic: true,
        profile: {
          handle: String(data.h || ''),
          role: String(data.r || ''),
          bio: String(data.b || ''),
          website: String(data.w || ''),
        },
        projects,
      };
    } catch (_) {
      return null;
    }
  }

  // --- Monitor de Estado en Vivo ---
  function resolveProjectLiveUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    try {
      const base = (window.location && window.location.href) ? window.location.href : 'https://robdev512.github.io/rdevxgemini-hub/apps/proyectmapg/';
      return new URL(u, base).href;
    } catch (_) {
      return '';
    }
  }

  function updateLiveHeaderPill() {
    if (!el.liveStatusDot || !el.liveStatusLabel) return;
    if (state.isCheckingLive) {
      el.liveStatusDot.className = 'pmg-live-dot is-checking';
      el.liveStatusLabel.textContent = 'Verificando...';
      return;
    }
    const entries = Object.values(state.liveStatusById || {});
    if (!entries.length) {
      el.liveStatusDot.className = 'pmg-live-dot';
      el.liveStatusLabel.textContent = 'Estado en vivo';
      return;
    }
    const online = entries.filter((e) => e.state === 'online').length;
    const offline = entries.filter((e) => e.state === 'offline').length;
    if (offline === 0 && online === entries.length) {
      el.liveStatusDot.className = 'pmg-live-dot is-online';
    } else if (online > 0) {
      el.liveStatusDot.className = 'pmg-live-dot is-degraded';
    } else {
      el.liveStatusDot.className = 'pmg-live-dot is-offline';
    }
    el.liveStatusLabel.textContent = `${online}/${entries.length} en línea`;
  }

  function renderLiveDotHtml(proj) {
    if (!proj || !proj.url || !proj.url.trim()) return '';
    const st = state.liveStatusById[proj.id];
    if (!st) return '';
    const cls = st.state === 'online' ? 'is-online' : (st.state === 'offline' ? 'is-offline' : 'is-degraded');
    const txt = st.state === 'online' ? `${st.latencyMs}ms` : (st.state === 'offline' ? 'Caído' : 'Lento');
    return `<span class="pmg-card-live-badge" title="Estado en vivo · ${escapeHtml(txt)}"><span class="pmg-live-dot ${cls}"></span><span>${escapeHtml(txt)}</span></span>`;
  }

  async function probeSingleUrl(url) {
    const start = Date.now();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      const fetchOpts = { method: 'GET', cache: 'no-store' };
      if (controller) fetchOpts.signal = controller.signal;
      const res = await fetch(url, fetchOpts);
      const latencyMs = Math.max(1, Date.now() - start);
      const ok = !res || res.type === 'opaque' || (res.status >= 200 && res.status < 400);
      return {
        state: ok ? (latencyMs > 2500 ? 'degraded' : 'online') : 'offline',
        latencyMs,
        httpStatus: res && typeof res.status === 'number' ? res.status : 0,
        checkedAt: Date.now(),
      };
    } catch (_) {
      try {
        if (controller && controller.signal && controller.signal.aborted) {
          return { state: 'offline', latencyMs: 5000, httpStatus: 0, checkedAt: Date.now() };
        }
        await fetch(url, { method: 'GET', mode: 'no-cors', cache: 'no-store' });
        const latencyMs = Math.max(1, Date.now() - start);
        return { state: latencyMs > 2500 ? 'degraded' : 'online', latencyMs, httpStatus: 0, checkedAt: Date.now() };
      } catch (__) {
        return { state: 'offline', latencyMs: Math.max(1, Date.now() - start), httpStatus: 0, checkedAt: Date.now() };
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function checkLiveStatus(manual) {
    if (state.isCheckingLive) return state.liveStatusById;
    const targets = state.projects.filter((p) => p && p.url && p.url.trim());
    if (!targets.length) {
      if (manual) showToast('No hay proyectos con URL para verificar.');
      return state.liveStatusById;
    }
    state.isCheckingLive = true;
    updateLiveHeaderPill();
    try {
      await Promise.all(targets.map(async (p) => {
        const abs = resolveProjectLiveUrl(p.url);
        if (!abs) return;
        state.liveStatusById[p.id] = await probeSingleUrl(abs);
      }));
    } finally {
      state.isCheckingLive = false;
      updateLiveHeaderPill();
      renderAll();
      if (el.profileModal && !el.profileModal.classList.contains('hidden')) renderProfileModal();
      if (manual) {
        const entries = Object.values(state.liveStatusById);
        const on = entries.filter((e) => e.state === 'online').length;
        showToast(`Estado en vivo actualizado: ${on}/${entries.length} en línea.`);
      }
    }
    return state.liveStatusById;
  }

  function renderProfileModal() {
    if (!el.profileModalBody) return;
    const ws = state.sharedProfileView || getActiveWorkspace();
    if (!ws) return;
    const prof = ws.profile || {};
    const stats = computeProductivityStats();
    const published = state.projects.filter((p) => p.status === 'published');
    const mono = String(ws.name || 'PM').trim().slice(0, 2).toUpperCase();

    el.profileModalBody.innerHTML = `
      <div class="pmg-profile-hero space-y-3">
        <div class="flex items-start gap-3">
          <div class="w-12 h-12 rounded-2xl flex items-center justify-center text-base font-black text-slate-950 shrink-0" style="background:${escapeHtml(ws.accent || '#22d3ee')};">${escapeHtml(mono)}</div>
          <div class="min-w-0 flex-1">
            <h3 class="text-base sm:text-lg font-black text-white truncate">${escapeHtml(ws.name)}</h3>
            <p class="text-xs font-bold text-cyan-300">${escapeHtml(prof.handle || '')}${prof.role ? ' · ' + escapeHtml(prof.role) : ''}</p>
            ${prof.bio ? `<p class="text-xs text-slate-300 mt-1 leading-relaxed">${escapeHtml(prof.bio)}</p>` : ''}
            ${prof.website ? `<a href="${escapeHtml(prof.website)}" target="_blank" rel="noopener noreferrer" class="inline-block text-[11px] font-bold text-emerald-300 hover:underline mt-1">${escapeHtml(prof.website)}</a>` : ''}
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-center">
          <div class="p-2 rounded-xl bg-slate-950/70"><p class="text-[10px] font-bold text-slate-400 uppercase">Publicados</p><p class="text-base font-black text-emerald-300 tabular-nums">${stats.byStatus.published}</p></div>
          <div class="p-2 rounded-xl bg-slate-950/70"><p class="text-[10px] font-bold text-slate-400 uppercase">Total</p><p class="text-base font-black text-white tabular-nums">${stats.total}</p></div>
          <div class="p-2 rounded-xl bg-slate-950/70"><p class="text-[10px] font-bold text-slate-400 uppercase">Avance</p><p class="text-base font-black text-cyan-300 tabular-nums">${stats.globalAvgPct}%</p></div>
        </div>
      </div>

      <div class="space-y-2">
        <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-300">Proyectos publicados (${published.length})</h4>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${published.length ? published.map((p) => `
            <div class="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-bold text-white truncate">${escapeHtml(p.title)}</p>
                <p class="text-[10px] text-cyan-300 font-semibold">${escapeHtml(p.version || 'v1.0')} · ${escapeHtml(p.category || '')}</p>
              </div>
              <div class="flex flex-col items-end gap-1 shrink-0">
                ${renderLiveDotHtml(p)}
                ${p.url ? `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" class="text-[10px] font-bold text-emerald-300 hover:underline">Abrir</a>` : ''}
              </div>
            </div>
          `).join('') : '<p class="text-xs text-slate-500 italic">Aún no hay proyectos publicados en este espacio.</p>'}
        </div>
      </div>
    `;
  }

  function openProfileModal() {
    if (!el.profileModal) return;
    renderProfileModal();
    el.profileModal.classList.remove('hidden');
    el.profileModal.classList.add('flex');
  }

  function closeProfileModal() {
    if (!el.profileModal) return;
    el.profileModal.classList.add('hidden');
    el.profileModal.classList.remove('flex');
  }

  function exportProfilePng() {
    const ws = state.sharedProfileView || getActiveWorkspace();
    if (!ws) return false;
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const stats = computeProductivityStats();
    const prof = ws.profile || {};
    const accent = ws.accent || '#22d3ee';

    const roundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, 1600, 900);
    const glow = ctx.createRadialGradient(260, 160, 30, 260, 160, 560);
    glow.addColorStop(0, 'rgba(34, 211, 238, 0.22)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1600, 900);

    ctx.fillStyle = accent;
    ctx.font = '800 18px Inter, system-ui, sans-serif';
    ctx.fillText('PROYECTMAPG v2.0  ·  PERFIL PÚBLICO', 80, 92);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px Inter, system-ui, sans-serif';
    ctx.fillText(String(ws.name || 'ProyectMapG').slice(0, 36), 80, 158);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText(`${prof.handle || ''}  ${prof.role ? '·  ' + prof.role : ''}`, 80, 200);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 20px Inter, system-ui, sans-serif';
    ctx.fillText(String(prof.bio || ws.desc || '').slice(0, 92), 80, 244);

    // KPIs
    const kpis = [
      { label: 'PUBLICADOS', val: String(stats.byStatus.published), col: '#34d399' },
      { label: 'TOTAL PROYECTOS', val: String(stats.total), col: '#f8fafc' },
      { label: 'AVANCE GLOBAL', val: stats.globalAvgPct + '%', col: '#38bdf8' },
    ];
    kpis.forEach((k, i) => {
      const kx = 80 + i * 320;
      roundRect(kx, 290, 290, 118, 20);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px Inter, system-ui, sans-serif';
      ctx.fillText(k.label, kx + 26, 330);
      ctx.fillStyle = k.col;
      ctx.font = '900 40px Inter, system-ui, sans-serif';
      ctx.fillText(k.val, kx + 26, 382);
    });

    const pub = state.projects.filter((p) => p.status === 'published').slice(0, 6);
    pub.forEach((p, idx) => {
      const c = idx % 3;
      const r = Math.floor(idx / 3);
      const px = 80 + c * 490;
      const py = 460 + r * 165;
      roundRect(px, py, 460, 138, 20);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px Inter, system-ui, sans-serif';
      ctx.fillText(String(p.title || '').slice(0, 30), px + 24, py + 48);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 16px Inter, system-ui, sans-serif';
      ctx.fillText(`${p.version || 'v1.0'}  ·  ${p.category || ''}`, px + 24, py + 82);
      const ls = state.liveStatusById[p.id];
      ctx.fillStyle = ls && ls.state === 'online' ? '#34d399' : '#94a3b8';
      ctx.font = '700 15px Inter, system-ui, sans-serif';
      ctx.fillText(ls ? (ls.state === 'online' ? `En línea · ${ls.latencyMs}ms` : 'Sin respuesta') : 'Publicado', px + 24, py + 114);
    });

    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText('ProyectMapG v2.0 · RDev × Gemini • Hub', 80, 855);

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `proyectmapg_perfil_${slugifyWs(ws.name)}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      UIAudio.save();
      showToast('Tarjeta PNG HD descargada.');
      return dataUrl;
    } catch (_) {
      showToast('No se pudo exportar la tarjeta PNG.');
      return false;
    }
  }

  function tryLoadHashContext() {
    try {
      const h = (window.location && window.location.hash) ? String(window.location.hash) : '';
      if (h.indexOf('#profile=') === 0) {
        const shared = decodePublicProfileHash(h);
        if (shared) {
          state.sharedProfileView = shared;
          state.hubTitle = shared.name;
          state.projects = shared.projects;
          if (el.hubTitle) el.hubTitle.textContent = state.hubTitle;
          if (el.sharedProfileBanner) el.sharedProfileBanner.classList.remove('hidden');
          if (el.sharedProfileBannerText) {
            el.sharedProfileBannerText.textContent = `Perfil público: ${shared.name}${shared.profile.handle ? ' (' + shared.profile.handle + ')' : ''} · Solo lectura`;
          }
          togglePortfolioMode(true, true);
          return true;
        }
      } else if (h.indexOf('#ws=') === 0) {
        const slug = h.slice(4).split('&')[0];
        if (slug) switchWorkspace(slug);
      }
    } catch (_) {}
    return false;
  }

  function deleteFilterPreset(id) {
    const prev = state.savedFilters.length;
    state.savedFilters = state.savedFilters.filter((f) => f.id !== id);
    if (state.savedFilters.length === prev) return false;
    saveState(true);
    renderSavedFiltersBar();
    return true;
  }

  function isPresetActive(f) {
    return (
      (f.search || '') === state.search &&
      (f.category || 'all') === state.category &&
      (f.priority || 'all') === state.priority &&
      (f.specialFilter || 'none') === state.specialFilter
    );
  }

  function renderSavedFiltersBar() {
    document.querySelectorAll('[data-special-filter]').forEach((btn) => {
      const val = btn.getAttribute('data-special-filter');
      const act = state.specialFilter === val;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-pressed', String(act));
    });
    if (!el.savedFiltersChips) return;
    if (!state.savedFilters.length) {
      el.savedFiltersChips.innerHTML = '';
      return;
    }
    el.savedFiltersChips.innerHTML = state.savedFilters.map((f) => {
      const act = isPresetActive(f);
      return `<span class="pmg-filter-chip-wrap${act ? ' is-active' : ''}">
        <button type="button" data-apply-filter="${escapeHtml(f.id)}" class="hover:text-white transition">${escapeHtml(f.name)}</button>
        <button type="button" data-del-filter="${escapeHtml(f.id)}" class="pmg-filter-chip-del" title="Eliminar filtro" aria-label="Eliminar filtro">×</button>
      </span>`;
    }).join('');
  }

  function exportActivityLogJson() {
    const payload = {
      app: 'ProyectMapG',
      version: 'v1.5',
      type: 'activity_log',
      exportedAt: new Date().toISOString(),
      count: state.activityLog.length,
      events: state.activityLog,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proyectmapg_historial_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    UIAudio.save();
    showToast(`Historial exportado (${state.activityLog.length} eventos).`);
  }

  function computeProductivityStats() {
    const list = Array.isArray(state.projects) ? state.projects : [];
    const total = list.length;
    const byStatus = { published: 0, in_progress: 0, pending: 0, ideas: 0 };
    const byPriority = { alta: 0, media: 0, baja: 0 };
    const catMap = new Map();

    let tasksDone = 0;
    let tasksTotal = 0;
    let msDone = 0;
    let msInProgress = 0;
    let msPending = 0;
    let msTotal = 0;
    let verDone = 0;
    let verInProgress = 0;
    let verPending = 0;
    let verTotal = 0;
    let withDeps = 0;
    let blockedCount = 0;
    let readyDepsCount = 0;
    let sumPct = 0;
    const upcomingMs = [];

    list.forEach((p) => {
      if (byStatus[p.status] !== undefined) byStatus[p.status] += 1;
      const pri = byPriority[p.priority] !== undefined ? p.priority : 'media';
      byPriority[pri] += 1;
      const pct = getProjectProgress(p);
      sumPct += pct;

      const cat = p.category || 'Otro';
      const cEntry = catMap.get(cat) || { category: cat, total: 0, published: 0, sumPct: 0 };
      cEntry.total += 1;
      if (p.status === 'published') cEntry.published += 1;
      cEntry.sumPct += pct;
      catMap.set(cat, cEntry);

      if (Array.isArray(p.tasks)) {
        tasksTotal += p.tasks.length;
        tasksDone += p.tasks.filter((t) => t.done).length;
      }

      getProjectMilestones(p).forEach((m) => {
        msTotal += 1;
        if (m.status === 'done') msDone += 1;
        else if (m.status === 'in_progress') {
          msInProgress += 1;
          upcomingMs.push({ projectId: p.id, projectTitle: p.title, title: m.title, date: m.date, status: m.status });
        } else {
          msPending += 1;
          upcomingMs.push({ projectId: p.id, projectTitle: p.title, title: m.title, date: m.date, status: m.status });
        }
      });

      getProjectVersions(p).forEach((v) => {
        verTotal += 1;
        if (v.status === 'done') verDone += 1;
        else if (v.status === 'in_progress') verInProgress += 1;
        else verPending += 1;
      });

      const deps = getProjectDependencies(p);
      if (deps.length > 0) {
        withDeps += 1;
        const unmet = deps.filter((d) => d.status !== 'published');
        if (unmet.length > 0) blockedCount += 1;
        else readyDepsCount += 1;
      }
    });

    upcomingMs.sort((a, b) => (a.status === 'in_progress' ? -1 : 1) - (b.status === 'in_progress' ? -1 : 1));

    const categories = Array.from(catMap.values())
      .map((c) => ({
        category: c.category,
        total: c.total,
        published: c.published,
        avgPct: c.total ? Math.round(c.sumPct / c.total) : 0,
      }))
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category, 'es'));

    const safePct = (n, d) => (d > 0 ? Math.round((n / d) * 100) : 0);

    return {
      total,
      globalAvgPct: safePct(sumPct, total),
      publishRatePct: safePct(byStatus.published, total),
      byStatus,
      byPriority,
      tasks: { done: tasksDone, total: tasksTotal, pct: safePct(tasksDone, tasksTotal) },
      milestones: { done: msDone, inProgress: msInProgress, pending: msPending, total: msTotal, pct: safePct(msDone, msTotal) },
      versions: { done: verDone, inProgress: verInProgress, pending: verPending, total: verTotal, pct: safePct(verDone, verTotal) },
      deps: { withDeps, blockedCount, readyDepsCount },
      categories,
      upcomingMilestones: upcomingMs.slice(0, 8),
    };
  }

  function renderHistoryRowsHtml() {
    const q = state.historySearch.trim().toLowerCase();
    const filtered = state.activityLog.filter((ev) => {
      if (state.historyGroup !== 'all') {
        if (state.historyGroup === 'meta') {
          if (ev.group !== 'milestone' && ev.group !== 'dep') return false;
        } else if (ev.group !== state.historyGroup) return false;
      }
      if (q) {
        const hay = `${ev.title} ${ev.detail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      return '<p class="text-xs text-slate-500 italic py-6 text-center">No hay eventos registrados con este filtro.</p>';
    }

    return filtered.map((ev) => {
      const gm = HISTORY_GROUP_META[ev.group] || HISTORY_GROUP_META.system;
      const openBtn = ev.projectId && state.projects.some((p) => p.id === ev.projectId)
        ? `<button type="button" data-open-detail="${escapeHtml(ev.projectId)}" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-cyan-200 text-[10px] font-bold transition shrink-0">Ver</button>`
        : '';
      return `<article class="pmg-history-row">
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="pmg-history-badge ${gm.cls}">${escapeHtml(gm.label)}</span>
            <span class="text-[10px] text-slate-400 tabular-nums">${escapeHtml(formatActivityTime(ev.ts))}</span>
          </div>
          <p class="text-xs font-bold text-slate-100 break-words">${escapeHtml(ev.title)}</p>
          ${ev.detail ? `<p class="text-[11px] text-slate-400 break-words">${escapeHtml(ev.detail)}</p>` : ''}
        </div>
        ${openBtn}
      </article>`;
    }).join('');
  }

  function renderStatsView() {
    if (!el.viewStats) return;
    const s = computeProductivityStats();

    // Donut SVG de distribución por fase
    const r = 46;
    const circ = 2 * Math.PI * r;
    const segDefs = [
      { key: 'published', label: 'Publicados', color: '#34d399', count: s.byStatus.published },
      { key: 'in_progress', label: 'En Desarrollo', color: '#22d3ee', count: s.byStatus.in_progress },
      { key: 'pending', label: 'Pendientes', color: '#818cf8', count: s.byStatus.pending },
      { key: 'ideas', label: 'Ideas', color: '#e879f9', count: s.byStatus.ideas },
    ];
    let offset = 0;
    const donutArcs = segDefs.map((seg) => {
      if (!s.total || !seg.count) return '';
      const dash = (seg.count / s.total) * circ;
      const svg = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${seg.color}" stroke-width="14" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt" />`;
      offset += dash;
      return svg;
    }).join('');

    const grpChips = [
      { id: 'all', label: 'Todos (' + state.activityLog.length + ')' },
      { id: 'project', label: 'Proyectos' },
      { id: 'task', label: 'Tareas' },
      { id: 'version', label: 'Versiones' },
      { id: 'meta', label: 'Hitos y Deps' },
    ];

    el.viewStats.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="pmg-stats-card space-y-2">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">Tasa de publicación</p>
          <p class="text-2xl font-black text-white tabular-nums">${s.publishRatePct}% <span class="text-xs font-semibold text-slate-400">(${s.byStatus.published}/${s.total})</span></p>
          <div class="pmg-cat-bar-track"><div class="pmg-cat-bar-fill" style="width:${s.publishRatePct}%;"></div></div>
        </div>
        <div class="pmg-stats-card space-y-2">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">Tareas completadas</p>
          <p class="text-2xl font-black text-white tabular-nums">${s.tasks.pct}% <span class="text-xs font-semibold text-slate-400">(${s.tasks.done}/${s.tasks.total})</span></p>
          <div class="pmg-cat-bar-track"><div class="pmg-cat-bar-fill" style="width:${s.tasks.pct}%;"></div></div>
        </div>
        <div class="pmg-stats-card space-y-2">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Hitos cumplidos</p>
          <p class="text-2xl font-black text-white tabular-nums">${s.milestones.pct}% <span class="text-xs font-semibold text-slate-400">(${s.milestones.done}/${s.milestones.total})</span></p>
          <div class="pmg-cat-bar-track"><div class="pmg-cat-bar-fill" style="width:${s.milestones.pct}%;"></div></div>
        </div>
        <div class="pmg-stats-card space-y-2">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-indigo-300">Versiones del árbol</p>
          <p class="text-2xl font-black text-white tabular-nums">${s.versions.pct}% <span class="text-xs font-semibold text-slate-400">(${s.versions.done}/${s.versions.total})</span></p>
          <div class="pmg-cat-bar-track"><div class="pmg-cat-bar-fill" style="width:${s.versions.pct}%;"></div></div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="pmg-stats-card space-y-3">
          <h2 class="text-sm font-black text-white">Distribución por fase</h2>
          <div class="pmg-donut-wrap">
            <svg width="120" height="120" viewBox="0 0 120 120" class="shrink-0 -rotate-90" aria-hidden="true">
              <circle cx="60" cy="60" r="${r}" fill="none" stroke="rgba(51,65,85,0.55)" stroke-width="14" />
              ${donutArcs}
              <text x="60" y="64" text-anchor="middle" fill="#f8fafc" font-size="18" font-weight="900" transform="rotate(90 60 60)">${s.total}</text>
            </svg>
            <div class="flex-1 min-w-[160px] space-y-2">
              ${segDefs.map((seg) => {
                const pct = s.total ? Math.round((seg.count / s.total) * 100) : 0;
                return `<div class="flex items-center justify-between text-xs gap-3">
                  <span class="inline-flex items-center gap-2 text-slate-200 font-semibold">
                    <span class="w-2.5 h-2.5 rounded-full" style="background:${seg.color};"></span>${seg.label}
                  </span>
                  <span class="font-bold text-slate-300 tabular-nums">${seg.count} · ${pct}%</span>
                </div>`;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="pmg-stats-card space-y-3">
          <h2 class="text-sm font-black text-white">Productividad por categoría</h2>
          <div class="space-y-2.5">
            ${s.categories.map((c) => `
              <div class="space-y-1">
                <div class="flex items-center justify-between text-xs gap-2">
                  <span class="font-bold text-slate-200">${escapeHtml(c.category)}</span>
                  <span class="text-slate-400 tabular-nums">${c.published}/${c.total} pub. · <strong class="text-cyan-300">${c.avgPct}%</strong></span>
                </div>
                <div class="pmg-cat-bar-track"><div class="pmg-cat-bar-fill" style="width:${c.avgPct}%;"></div></div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="pmg-stats-card space-y-3">
          <h2 class="text-sm font-black text-white">Prioridades y salud de dependencias</h2>
          <div class="grid grid-cols-3 gap-2">
            <div class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-center">
              <p class="text-[10px] font-bold text-rose-300 uppercase">Alta</p>
              <p class="text-lg font-black text-white tabular-nums">${s.byPriority.alta}</p>
            </div>
            <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-center">
              <p class="text-[10px] font-bold text-amber-300 uppercase">Media</p>
              <p class="text-lg font-black text-white tabular-nums">${s.byPriority.media}</p>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/70 text-center">
              <p class="text-[10px] font-bold text-slate-300 uppercase">Baja</p>
              <p class="text-lg font-black text-white tabular-nums">${s.byPriority.baja}</p>
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2 pt-1">
            <div class="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 text-center">
              <p class="text-[10px] font-bold text-violet-300 uppercase">Con deps.</p>
              <p class="text-base font-black text-white tabular-nums">${s.deps.withDeps}</p>
            </div>
            <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-center">
              <p class="text-[10px] font-bold text-amber-200 uppercase">Bloqueados</p>
              <p class="text-base font-black text-white tabular-nums">${s.deps.blockedCount}</p>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-center">
              <p class="text-[10px] font-bold text-emerald-200 uppercase">Listos</p>
              <p class="text-base font-black text-white tabular-nums">${s.deps.readyDepsCount}</p>
            </div>
          </div>
        </div>

        <div class="pmg-stats-card space-y-3">
          <h2 class="text-sm font-black text-white">Próximos hitos clave</h2>
          ${s.upcomingMilestones.length ? `<div class="space-y-2">
            ${s.upcomingMilestones.map((m) => `
              <button type="button" data-open-detail="${escapeHtml(m.projectId)}" class="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/75 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-400/45 transition">
                <div class="min-w-0">
                  <p class="text-xs font-bold text-slate-100 truncate">${escapeHtml(m.title)}</p>
                  <p class="text-[10px] text-slate-400 truncate">${escapeHtml(m.projectTitle)}</p>
                </div>
                <span class="pmg-ms-chip${m.status === 'in_progress' ? ' is-in_progress' : ''} shrink-0">${SVG_FLAG_XS}<span>${escapeHtml(m.date || 'Sin fecha')}</span></span>
              </button>
            `).join('')}
          </div>` : '<p class="text-xs text-slate-500 italic py-4">Todos los hitos registrados están completados.</p>'}
        </div>
      </div>

      <div class="pmg-stats-card space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-black text-white">Historial automático de cambios</h2>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="stats-history-export" class="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-bold transition">Exportar JSON</button>
            <button type="button" id="stats-history-clear" class="edit-only px-2.5 py-1.5 rounded-lg ${state.confirmClearHistoryArmed ? 'bg-rose-500/25 border-rose-400/60 text-rose-200' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'} border text-[11px] font-bold transition">${state.confirmClearHistoryArmed ? 'Confirmar limpieza' : 'Limpiar historial'}</button>
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1.5">
            ${grpChips.map((c) => `<button type="button" data-history-group="${c.id}" class="pmg-filter-pill${state.historyGroup === c.id ? ' is-active' : ''}">${escapeHtml(c.label)}</button>`).join('')}
          </div>
          <input id="stats-history-search" type="search" value="${escapeHtml(state.historySearch)}" placeholder="Buscar cambio..." autocomplete="off" class="px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 outline-none text-xs text-white placeholder:text-slate-500 w-full sm:w-52" />
        </div>
        <div id="stats-history-list" class="pmg-history-list custom-scroll">
          ${renderHistoryRowsHtml()}
        </div>
      </div>
    `;
  }

  function getFilteredProjects() {
    const q = state.search.trim().toLowerCase();
    return state.projects.filter((p) => {
      if (state.specialFilter === 'blocked' && getUnmetDependencies(p).length === 0) return false;
      if (state.specialFilter === 'open_milestones' && !getProjectMilestones(p).some((m) => m.status !== 'done')) return false;
      if (state.category !== 'all' && p.category !== state.category) return false;
      if (state.priority !== 'all' && p.priority !== state.priority) return false;
      if (q) {
        const text = [p.title, p.description, p.category, p.version, ...(Array.isArray(p.tags) ? p.tags : [])].join(' ').toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }

  function renderStats() {
    const counts = { published: 0, in_progress: 0, pending: 0, ideas: 0 };
    let sumPct = 0;
    state.projects.forEach((p) => {
      if (counts[p.status] !== undefined) counts[p.status]++;
      sumPct += getProjectProgress(p);
    });
    el.statPublished.textContent = counts.published;
    el.statProgress.textContent = counts.in_progress;
    el.statPending.textContent = counts.pending;
    el.statIdeas.textContent = counts.ideas;
    const globalPct = state.projects.length ? Math.round(sumPct / state.projects.length) : 0;
    el.statGlobalPct.textContent = `${globalPct}%`;
    el.statGlobalBar.style.width = `${globalPct}%`;
  }

  function renderTagsHtml(tags, limit = 3) {
    if (!Array.isArray(tags) || !tags.length) return '';
    const slice = tags.slice(0, limit);
    const extra = tags.length > limit ? `<span class="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-800/80 text-slate-400">+${tags.length - limit}</span>` : '';
    return slice.map((t) => `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-300 border border-slate-700/60">${escapeHtml(t)}</span>`).join('') + extra;
  }

  const SVG_LINK_XS = '<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
  const SVG_FLAG_XS = '<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>';
  const SVG_EXPORT_XS = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

  const MILESTONE_STATUS_META = {
    pending: { label: 'Pendiente', cls: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200', dot: '#818cf8' },
    in_progress: { label: 'En curso', cls: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200', dot: '#22d3ee' },
    done: { label: 'Listo', cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200', dot: '#34d399' },
  };

  function sanitizeDependsOn(proj, allProjects) {
    const raw = proj && Array.isArray(proj.dependsOn) ? proj.dependsOn : [];
    const validIds = new Set((allProjects || []).map((p) => p && p.id).filter(Boolean));
    const seen = new Set();
    const out = [];
    raw.forEach((id) => {
      if (id && id !== proj.id && validIds.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    });
    return out;
  }

  function getProjectDependencies(proj) {
    const ids = sanitizeDependsOn(proj, state.projects);
    return ids.map((id) => state.projects.find((p) => p.id === id)).filter(Boolean);
  }

  function getProjectDependents(proj) {
    if (!proj || !proj.id) return [];
    return state.projects.filter((p) => p && p.id !== proj.id && Array.isArray(p.dependsOn) && p.dependsOn.includes(proj.id));
  }

  function getUnmetDependencies(proj) {
    return getProjectDependencies(proj).filter((dep) => dep.status !== 'published');
  }

  function hasDependencyCycle(projId, targetDepId, projectList) {
    if (!projId || !targetDepId) return false;
    if (projId === targetDepId) return true;
    const list = Array.isArray(projectList) ? projectList : state.projects;
    const byId = new Map(list.map((p) => [p.id, p]));
    const visited = new Set();
    const stack = [targetDepId];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (cur === projId) return true;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const node = byId.get(cur);
      if (node && Array.isArray(node.dependsOn)) {
        node.dependsOn.forEach((d) => { if (!visited.has(d)) stack.push(d); });
      }
    }
    return false;
  }

  function addProjectDependency(projId, depId) {
    const proj = state.projects.find((p) => p.id === projId);
    const dep = state.projects.find((p) => p.id === depId);
    if (!proj || !dep || proj.id === dep.id) return { ok: false, reason: 'invalid' };
    if (!Array.isArray(proj.dependsOn)) proj.dependsOn = [];
    if (proj.dependsOn.includes(dep.id)) return { ok: false, reason: 'duplicate' };
    if (hasDependencyCycle(proj.id, dep.id, state.projects)) return { ok: false, reason: 'cycle' };
    proj.dependsOn.push(dep.id);
    saveState(true);
    return { ok: true };
  }

  function removeProjectDependency(projId, depId) {
    const proj = state.projects.find((p) => p.id === projId);
    if (!proj || !Array.isArray(proj.dependsOn)) return false;
    const prev = proj.dependsOn.length;
    proj.dependsOn = proj.dependsOn.filter((id) => id !== depId);
    if (proj.dependsOn.length === prev) return false;
    saveState(true);
    return true;
  }

  function getProjectMilestones(proj) {
    return proj && Array.isArray(proj.milestones) ? proj.milestones : [];
  }

  function getMilestoneStats(proj) {
    const list = getProjectMilestones(proj);
    let done = 0;
    let inProgress = 0;
    let pending = 0;
    list.forEach((m) => {
      if (m.status === 'done') done += 1;
      else if (m.status === 'in_progress') inProgress += 1;
      else pending += 1;
    });
    return { total: list.length, done, inProgress, pending };
  }

  function addProjectMilestone(projId, title, date, status) {
    const proj = state.projects.find((p) => p.id === projId);
    const cleanTitle = String(title || '').trim().slice(0, 140);
    if (!proj || !cleanTitle) return null;
    if (!Array.isArray(proj.milestones)) proj.milestones = [];
    const safeStatus = MILESTONE_STATUS_META[status] ? status : 'pending';
    const ms = {
      id: 'ms_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      title: cleanTitle,
      date: String(date || '').trim().slice(0, 24) || 'Sin fecha',
      status: safeStatus,
    };
    proj.milestones.push(ms);
    saveState(true);
    return ms;
  }

  function cycleMilestoneStatus(projId, msId) {
    const proj = state.projects.find((p) => p.id === projId);
    const ms = proj && Array.isArray(proj.milestones) ? proj.milestones.find((m) => m.id === msId) : null;
    if (!ms) return null;
    const order = ['pending', 'in_progress', 'done'];
    const idx = order.indexOf(ms.status);
    ms.status = order[(idx + 1) % order.length];
    saveState(true);
    return ms.status;
  }

  function removeProjectMilestone(projId, msId) {
    const proj = state.projects.find((p) => p.id === projId);
    if (!proj || !Array.isArray(proj.milestones)) return false;
    const prev = proj.milestones.length;
    proj.milestones = proj.milestones.filter((m) => m.id !== msId);
    if (proj.milestones.length === prev) return false;
    saveState(true);
    return true;
  }

  function renderProjectMetaBadges(proj) {
    const deps = getProjectDependencies(proj);
    const unmet = deps.filter((d) => d.status !== 'published');
    const ms = getMilestoneStats(proj);
    const parts = [];
    const liveHtml = renderLiveDotHtml(proj);
    if (liveHtml) parts.push(liveHtml);
    if (deps.length > 0) {
      if (unmet.length > 0) {
        parts.push(`<span class="pmg-dep-chip is-blocked" title="Dependencias pendientes: ${escapeHtml(unmet.map((u) => u.title).join(', '))}">${SVG_LINK_XS}<span>Bloqueado (${unmet.length})</span></span>`);
      } else {
        parts.push(`<span class="pmg-dep-chip is-ready" title="Todas las dependencias publicadas">${SVG_LINK_XS}<span>${deps.length} ${deps.length === 1 ? 'dep.' : 'deps.'} listas</span></span>`);
      }
    }
    if (ms.total > 0) {
      const doneCls = ms.done === ms.total ? ' is-done' : (ms.inProgress > 0 ? ' is-in_progress' : '');
      parts.push(`<span class="pmg-ms-chip${doneCls}" title="Hitos completados">${SVG_FLAG_XS}<span>${ms.done}/${ms.total} hitos</span></span>`);
    }
    return parts.length ? `<div class="flex flex-wrap gap-1">${parts.join('')}</div>` : '';
  }

  function renderDetailDeps(proj) {
    if (!el.detailDepsList) return;
    const deps = getProjectDependencies(proj);
    if (!deps.length) {
      el.detailDepsList.innerHTML = '<span class="text-xs text-slate-500 italic">Sin dependencias vinculadas.</span>';
    } else {
      el.detailDepsList.innerHTML = deps.map((d) => {
        const isReady = d.status === 'published';
        const cls = isReady ? 'is-ready' : 'is-blocked';
        const rmBtn = !state.portfolioMode
          ? `<button type="button" data-remove-dep="${escapeHtml(d.id)}" class="edit-only ml-0.5 hover:text-rose-300 transition" title="Quitar dependencia">✕</button>`
          : '';
        return `<span class="pmg-dep-chip ${cls}">
          <button type="button" data-jump-project="${escapeHtml(d.id)}" class="inline-flex items-center gap-1 hover:underline text-left">
            ${SVG_LINK_XS}<span>${escapeHtml(d.title)}</span>
          </button>
          ${rmBtn}
        </span>`;
      }).join('');
    }

    const dependents = getProjectDependents(proj);
    if (el.detailDependentsWrap && el.detailDependentsList) {
      el.detailDependentsWrap.classList.toggle('hidden', dependents.length === 0);
      el.detailDependentsList.innerHTML = dependents.map((d) =>
        `<button type="button" data-jump-project="${escapeHtml(d.id)}" class="pmg-dep-chip">${SVG_LINK_XS}<span>${escapeHtml(d.title)}</span></button>`
      ).join('');
    }

    if (el.detailDepSelect) {
      const current = new Set(Array.isArray(proj.dependsOn) ? proj.dependsOn : []);
      const options = state.projects.filter((cand) =>
        cand.id !== proj.id &&
        !current.has(cand.id) &&
        !hasDependencyCycle(proj.id, cand.id, state.projects)
      );
      if (!options.length) {
        el.detailDepSelect.innerHTML = '<option value="">No hay proyectos disponibles</option>';
        if (el.detailAddDepBtn) el.detailAddDepBtn.disabled = true;
      } else {
        el.detailDepSelect.innerHTML = options.map((cand) =>
          `<option value="${escapeHtml(cand.id)}">${escapeHtml(cand.title)} (${escapeHtml(cand.version || 'v1.0')})</option>`
        ).join('');
        if (el.detailAddDepBtn) el.detailAddDepBtn.disabled = false;
      }
    }
  }

  function renderDetailMilestones(proj) {
    if (!el.detailMilestonesList) return;
    const list = getProjectMilestones(proj);
    const stats = getMilestoneStats(proj);
    if (el.detailMsCount) el.detailMsCount.textContent = `${stats.done}/${stats.total}`;
    if (!list.length) {
      el.detailMilestonesList.innerHTML = '<p class="text-xs text-slate-500 italic py-0.5">Aún no hay hitos clave registrados.</p>';
      return;
    }
    el.detailMilestonesList.innerHTML = list.map((m) => {
      const meta = MILESTONE_STATUS_META[m.status] || MILESTONE_STATUS_META.pending;
      const statusBtn = state.portfolioMode
        ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.cls} shrink-0">${meta.label}</span>`
        : `<button type="button" data-cycle-ms="${escapeHtml(m.id)}" class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.cls} hover:brightness-125 transition shrink-0" title="Clic para cambiar estado">${meta.label}</button>`;
      const delBtn = !state.portfolioMode
        ? `<button type="button" data-del-ms="${escapeHtml(m.id)}" class="edit-only p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition shrink-0" title="Eliminar hito">✕</button>`
        : '';
      return `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800/80">
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold ${m.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-100'} break-words">${escapeHtml(m.title)}</p>
          <p class="text-[10px] text-slate-400 mt-0.5">${escapeHtml(m.date || 'Sin fecha')}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">${statusBtn}${delBtn}</div>
      </div>`;
    }).join('');
  }

  function renderFormDeps(proj) {
    if (!el.formDepsList) return;
    const currentId = proj ? proj.id : '';
    const selected = new Set(proj && Array.isArray(proj.dependsOn) ? proj.dependsOn : []);
    const candidates = state.projects.filter((p) => p.id !== currentId);
    if (!candidates.length) {
      el.formDepsList.innerHTML = '<span class="text-[11px] text-slate-500 italic">No hay otros proyectos disponibles.</span>';
      return;
    }
    el.formDepsList.innerHTML = candidates.map((cand) => {
      const wouldCycle = Boolean(currentId && hasDependencyCycle(currentId, cand.id, state.projects));
      const checked = selected.has(cand.id);
      return `<label class="pmg-form-dep-pill${wouldCycle && !checked ? ' is-disabled' : ''}" title="${wouldCycle && !checked ? 'No disponible: crearía un ciclo' : escapeHtml(cand.title)}">
        <input type="checkbox" data-form-dep="${escapeHtml(cand.id)}" ${checked ? 'checked' : ''} ${wouldCycle && !checked ? 'disabled' : ''} />
        <span>${escapeHtml(cand.title.split('·')[0].trim())}</span>
      </label>`;
    }).join('');
  }

  function renderProjectCardHtml(proj, draggable = false) {
    const pct = getProjectProgress(proj);
    const pMeta = PRIORITY_META[proj.priority] || PRIORITY_META.media;
    const sMeta = STATUS_META[proj.status] || STATUS_META.pending;
    const tasksTotal = Array.isArray(proj.tasks) ? proj.tasks.length : 0;
    const tasksDone = tasksTotal ? proj.tasks.filter((t) => t.done).length : 0;
    const openLinkHtml = proj.url
      ? `<a href="${escapeHtml(proj.url)}" target="_blank" rel="noopener noreferrer" data-stop-card="true" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[10px] font-extrabold transition shrink-0">🌐 Abrir</a>`
      : '';
    const dragAttr = draggable && !state.portfolioMode ? 'draggable="true"' : '';

    return `
      <article ${dragAttr} data-project-id="${escapeHtml(proj.id)}" class="kanban-card group cursor-pointer p-3.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800/95 border border-slate-800/90 hover:border-cyan-400/45 shadow-lg flex flex-col gap-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-center text-cyan-300 shrink-0">${renderProjIconHtml(proj.emoji, 'w-5 h-5')}</span>
            <div class="min-w-0">
              <h3 class="text-xs sm:text-sm font-extrabold text-white group-hover:text-cyan-200 transition leading-snug truncate">${escapeHtml(proj.title)}</h3>
              <div class="flex items-center gap-1.5 mt-0.5">
                <span class="text-[10px] font-bold text-cyan-300/90">${escapeHtml(proj.version || 'v1.0')}</span>
                <span class="text-slate-600">·</span>
                <span class="text-[10px] text-slate-400 truncate">${escapeHtml(proj.category || 'Herramienta')}</span>
              </div>
            </div>
          </div>
          ${openLinkHtml}
        </div>
        <p class="text-[11px] text-slate-400 leading-relaxed line-clamp-2">${escapeHtml(proj.description || '')}</p>
        <div class="flex flex-wrap gap-1">${renderTagsHtml(proj.tags, 3)}</div>
        ${renderProjectMetaBadges(proj)}
        <div class="space-y-1 pt-0.5">
          <div class="flex items-center justify-between text-[10px]">
            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${pMeta.cls} font-bold">${pMeta.emoji} ${pMeta.label}</span>
            <span class="font-extrabold text-slate-300 tabular-nums">${tasksTotal ? `☑️ ${tasksDone}/${tasksTotal} · ` : ''}${pct}%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r ${sMeta.accentGrad} transition-all duration-300" style="width: ${pct}%;"></div>
          </div>
        </div>
      </article>
    `;
  }

  function renderKanban(filtered) {
    el.viewKanban.innerHTML = '';
    STATUS_ORDER.forEach((st) => {
      const meta = STATUS_META[st];
      const items = filtered.filter((p) => p.status === st);
      const col = document.createElement('div');
      col.className = `kanban-column glass-card rounded-3xl p-3 sm:p-3.5 border ${meta.colBorder} flex flex-col gap-3 min-h-[220px]`;
      col.dataset.status = st;
      col.innerHTML = `
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color: ${meta.dotColor}; box-shadow: 0 0 10px ${meta.dotColor};"></span>
            <h2 class="text-xs sm:text-sm font-black text-white truncate">${meta.emoji} ${meta.label}</h2>
          </div>
          <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-slate-950/90 border border-slate-800 text-slate-300 tabular-nums">${items.length}</span>
        </div>
        <div class="flex flex-col gap-2.5 flex-1">
          ${items.length ? items.map((p) => renderProjectCardHtml(p, true)).join('') : '<div class="py-8 px-3 text-center rounded-2xl border border-dashed border-slate-800 text-[11px] text-slate-500">Sin proyectos en esta fase</div>'}
        </div>
      `;
      col.addEventListener('dragover', (e) => {
        if (state.portfolioMode || !state.draggedId) return;
        e.preventDefault();
        col.classList.add('drag-over');
      });
      col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        if (state.portfolioMode || !state.draggedId) return;
        moveProjectStatus(state.draggedId, st);
        state.draggedId = null;
      });
      el.viewKanban.appendChild(col);
    });
  }

  function renderRoadmap(filtered) {
    el.viewRoadmap.innerHTML = '<div class="roadmap-rail absolute left-2.5 sm:left-4 top-2 bottom-2 w-1 rounded-full"></div>';
    STATUS_ORDER.forEach((st) => {
      const items = filtered.filter((p) => p.status === st);
      if (!items.length) return;
      const meta = STATUS_META[st];
      const section = document.createElement('div');
      section.className = 'relative space-y-3';
      section.innerHTML = `
        <div class="flex items-center gap-2.5">
          <span class="absolute -left-[22px] sm:-left-[30px] w-4 h-4 rounded-full border-2 border-[#070b14]" style="background-color:${meta.dotColor}; box-shadow:0 0 12px ${meta.dotColor};"></span>
          <h2 class="text-sm sm:text-base font-black text-white">${meta.emoji} ${meta.label}</h2>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${meta.badgeClass}">${items.length}</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          ${items.map((proj) => {
            const pct = getProjectProgress(proj);
            const openBtn = proj.url ? `<a href="${escapeHtml(proj.url)}" target="_blank" rel="noopener noreferrer" data-stop-card="true" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold transition">🌐 Abrir</a>` : '';
            return `
              <article data-project-id="${escapeHtml(proj.id)}" class="glass-card cursor-pointer hover:border-cyan-400/45 rounded-2xl p-4 transition flex flex-col gap-2.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-10 h-10 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-center text-cyan-300 shrink-0">${renderProjIconHtml(proj.emoji, 'w-6 h-6')}</span>
                    <div class="min-w-0">
                      <h3 class="text-sm font-black text-white truncate">${escapeHtml(proj.title)}</h3>
                      <p class="text-[11px] text-slate-400">${escapeHtml(proj.version || 'v1.0')} · Meta: ${escapeHtml(proj.targetDate || 'Pendiente')}</p>
                    </div>
                  </div>
                  ${openBtn}
                </div>
                <p class="text-xs text-slate-300 leading-relaxed line-clamp-2">${escapeHtml(proj.description || '')}</p>
                <div class="flex flex-wrap gap-1">${renderTagsHtml(proj.tags, 4)}</div>
                ${renderProjectMetaBadges(proj)}
                ${getProjectMilestones(proj).length ? `<div class="pmg-ms-strip">${getProjectMilestones(proj).slice(0, 4).map((m) => {
                  const doneCls = m.status === 'done' ? ' is-done' : (m.status === 'in_progress' ? ' is-in_progress' : '');
                  return `<span class="pmg-ms-chip${doneCls}" title="${escapeHtml(m.title)}">${SVG_FLAG_XS}<span>${escapeHtml(m.title.slice(0, 26))}${m.title.length > 26 ? '…' : ''} · ${escapeHtml(m.date || '')}</span></span>`;
                }).join('')}</div>` : ''}
                <div class="flex items-center gap-2 pt-1">
                  <div class="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r ${meta.accentGrad}" style="width:${pct}%"></div></div>
                  <span class="text-[11px] font-extrabold text-cyan-300 tabular-nums">${pct}%</span>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
      el.viewRoadmap.appendChild(section);
    });
  }

  function renderGrid(filtered) {
    el.viewGrid.innerHTML = filtered.map((proj) => {
      const sMeta = STATUS_META[proj.status] || STATUS_META.pending;
      const pct = getProjectProgress(proj);
      const openBtn = proj.url
        ? `<a href="${escapeHtml(proj.url)}" target="_blank" rel="noopener noreferrer" data-stop-card="true" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold transition">🌐 Abrir sitio</a>`
        : `<span class="text-[11px] font-semibold text-slate-500">${escapeHtml(proj.targetDate || '')}</span>`;
      return `
        <article data-project-id="${escapeHtml(proj.id)}" class="glass-card cursor-pointer hover:border-cyan-400/50 rounded-3xl p-5 transition flex flex-col justify-between gap-3.5 relative overflow-hidden">
          <div class="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${sMeta.accentGrad}"></div>
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <span class="w-11 h-11 rounded-2xl bg-slate-950/90 border border-slate-800 flex items-center justify-center text-cyan-300 shrink-0">${renderProjIconHtml(proj.emoji, 'w-6 h-6')}</span>
              <span class="text-[10px] font-extrabold px-2.5 py-1 rounded-full ${sMeta.badgeClass}">${sMeta.emoji} ${sMeta.label}</span>
            </div>
            <div>
              <h3 class="text-base font-black text-white leading-snug">${escapeHtml(proj.title)}</h3>
              <p class="text-[11px] font-semibold text-cyan-300 mt-0.5">${escapeHtml(proj.version || 'v1.0')} · ${escapeHtml(proj.category || '')}</p>
            </div>
            <p class="text-xs text-slate-300 leading-relaxed">${escapeHtml(proj.description || '')}</p>
            <div class="flex flex-wrap gap-1.5">${renderTagsHtml(proj.tags, 4)}</div>
            ${renderProjectMetaBadges(proj)}
          </div>
          <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 flex-1">
              <div class="w-20 h-1.5 rounded-full bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r ${sMeta.accentGrad}" style="width:${pct}%"></div></div>
              <span class="text-[11px] font-extrabold text-slate-300 tabular-nums">${pct}%</span>
            </div>
            ${openBtn}
          </div>
        </article>
      `;
    }).join('');
  }

  function isCosmosProject(proj) {
    return Boolean(
      proj &&
      (proj.id === 'proj_cosmos_sandbox' ||
        /sandbox\s+c[oó]smico/i.test(proj.title || '') ||
        /\/cosmos\/?$/i.test(proj.url || ''))
    );
  }

  function normalizeBuiltInProjects(projects) {
    let changed = false;
    if (!Array.isArray(projects)) return { projects, changed };

    const pmgIdx = projects.findIndex((p) => p && p.id === 'proj_proyectmapg');
    if (pmgIdx !== -1) {
      const pmg = projects[pmgIdx];
      const pmgDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_proyectmapg')
        : null;
      if (pmgDef && (!pmg.version || pmg.version === 'v1.0' || pmg.version === 'v1.1' || pmg.version === 'v1.2' || pmg.version === 'v1.3' || pmg.version === 'v1.4' || pmg.version === 'v1.5')) {
        pmg.version = pmgDef.version;
        pmg.description = pmgDef.description;
        pmg.tasks = cloneDeep(pmgDef.tasks);
        changed = true;
      }
      if (pmgDef && !Array.isArray(pmg.milestones) && Array.isArray(pmgDef.milestones)) {
        pmg.milestones = cloneDeep(pmgDef.milestones);
        changed = true;
      } else if (Array.isArray(pmg.milestones)) {
        const ms4 = pmg.milestones.find((m) => m && m.id === 'ms_pm4');
        if (ms4 && ms4.status !== 'done') { ms4.status = 'done'; changed = true; }
        if (pmgDef && !pmg.milestones.some((m) => m && m.id === 'ms_pm5')) {
          const defMs5 = pmgDef.milestones.find((m) => m && m.id === 'ms_pm5');
          if (defMs5) { pmg.milestones.push(cloneDeep(defMs5)); changed = true; }
        } else {
          const ms5 = pmg.milestones.find((m) => m && m.id === 'ms_pm5');
          if (ms5 && ms5.status !== 'done') { ms5.status = 'done'; changed = true; }
        }
      }
      if (Array.isArray(pmg.versions)) {
        ['v1.3', 'v1.4', 'v1.5', 'v2.0'].forEach((verTag) => {
          const vNode = pmg.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
      if (pmgIdx > 0) {
        const [pmgItem] = projects.splice(pmgIdx, 1);
        projects.unshift(pmgItem);
        changed = true;
      }
    }

    if (Array.isArray(DEFAULT_PROJECTS)) {
      const validIds = new Set(projects.map((p) => p && p.id).filter(Boolean));
      projects.forEach((p) => {
        if (!p || !p.id) return;
        const def = DEFAULT_PROJECTS.find((d) => d && d.id === p.id);
        if (p.dependsOn === undefined && def && Array.isArray(def.dependsOn)) {
          p.dependsOn = def.dependsOn.filter((id) => id !== p.id && validIds.has(id));
          changed = true;
        }
        if (p.milestones === undefined && def && Array.isArray(def.milestones) && p.id === 'proj_iatlas') {
          p.milestones = cloneDeep(def.milestones);
          changed = true;
        }
      });
    }

    const iatlas = projects.find((p) => p && p.id === 'proj_iatlas');
    if (iatlas) {
      const iatlasDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_iatlas')
        : null;
      if (iatlasDef && (!iatlas.version || iatlas.version === 'v1.0' || iatlas.version === 'v1.1' || iatlas.version === 'v1.2' || iatlas.version === 'v1.3' || iatlas.version === 'v1.4' || iatlas.version === 'v1.5')) {
        iatlas.version = iatlasDef.version;
        iatlas.description = iatlasDef.description;
        iatlas.tasks = cloneDeep(iatlasDef.tasks);
        changed = true;
      }
      if (Array.isArray(iatlas.versions)) {
        ['v1.3', 'v1.4', 'v1.5', 'v2.0'].forEach((verTag) => {
          const vNode = iatlas.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
    }

    const ruleta = projects.find((p) => p && p.id === 'proj_ruleta');
    if (ruleta) {
      const ruletaDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_ruleta')
        : null;
      if (ruletaDef && (!ruleta.version || ruleta.version === 'v3.1' || ruleta.version === 'v3.2' || ruleta.version === 'v3.3' || ruleta.version === 'v3.4' || ruleta.version === 'v3.5')) {
        ruleta.version = ruletaDef.version;
        ruleta.description = ruletaDef.description;
        ruleta.tags = cloneDeep(ruletaDef.tags);
        ruleta.tasks = cloneDeep(ruletaDef.tasks);
        changed = true;
      }
      if (Array.isArray(ruleta.versions)) {
        ['v3.3', 'v3.4', 'v3.5', 'v4.0'].forEach((verTag) => {
          const vNode = ruleta.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
    }

    const brackets = projects.find((p) => p && p.id === 'proj_brackets');
    if (brackets) {
      const bracketsDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_brackets')
        : null;
      if (bracketsDef && (!brackets.version || brackets.version === 'v0.1' || brackets.version === 'v1.0' || brackets.version === 'v1.1' || brackets.version === 'v1.2' || brackets.version === 'v1.3' || brackets.version === 'v1.4' || brackets.version === 'v1.5')) {
        brackets.version = bracketsDef.version;
        brackets.description = bracketsDef.description;
        brackets.tags = cloneDeep(bracketsDef.tags);
        brackets.tasks = cloneDeep(bracketsDef.tasks);
        changed = true;
      }
      if (Array.isArray(brackets.versions)) {
        ['v1.3', 'v1.4', 'v1.5', 'v2.0'].forEach((verTag) => {
          const vNode = brackets.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
    }

    const dado3d = projects.find((p) => p && p.id === 'proj_dado3d');
    if (dado3d) {
      const dadoDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_dado3d')
        : null;
      if (dadoDef && (!dado3d.version || dado3d.version === 'v0.1' || dado3d.version === 'v1.0' || dado3d.version === 'v1.1' || dado3d.version === 'v1.2' || dado3d.version === 'v1.3' || dado3d.version === 'v1.4' || dado3d.version === 'v1.5')) {
        dado3d.version = dadoDef.version;
        dado3d.description = dadoDef.description;
        dado3d.tags = cloneDeep(dadoDef.tags);
        dado3d.tasks = cloneDeep(dadoDef.tasks);
        changed = true;
      }
      if (Array.isArray(dado3d.versions)) {
        ['v1.1', 'v1.2', 'v1.3', 'v1.4', 'v1.5', 'v2.0'].forEach((verTag) => {
          const vNode = dado3d.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
    }

    const tierlist = projects.find((p) => p && p.id === 'proj_tierlist');
    if (tierlist) {
      const tlDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_tierlist')
        : null;
      if (tlDef && (!tierlist.version || tierlist.version === 'v0.1' || tierlist.version === 'v1.0' || tierlist.version === 'v1.1' || tierlist.version === 'v1.2' || tierlist.version === 'v1.3' || tierlist.version === 'v1.4' || tierlist.version === 'v1.5')) {
        tierlist.version = tlDef.version;
        tierlist.description = tlDef.description;
        tierlist.tags = cloneDeep(tlDef.tags);
        tierlist.tasks = cloneDeep(tlDef.tasks);
        changed = true;
      }
      if (Array.isArray(tierlist.versions)) {
        ['v1.1', 'v1.2', 'v1.3', 'v1.4', 'v1.5', 'v2.0'].forEach((verTag) => {
          const vNode = tierlist.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
    }

    const pathfinding = projects.find((p) => p && p.id === 'proj_pathfinding');
    if (pathfinding) {
      const pfDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_pathfinding')
        : null;
      if (pfDef && (!pathfinding.version || pathfinding.version === 'v0.1' || pathfinding.version === 'v1.0' || pathfinding.version === 'v1.1' || pathfinding.version === 'v1.2' || pathfinding.version === 'v1.3' || pathfinding.version === 'v1.4' || pathfinding.version === 'v1.5')) {
        pathfinding.version = pfDef.version;
        pathfinding.description = pfDef.description;
        pathfinding.tags = cloneDeep(pfDef.tags);
        pathfinding.tasks = cloneDeep(pfDef.tasks);
        changed = true;
      }
      if (Array.isArray(pathfinding.versions)) {
        ['v1.1', 'v1.2', 'v1.3', 'v1.4', 'v1.5', 'v2.0'].forEach((verTag) => {
          const vNode = pathfinding.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
    }

    const logicgates = projects.find((p) => p && p.id === 'proj_logicgates');
    if (logicgates) {
      const lgDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_logicgates')
        : null;
      if (lgDef && (!logicgates.version || logicgates.version === 'v0.1' || logicgates.version === 'v1.0' || logicgates.version === 'v1.1' || logicgates.version === 'v1.2' || logicgates.version === 'v1.3' || logicgates.version === 'v1.4' || logicgates.version === 'v1.5')) {
        logicgates.version = lgDef.version;
        logicgates.description = lgDef.description;
        logicgates.tags = cloneDeep(lgDef.tags);
        logicgates.tasks = cloneDeep(lgDef.tasks);
        changed = true;
      }
      if (Array.isArray(logicgates.versions)) {
        ['v1.1', 'v1.2', 'v1.3', 'v1.4', 'v1.5', 'v2.0'].forEach((verTag) => {
          const vNode = logicgates.versions.find((v) => v && v.ver === verTag);
          if (vNode && vNode.status !== 'done') {
            vNode.status = 'done';
            changed = true;
          }
        });
      }
    }

    const cosmosIdx = projects.findIndex(isCosmosProject);
    if (cosmosIdx !== -1) {
      const cosmos = projects[cosmosIdx];
      const cosmosDef = Array.isArray(DEFAULT_PROJECTS)
        ? DEFAULT_PROJECTS.find((p) => p && p.id === 'proj_cosmos_sandbox')
        : null;
      const defaultVers = DEFAULT_VERSIONS_BY_ID.proj_cosmos_sandbox;

      if (cosmosDef) {
        if (!cosmos.description || /7\s+escalas/i.test(cosmos.description)) {
          cosmos.description = cosmosDef.description;
          changed = true;
        }
        if (
          !Array.isArray(cosmos.tasks) ||
          cosmos.tasks.some((t) => /7\s+escalas/i.test((t && t.text) || ''))
        ) {
          cosmos.tasks = cloneDeep(cosmosDef.tasks);
          changed = true;
        }
      }

      if (defaultVers) {
        if (!Array.isArray(cosmos.versions) || cosmos.versions.length <= 1) {
          cosmos.versions = cloneDeep(defaultVers);
          changed = true;
        } else {
          const defV10 = defaultVers.find((v) => v && v.ver === 'v1.0');
          const defV13 = defaultVers.find((v) => v && v.ver === 'v1.3');
          const defV20 = defaultVers.find((v) => v && v.ver === 'v2.0');
          cosmos.versions.forEach((v) => {
            if (!v) return;
            if (v.ver === 'v1.0' && defV10 && /7\s+escalas/i.test(v.notes || '')) {
              v.notes = defV10.notes;
              changed = true;
            }
            if (v.ver === 'v1.3' && defV13 && /^Fichas astrofísicas ampliadas/i.test(v.notes || '')) {
              v.notes = defV13.notes;
              changed = true;
            }
            if (v.ver === 'v2.0' && defV20 && /export\s+WebM/i.test(v.notes || '')) {
              v.notes = defV20.notes;
              changed = true;
            }
          });
        }
      }

      const gravityIdxBefore = projects.findIndex(
        (p) => p && (p.id === 'proj_gravity' || /sandbox\s+de\s+gravedad/i.test(p.title || ''))
      );
      if (gravityIdxBefore !== -1 && cosmosIdx !== gravityIdxBefore + 1) {
        const [item] = projects.splice(cosmosIdx, 1);
        const gravityIdxAfter = projects.findIndex(
          (p) => p && (p.id === 'proj_gravity' || /sandbox\s+de\s+gravedad/i.test(p.title || ''))
        );
        projects.splice(gravityIdxAfter + 1, 0, item);
        changed = true;
      }
    }

    return { projects, changed };
  }

  function getProjectVersions(proj) {
    if (proj && Array.isArray(proj.versions) && proj.versions.length > 0) {
      return proj.versions;
    }
    if (proj && DEFAULT_VERSIONS_BY_ID[proj.id]) {
      return cloneDeep(DEFAULT_VERSIONS_BY_ID[proj.id]);
    }
    if (isCosmosProject(proj) && DEFAULT_VERSIONS_BY_ID.proj_cosmos_sandbox) {
      return cloneDeep(DEFAULT_VERSIONS_BY_ID.proj_cosmos_sandbox);
    }
    if (!proj) return [];
    const fallbackStatus = proj.status === 'published'
      ? 'done'
      : (proj.status === 'in_progress' ? 'in_progress' : 'pending');
    return [{
      id: 'v_auto_' + proj.id,
      ver: proj.version || 'v0.1',
      status: fallbackStatus,
      notes: proj.description ? String(proj.description).slice(0, 90) : 'Versión inicial planeada',
    }];
  }

  function ensureEditableVersions(proj) {
    if (!Array.isArray(proj.versions) || proj.versions.length === 0) {
      proj.versions = cloneDeep(getProjectVersions(proj));
    }
  }

  function renderVersionStatusIcon(status) {
    if (status === 'done') {
      return '<svg class="w-3.5 h-3.5 text-emerald-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    }
    if (status === 'in_progress') {
      return '<svg class="w-3.5 h-3.5 text-cyan-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>';
    }
    return '<svg class="w-3.5 h-3.5 text-indigo-300 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 15"></polyline></svg>';
  }

  const treeCamera = {
    x: 24,
    y: 24,
    scale: 0.9,
    initialized: false,
    worldW: 1200,
    worldH: 700,
    panning: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  };

  function isMajorVersion(ver) {
    return /^v?([2-9]|\d{2,})\.0$/i.test(String(ver || '').trim());
  }

  function clampNum(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function applyTreeTransform() {
    const world = document.getElementById('tree-world');
    if (world) {
      world.style.transform = `translate(${treeCamera.x}px, ${treeCamera.y}px) scale(${treeCamera.scale})`;
    }
    const label = document.getElementById('tree-zoom-label');
    if (label) {
      label.textContent = `${Math.round(treeCamera.scale * 100)}%`;
    }
  }

  function fitTreeCamera(fitAll) {
    const stage = document.getElementById('tree-stage');
    if (!stage) return;
    const stageW = stage.clientWidth || 960;
    const stageH = stage.clientHeight || 560;
    if (fitAll) {
      const sx = (stageW - 40) / treeCamera.worldW;
      const sy = (stageH - 40) / treeCamera.worldH;
      treeCamera.scale = clampNum(Math.min(sx, sy), 0.32, 1.05);
      treeCamera.x = Math.round((stageW - treeCamera.worldW * treeCamera.scale) / 2);
      treeCamera.y = Math.round((stageH - treeCamera.worldH * treeCamera.scale) / 2);
    } else {
      const sy = (stageH - 32) / treeCamera.worldH;
      treeCamera.scale = clampNum(Math.min(0.92, sy), 0.65, 0.95);
      treeCamera.x = 24;
      treeCamera.y = Math.round(Math.max(16, (stageH - treeCamera.worldH * treeCamera.scale) / 2));
    }
    treeCamera.initialized = true;
    applyTreeTransform();
  }

  function zoomTreeAt(factor, clientX, clientY) {
    const stage = document.getElementById('tree-stage');
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const px = clientX != null ? clientX - rect.left : rect.width / 2;
    const py = clientY != null ? clientY - rect.top : rect.height / 2;
    const prev = treeCamera.scale;
    const next = clampNum(prev * factor, 0.3, 1.6);
    if (next === prev) return;
    const worldX = (px - treeCamera.x) / prev;
    const worldY = (py - treeCamera.y) / prev;
    treeCamera.scale = next;
    treeCamera.x = Math.round(px - worldX * next);
    treeCamera.y = Math.round(py - worldY * next);
    applyTreeTransform();
  }

  function renderTree(filtered) {
    const activeOnly = filtered.filter((p) => p.status === 'published' || p.status === 'in_progress');
    const items = state.treeScope === 'published'
      ? (activeOnly.length ? activeOnly : filtered)
      : filtered;

    const PAD_X = 36;
    const PAD_Y = 36;
    const ROOT_W = 210;
    const ROOT_H = 112;
    const PROJ_X = PAD_X + ROOT_W + 78;
    const PROJ_W = 236;
    const PROJ_H = 82;
    const VER_START_X = PROJ_X + PROJ_W + 58;
    const VER_W = 176;
    const VER_H = 84;
    const VER_GAP_X = 36;
    const ROW_H = 112;

    const worldH = Math.max(460, PAD_Y * 2 + items.length * ROW_H);
    const rootY = Math.round((worldH - ROOT_H) / 2);
    const rootRightX = PAD_X + ROOT_W;
    const rootMidY = Math.round(rootY + ROOT_H / 2);

    let doneCount = 0;
    let devCount = 0;
    let pendCount = 0;
    let majorCount = 0;
    let maxRight = VER_START_X + 220;

    const edgesSvg = [];
    const nodesHtml = [];
    const projPosById = new Map();
    let msDoneTotal = 0;
    let msAllTotal = 0;

    const edgeColorForProj = (st) => {
      if (st === 'published') return '#34d399';
      if (st === 'in_progress') return '#22d3ee';
      if (st === 'ideas') return '#e879f9';
      return '#818cf8';
    };

    const edgeColorForVer = (status, isMajor) => {
      if (status === 'done') return '#34d399';
      if (status === 'in_progress') return '#22d3ee';
      if (isMajor) return '#fbbf24';
      return '#818cf8';
    };

    let selectedProj = null;
    let selectedVer = null;

    items.forEach((proj, i) => {
      const sMeta = STATUS_META[proj.status] || STATUS_META.pending;
      const versions = getProjectVersions(proj);
      const isCollapsed = Boolean(state.treeCollapsed[proj.id]);

      versions.forEach((v) => {
        if (v.status === 'done') doneCount += 1;
        else if (v.status === 'in_progress') devCount += 1;
        else pendCount += 1;
        if (isMajorVersion(v.ver)) majorCount += 1;
      });

      const projY = PAD_Y + i * ROW_H + Math.round((ROW_H - PROJ_H) / 2);
      const projMidY = Math.round(projY + PROJ_H / 2);
      projPosById.set(proj.id, { x: PROJ_X, y: projMidY, status: proj.status });
      const pMs = getMilestoneStats(proj);
      msDoneTotal += pMs.done;
      msAllTotal += pMs.total;
      const cxRoot = Math.round((rootRightX + PROJ_X) / 2);
      const pEdgeColor = edgeColorForProj(proj.status);
      edgesSvg.push(
        `<path d="M ${rootRightX} ${rootMidY} C ${cxRoot} ${rootMidY}, ${cxRoot} ${projMidY}, ${PROJ_X} ${projMidY}" fill="none" stroke="${pEdgeColor}" stroke-opacity="0.58" stroke-width="2.2" />` +
        `<circle cx="${PROJ_X}" cy="${projMidY}" r="3.5" fill="${pEdgeColor}" />`
      );

      const toggleIcon = isCollapsed
        ? '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>'
        : '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>';

      const openAnchor = proj.url
        ? `<a href="${escapeHtml(proj.url)}" target="_blank" rel="noopener noreferrer" data-stop-pan="true" class="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 transition shrink-0" title="Abrir proyecto">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
          </a>`
        : '';

      nodesHtml.push(`
        <div class="tree-proj-node tree-proj-${escapeHtml(proj.status)}" style="left:${PROJ_X}px; top:${projY}px;">
          <button type="button" data-open-detail="${escapeHtml(proj.id)}" class="flex items-center gap-2.5 flex-1 min-w-0 text-left group">
            <span class="w-9 h-9 rounded-xl bg-slate-950/90 border border-slate-800 group-hover:border-cyan-400/50 flex items-center justify-center text-cyan-300 shrink-0 transition">${renderProjIconHtml(proj.emoji, 'w-5 h-5')}</span>
            <div class="min-w-0 flex-1">
              <p class="text-xs font-black text-white group-hover:text-cyan-200 truncate transition">${escapeHtml(proj.title)}</p>
              <div class="flex items-center gap-1.5 mt-0.5">
                <span class="text-[10px] font-bold text-cyan-300 tabular-nums">${escapeHtml(proj.version || 'v1.0')}</span>
                <span class="text-[9px] text-slate-400">· ${versions.length} ver.</span>
              </div>
              <span class="inline-block mt-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${sMeta.badgeClass}">${escapeHtml(sMeta.label)}</span>
            </div>
          </button>
          <div class="flex flex-col items-center gap-1 shrink-0">
            <button type="button" data-toggle-branch="${escapeHtml(proj.id)}" class="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-300 transition" title="${isCollapsed ? 'Expandir rama' : 'Colapsar rama'}">
              ${toggleIcon}
            </button>
            ${openAnchor}
          </div>
        </div>
      `);

      if (isCollapsed) {
        maxRight = Math.max(maxRight, PROJ_X + PROJ_W + 40);
        return;
      }

      versions.forEach((v, j) => {
        const vStatus = VERSION_STATUS_META[v.status] ? v.status : 'pending';
        const vMeta = VERSION_STATUS_META[vStatus];
        const major = isMajorVersion(v.ver);
        const vx = VER_START_X + j * (VER_W + VER_GAP_X);
        const vy = PAD_Y + i * ROW_H + Math.round((ROW_H - VER_H) / 2);
        const vMidY = Math.round(vy + VER_H / 2);
        const prevRightX = j === 0 ? PROJ_X + PROJ_W : vx - VER_GAP_X;
        const eColor = edgeColorForVer(vStatus, major && vStatus === 'pending');
        const dashCls = vStatus === 'pending' ? ' tree-edge-pending' : '';

        edgesSvg.push(
          `<path d="M ${prevRightX} ${projMidY} L ${vx} ${vMidY}" fill="none" stroke="${eColor}" stroke-opacity="${vStatus === 'pending' ? '0.62' : '0.78'}" stroke-width="2" class="${dashCls}" />` +
          `<circle cx="${vx}" cy="${vMidY}" r="3" fill="${eColor}" />`
        );

        const isSelected = Boolean(
          state.portfolioMode &&
          state.treeSelectedNode &&
          state.treeSelectedNode.projId === proj.id &&
          state.treeSelectedNode.nodeId === v.id
        );
        if (isSelected) {
          selectedProj = proj;
          selectedVer = v;
        }

        const majorBadge = major
          ? '<span class="text-[8px] font-black px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/45 uppercase tracking-wide shrink-0">Mayor</span>'
          : '';
        const nodeClasses = [
          'tree-ver-node',
          `tree-ver-${vStatus}`,
          major && vStatus === 'pending' ? 'tree-ver-major' : '',
          isSelected ? 'tree-ver-selected' : '',
        ].filter(Boolean).join(' ');

        const tooltip = state.portfolioMode
          ? `${v.ver || ''} · ${vMeta.label} (clic para ver detalle)`
          : `${v.ver || ''} · ${vMeta.label} (clic para editar)`;

        nodesHtml.push(`
          <button type="button" data-edit-version="${escapeHtml(proj.id)}::${escapeHtml(v.id)}" class="${nodeClasses}" style="left:${vx}px; top:${vy}px;" title="${escapeHtml(tooltip)}">
            <div class="flex items-center justify-between gap-1.5 w-full">
              <span class="text-xs font-black text-white inline-flex items-center gap-1 min-w-0">
                ${renderVersionStatusIcon(vStatus)}
                <span class="truncate">${escapeHtml(v.ver || 'v0.1')}</span>
              </span>
              ${majorBadge || `<span class="text-[8px] font-extrabold px-1.5 py-0.5 rounded-full ${vMeta.badgeCls} shrink-0">${vMeta.label === 'En desarrollo' ? 'En curso' : vMeta.label}</span>`}
            </div>
            <p class="text-[10px] text-slate-300 leading-snug line-clamp-2 w-full">${escapeHtml(v.notes || 'Sin notas registradas.')}</p>
          </button>
        `);

        maxRight = Math.max(maxRight, vx + VER_W);
      });

      if (!state.portfolioMode) {
        const addX = VER_START_X + versions.length * (VER_W + VER_GAP_X);
        const addY = projMidY - 20;
        const prevRightX = versions.length === 0 ? PROJ_X + PROJ_W : addX - VER_GAP_X;
        edgesSvg.push(
          `<path d="M ${prevRightX} ${projMidY} L ${addX} ${projMidY}" fill="none" stroke="rgba(34, 211, 238, 0.5)" stroke-width="1.8" class="tree-edge-pending" />`
        );
        nodesHtml.push(`
          <button type="button" data-add-version="${escapeHtml(proj.id)}" class="tree-add-node edit-only" style="left:${addX}px; top:${addY}px;" title="Agregar versión a ${escapeHtml(proj.title)}" aria-label="Agregar versión">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
        `);
        maxRight = Math.max(maxRight, addX + 52);
      }
    });

    const depEdgesSvg = [];
    if (state.treeShowDeps) {
      let depArcIdx = 0;
      items.forEach((proj) => {
        const toPos = projPosById.get(proj.id);
        if (!toPos) return;
        getProjectDependencies(proj).forEach((dep) => {
          const fromPos = projPosById.get(dep.id);
          if (!fromPos) return;
          depArcIdx += 1;
          const isReady = dep.status === 'published';
          const stroke = isReady ? '#a78bfa' : '#f59e0b';
          const ctrlX = Math.max(20, PROJ_X - 38 - ((depArcIdx % 3) * 14));
          depEdgesSvg.push(
            `<path class="tree-dep-edge" d="M ${fromPos.x} ${fromPos.y} C ${ctrlX} ${fromPos.y}, ${ctrlX} ${toPos.y}, ${toPos.x - 2} ${toPos.y}" fill="none" stroke="${stroke}" stroke-opacity="0.78" stroke-width="2" marker-end="url(#pmg-dep-arrow)" />`
          );
        });
      });
    }

    const worldW = Math.max(960, maxRight + PAD_X + 40);
    treeCamera.worldW = worldW;
    treeCamera.worldH = worldH;

    const rootNodeHtml = `
      <div class="tree-root-node" style="left:${PAD_X}px; top:${rootY}px;">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/35 via-cyan-500/30 to-emerald-500/35 border border-cyan-400/50 flex items-center justify-center text-cyan-200 shrink-0">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="6" y2="15"></line><circle cx="18" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><path d="M18 9a9 9 0 0 1-9 9"></path></svg>
          </div>
          <div class="min-w-0">
            <p class="text-xs font-black text-white leading-tight truncate">RDev × Gemini</p>
            <p class="text-[10px] font-bold text-cyan-300">Hub Raíz</p>
          </div>
        </div>
        <div class="flex items-center justify-between text-[10px] text-slate-300 pt-1 border-t border-slate-700/60 tabular-nums">
          <span>${items.length} ramas</span>
          <span>${doneCount + devCount + pendCount} versiones</span>
        </div>
      </div>
    `;

    let inspectorHtml = '';
    if (selectedProj && selectedVer) {
      const sV = VERSION_STATUS_META[selectedVer.status] ? selectedVer.status : 'pending';
      const vMeta = VERSION_STATUS_META[sV];
      const majorTag = isMajorVersion(selectedVer.ver)
        ? '<span class="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/45 uppercase">Versión Mayor</span>'
        : '';
      inspectorHtml = `
        <div class="tree-inspector-bar p-3.5 sm:px-4 flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-black text-cyan-300">${escapeHtml(selectedProj.title)}</span>
              <span class="text-xs font-black text-white inline-flex items-center gap-1">${renderVersionStatusIcon(sV)}${escapeHtml(selectedVer.ver || '')}</span>
              <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${vMeta.badgeCls}">${vMeta.label}</span>
              ${majorTag}
            </div>
            <p class="text-xs text-slate-200 leading-relaxed">${escapeHtml(selectedVer.notes || 'Sin notas registradas para esta versión.')}</p>
          </div>
          <button type="button" data-close-inspector="true" class="w-8 h-8 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0" aria-label="Cerrar inspector">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      `;
    }

    const scopeBtnCls = (active) => active
      ? 'px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 font-extrabold text-[11px] transition'
      : 'px-3 py-1.5 rounded-lg text-slate-400 hover:text-white font-bold text-[11px] transition';

    const modeBtnCls = (active) => active
      ? 'px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-extrabold text-[11px] transition inline-flex items-center gap-1.5'
      : 'px-2.5 py-1.5 rounded-lg border border-transparent text-slate-400 hover:text-white font-bold text-[11px] transition inline-flex items-center gap-1.5';

    const zoomControlsHtml = state.treeMode === 'diagram'
      ? `
          <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/90 border border-slate-800">
            <button type="button" data-tree-zoom="out" class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition" title="Alejar" aria-label="Alejar">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
            <span id="tree-zoom-label" class="px-1.5 text-[11px] font-bold text-slate-300 tabular-nums min-w-[40px] text-center">${Math.round(treeCamera.scale * 100)}%</span>
            <button type="button" data-tree-zoom="in" class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition" title="Acercar" aria-label="Acercar">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
            <button type="button" data-tree-zoom="fit" class="px-2.5 h-7 inline-flex items-center justify-center rounded-lg text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/15 transition" title="Ajustar todo el árbol a la pantalla">
              Ajustar todo
            </button>
          </div>`
      : '';

    const depsToggleBtn = state.treeMode === 'diagram'
      ? `<button type="button" data-tree-deps="toggle" aria-pressed="${String(state.treeShowDeps)}" class="${modeBtnCls(state.treeShowDeps)}" title="Mostrar u ocultar flechas de dependencias entre proyectos">${SVG_LINK_XS}<span>Dependencias</span></button>`
      : '';

    const exportPngBtn = `<button type="button" data-tree-export-png="true" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-extrabold text-[11px] transition inline-flex items-center gap-1.5 shrink-0" title="Descargar imagen PNG HD (2×) del árbol actual">${SVG_EXPORT_XS}<span>Exportar PNG</span></button>`;

    const toolbarHtml = `
      <div class="glass-card rounded-2xl p-3 sm:px-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 tabular-nums">
            <span class="w-2 h-2 rounded-full bg-emerald-400"></span>${doneCount} Completadas
          </span>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 tabular-nums">
            <span class="w-2 h-2 rounded-full bg-cyan-400"></span>${devCount} En desarrollo
          </span>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/35 text-indigo-200 tabular-nums">
            <span class="w-2 h-2 rounded-full bg-indigo-400"></span>${pendCount} Pendientes
          </span>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 tabular-nums">
            <span class="w-2 h-2 rounded-full bg-amber-400"></span>${majorCount} Mayores
          </span>
          ${msAllTotal > 0 ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-400/35 text-amber-100 tabular-nums">${SVG_FLAG_XS}<span>${msDoneTotal}/${msAllTotal} Hitos</span></span>` : ''}
        </div>

        <div class="flex flex-wrap items-center gap-2 lg:justify-end">
          <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/90 border border-slate-800" role="group" aria-label="Formato del árbol">
            <button type="button" data-tree-mode="diagram" class="${modeBtnCls(state.treeMode === 'diagram')}" title="Ver como diagrama interactivo con zoom">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="6" y2="15"></line><circle cx="18" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><path d="M18 9a9 9 0 0 1-9 9"></path></svg>
              <span>Diagrama</span>
            </button>
            <button type="button" data-tree-mode="list" class="${modeBtnCls(state.treeMode === 'list')}" title="Ver como lista vertical con subramas horizontales">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
              <span>Lista</span>
            </button>
          </div>

          <div class="inline-flex items-center p-1 rounded-xl bg-slate-950/90 border border-slate-800">
            <button type="button" data-tree-scope="published" class="${scopeBtnCls(state.treeScope === 'published')}">Activos (${activeOnly.length})</button>
            <button type="button" data-tree-scope="all" class="${scopeBtnCls(state.treeScope === 'all')}">Todos (${filtered.length})</button>
          </div>

          ${depsToggleBtn}
          ${zoomControlsHtml}
          ${exportPngBtn}
        </div>
      </div>
    `;

    if (state.treeMode === 'list') {
      const listBranchesHtml = items.map((proj) => {
        const sMeta = STATUS_META[proj.status] || STATUS_META.pending;
        const versions = getProjectVersions(proj);

        const verCardsHtml = versions.map((v, idx) => {
          const vStatus = VERSION_STATUS_META[v.status] ? v.status : 'pending';
          const vMeta = VERSION_STATUS_META[vStatus];
          const major = isMajorVersion(v.ver);
          const connector = idx > 0
            ? '<span class="tree-list-connector" aria-hidden="true"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="19" y2="12"></line><polyline points="13 6 19 12 13 18"></polyline></svg></span>'
            : '';
          const majorBadge = major
            ? '<span class="text-[8px] font-black px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/45 uppercase tracking-wide shrink-0">Mayor</span>'
            : '';
          const cardCls = [
            'tree-list-node',
            `tree-ver-${vStatus}`,
            major && vStatus === 'pending' ? 'tree-ver-major' : '',
            !state.portfolioMode ? 'tree-list-node-editable' : '',
          ].filter(Boolean).join(' ');
          const bodyHtml = `
            <div class="flex items-center justify-between gap-2 w-full">
              <span class="text-xs font-black text-white inline-flex items-center gap-1.5 min-w-0">
                ${renderVersionStatusIcon(vStatus)}
                <span class="truncate">${escapeHtml(v.ver || 'v0.1')}</span>
              </span>
              ${majorBadge || `<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${vMeta.badgeCls} shrink-0">${vMeta.label === 'En desarrollo' ? 'En curso' : vMeta.label}</span>`}
            </div>
            <p class="text-[11px] text-slate-300 leading-snug w-full">${escapeHtml(v.notes || 'Sin notas registradas.')}</p>
          `;
          if (!state.portfolioMode) {
            return `${connector}<button type="button" data-edit-version="${escapeHtml(proj.id)}::${escapeHtml(v.id)}" class="${cardCls}" title="Clic para editar versión">${bodyHtml}</button>`;
          }
          return `${connector}<div class="${cardCls}">${bodyHtml}</div>`;
        }).join('');

        const addVersionBtn = `
          <button type="button" data-add-version="${escapeHtml(proj.id)}" class="edit-only inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-dashed border-cyan-400/45 text-cyan-200 text-[11px] font-bold transition shrink-0" title="Agregar versión a este proyecto">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            <span>Versión</span>
          </button>
        `;

        const openLink = proj.url
          ? `<a href="${escapeHtml(proj.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold transition shrink-0" title="Abrir proyecto">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
              <span class="hidden sm:inline">Abrir</span>
            </a>`
          : '';

        const emptyVersions = !versions.length
          ? '<p class="text-xs text-slate-500 italic py-2">Sin versiones aún. Agrega la primera desde "+ Versión".</p>'
          : '';

        return `
          <article class="tree-list-branch tree-list-branch-${escapeHtml(proj.status)} glass-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2.5">
              <button type="button" data-open-detail="${escapeHtml(proj.id)}" class="flex items-center gap-3 min-w-0 text-left group">
                <span class="w-10 h-10 rounded-xl bg-slate-950/90 border border-slate-800 group-hover:border-cyan-400/50 flex items-center justify-center text-cyan-300 shrink-0 transition">${renderProjIconHtml(proj.emoji, 'w-5 h-5')}</span>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm sm:text-base font-black text-white group-hover:text-cyan-200 transition truncate">${escapeHtml(proj.title)}</h3>
                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${sMeta.badgeClass}">${escapeHtml(sMeta.label)}</span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800/90 border border-slate-700/80 text-cyan-200 tabular-nums">${escapeHtml(proj.version || 'v1.0')}</span>
                  </div>
                  <p class="text-[11px] text-slate-400 mt-0.5">${versions.length} ${versions.length === 1 ? 'versión' : 'versiones'} · ${escapeHtml(proj.category || '')}${state.portfolioMode ? '' : ' · Clic en un nodo para editar'}</p>
                </div>
              </button>
              <div class="flex items-center gap-2">
                ${openLink}
                ${addVersionBtn}
              </div>
            </div>
            ${renderProjectMetaBadges(proj)}
            ${getProjectDependencies(proj).length ? `<div class="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
              <span class="font-bold">Depende de:</span>
              ${getProjectDependencies(proj).map((d) => `<button type="button" data-jump-project="${escapeHtml(d.id)}" class="pmg-dep-chip ${d.status === 'published' ? 'is-ready' : 'is-blocked'}">${SVG_LINK_XS}<span>${escapeHtml(d.title)}</span></button>`).join('')}
            </div>` : ''}
            <div class="tree-list-track custom-scroll">
              ${verCardsHtml || emptyVersions}
            </div>
          </article>
        `;
      }).join('');

      el.viewTree.innerHTML = `
        ${toolbarHtml}
        <div class="tree-list-trunk">
          ${listBranchesHtml}
        </div>
      `;
      return;
    }

    el.viewTree.innerHTML = `
      ${toolbarHtml}
      <div id="tree-stage" class="tree-stage">
        <div class="pointer-events-none absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-slate-950/80 border border-slate-700/70 text-[10px] font-semibold text-slate-400">
          Arrastra para mover · Rueda para zoom${state.portfolioMode ? ' · Clic en nodo para detalle' : ' · Clic en nodo para editar'}
        </div>
        <div id="tree-world" class="tree-world" style="width:${worldW}px; height:${worldH}px;">
          <svg class="tree-svg-edges" width="${worldW}" height="${worldH}" viewBox="0 0 ${worldW} ${worldH}" aria-hidden="true">
            <defs>
              <marker id="pmg-dep-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#a78bfa"></path>
              </marker>
            </defs>
            ${edgesSvg.join('')}
            ${depEdgesSvg.join('')}
          </svg>
          ${rootNodeHtml}
          ${nodesHtml.join('')}
        </div>
        ${inspectorHtml}
      </div>
    `;

    if (!treeCamera.initialized) {
      requestAnimationFrame(() => fitTreeCamera(false));
    } else {
      applyTreeTransform();
    }
  }

  function openVersionModal(projId, nodeId = null) {
    if (state.portfolioMode) return;
    const proj = state.projects.find((p) => p.id === projId);
    if (!proj) return;
    const versions = getProjectVersions(proj);
    const existing = nodeId ? versions.find((v) => v.id === nodeId) : null;

    el.versionProjId.value = proj.id;
    el.versionNodeId.value = existing ? existing.id : '';
    el.versionProjectName.textContent = proj.title;

    if (existing) {
      el.versionModalHeading.textContent = 'Editar Versión';
      el.versionInputVer.value = existing.ver || '';
      el.versionInputStatus.value = VERSION_STATUS_META[existing.status] ? existing.status : 'pending';
      el.versionInputNotes.value = existing.notes || '';
      el.versionDeleteBtn.classList.remove('hidden');
    } else {
      el.versionModalHeading.textContent = 'Nueva Versión';
      el.versionInputVer.value = '';
      el.versionInputStatus.value = 'pending';
      el.versionInputNotes.value = '';
      el.versionDeleteBtn.classList.add('hidden');
    }

    el.versionModal.classList.remove('hidden');
    el.versionModal.classList.add('flex');
    setTimeout(() => el.versionInputVer.focus(), 60);
  }

  function closeVersionModal() {
    if (!el.versionModal) return;
    el.versionModal.classList.add('hidden');
    el.versionModal.classList.remove('flex');
  }

  function updateViewTabsUI() {
    [
      { key: 'kanban', btn: el.viewKanbanBtn, sec: el.viewKanban },
      { key: 'roadmap', btn: el.viewRoadmapBtn, sec: el.viewRoadmap },
      { key: 'grid', btn: el.viewGridBtn, sec: el.viewGrid },
      { key: 'tree', btn: el.viewTreeBtn, sec: el.viewTree },
      { key: 'stats', btn: el.viewStatsBtn, sec: el.viewStats },
    ].filter((v) => v.btn && v.sec).forEach((v) => {
      const active = state.view === v.key;
      v.btn.className = active
        ? 'flex-1 sm:flex-none px-2.5 xl:px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center justify-center gap-1 whitespace-nowrap bg-gradient-to-r from-indigo-500 to-cyan-500 text-slate-950 shadow-md'
        : 'flex-1 sm:flex-none px-2.5 xl:px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 whitespace-nowrap text-slate-400 hover:text-white';
      v.sec.classList.toggle('hidden', !active);
    });
  }

  function renderAll() {
    renderStats();
    renderWorkspaceBar();
    renderSavedFiltersBar();
    updateViewTabsUI();
    if (state.view === 'stats') {
      el.emptyFilterState.classList.add('hidden');
      if (el.viewStats) {
        el.viewStats.classList.remove('hidden');
        renderStatsView();
      }
      return;
    }
    const filtered = getFilteredProjects();
    const isEmpty = !filtered.length;
    el.emptyFilterState.classList.toggle('hidden', !isEmpty);
    if (state.view === 'kanban') {
      el.viewKanban.classList.toggle('hidden', isEmpty);
      if (!isEmpty) renderKanban(filtered);
    } else if (state.view === 'roadmap') {
      el.viewRoadmap.classList.toggle('hidden', isEmpty);
      if (!isEmpty) renderRoadmap(filtered);
    } else if (state.view === 'tree') {
      el.viewTree.classList.toggle('hidden', isEmpty);
      if (!isEmpty) renderTree(filtered);
    } else {
      el.viewGrid.classList.toggle('hidden', isEmpty);
      if (!isEmpty) renderGrid(filtered);
    }
  }

  function moveProjectStatus(id, newStatus) {
    const proj = state.projects.find((p) => p.id === id);
    if (!proj || proj.status === newStatus) return;
    const prevLabel = (STATUS_META[proj.status] && STATUS_META[proj.status].label) || proj.status;
    proj.status = newStatus;
    if (newStatus === 'published' && (!proj.tasks || !proj.tasks.length)) proj.progress = 100;
    recordActivity('move', 'project', `Fase actualizada: ${proj.title}`, `${prevLabel} → ${STATUS_META[newStatus].label}`, proj.id);
    saveState(true);
    renderAll();
    UIAudio.move();
    showToast(`"${proj.title}" movido a ${STATUS_META[newStatus].label}.`);
  }

  function openDetailModal(id) {
    const proj = state.projects.find((p) => p.id === id);
    if (!proj) return;
    state.activeDetailId = id;
    state.confirmDeleteArmed = false;
    el.detailDeleteBtn.textContent = '🗑️ Eliminar';
    const sMeta = STATUS_META[proj.status] || STATUS_META.pending;
    const pct = getProjectProgress(proj);

    el.detailAccentBar.className = `absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${sMeta.accentGrad}`;
    el.detailEmoji.innerHTML = renderProjIconHtml(proj.emoji, 'w-6 h-6 text-cyan-300');
    el.detailStatusBadge.textContent = `${sMeta.emoji} ${sMeta.label}`;
    el.detailStatusBadge.className = `text-[10px] font-extrabold px-2 py-0.5 rounded-full ${sMeta.badgeClass}`;
    el.detailVersionBadge.textContent = proj.version || 'v1.0';
    el.detailDateBadge.textContent = proj.targetDate || 'Sin fecha';
    el.detailTitle.textContent = proj.title;
    el.detailDesc.textContent = proj.description || 'Sin descripción.';
    el.detailTags.innerHTML = renderTagsHtml(proj.tags, 10);

    if (proj.url && proj.url.trim()) {
      el.detailUrlWrap.classList.remove('hidden');
      el.detailUrlLink.href = proj.url.trim();
    } else {
      el.detailUrlWrap.classList.add('hidden');
    }

    el.detailProgressPct.textContent = `${pct}%`;
    el.detailProgressBar.style.width = `${pct}%`;
    el.detailQuickStatus.value = proj.status;
    renderDetailDeps(proj);
    renderDetailMilestones(proj);
    renderDetailTasks(proj);

    el.detailModal.classList.remove('hidden');
    el.detailModal.classList.add('flex');
  }

  function renderDetailTasks(proj) {
    const tasks = Array.isArray(proj.tasks) ? proj.tasks : [];
    const done = tasks.filter((t) => t.done).length;
    el.detailTasksCount.textContent = `${done}/${tasks.length}`;
    const pct = getProjectProgress(proj);
    el.detailProgressPct.textContent = `${pct}%`;
    el.detailProgressBar.style.width = `${pct}%`;

    if (!tasks.length) {
      el.detailTasksList.innerHTML = '<p class="text-xs text-slate-500 italic py-1">Aún no hay tareas en este checklist.</p>';
      return;
    }

    el.detailTasksList.innerHTML = tasks.map((t) => `
      <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-800/80">
        <label class="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer select-none">
          <input type="checkbox" data-toggle-task="${escapeHtml(t.id)}" ${t.done ? 'checked' : ''} ${state.portfolioMode ? 'disabled' : ''} class="w-4 h-4 accent-cyan-400 rounded cursor-pointer shrink-0" />
          <span class="text-xs sm:text-sm ${t.done ? 'line-through text-slate-500' : 'text-slate-200'} break-words">${escapeHtml(t.text)}</span>
        </label>
        <button type="button" data-del-task="${escapeHtml(t.id)}" class="edit-only p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition shrink-0" title="Quitar tarea">✕</button>
      </div>
    `).join('');
  }

  function closeDetailModal() {
    el.detailModal.classList.add('hidden');
    el.detailModal.classList.remove('flex');
    state.activeDetailId = null;
    state.confirmDeleteArmed = false;
  }

  function openEditorModal(projectId = null) {
    const proj = projectId ? state.projects.find((p) => p.id === projectId) : null;
    el.editorHeading.textContent = proj ? 'Editar Proyecto' : 'Nuevo Proyecto';
    el.formId.value = proj ? proj.id : '';
    setEditorIcon(proj ? proj.emoji || 'ico:rocket' : 'ico:rocket');
    el.formTitle.value = proj ? proj.title : '';
    el.formStatus.value = proj ? proj.status : 'pending';
    el.formCategory.value = proj ? proj.category : 'Herramienta';
    el.formVersion.value = proj ? proj.version || 'v1.0' : 'v0.1';
    el.formPriority.value = proj ? proj.priority || 'media' : 'media';
    el.formDate.value = proj ? proj.targetDate || '' : 'Dic 2026';
    el.formDesc.value = proj ? proj.description || '' : '';
    el.formUrl.value = proj ? proj.url || '' : '';
    el.formTags.value = proj && Array.isArray(proj.tags) ? proj.tags.join(', ') : '';
    const prog = proj ? getProjectProgress(proj) : 0;
    el.formProgress.value = prog;
    el.formProgressVal.textContent = `${prog}%`;
    renderFormDeps(proj);

    el.editorModal.classList.remove('hidden');
    el.editorModal.classList.add('flex');
    setTimeout(() => el.formTitle.focus(), 60);
  }

  function closeEditorModal() {
    el.editorModal.classList.add('hidden');
    el.editorModal.classList.remove('flex');
  }

  function openDataModal() {
    state.confirmResetArmed = false;
    el.btnResetDefaults.textContent = '🔄 Restaurar proyectos base de js/data.js';
    updateStorageStatusUI();
    el.dataModal.classList.remove('hidden');
    el.dataModal.classList.add('flex');
  }

  function closeDataModal() {
    el.dataModal.classList.add('hidden');
    el.dataModal.classList.remove('flex');
    state.confirmResetArmed = false;
  }

  function isPmgAdmin() {
    return Boolean(window.RDEV_CLOUD && typeof window.RDEV_CLOUD.isAdmin === 'function' && window.RDEV_CLOUD.isAdmin());
  }

  function syncAdminAccessUI(isAdmin) {
    if (isAdmin) {
      togglePortfolioMode(false, true);
      showToast('🔓 Sesión Admin activa · Edición y Auto-Sync habilitados.');
    } else {
      togglePortfolioMode(true, true);
    }
  }

  function togglePortfolioMode(forceValue = null, silent = false) {
    const admin = isPmgAdmin();
    state.portfolioMode = admin ? (forceValue !== null ? Boolean(forceValue) : !state.portfolioMode) : true;
    document.body.classList.toggle('portfolio-mode', state.portfolioMode);
    el.portfolioBanner.classList.toggle('hidden', !state.portfolioMode);
    el.btnPortfolioMode.classList.toggle('hidden', !admin);
    el.btnExitPortfolio.classList.toggle('hidden', !admin);
    el.btnPortfolioMode.setAttribute('aria-pressed', String(state.portfolioMode));
    el.hubTitle.contentEditable = String(!state.portfolioMode);

    if (el.portfolioBannerText) {
      el.portfolioBannerText.innerHTML = admin
        ? 'Vista de <strong>Portafolio</strong> activa (solo lectura). Ideal para presentar o compartir tus proyectos.'
        : 'Vista de <strong>Portafolio público</strong> (solo lectura). Inicia sesión como Admin para editar.';
    }

    if (state.portfolioMode) {
      el.portfolioIcon.textContent = '✏️';
      el.portfolioLabel.textContent = 'Editar';
      el.btnPortfolioMode.title = 'Salir del Modo Portafolio y editar';
      el.btnPortfolioMode.setAttribute('aria-label', 'Editar proyectos');
      el.btnPortfolioMode.className = admin
        ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 transition active:scale-95 shrink-0'
        : 'hidden';
    } else {
      el.portfolioIcon.textContent = '👁️';
      el.portfolioLabel.textContent = 'Modo Portafolio';
      el.btnPortfolioMode.title = 'Modo Portafolio (solo lectura)';
      el.btnPortfolioMode.setAttribute('aria-label', 'Modo Portafolio');
      el.btnPortfolioMode.className = 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition active:scale-95 shrink-0';
    }
    renderAll();
    if (!silent) UIAudio.click();
  }

  function updateSoundButtonUI() {
    UIAudio.setEnabled(state.soundEnabled);
    el.btnSoundToggle.setAttribute('aria-pressed', String(state.soundEnabled));
    el.btnSoundToggle.textContent = state.soundEnabled ? '🔊' : '🔇';
    el.btnSoundToggle.className = state.soundEnabled
      ? 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-emerald-300 transition active:scale-95 shrink-0'
      : 'w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-500 transition active:scale-95 shrink-0';
  }

  function bindEvents() {
    el.hubTitle.addEventListener('blur', () => {
      state.hubTitle = el.hubTitle.textContent.trim() || DEFAULT_HUB_TITLE;
      el.hubTitle.textContent = state.hubTitle;
      saveState(true);
    });
    el.hubTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); el.hubTitle.blur(); }
    });

    el.btnNewProject.addEventListener('click', () => { UIAudio.click(); openEditorModal(null); });
    el.btnSaveChanges.addEventListener('click', handleManualSaveClick);
    el.btnPortfolioMode.addEventListener('click', () => togglePortfolioMode());
    el.btnExitPortfolio.addEventListener('click', () => togglePortfolioMode(false));
    el.btnOpenData.addEventListener('click', () => { UIAudio.click(); openDataModal(); });
    el.btnSoundToggle.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      updateSoundButtonUI();
      saveState(false);
      if (state.soundEnabled) UIAudio.click();
    });

    el.viewKanbanBtn.addEventListener('click', () => { state.view = 'kanban'; saveState(false); renderAll(); UIAudio.click(); });
    el.viewRoadmapBtn.addEventListener('click', () => { state.view = 'roadmap'; saveState(false); renderAll(); UIAudio.click(); });
    el.viewGridBtn.addEventListener('click', () => { state.view = 'grid'; saveState(false); renderAll(); UIAudio.click(); });
    if (el.viewTreeBtn) {
      el.viewTreeBtn.addEventListener('click', () => { state.view = 'tree'; saveState(false); renderAll(); UIAudio.click(); });
    }
    if (el.viewStatsBtn) {
      el.viewStatsBtn.addEventListener('click', () => { state.view = 'stats'; saveState(false); renderAll(); UIAudio.click(); });
    }

    document.querySelectorAll('[data-special-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-special-filter');
        state.specialFilter = state.specialFilter === val ? 'none' : val;
        if (state.view === 'stats') state.view = 'kanban';
        renderAll();
        UIAudio.click();
      });
    });

    if (el.savedFiltersChips) {
      el.savedFiltersChips.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-del-filter]');
        if (delBtn) {
          deleteFilterPreset(delBtn.getAttribute('data-del-filter'));
          UIAudio.del();
          return;
        }
        const applyBtn = e.target.closest('[data-apply-filter]');
        if (applyBtn) {
          applyFilterPreset(applyBtn.getAttribute('data-apply-filter'));
          UIAudio.click();
        }
      });
    }

    if (el.btnToggleSaveFilter && el.saveFilterForm && el.savedFilterName) {
      el.btnToggleSaveFilter.addEventListener('click', () => {
        el.saveFilterForm.classList.remove('hidden');
        el.btnToggleSaveFilter.classList.add('hidden');
        el.savedFilterName.value = buildAutoFilterName();
        el.savedFilterName.focus();
        el.savedFilterName.select();
      });
      if (el.btnCancelSaveFilter) {
        el.btnCancelSaveFilter.addEventListener('click', () => {
          el.saveFilterForm.classList.add('hidden');
          el.btnToggleSaveFilter.classList.remove('hidden');
        });
      }
      el.saveFilterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const res = saveFilterPreset(el.savedFilterName.value);
        if (!res.ok) {
          showToast('Aplica primero una búsqueda, categoría, prioridad o vista rápida para guardarla.');
          return;
        }
        el.saveFilterForm.classList.add('hidden');
        el.btnToggleSaveFilter.classList.remove('hidden');
        UIAudio.save();
        showToast(`Filtro guardado: "${res.preset.name}".`);
      });
    }

    if (el.viewStats) {
      el.viewStats.addEventListener('click', (e) => {
        const detailBtn = e.target.closest('[data-open-detail]');
        if (detailBtn) {
          UIAudio.click();
          openDetailModal(detailBtn.getAttribute('data-open-detail'));
          return;
        }
        const grpBtn = e.target.closest('[data-history-group]');
        if (grpBtn) {
          state.historyGroup = grpBtn.getAttribute('data-history-group') || 'all';
          renderStatsView();
          UIAudio.click();
          return;
        }
        if (e.target.closest('#stats-history-export')) {
          exportActivityLogJson();
          return;
        }
        if (e.target.closest('#stats-history-clear') && !state.portfolioMode) {
          if (!state.confirmClearHistoryArmed) {
            state.confirmClearHistoryArmed = true;
            renderStatsView();
            return;
          }
          state.confirmClearHistoryArmed = false;
          state.activityLog = [];
          saveState(true);
          renderStatsView();
          UIAudio.del();
          showToast('Historial limpiado.');
        }
      });
      el.viewStats.addEventListener('input', (e) => {
        if (e.target && e.target.id === 'stats-history-search') {
          state.historySearch = e.target.value;
          const listEl = document.getElementById('stats-history-list');
          if (listEl) listEl.innerHTML = renderHistoryRowsHtml();
        }
      });
    }

    el.searchInput.addEventListener('input', (e) => { state.search = e.target.value; renderAll(); });
    el.filterCategory.addEventListener('change', (e) => { state.category = e.target.value; renderAll(); });
    el.filterPriority.addEventListener('change', (e) => { state.priority = e.target.value; renderAll(); });
    el.btnClearFilters.addEventListener('click', () => {
      state.search = ''; state.category = 'all'; state.priority = 'all'; state.specialFilter = 'none';
      el.searchInput.value = ''; el.filterCategory.value = 'all'; el.filterPriority.value = 'all';
      renderAll(); UIAudio.click();
    });

    [el.viewKanban, el.viewRoadmap, el.viewGrid].forEach((container) => {
      container.addEventListener('click', (e) => {
        if (e.target.closest('[data-stop-card]')) return;
        const card = e.target.closest('[data-project-id]');
        if (!card) return;
        UIAudio.click();
        openDetailModal(card.dataset.projectId);
      });
    });

    if (el.viewTree) {
      el.viewTree.addEventListener('click', (e) => {
        const depBtn = e.target.closest('[data-tree-deps]');
        if (depBtn) {
          state.treeShowDeps = !state.treeShowDeps;
          saveState(false);
          renderAll();
          UIAudio.click();
          return;
        }
        const exportBtn = e.target.closest('[data-tree-export-png]');
        if (exportBtn) {
          exportTreePng();
          return;
        }
        const jumpBtn = e.target.closest('[data-jump-project]');
        if (jumpBtn) {
          UIAudio.click();
          openDetailModal(jumpBtn.getAttribute('data-jump-project'));
          return;
        }
        const modeBtn = e.target.closest('[data-tree-mode]');
        if (modeBtn) {
          const nextMode = modeBtn.getAttribute('data-tree-mode') === 'list' ? 'list' : 'diagram';
          if (state.treeMode !== nextMode) {
            state.treeMode = nextMode;
            saveState(false);
            renderAll();
            UIAudio.click();
          }
          return;
        }
        const zoomBtn = e.target.closest('[data-tree-zoom]');
        if (zoomBtn) {
          const action = zoomBtn.getAttribute('data-tree-zoom');
          if (action === 'in') zoomTreeAt(1.18);
          else if (action === 'out') zoomTreeAt(1 / 1.18);
          else if (action === 'fit') fitTreeCamera(true);
          else if (action === 'reset') fitTreeCamera(false);
          UIAudio.click();
          return;
        }
        const scopeBtn = e.target.closest('[data-tree-scope]');
        if (scopeBtn) {
          state.treeScope = scopeBtn.getAttribute('data-tree-scope') === 'all' ? 'all' : 'published';
          state.treeSelectedNode = null;
          treeCamera.initialized = false;
          saveState(false);
          renderAll();
          UIAudio.click();
          return;
        }
        const toggleBranchBtn = e.target.closest('[data-toggle-branch]');
        if (toggleBranchBtn) {
          const pid = toggleBranchBtn.getAttribute('data-toggle-branch');
          state.treeCollapsed[pid] = !state.treeCollapsed[pid];
          if (state.treeSelectedNode && state.treeSelectedNode.projId === pid && state.treeCollapsed[pid]) {
            state.treeSelectedNode = null;
          }
          renderAll();
          UIAudio.click();
          return;
        }
        const closeInspBtn = e.target.closest('[data-close-inspector]');
        if (closeInspBtn) {
          state.treeSelectedNode = null;
          renderAll();
          return;
        }
        const addBtn = e.target.closest('[data-add-version]');
        if (addBtn) {
          if (!state.portfolioMode) {
            UIAudio.click();
            openVersionModal(addBtn.getAttribute('data-add-version'), null);
          }
          return;
        }
        const editBtn = e.target.closest('[data-edit-version]');
        if (editBtn) {
          const raw = editBtn.getAttribute('data-edit-version') || '';
          const sep = raw.indexOf('::');
          if (sep > 0) {
            const pid = raw.slice(0, sep);
            const nid = raw.slice(sep + 2);
            UIAudio.click();
            if (!state.portfolioMode) {
              openVersionModal(pid, nid);
            } else {
              state.treeSelectedNode = { projId: pid, nodeId: nid };
              renderAll();
            }
          }
          return;
        }
        const detailBtn = e.target.closest('[data-open-detail]');
        if (detailBtn) {
          UIAudio.click();
          openDetailModal(detailBtn.getAttribute('data-open-detail'));
        }
      });

      el.viewTree.addEventListener('pointerdown', (e) => {
        const stage = e.target.closest('#tree-stage');
        if (!stage) return;
        if (e.target.closest('button, a, .tree-inspector-bar')) return;
        treeCamera.panning = true;
        treeCamera.pointerId = e.pointerId;
        treeCamera.startX = e.clientX;
        treeCamera.startY = e.clientY;
        treeCamera.origX = treeCamera.x;
        treeCamera.origY = treeCamera.y;
        stage.classList.add('is-panning');
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      });

      el.viewTree.addEventListener('pointermove', (e) => {
        if (!treeCamera.panning || e.pointerId !== treeCamera.pointerId) return;
        treeCamera.x = Math.round(treeCamera.origX + (e.clientX - treeCamera.startX));
        treeCamera.y = Math.round(treeCamera.origY + (e.clientY - treeCamera.startY));
        applyTreeTransform();
      });

      const endTreePan = (e) => {
        if (!treeCamera.panning || (e.pointerId != null && e.pointerId !== treeCamera.pointerId)) return;
        treeCamera.panning = false;
        treeCamera.pointerId = null;
        const stage = document.getElementById('tree-stage');
        if (stage) stage.classList.remove('is-panning');
      };
      el.viewTree.addEventListener('pointerup', endTreePan);
      el.viewTree.addEventListener('pointercancel', endTreePan);

      el.viewTree.addEventListener('wheel', (e) => {
        const stage = e.target.closest('#tree-stage');
        if (!stage) return;
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          const factor = Math.exp(-e.deltaY * 0.0045);
          zoomTreeAt(Math.max(0.8, Math.min(1.25, factor)), e.clientX, e.clientY);
        } else {
          treeCamera.x = Math.round(treeCamera.x - e.deltaX);
          treeCamera.y = Math.round(treeCamera.y - e.deltaY);
          applyTreeTransform();
        }
      }, { passive: false });
    }

    el.viewKanban.addEventListener('dragstart', (e) => {
      const card = e.target.closest('[data-project-id]');
      if (!card || state.portfolioMode) return;
      state.draggedId = card.dataset.projectId;
      card.classList.add('dragging');
      if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', state.draggedId); }
    });
    el.viewKanban.addEventListener('dragend', (e) => {
      const card = e.target.closest('[data-project-id]');
      if (card) card.classList.remove('dragging');
      state.draggedId = null;
      document.querySelectorAll('.kanban-column.drag-over').forEach((c) => c.classList.remove('drag-over'));
    });

    el.detailCloseX.addEventListener('click', closeDetailModal);
    if (el.detailAddDepBtn && el.detailDepSelect) {
      el.detailAddDepBtn.addEventListener('click', () => {
        if (!state.activeDetailId || state.portfolioMode) return;
        const depId = el.detailDepSelect.value;
        if (!depId) return;
        const res = addProjectDependency(state.activeDetailId, depId);
        if (!res.ok) {
          if (res.reason === 'cycle') showToast('No se puede vincular: crearía un ciclo de dependencias.');
          return;
        }
        const proj = state.projects.find((p) => p.id === state.activeDetailId);
        const depObj = state.projects.find((p) => p.id === depId);
        if (proj) {
          recordActivity('add_dep', 'dep', `Dependencia vinculada en ${proj.title}`, `Requiere: ${depObj ? depObj.title : depId}`, proj.id);
          saveState(true);
          renderDetailDeps(proj);
        }
        renderAll();
        UIAudio.check();
        showToast('Dependencia vinculada.');
      });
    }
    if (el.detailModal) {
      el.detailModal.addEventListener('click', (e) => {
        const jumpBtn = e.target.closest('[data-jump-project]');
        if (jumpBtn) {
          UIAudio.click();
          openDetailModal(jumpBtn.getAttribute('data-jump-project'));
          return;
        }
        if (state.portfolioMode || !state.activeDetailId) return;
        const rmDepBtn = e.target.closest('[data-remove-dep]');
        if (rmDepBtn) {
          const rmId = rmDepBtn.getAttribute('data-remove-dep');
          if (removeProjectDependency(state.activeDetailId, rmId)) {
            const proj = state.projects.find((p) => p.id === state.activeDetailId);
            if (proj) {
              recordActivity('rm_dep', 'dep', `Dependencia quitada en ${proj.title}`, rmId, proj.id);
              saveState(true);
              renderDetailDeps(proj);
            }
            renderAll();
            UIAudio.del();
          }
          return;
        }
        const cycleMsBtn = e.target.closest('[data-cycle-ms]');
        if (cycleMsBtn) {
          const nextSt = cycleMilestoneStatus(state.activeDetailId, cycleMsBtn.getAttribute('data-cycle-ms'));
          const proj = state.projects.find((p) => p.id === state.activeDetailId);
          if (proj) {
            recordActivity('ms_status', 'milestone', `Hito actualizado en ${proj.title}`, `Estado: ${(MILESTONE_STATUS_META[nextSt] && MILESTONE_STATUS_META[nextSt].label) || nextSt}`, proj.id);
            saveState(true);
            renderDetailMilestones(proj);
          }
          renderAll();
          UIAudio.check();
          return;
        }
        const delMsBtn = e.target.closest('[data-del-ms]');
        if (delMsBtn) {
          removeProjectMilestone(state.activeDetailId, delMsBtn.getAttribute('data-del-ms'));
          const proj = state.projects.find((p) => p.id === state.activeDetailId);
          if (proj) {
            recordActivity('ms_del', 'milestone', `Hito eliminado en ${proj.title}`, '', proj.id);
            saveState(true);
            renderDetailMilestones(proj);
          }
          renderAll();
          UIAudio.del();
        }
      });
    }
    if (el.detailAddMilestoneForm) {
      el.detailAddMilestoneForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!state.activeDetailId || state.portfolioMode) return;
        const title = el.detailMsTitle ? el.detailMsTitle.value.trim() : '';
        const date = el.detailMsDate ? el.detailMsDate.value.trim() : '';
        const status = el.detailMsStatus ? el.detailMsStatus.value : 'pending';
        if (!title) return;
        addProjectMilestone(state.activeDetailId, title, date, status);
        if (el.detailMsTitle) el.detailMsTitle.value = '';
        if (el.detailMsDate) el.detailMsDate.value = '';
        const proj = state.projects.find((p) => p.id === state.activeDetailId);
        if (proj) {
          recordActivity('ms_add', 'milestone', `Nuevo hito en ${proj.title}`, `${title}${date ? ' · ' + date : ''}`, proj.id);
          saveState(true);
          renderDetailMilestones(proj);
        }
        renderAll();
        UIAudio.check();
        showToast('Hito añadido.');
      });
    }
    el.detailQuickStatus.addEventListener('change', (e) => {
      if (!state.activeDetailId) return;
      moveProjectStatus(state.activeDetailId, e.target.value);
      openDetailModal(state.activeDetailId);
    });
    el.detailTasksList.addEventListener('change', (e) => {
      const cb = e.target.closest('[data-toggle-task]');
      if (!cb || !state.activeDetailId) return;
      const proj = state.projects.find((p) => p.id === state.activeDetailId);
      const task = proj && proj.tasks && proj.tasks.find((t) => t.id === cb.dataset.toggleTask);
      if (!task) return;
      task.done = cb.checked;
      recordActivity('task_toggle', 'task', `${cb.checked ? 'Tarea completada' : 'Tarea reabierta'} · ${proj.title}`, task.text, proj.id);
      saveState(true); renderDetailTasks(proj); renderAll(); UIAudio.check();
    });
    el.detailTasksList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-task]');
      if (!btn || !state.activeDetailId) return;
      const proj = state.projects.find((p) => p.id === state.activeDetailId);
      if (!proj || !Array.isArray(proj.tasks)) return;
      proj.tasks = proj.tasks.filter((t) => t.id !== btn.dataset.delTask);
      saveState(true); renderDetailTasks(proj); renderAll(); UIAudio.del();
    });
    el.detailAddTaskForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = el.detailNewTaskInput.value.trim();
      if (!text || !state.activeDetailId) return;
      const proj = state.projects.find((p) => p.id === state.activeDetailId);
      if (!proj) return;
      if (!Array.isArray(proj.tasks)) proj.tasks = [];
      proj.tasks.push({ id: 't_' + Date.now(), text, done: false });
      el.detailNewTaskInput.value = '';
      recordActivity('task_add', 'task', `Nueva tarea en ${proj.title}`, text, proj.id);
      saveState(true); renderDetailTasks(proj); renderAll(); UIAudio.check();
    });
    el.detailEditBtn.addEventListener('click', () => { const id = state.activeDetailId; closeDetailModal(); openEditorModal(id); });
    el.detailDeleteBtn.addEventListener('click', () => {
      if (!state.activeDetailId) return;
      if (!state.confirmDeleteArmed) {
        state.confirmDeleteArmed = true;
        el.detailDeleteBtn.textContent = '⚠️ ¿Confirmar borrado?';
        return;
      }
      const deletedId = state.activeDetailId;
      const proj = state.projects.find((p) => p.id === deletedId);
      state.projects = state.projects.filter((p) => p.id !== deletedId);
      state.projects.forEach((p) => {
        if (p && Array.isArray(p.dependsOn) && p.dependsOn.includes(deletedId)) {
          p.dependsOn = p.dependsOn.filter((id) => id !== deletedId);
        }
      });
      saveState(true); closeDetailModal(); renderAll(); UIAudio.del();
      if (proj) showToast(`"${proj.title}" eliminado.`);
    });

    el.editorCloseX.addEventListener('click', closeEditorModal);
    el.editorCancelBtn.addEventListener('click', closeEditorModal);
    el.formProgress.addEventListener('input', (e) => { el.formProgressVal.textContent = `${e.target.value}%`; });

    if (el.btnOpenIconPicker) el.btnOpenIconPicker.addEventListener('click', openIconPickerModal);
    if (el.iconPickerCloseX) el.iconPickerCloseX.addEventListener('click', closeIconPickerModal);
    if (el.iconPickerSearch) {
      el.iconPickerSearch.addEventListener('input', (e) => {
        iconPickerState.search = e.target.value;
        renderIconPickerGrid(true);
      });
    }
    if (el.iconPickerCats) {
      el.iconPickerCats.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-icon-cat]');
        if (!btn) return;
        iconPickerState.category = btn.getAttribute('data-icon-cat');
        renderIconPickerCats();
        renderIconPickerGrid(true);
      });
    }
    if (el.iconPickerGrid) {
      el.iconPickerGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pick-icon]');
        if (!btn) return;
        setEditorIcon(btn.getAttribute('data-pick-icon'));
        closeIconPickerModal();
        UIAudio.click();
      });
    }
    if (el.iconPickerLoadMore) {
      el.iconPickerLoadMore.addEventListener('click', () => {
        iconPickerState.limit += 120;
        renderIconPickerGrid(false);
      });
    }

    el.projectForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = el.formTitle.value.trim();
      if (!title) return;
      const id = el.formId.value.trim();
      const selectedDeps = el.formDepsList
        ? Array.from(el.formDepsList.querySelectorAll('input[data-form-dep]:checked'))
            .map((cb) => cb.getAttribute('data-form-dep'))
            .filter((depId) => depId && depId !== id && !hasDependencyCycle(id || '', depId, state.projects))
        : null;
      const data = {
        emoji: el.formEmoji.value.trim() || 'ico:rocket',
        title,
        status: el.formStatus.value,
        category: el.formCategory.value,
        version: el.formVersion.value.trim() || 'v1.0',
        priority: el.formPriority.value,
        targetDate: el.formDate.value.trim() || 'Sin fecha',
        description: el.formDesc.value.trim(),
        url: el.formUrl.value.trim(),
        tags: el.formTags.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8),
        progress: Number(el.formProgress.value) || 0,
      };
      if (selectedDeps !== null) data.dependsOn = selectedDeps;
      if (id) {
        const existing = state.projects.find((p) => p.id === id);
        if (existing) Object.assign(existing, data);
        recordActivity('edit', 'project', `Proyecto actualizado: ${title}`, `${data.version} · ${data.category}`, id);
        showToast(`"${title}" actualizado.`);
      } else {
        const newId = 'proj_' + Date.now();
        state.projects.unshift({ id: newId, ...data, tasks: [] });
        recordActivity('create', 'project', `Nuevo proyecto: ${title}`, `${data.version} · ${data.category}`, newId);
        showToast(`"${title}" añadido a ProyectMapG.`);
      }
      saveState(true); closeEditorModal(); renderAll(); UIAudio.save();
    });

    el.dataCloseX.addEventListener('click', closeDataModal);

    if (el.versionCloseX) el.versionCloseX.addEventListener('click', closeVersionModal);
    if (el.versionCancelBtn) el.versionCancelBtn.addEventListener('click', closeVersionModal);
    if (el.versionForm) {
      el.versionForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (state.portfolioMode) return;
        const projId = el.versionProjId.value.trim();
        const nodeId = el.versionNodeId.value.trim();
        const ver = el.versionInputVer.value.trim();
        const status = VERSION_STATUS_META[el.versionInputStatus.value] ? el.versionInputStatus.value : 'pending';
        const notes = el.versionInputNotes.value.trim();
        if (!projId || !ver) return;
        const proj = state.projects.find((p) => p.id === projId);
        if (!proj) return;

        ensureEditableVersions(proj);
        if (nodeId) {
          const target = proj.versions.find((v) => v.id === nodeId);
          if (target) {
            target.ver = ver;
            target.status = status;
            target.notes = notes;
          }
          showToast(`Versión "${ver}" actualizada en ${proj.title}.`);
          recordActivity('ver_edit', 'version', `Versión ${ver} actualizada · ${proj.title}`, notes, proj.id);
        } else {
          proj.versions.push({
            id: 'v_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            ver,
            status,
            notes,
          });
          recordActivity('ver_add', 'version', `Nueva versión ${ver} · ${proj.title}`, notes, proj.id);
          showToast(`Versión "${ver}" añadida a ${proj.title}.`);
        }
        saveState(true);
        closeVersionModal();
        renderAll();
        UIAudio.save();
      });
    }
    if (el.versionDeleteBtn) {
      el.versionDeleteBtn.addEventListener('click', () => {
        if (state.portfolioMode) return;
        const projId = el.versionProjId.value.trim();
        const nodeId = el.versionNodeId.value.trim();
        const proj = state.projects.find((p) => p.id === projId);
        if (!proj || !nodeId) return;
        ensureEditableVersions(proj);
        proj.versions = proj.versions.filter((v) => v.id !== nodeId);
        saveState(true);
        closeVersionModal();
        renderAll();
        UIAudio.del();
        showToast('Versión eliminada.');
      });
    }
    el.btnDownloadDataJs.addEventListener('click', downloadUpdatedDataJs);
    el.btnCopyDataJs.addEventListener('click', copyUpdatedDataJs);
    el.btnExportJson.addEventListener('click', exportJSON);
    el.btnImportJson.addEventListener('click', () => { el.inputImportJson.value = ''; el.inputImportJson.click(); });
    el.inputImportJson.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importJSONFile(f); });
    el.btnCopySummary.addEventListener('click', copyRoadmapSummary);
    el.btnResetDefaults.addEventListener('click', () => {
      if (!state.confirmResetArmed) {
        state.confirmResetArmed = true;
        el.btnResetDefaults.textContent = '⚠️ Clic de nuevo para restaurar';
        return;
      }
      state.hubTitle = DEFAULT_HUB_TITLE;
      state.projects = cloneDeep(DEFAULT_PROJECTS);
      el.hubTitle.textContent = state.hubTitle;
      saveState(true); closeDataModal(); renderAll(); UIAudio.save();
      showToast('Proyectos base restaurados desde js/data.js.');
    });

    if (el.wsCloseX) el.wsCloseX.addEventListener('click', closeWorkspaceModal);
    if (el.btnManageWorkspaces) el.btnManageWorkspaces.addEventListener('click', () => { UIAudio.click(); openWorkspaceModal(); });
    if (el.workspaceSelect) el.workspaceSelect.addEventListener('change', (e) => { if (switchWorkspace(e.target.value)) UIAudio.click(); });
    if (el.btnOpenProfile) el.btnOpenProfile.addEventListener('click', () => { UIAudio.click(); openProfileModal(); });
    if (el.profileCloseX) el.profileCloseX.addEventListener('click', closeProfileModal);
    if (el.btnLiveCheck) el.btnLiveCheck.addEventListener('click', () => { checkLiveStatus(true); });
    if (el.btnProfileLiveCheck) el.btnProfileLiveCheck.addEventListener('click', () => { checkLiveStatus(true); });
    if (el.btnProfileExportPng) el.btnProfileExportPng.addEventListener('click', exportProfilePng);
    if (el.btnProfileEdit) {
      el.btnProfileEdit.addEventListener('click', () => {
        closeProfileModal();
        openWorkspaceModal();
      });
    }
    if (el.btnProfileCopyLink) {
      el.btnProfileCopyLink.addEventListener('click', () => {
        const hash = encodePublicProfileHash();
        const base = window.location ? (window.location.origin + window.location.pathname) : '';
        const url = base + hash;
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(url).then(() => showToast('Enlace público del perfil copiado.')).catch(() => { copyTextReliable(url); showToast('Enlace público del perfil copiado.'); });
        } else {
          copyTextReliable(url);
          showToast('Enlace público del perfil copiado.');
        }
      });
    }
    if (el.btnExitSharedProfile) {
      el.btnExitSharedProfile.addEventListener('click', () => {
        state.sharedProfileView = null;
        if (el.sharedProfileBanner) el.sharedProfileBanner.classList.add('hidden');
        try {
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', window.location.pathname + (window.location.search || ''));
          }
        } catch (_) {}
        loadState();
        if (el.hubTitle) el.hubTitle.textContent = state.hubTitle;
        togglePortfolioMode(!isPmgAdmin(), true);
        UIAudio.click();
      });
    }
    if (el.wsList) {
      el.wsList.addEventListener('click', (e) => {
        const sw = e.target.closest('[data-ws-switch]');
        if (sw) {
          switchWorkspace(sw.getAttribute('data-ws-switch'));
          UIAudio.click();
          return;
        }
        const del = e.target.closest('[data-ws-del]');
        if (del) {
          const wid = del.getAttribute('data-ws-del');
          if (state.confirmDeleteWsId !== wid) {
            state.confirmDeleteWsId = wid;
            renderWorkspaceModal();
            return;
          }
          state.confirmDeleteWsId = null;
          const res = deleteWorkspace(wid);
          if (res.ok) {
            UIAudio.del();
            showToast('Espacio eliminado.');
          }
        }
      });
    }
    if (el.wsEditForm) {
      el.wsEditForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const ws = getActiveWorkspace();
        if (!ws || state.portfolioMode) return;
        ws.name = (el.wsEditName && el.wsEditName.value.trim()) || ws.name;
        ws.slug = ws.id === 'ws_main' ? 'principal' : slugifyWs(ws.name);
        ws.desc = el.wsEditDesc ? el.wsEditDesc.value.trim() : ws.desc;
        ws.accent = el.wsEditAccent ? el.wsEditAccent.value : ws.accent;
        ws.isPublic = el.wsEditPublic ? el.wsEditPublic.checked : true;
        ws.profile = {
          handle: el.wsEditHandle ? el.wsEditHandle.value.trim() : '',
          role: el.wsEditRole ? el.wsEditRole.value.trim() : '',
          bio: el.wsEditBio ? el.wsEditBio.value.trim() : '',
          website: el.wsEditWebsite ? el.wsEditWebsite.value.trim() : '',
        };
        recordActivity('ws_edit', 'system', 'Perfil del espacio actualizado', ws.name, '');
        saveState(true);
        renderWorkspaceBar();
        renderWorkspaceModal();
        UIAudio.save();
        showToast('Configuración de espacio guardada.');
      });
    }
    if (el.wsCreateForm) {
      el.wsCreateForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (state.portfolioMode) return;
        const name = el.wsNewName ? el.wsNewName.value.trim() : '';
        const template = el.wsNewTemplate ? el.wsNewTemplate.value : 'blank';
        const res = createWorkspace({ name, template });
        if (!res.ok) {
          showToast(res.reason === 'limit' ? 'Límite de espacios alcanzado (10).' : 'Escribe un nombre para el nuevo espacio.');
          return;
        }
        if (el.wsNewName) el.wsNewName.value = '';
        UIAudio.save();
        showToast(`Espacio "${res.workspace.name}" creado.`);
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (el.iconPickerModal && !el.iconPickerModal.classList.contains('hidden')) closeIconPickerModal();
        else if (el.versionModal && !el.versionModal.classList.contains('hidden')) closeVersionModal();
        else if (el.workspaceModal && !el.workspaceModal.classList.contains('hidden')) closeWorkspaceModal();
        else if (el.profileModal && !el.profileModal.classList.contains('hidden')) closeProfileModal();
        else if (!el.editorModal.classList.contains('hidden')) closeEditorModal();
        else if (!el.detailModal.classList.contains('hidden')) closeDetailModal();
        else if (!el.dataModal.classList.contains('hidden')) closeDataModal();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'k' && el.searchInput) {
        e.preventDefault();
        el.searchInput.focus();
        el.searchInput.select();
        return;
      }

      const tag = document.activeElement ? document.activeElement.tagName : '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
      if (editing) return;

      if (mod && k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoPmg();
      } else if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) {
        e.preventDefault();
        redoPmg();
      }
    });
  }

    async function syncFromCloud() {
        if (!window.PMG_CLOUD || !window.PMG_CLOUD.isConfigured()) return;
        try {
        const resp = await window.PMG_CLOUD.fetchCloudState();
        if (resp && resp.ok && !resp.empty && (Array.isArray(resp.workspaces) || (Array.isArray(resp.projects) && resp.projects.length > 0))) {
            if (state.sharedProfileView) return;
            if (Array.isArray(resp.workspaces) && resp.workspaces.length > 0) {
              const healed = ensureWorkspacesLoaded({
                workspaces: resp.workspaces,
                activeWorkspaceId: state.activeWorkspaceId || resp.activeWorkspaceId || 'ws_main',
                projects: resp.projects,
              });
              const norm = normalizeBuiltInProjects(state.projects);
              if (el.hubTitle) el.hubTitle.textContent = state.hubTitle;
              saveState((norm.changed || healed) && isPmgAdmin());
              if (!norm.changed && !healed) setUnsavedIndicator(false);
              renderAll();
              return;
            }
            if (resp.hubTitle) {
              state.hubTitle = resp.hubTitle;
              el.hubTitle.textContent = state.hubTitle;
            }
            state.projects = resp.projects;
            if (Array.isArray(resp.savedFilters)) state.savedFilters = sanitizeSavedFilters(resp.savedFilters);
            if (Array.isArray(resp.activityLog)) state.activityLog = sanitizeActivityLog(resp.activityLog);
            const norm = normalizeBuiltInProjects(state.projects);
            seedInitialActivityIfEmpty();
            syncActiveWorkspaceSnapshot();
            saveState(norm.changed && isPmgAdmin());
            if (!norm.changed) setUnsavedIndicator(false);
            renderAll();
        }
        } catch (err) {
        console.warn('No se pudo sincronizar con la nube (usando copia local):', err);
        }
    }

    function exportTreePng() {
      const filtered = getFilteredProjects();
      const activeOnly = filtered.filter((p) => p.status === 'published' || p.status === 'in_progress');
      const items = state.treeScope === 'published'
        ? (activeOnly.length ? activeOnly : filtered)
        : filtered;

      if (!items.length) {
        showToast('No hay proyectos visibles para exportar.');
        return false;
      }

      const PAD_X = 48;
      const TOP_HEADER = 128;
      const FOOTER_H = 56;
      const ROOT_W = 210;
      const ROOT_H = 112;
      const PROJ_X = PAD_X + ROOT_W + 84;
      const PROJ_W = 244;
      const PROJ_H = 86;
      const VER_START_X = PROJ_X + PROJ_W + 58;
      const VER_W = 180;
      const VER_H = 86;
      const VER_GAP_X = 36;
      const ROW_H = 118;

      let maxRight = VER_START_X + 220;
      let doneC = 0;
      let devC = 0;
      let pendC = 0;
      let msDoneC = 0;
      let msTotalC = 0;

      items.forEach((p) => {
        const vers = getProjectVersions(p);
        vers.forEach((v) => {
          if (v.status === 'done') doneC += 1;
          else if (v.status === 'in_progress') devC += 1;
          else pendC += 1;
        });
        const ms = getMilestoneStats(p);
        msDoneC += ms.done;
        msTotalC += ms.total;
        maxRight = Math.max(maxRight, VER_START_X + vers.length * (VER_W + VER_GAP_X));
      });

      const logicalW = Math.max(1200, maxRight + PAD_X);
      const logicalH = Math.max(540, TOP_HEADER + items.length * ROW_H + FOOTER_H + 24);
      const scale = Math.min(2, 4096 / Math.max(logicalW, logicalH));

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(logicalW * scale);
      canvas.height = Math.round(logicalH * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        showToast('Canvas 2D no disponible para exportar PNG.');
        return false;
      }

      if (typeof ctx.scale === 'function') ctx.scale(scale, scale);

      const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      const wrapText = (text, maxW, maxLines) => {
        const words = String(text || '').split(/\s+/);
        const lines = [];
        let cur = '';
        for (let i = 0; i < words.length; i++) {
          const test = cur ? cur + ' ' + words[i] : words[i];
          if (ctx.measureText(test).width > maxW && cur) {
            lines.push(cur);
            cur = words[i];
            if (lines.length >= maxLines) break;
          } else {
            cur = test;
          }
        }
        if (cur && lines.length < maxLines) lines.push(cur);
        return lines;
      };

      // Fondo oscuro + retícula sutil
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, logicalW, logicalH);

      const g1 = ctx.createRadialGradient(140, logicalH * 0.45, 20, 140, logicalH * 0.45, 420);
      g1.addColorStop(0, 'rgba(99, 102, 241, 0.16)');
      g1.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, logicalW, logicalH);

      ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
      for (let gx = 24; gx < logicalW; gx += 28) {
        for (let gy = 24; gy < logicalH; gy += 28) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // Cabecera
      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 15px Inter, system-ui, sans-serif';
      ctx.fillText('PROYECTMAPG v2.0  ·  ÁRBOL DE VERSIONES Y DEPENDENCIAS', PAD_X, 46);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 32px Inter, system-ui, sans-serif';
      ctx.fillText(state.hubTitle || 'ProyectMapG', PAD_X, 86);

      const dateStr = new Date().toISOString().slice(0, 10);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 15px Inter, system-ui, sans-serif';
      ctx.fillText(
        `${items.length} proyectos  ·  ${doneC} completadas  ·  ${devC} en curso  ·  ${pendC} pendientes` +
        (msTotalC > 0 ? `  ·  ${msDoneC}/${msTotalC} hitos` : '') +
        `  ·  ${dateStr}`,
        PAD_X,
        112
      );

      // Posición raíz
      const rootY = TOP_HEADER + Math.round((items.length * ROW_H - ROOT_H) / 2);
      const rootRightX = PAD_X + ROOT_W;
      const rootMidY = rootY + Math.round(ROOT_H / 2);

      const posMap = new Map();
      items.forEach((proj, i) => {
        const py = TOP_HEADER + i * ROW_H + Math.round((ROW_H - PROJ_H) / 2);
        posMap.set(proj.id, { x: PROJ_X, y: py + Math.round(PROJ_H / 2), topY: py });
      });

      const edgeColor = (st) => st === 'published' ? '#34d399' : (st === 'in_progress' ? '#22d3ee' : (st === 'ideas' ? '#e879f9' : '#818cf8'));

      // Curvas raíz -> proyectos
      items.forEach((proj) => {
        const pos = posMap.get(proj.id);
        const cx = Math.round((rootRightX + PROJ_X) / 2);
        ctx.strokeStyle = edgeColor(proj.status);
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.moveTo(rootRightX, rootMidY);
        ctx.bezierCurveTo(cx, rootMidY, cx, pos.y, PROJ_X, pos.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      });

      // Flechas de dependencias entre proyectos
      if (state.treeShowDeps) {
        let arcIdx = 0;
        items.forEach((proj) => {
          const toPos = posMap.get(proj.id);
          getProjectDependencies(proj).forEach((dep) => {
            const fromPos = posMap.get(dep.id);
            if (!fromPos || !toPos) return;
            arcIdx += 1;
            const ctrlX = Math.max(20, PROJ_X - 42 - ((arcIdx % 3) * 14));
            ctx.strokeStyle = dep.status === 'published' ? '#a78bfa' : '#f59e0b';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(fromPos.x, fromPos.y);
            ctx.bezierCurveTo(ctrlX, fromPos.y, ctrlX, toPos.y, toPos.x - 2, toPos.y);
            ctx.stroke();
            ctx.setLineDash([]);
          });
        });
      }

      // Nodo Hub Raíz
      roundRect(PAD_X, rootY, ROOT_W, ROOT_H, 20);
      ctx.fillStyle = 'rgba(24, 30, 68, 0.96)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.62)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 18px Inter, system-ui, sans-serif';
      ctx.fillText('RDev × Gemini', PAD_X + 20, rootY + 46);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 13px Inter, system-ui, sans-serif';
      ctx.fillText('Hub Raíz', PAD_X + 20, rootY + 68);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.fillText(`${items.length} ramas · ${doneC + devC + pendC} ver.`, PAD_X + 20, rootY + 92);

      // Proyectos y versiones
      items.forEach((proj, i) => {
        const pos = posMap.get(proj.id);
        const sMeta = STATUS_META[proj.status] || STATUS_META.pending;
        const pMs = getMilestoneStats(proj);
        const vers = getProjectVersions(proj);

        roundRect(PROJ_X, pos.topY, PROJ_W, PROJ_H, 16);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.fill();
        ctx.strokeStyle = edgeColor(proj.status);
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 14px Inter, system-ui, sans-serif';
        ctx.fillText(String(proj.title || '').slice(0, 26), PROJ_X + 16, pos.topY + 29);

        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 12px Inter, system-ui, sans-serif';
        ctx.fillText(`${proj.version || 'v1.0'}  ·  ${sMeta.label}`, PROJ_X + 16, pos.topY + 50);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 11px Inter, system-ui, sans-serif';
        ctx.fillText(
          `${vers.length} ver.` + (pMs.total > 0 ? `  ·  ${pMs.done}/${pMs.total} hitos` : ''),
          PROJ_X + 16,
          pos.topY + 70
        );

        vers.forEach((v, j) => {
          const vx = VER_START_X + j * (VER_W + VER_GAP_X);
          const vy = TOP_HEADER + i * ROW_H + Math.round((ROW_H - VER_H) / 2);
          const vMidY = vy + Math.round(VER_H / 2);
          const prevX = j === 0 ? PROJ_X + PROJ_W : vx - VER_GAP_X;
          const vStatus = VERSION_STATUS_META[v.status] ? v.status : 'pending';
          const vColor = vStatus === 'done' ? '#34d399' : (vStatus === 'in_progress' ? '#22d3ee' : (isMajorVersion(v.ver) ? '#fbbf24' : '#818cf8'));

          ctx.strokeStyle = vColor;
          ctx.lineWidth = 2;
          if (vStatus === 'pending') ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(prevX, pos.y);
          ctx.lineTo(vx, vMidY);
          ctx.stroke();
          ctx.setLineDash([]);

          roundRect(vx, vy, VER_W, VER_H, 14);
          ctx.fillStyle = vStatus === 'done' ? 'rgba(16, 185, 129, 0.14)' : (vStatus === 'in_progress' ? 'rgba(6, 182, 212, 0.16)' : 'rgba(30, 41, 59, 0.8)');
          ctx.fill();
          ctx.strokeStyle = vColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = '800 13px Inter, system-ui, sans-serif';
          ctx.fillText(String(v.ver || ''), vx + 12, vy + 24);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '500 11px Inter, system-ui, sans-serif';
          const noteLines = wrapText(v.notes || 'Sin notas.', VER_W - 24, 2);
          noteLines.forEach((nl, li) => ctx.fillText(nl, vx + 12, vy + 46 + li * 16));
        });
      });

      // Pie de marca
      ctx.fillStyle = '#64748b';
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      ctx.fillText('ProyectMapG v2.0 · RDev × Gemini • Hub', PAD_X, logicalH - 22);

      try {
        const dataUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `proyectmapg_arbol_${dateStr}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        UIAudio.save();
        showToast('Árbol exportado en PNG HD.');
        return dataUrl;
      } catch (_) {
        showToast('No se pudo exportar la imagen PNG.');
        return false;
      }
    }

    function init() {
        loadState();
        el.hubTitle.textContent = state.hubTitle;
        updateSoundButtonUI();
        bindEvents();
        const isShared = tryLoadHashContext();
        if (!isShared) {
          togglePortfolioMode(!isPmgAdmin(), true);
        }
        if (window.RDEV_CLOUD && typeof window.RDEV_CLOUD.bindAdminTrigger === 'function') {
          window.RDEV_CLOUD.bindAdminTrigger(el.btnAuth, (isAdmin) => syncAdminAccessUI(isAdmin), { variant: 'header' });
        }
        if (!isShared) {
          syncFromCloud();
        }
        if (window.location && /^https?:$/i.test(window.location.protocol)) {
          setTimeout(() => checkLiveStatus(false), 600);
        }
    }

  window.PMG_API = {
    hasDependencyCycle,
    addProjectDependency,
    removeProjectDependency,
    getProjectDependencies,
    getUnmetDependencies,
    addProjectMilestone,
    cycleMilestoneStatus,
    removeProjectMilestone,
    getProjectMilestones,
    normalizeBuiltInProjects,
    exportTreePng,
    computeProductivityStats,
    recordActivity,
    saveFilterPreset,
    applyFilterPreset,
    deleteFilterPreset,
    createWorkspace,
    switchWorkspace,
    deleteWorkspace,
    getWorkspaces: () => state.workspaces,
    getActiveWorkspace,
    encodePublicProfileHash,
    decodePublicProfileHash,
    exportProfilePng,
    checkLiveStatus,
    getSavedFilters: () => state.savedFilters,
    getActivityLog: () => state.activityLog,
    getState: () => state,
  };


  window.addEventListener('DOMContentLoaded', init);
})();