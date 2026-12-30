/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS v1.4 · OSCILOSCOPIO DIGITAL (window.LOGIC_SCOPE)
 * - Extrae canales observables (Reloj, NE555 OUT, Switches, Botones, LEDs, Flip-Flops, CNT4)
 * - Ring buffer de hasta 64 muestras con renderizado HD DPR de ondas cuadradas
 * =========================================================================
 */
window.LOGIC_SCOPE = (function () {
  'use strict';

  const MAX_SAMPLES = 64;
  const COLORS = ['#34d399', '#22d3ee', '#fbbf24', '#a78bfa', '#fb7185', '#38bdf8', '#f97316', '#e2e8f0'];

  function extractSignalChannels(nodes, evalRes, customChips) {
    const C = window.LOGIC_CIRCUITS;
    const ev = evalRes || { nodeOutputs: {}, nodeInputs: {}, seqState: {} };
    const sortByPos = (a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x);
    const sorted = (nodes || []).slice().sort(sortByPos);

    const priority = {
      CLOCK: 0,
      IC_555: 1,
      INPUT: 2,
      TOGGLE_SW: 2,
      ROCKER_SW: 2,
      BUTTON: 3,
      DIP_2: 3,
      DIP_4: 3,
      DIP_8: 3,
      HEX_PAD: 3,
      LED: 4,
      PROBE: 4,
      BUZZER: 4,
      D_FF: 5,
      JK_FF: 5,
      T_FF: 5,
      COUNTER4: 6,
    };

    const items = [];
    sorted.forEach((n) => {
      if (!(n.type in priority)) return;
      const def = C && typeof C.getNodeDef === 'function' ? C.getNodeDef(n, customChips) : null;
      const outs = (ev.nodeOutputs && ev.nodeOutputs[n.id]) || [];
      const ins = (ev.nodeInputs && ev.nodeInputs[n.id]) || [];
      if (n.type === 'COUNTER4') {
        items.push({
          prio: priority.COUNTER4,
          key: `${n.id}:q0`,
          label: `${n.label || 'CNT4'} Q0`,
          val: outs[3] ? 1 : 0,
          kind: 'seq',
        });
        items.push({
          prio: priority.COUNTER4,
          key: `${n.id}:q3`,
          label: `${n.label || 'CNT4'} Q3`,
          val: outs[0] ? 1 : 0,
          kind: 'seq',
        });
      } else if (n.type === 'LED' || n.type === 'PROBE' || n.type === 'BUZZER') {
        items.push({
          prio: priority.LED,
          key: n.id,
          label: n.label || (def ? def.label : n.type),
          val: ins[0] ? 1 : 0,
          kind: 'out',
        });
      } else if (n.type === 'IC_555') {
        items.push({
          prio: priority.IC_555,
          key: n.id,
          label: `${n.label || 'NE555'} OUT`,
          val: outs[0] ? 1 : 0,
          kind: 'clk',
        });
      } else {
        items.push({
          prio: priority[n.type],
          key: n.id,
          label: n.label || (def ? def.label : n.type),
          val: outs[0] ? 1 : 0,
          kind: n.type === 'CLOCK' ? 'clk' : (def && def.category === 'in' ? 'in' : 'seq'),
        });
      }
    });

    items.sort((a, b) => a.prio - b.prio);
    return items.slice(0, 10).map((it, idx) => ({
      key: it.key,
      label: String(it.label).slice(0, 14),
      val: it.val ? 1 : 0,
      kind: it.kind,
      color: COLORS[idx % COLORS.length],
    }));
  }

  function createScopeState() {
    return {
      tick: 0,
      channels: [],
      samples: [],
    };
  }

  function pushScopeSample(scope, channels) {
    if (!scope) return;
    const chList = Array.isArray(channels) ? channels : [];
    scope.channels = chList;
    const values = Object.create(null);
    chList.forEach((ch) => {
      values[ch.key] = ch.val ? 1 : 0;
    });
    scope.tick += 1;
    scope.samples.push({ tick: scope.tick, values });
    if (scope.samples.length > MAX_SAMPLES) {
      scope.samples.splice(0, scope.samples.length - MAX_SAMPLES);
    }
  }

  function clearScope(scope) {
    if (!scope) return;
    scope.tick = 0;
    scope.samples = [];
  }

  function renderScopeCanvas(canvasEl, scope, selectedKeys, hoverIdx) {
    if (!canvasEl || !scope) return;
    const cssW = canvasEl.clientWidth || 720;
    const cssH = canvasEl.clientHeight || 200;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }
    const ctx = canvasEl.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#050812';
    ctx.fillRect(0, 0, cssW, cssH);

    const visibleChannels = (scope.channels || []).filter((ch) => (
      !selectedKeys || selectedKeys.size === 0 || selectedKeys.has(ch.key)
    ));
    const leftPad = 112;
    const rightPad = 14;
    const topPad = 12;
    const bottomPad = 18;
    const plotW = Math.max(60, cssW - leftPad - rightPad);
    const plotH = Math.max(40, cssH - topPad - bottomPad);

    if (!visibleChannels.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Agrega señales (Reloj, NE555, Switches o LEDs) para graficar el diagrama de tiempos.', cssW * 0.5, cssH * 0.5);
      return;
    }

    // Subtle vertical time grid
    const cols = 16;
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= cols; i += 1) {
      const gx = leftPad + (plotW * i) / cols;
      ctx.beginPath();
      ctx.moveTo(gx, topPad);
      ctx.lineTo(gx, topPad + plotH);
      ctx.stroke();
    }

    const laneH = plotH / visibleChannels.length;
    const samples = scope.samples || [];
    const stepX = plotW / Math.max(1, MAX_SAMPLES - 1);

    visibleChannels.forEach((ch, li) => {
      const laneTop = topPad + li * laneH;
      const laneBot = laneTop + laneH;
      const yHigh = laneTop + Math.max(5, laneH * 0.2);
      const yLow = laneBot - Math.max(5, laneH * 0.2);

      // Lane divider
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, laneBot);
      ctx.lineTo(cssW, laneBot);
      ctx.stroke();

      // Label badge on left
      ctx.fillStyle = ch.color;
      ctx.fillRect(8, laneTop + laneH * 0.5 - 5, 4, 10);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.label, 18, laneTop + laneH * 0.5);

      const curVal = samples.length ? (samples[samples.length - 1].values[ch.key] ? 1 : 0) : ch.val;
      ctx.fillStyle = curVal ? ch.color : '#64748b';
      ctx.font = '800 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(curVal), leftPad - 8, laneTop + laneH * 0.5);

      if (!samples.length) return;

      const startOffset = MAX_SAMPLES - samples.length;
      ctx.save();
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'miter';
      ctx.beginPath();

      for (let si = 0; si < samples.length; si += 1) {
        const v = samples[si].values[ch.key] ? 1 : 0;
        const x = leftPad + (startOffset + si) * stepX;
        const y = v ? yHigh : yLow;
        if (si === 0) {
          ctx.moveTo(x, y);
        } else {
          const prevV = samples[si - 1].values[ch.key] ? 1 : 0;
          const prevY = prevV ? yHigh : yLow;
          ctx.lineTo(x, prevY);
          if (v !== prevV) {
            ctx.lineTo(x, y);
          }
        }
      }
      ctx.stroke();

      // Highlight high-level segments with soft glow
      ctx.strokeStyle = ch.color;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    });

    // Hover guide cursor
    if (typeof hoverIdx === 'number' && hoverIdx >= 0 && hoverIdx < samples.length) {
      const startOffset = MAX_SAMPLES - samples.length;
      const hx = leftPad + (startOffset + hoverIdx) * stepX;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, topPad);
      ctx.lineTo(hx, topPad + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Bottom axis note
    ctx.fillStyle = '#64748b';
    ctx.font = '600 9.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`Muestras: ${samples.length}/${MAX_SAMPLES} · Tick #${scope.tick}`, cssW - rightPad, cssH - 3);
  }

  return {
    MAX_SAMPLES,
    extractSignalChannels,
    createScopeState,
    pushScopeSample,
    clearScope,
    renderScopeCanvas,
  };
})();
