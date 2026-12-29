/**
 * =========================================================================
 * DADO 3D & RETOS v1.2 · MOTOR DE MACROS RPG (window.DADO_MACROS)
 * - Parser de fórmulas tabletop: [N]d<caras>[kh<K>|kl<K>] +/- mod
 * - Ventaja / Desventaja, Keep Highest / Keep Lowest
 * - Umbrales críticos (20 / 19-20 / 18-20) y 4 reglas de crítico
 * - Evaluación opcional de CD (Clase de Dificultad) y presets RPG
 * =========================================================================
 */
window.DADO_MACROS = (function () {
  'use strict';

  const VALID_SIDES = [4, 6, 8, 10, 12, 20];
  const MAX_DICE = 12;
  const MAX_MOD = 99;
  const MIN_MOD = -99;

  const CATEGORIES = [
    { id: 'ataque', label: 'Ataque', color: '#38bdf8' },
    { id: 'dano', label: 'Daño', color: '#fb7185' },
    { id: 'conjuro', label: 'Conjuro', color: '#fbbf24' },
    { id: 'salvacion', label: 'Salvación', color: '#a78bfa' },
    { id: 'atributo', label: 'Atributo', color: '#22d3ee' },
    { id: 'propia', label: 'Propia', color: '#34d399' },
  ];

  const CRIT_THRESHOLDS = [20, 19, 18];

  const CRIT_RULES = [
    { id: 'standard', label: 'Solo avisar', desc: 'Marca crítico sin multiplicar' },
    { id: 'double_dice', label: 'Dados ×2', desc: 'Duplica la suma de dados en crítico' },
    { id: 'double_total', label: 'Total ×2', desc: 'Duplica el total final en crítico' },
    { id: 'max_bonus', label: 'Máx + Dado', desc: 'Suma el valor máximo de los dados al crítico' },
  ];

  const ROLL_MODES = [
    { id: 'normal', label: 'Normal' },
    { id: 'adv', label: 'Ventaja' },
    { id: 'dis', label: 'Desventaja' },
    { id: 'kh', label: 'Mejores N' },
    { id: 'kl', label: 'Menores N' },
  ];

  const STARTER_MACROS = [
    {
      id: 'm_atk',
      name: 'Ataque Espada',
      cat: 'ataque',
      formula: '1d20+5',
      mode: 'normal',
      keepCount: 1,
      critThreshold: 20,
      critRule: 'standard',
      dc: null,
      pinned: true,
    },
    {
      id: 'm_adv',
      name: 'Ataque Ventaja',
      cat: 'ataque',
      formula: '1d20+6',
      mode: 'adv',
      keepCount: 1,
      critThreshold: 19,
      critRule: 'standard',
      dc: null,
      pinned: true,
    },
    {
      id: 'm_dmg',
      name: 'Daño Arma',
      cat: 'dano',
      formula: '2d8+4',
      mode: 'normal',
      keepCount: 1,
      critThreshold: 20,
      critRule: 'double_dice',
      dc: null,
      pinned: true,
    },
    {
      id: 'm_fire',
      name: 'Bola de Fuego',
      cat: 'conjuro',
      formula: '8d6',
      mode: 'normal',
      keepCount: 1,
      critThreshold: 20,
      critRule: 'standard',
      dc: 15,
      pinned: true,
    },
    {
      id: 'm_save',
      name: 'Salvación CD 14',
      cat: 'salvacion',
      formula: '1d20+3',
      mode: 'normal',
      keepCount: 1,
      critThreshold: 20,
      critRule: 'standard',
      dc: 14,
      pinned: true,
    },
    {
      id: 'm_stat',
      name: 'Atributo 4d6↑3',
      cat: 'atributo',
      formula: '4d6kh3',
      mode: 'kh',
      keepCount: 3,
      critThreshold: 20,
      critRule: 'standard',
      dc: null,
      pinned: true,
    },
  ];

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function sanitizeCategory(id) {
    return CATEGORIES.some(function (c) { return c.id === id; }) ? id : 'propia';
  }

  function getCategory(id) {
    const clean = sanitizeCategory(id);
    return CATEGORIES.find(function (c) { return c.id === clean; }) || CATEGORIES[CATEGORIES.length - 1];
  }

  function sanitizeCritThreshold(val) {
    const n = parseInt(val, 10);
    if (n === 18 || n === 19 || n === 20) return n;
    return 20;
  }

  function sanitizeCritRule(id) {
    return CRIT_RULES.some(function (r) { return r.id === id; }) ? id : 'standard';
  }

  function getCritRule(id) {
    const clean = sanitizeCritRule(id);
    return CRIT_RULES.find(function (r) { return r.id === clean; }) || CRIT_RULES[0];
  }

  function sanitizeMode(id) {
    return ROLL_MODES.some(function (m) { return m.id === id; }) ? id : 'normal';
  }

  function sanitizeDC(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = parseInt(val, 10);
    if (!Number.isFinite(n) || n <= 0) return null;
    return clamp(n, 1, 99);
  }

  function sanitizeModifier(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return clamp(Math.round(n), MIN_MOD, MAX_MOD);
  }

  function sanitizeKeepCount(val) {
    const n = parseInt(val, 10);
    if (!Number.isFinite(n) || n < 1) return 1;
    return clamp(n, 1, MAX_DICE - 1);
  }

  function buildNormalizedFormula(tray, modifier, mode, keepCount) {
    const counts = {};
    (tray || []).forEach(function (s) {
      counts[s] = (counts[s] || 0) + 1;
    });
    const keys = Object.keys(counts).map(Number).sort(function (a, b) { return b - a; });
    if (!keys.length) return '1d6';

    let base = keys.map(function (s) { return counts[s] + 'd' + s; }).join('+');
    if (keys.length === 1 && (mode === 'kh' || mode === 'kl')) {
      const k = clamp(keepCount || 1, 1, Math.max(1, (tray || []).length));
      if (k < (tray || []).length) base += mode + k;
    } else if (mode === 'adv' && tray.length === 2 && tray[0] === tray[1]) {
      base = '2d' + tray[0] + 'kh1';
    } else if (mode === 'dis' && tray.length === 2 && tray[0] === tray[1]) {
      base = '2d' + tray[0] + 'kl1';
    }

    const mod = sanitizeModifier(modifier);
    if (mod > 0) base += '+' + mod;
    else if (mod < 0) base += String(mod);
    return base;
  }

  function parseFormula(expr) {
    const raw = String(expr || '').replace(/\s+/g, '').toLowerCase();
    if (!raw) {
      return { ok: false, error: 'Escribe una fórmula (ej: 1d20+5 o 4d6kh3).' };
    }
    if (!/^[0-9dkhl+\-]+$/.test(raw)) {
      return { ok: false, error: 'Caracteres no válidos. Usa dados (d4..d20), kh/kl y +/-.' };
    }

    const tokens = raw.match(/[+\-]?[^+\-]+/g);
    if (!tokens || !tokens.length) {
      return { ok: false, error: 'Fórmula incompleta.' };
    }

    const tray = [];
    let modifier = 0;
    let mode = 'normal';
    let keepCount = 1;
    let diceGroupCount = 0;
    let sawKeepOnFirst = false;

    for (let i = 0; i < tokens.length; i++) {
      let tok = tokens[i];
      let sign = 1;
      if (tok[0] === '+') {
        tok = tok.slice(1);
      } else if (tok[0] === '-') {
        sign = -1;
        tok = tok.slice(1);
      }
      if (!tok) {
        return { ok: false, error: 'Hay un operador sin valor.' };
      }

      const dMatch = tok.match(/^(\d*)d(\d+)(?:(kh|kl)(\d*))?$/);
      if (dMatch) {
        if (sign < 0) {
          return { ok: false, error: 'No se admiten dados negativos.' };
        }
        const count = dMatch[1] ? parseInt(dMatch[1], 10) : 1;
        const sides = parseInt(dMatch[2], 10);
        const keepOp = dMatch[3] || '';
        const keepNum = dMatch[4] ? parseInt(dMatch[4], 10) : 1;

        if (!Number.isFinite(count) || count < 1) {
          return { ok: false, error: 'La cantidad de dados debe ser mayor que 0.' };
        }
        if (VALID_SIDES.indexOf(sides) === -1) {
          return { ok: false, error: 'Dado d' + sides + ' no soportado. Usa d4, d6, d8, d10, d12 o d20.' };
        }
        if (tray.length + count > MAX_DICE) {
          return { ok: false, error: 'Máximo ' + MAX_DICE + ' dados simultáneos por tirada.' };
        }
        for (let c = 0; c < count; c++) tray.push(sides);
        diceGroupCount++;

        if (keepOp) {
          if (!Number.isFinite(keepNum) || keepNum < 1 || keepNum >= count) {
            return { ok: false, error: 'El valor de ' + keepOp + ' debe estar entre 1 y ' + (count - 1) + '.' };
          }
          if (sawKeepOnFirst) {
            return { ok: false, error: 'Solo se admite un selector kh/kl por fórmula.' };
          }
          sawKeepOnFirst = true;
          mode = keepOp;
          keepCount = keepNum;
        }
      } else if (/^\d+$/.test(tok)) {
        modifier += sign * parseInt(tok, 10);
      } else {
        return { ok: false, error: 'Término inválido: "' + tok + '".' };
      }
    }

    if (!tray.length) {
      return { ok: false, error: 'Incluye al menos un dado (ej: 1d20+5).' };
    }

    // Convertir 2d20kh1 / 2d20kl1 exacto a ventaja / desventaja
    if (diceGroupCount === 1 && tray.length === 2 && tray[0] === 20 && tray[1] === 20 && keepCount === 1) {
      if (mode === 'kh') mode = 'adv';
      else if (mode === 'kl') mode = 'dis';
    }

    modifier = sanitizeModifier(modifier);
    const normalized = buildNormalizedFormula(tray, modifier, mode, keepCount);

    return {
      ok: true,
      tray: tray,
      modifier: modifier,
      mode: mode,
      keepCount: keepCount,
      normalized: normalized,
    };
  }

  function buildLaunchSpecs(tray, mode) {
    if (Array.isArray(tray) && tray.indexOf('jenga') !== -1) {
      return ['jenga'];
    }
    const cleanTray = Array.isArray(tray) && tray.length
      ? tray.filter(function (s) { return VALID_SIDES.indexOf(Number(s)) !== -1; })
        .map(function (s) { return Number(s); })
        .slice(0, MAX_DICE)
      : [6];
    if (!cleanTray.length) return [6];
    const cleanMode = sanitizeMode(mode);
    if ((cleanMode === 'adv' || cleanMode === 'dis') && cleanTray.length === 1) {
      return [cleanTray[0], cleanTray[0]];
    }
    return cleanTray;
  }

  function evaluateRoll(rawDice, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const mode = sanitizeMode(opts.mode);
    const modifier = sanitizeModifier(opts.modifier);
    const critThreshold = sanitizeCritThreshold(opts.critThreshold);
    const critRule = sanitizeCritRule(opts.critRule);
    const dc = sanitizeDC(opts.dc);

    const dice = (Array.isArray(rawDice) ? rawDice : []).map(function (d) {
      return {
        sides: d.sides === 'jenga' ? 'jenga' : (Number(d.sides) || 6),
        value: Number(d.value) || 1,
        color: d.color || '#e2e8f0',
        dropped: false,
      };
    });

    let keepCount = sanitizeKeepCount(opts.keepCount);
    if (dice.length >= 2) {
      if (mode === 'adv') {
        let bestIdx = 0;
        for (let i = 1; i < dice.length; i++) {
          if (dice[i].value > dice[bestIdx].value) bestIdx = i;
        }
        dice.forEach(function (d, idx) { d.dropped = idx !== bestIdx; });
        keepCount = 1;
      } else if (mode === 'dis') {
        let worstIdx = 0;
        for (let i = 1; i < dice.length; i++) {
          if (dice[i].value < dice[worstIdx].value) worstIdx = i;
        }
        dice.forEach(function (d, idx) { d.dropped = idx !== worstIdx; });
        keepCount = 1;
      } else if (mode === 'kh' || mode === 'kl') {
        const k = clamp(keepCount, 1, dice.length);
        const order = dice.map(function (d, idx) { return { idx: idx, value: d.value }; });
        order.sort(function (a, b) {
          if (b.value !== a.value) return mode === 'kh' ? (b.value - a.value) : (a.value - b.value);
          return a.idx - b.idx;
        });
        const keepSet = {};
        for (let i = 0; i < k; i++) keepSet[order[i].idx] = true;
        dice.forEach(function (d, idx) { d.dropped = !keepSet[idx]; });
        keepCount = k;
      }
    }

    const keptDice = dice.filter(function (d) { return !d.dropped; });
    const baseSum = keptDice.reduce(function (s, d) { return s + d.value; }, 0);

    const numericKept = keptDice.filter(function (d) { return d.sides !== 'jenga'; });
    const hasD20Crit = numericKept.some(function (d) { return d.sides === 20 && d.value >= critThreshold; });
    const hasD20Fumble = numericKept.some(function (d) { return d.sides === 20 && d.value === 1; });
    const allMax = numericKept.length >= 2 && numericKept.every(function (d) { return d.value === d.sides; });
    const crit = hasD20Crit || allMax;
    const fumble = !crit && hasD20Fumble && numericKept.length === 1;

    let critBonus = 0;
    if (crit) {
      if (critRule === 'double_dice') {
        critBonus = baseSum;
      } else if (critRule === 'double_total') {
        critBonus = Math.max(0, baseSum + modifier);
      } else if (critRule === 'max_bonus') {
        critBonus = keptDice.reduce(function (s, d) { return s + d.sides; }, 0);
      }
    }

    const total = baseSum + modifier + critBonus;

    let dcPassed = null;
    let dcLabel = '';
    if (dc !== null) {
      if (crit) {
        dcPassed = true;
        dcLabel = 'ÉXITO CRÍTICO';
      } else if (fumble) {
        dcPassed = false;
        dcLabel = 'FALLO CRÍTICO';
      } else {
        dcPassed = total >= dc;
        dcLabel = dcPassed ? 'ÉXITO' : 'FALLO';
      }
    }

    return {
      dice: dice,
      keptDice: keptDice,
      baseSum: baseSum,
      modifier: modifier,
      critBonus: critBonus,
      total: total,
      crit: crit,
      fumble: fumble,
      critRule: critRule,
      critThreshold: critThreshold,
      mode: mode,
      keepCount: keepCount,
      dc: dc,
      dcPassed: dcPassed,
      dcLabel: dcLabel,
    };
  }

  function sanitizeMacro(raw, fallbackIdx) {
    if (!raw || typeof raw !== 'object') return null;
    const parsed = parseFormula(raw.formula || '1d6');
    const safeFormula = parsed.ok ? String(raw.formula).trim().replace(/\s+/g, '') : '1d6';
    const safeMode = sanitizeMode(raw.mode || (parsed.ok ? parsed.mode : 'normal'));
    const safeKeep = sanitizeKeepCount(raw.keepCount !== undefined ? raw.keepCount : (parsed.ok ? parsed.keepCount : 1));
    const name = String(raw.name || '').trim().slice(0, 32) || ('Macro ' + ((fallbackIdx || 0) + 1));
    const id = typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 40)
      : ('m_' + Date.now() + '_' + (fallbackIdx || 0));

    return {
      id: id,
      name: name,
      cat: sanitizeCategory(raw.cat),
      formula: safeFormula,
      mode: safeMode,
      keepCount: safeKeep,
      critThreshold: sanitizeCritThreshold(raw.critThreshold),
      critRule: sanitizeCritRule(raw.critRule),
      dc: sanitizeDC(raw.dc),
      pinned: raw.pinned !== false,
    };
  }

  function describeFormulaHuman(exprOrParsed, modeOverride, keepOverride, dcOverride) {
    const parsed = (exprOrParsed && typeof exprOrParsed === 'object' && exprOrParsed.ok)
      ? exprOrParsed
      : parseFormula(exprOrParsed);
    if (!parsed || !parsed.ok || !Array.isArray(parsed.tray) || !parsed.tray.length) {
      return '';
    }
    const mode = modeOverride ? sanitizeMode(modeOverride) : parsed.mode;
    const keepCount = keepOverride !== undefined ? sanitizeKeepCount(keepOverride) : parsed.keepCount;
    const dc = dcOverride !== undefined ? sanitizeDC(dcOverride) : null;

    const counts = {};
    parsed.tray.forEach(function (s) {
      counts[s] = (counts[s] || 0) + 1;
    });
    const keys = Object.keys(counts).map(Number).sort(function (a, b) { return b - a; });

    let baseDesc = '';
    if (keys.length === 1 && parsed.tray.length === 1 && (mode === 'adv' || mode === 'dis')) {
      const s = keys[0];
      baseDesc = '2 dados de ' + s + ' caras (' + (mode === 'adv' ? 'Ventaja: toma el mayor' : 'Desventaja: toma el menor') + ')';
    } else if (keys.length === 1 && parsed.tray.length === 2 && mode === 'adv') {
      baseDesc = '2 dados de ' + keys[0] + ' caras (Ventaja: toma el mayor)';
    } else if (keys.length === 1 && parsed.tray.length === 2 && mode === 'dis') {
      baseDesc = '2 dados de ' + keys[0] + ' caras (Desventaja: toma el menor)';
    } else {
      const parts = keys.map(function (s) {
        const c = counts[s];
        return c + (c === 1 ? ' dado de ' : ' dados de ') + s + ' caras';
      });
      baseDesc = parts.join(' + ');
      if (mode === 'kh' && parsed.tray.length >= 2) {
        const k = clamp(keepCount || 1, 1, parsed.tray.length);
        baseDesc += ' (suma ' + (k === 1 ? 'el mejor' : ('los ' + k + ' mejores')) + ')';
      } else if (mode === 'kl' && parsed.tray.length >= 2) {
        const k = clamp(keepCount || 1, 1, parsed.tray.length);
        baseDesc += ' (suma ' + (k === 1 ? 'el menor' : ('los ' + k + ' menores')) + ')';
      }
    }

    if (parsed.modifier > 0) baseDesc += ' + ' + parsed.modifier;
    else if (parsed.modifier < 0) baseDesc += ' - ' + Math.abs(parsed.modifier);
    if (dc) baseDesc += ' · Meta ' + dc + '+';
    return baseDesc;
  }

  function getStarterMacros() {
    return STARTER_MACROS.map(function (m) { return Object.assign({}, m); });
  }

  return {
    VALID_SIDES: VALID_SIDES,
    MAX_DICE: MAX_DICE,
    MIN_MOD: MIN_MOD,
    MAX_MOD: MAX_MOD,
    CATEGORIES: CATEGORIES,
    CRIT_THRESHOLDS: CRIT_THRESHOLDS,
    CRIT_RULES: CRIT_RULES,
    ROLL_MODES: ROLL_MODES,
    STARTER_MACROS: STARTER_MACROS,
    sanitizeCategory: sanitizeCategory,
    getCategory: getCategory,
    sanitizeCritThreshold: sanitizeCritThreshold,
    sanitizeCritRule: sanitizeCritRule,
    getCritRule: getCritRule,
    sanitizeMode: sanitizeMode,
    sanitizeDC: sanitizeDC,
    sanitizeModifier: sanitizeModifier,
    sanitizeKeepCount: sanitizeKeepCount,
    sanitizeMacro: sanitizeMacro,
    buildNormalizedFormula: buildNormalizedFormula,
    describeFormulaHuman: describeFormulaHuman,
    parseFormula: parseFormula,
    buildLaunchSpecs: buildLaunchSpecs,
    evaluateRoll: evaluateRoll,
    getStarterMacros: getStarterMacros,
  };
})();
