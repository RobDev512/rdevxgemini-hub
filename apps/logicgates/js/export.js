/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS v2.0 · EXPORTACIÓN JSON / VERILOG
 * (window.LOGIC_EXPORT)
 * - Exportar / Importar circuitos completos en JSON (incluye rot, hotkey, color, chips)
 * - Generador estructural/dataflow de Verilog-2001 listo para simular o sintetizar
 * =========================================================================
 */
window.LOGIC_EXPORT = (function () {
  'use strict';

  function sanitizeVerilogId(raw, fallback) {
    let s = String(raw == null ? '' : raw)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!s) s = String(fallback || 'sig');
    if (/^[0-9]/.test(s)) s = `n_${s}`;
    return s;
  }

  function makeUniqueId(base, used) {
    let id = sanitizeVerilogId(base, 'sig');
    if (!used.has(id)) {
      used.add(id);
      return id;
    }
    let idx = 2;
    while (used.has(`${id}_${idx}`)) idx += 1;
    const next = `${id}_${idx}`;
    used.add(next);
    return next;
  }

  function exportCircuitJSON(stateObj) {
    const s = stateObj && typeof stateObj === 'object' ? stateObj : {};
    const payload = {
      schema: 'rdev-logicgates',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      presetId: s.presetId || null,
      nodes: Array.isArray(s.nodes) ? s.nodes : [],
      wires: Array.isArray(s.wires) ? s.wires : [],
      customChips: Array.isArray(s.customChips) ? s.customChips.filter((c) => c && !c.builtin) : [],
    };
    return JSON.stringify(payload, null, 2);
  }

  function importCircuitJSON(text) {
    if (typeof text !== 'string' || !text.trim()) {
      return { ok: false, error: 'El JSON está vacío.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      return { ok: false, error: `JSON inválido: ${err && err.message ? err.message : 'error de sintaxis'}` };
    }
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'El archivo debe contener un objeto JSON válido.' };
    }
    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
      return { ok: false, error: 'El circuito debe incluir un arreglo "nodes" con al menos 1 componente.' };
    }
    const validNodes = parsed.nodes.filter((n) => n && typeof n.id === 'string' && typeof n.type === 'string' && typeof n.x === 'number' && typeof n.y === 'number');
    if (!validNodes.length) {
      return { ok: false, error: 'Ningún nodo en "nodes" tiene id, type, x, y válidos.' };
    }
    const nodeIds = new Set(validNodes.map((n) => n.id));
    const rawWires = Array.isArray(parsed.wires) ? parsed.wires : [];
    const validWires = rawWires.filter((w) => w && typeof w.from === 'string' && typeof w.to === 'string' && nodeIds.has(w.from) && nodeIds.has(w.to));
    const customChips = Array.isArray(parsed.customChips)
      ? parsed.customChips.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.nodes))
      : [];
    return {
      ok: true,
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : null,
      nodes: validNodes,
      wires: validWires,
      customChips,
    };
  }

  function gateExpr(type, args) {
    const a = args[0] || "1'b0";
    const b = args[1] || "1'b0";
    const c = args[2] || "1'b0";
    switch (type) {
      case 'BUFFER': return a;
      case 'NOT': return `~(${a})`;
      case 'AND': return `(${a} & ${b})`;
      case 'OR': return `(${a} | ${b})`;
      case 'NAND': return `~(${a} & ${b})`;
      case 'NOR': return `~(${a} | ${b})`;
      case 'XOR': return `(${a} ^ ${b})`;
      case 'XNOR': return `~(${a} ^ ${b})`;
      case 'IMPLY': return `(~${a} | ${b})`;
      case 'NIMPLY': return `(${a} & ~${b})`;
      case 'MUX2': return `(${c} ? ${b} : ${a})`;
      default: return "1'b0";
    }
  }

  function outputPortWidth(type) {
    switch (type) {
      case 'LED_RGB': return 3;
      case 'SEVEN_SEG': return 4;
      case 'SEVEN_SEG_RGB': return 7;
      case 'LED_BAR': return 8;
      case 'LED_MATRIX': return 8;
      default: return 1;
    }
  }

  function exportCircuitVerilog(nodes, wires, customChips, moduleName) {
    const C = window.LOGIC_CIRCUITS;
    if (!C || !Array.isArray(nodes) || !nodes.length) {
      return { ok: false, error: 'No hay componentes para exportar a Verilog.', verilog: '', moduleName: 'circuito_rdev', inputCount: 0, outputCount: 0, lineCount: 0 };
    }
    const modName = sanitizeVerilogId(moduleName || 'circuito_rdev', 'circuito_rdev');
    const usedIds = new Set([modName]);

    const inputMap = Object.create(null);
    (wires || []).forEach((w) => {
      if (w && w.to != null) inputMap[`${w.to}:${w.toPin || 0}`] = w;
    });

    const ports = [];
    const inputPorts = [];
    const outputPorts = [];
    const wireDecls = [];
    const regDecls = [];
    const assigns = [];
    const seqBlocks = [];
    const outNet = Object.create(null); // `${nodeId}:${outPin}` -> verilog signal name
    const nodePortName = Object.create(null);

    const sortByPos = (a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x);
    const ordered = nodes.slice().sort(sortByPos);

    // First pass: assign port/net names
    let hasClock = false;
    ordered.forEach((n) => {
      const def = C.getNodeDef(n, customChips);
      if (!def) return;
      if (n.type === 'INPUT' || n.type === 'BUTTON' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW' || n.type === 'CLOCK') {
        const pName = makeUniqueId(n.label || n.id, usedIds);
        nodePortName[n.id] = pName;
        outNet[`${n.id}:0`] = pName;
        ports.push(`  input  wire ${pName}`);
        inputPorts.push(pName);
        if (n.type === 'CLOCK') hasClock = true;
      } else if (n.type === 'DIP_2' || n.type === 'DIP_4' || n.type === 'DIP_8' || n.type === 'HEX_PAD') {
        const pName = makeUniqueId(n.label || n.id, usedIds);
        const w = def.outputs.length;
        nodePortName[n.id] = pName;
        ports.push(`  input  wire [${w - 1}:0] ${pName}`);
        inputPorts.push(pName);
        for (let bi = 0; bi < w; bi += 1) {
          outNet[`${n.id}:${bi}`] = `${pName}[${w - 1 - bi}]`;
        }
      } else if (n.type === 'VCC') {
        outNet[`${n.id}:0`] = "1'b1";
      } else if (n.type === 'GND') {
        outNet[`${n.id}:0`] = "1'b0";
      } else if (n.type === 'BATTERY') {
        outNet[`${n.id}:0`] = n.value === 0 ? "1'b0" : "1'b1";
        outNet[`${n.id}:1`] = "1'b0";
      } else if (n.type === 'CAPACITOR') {
        const wName = makeUniqueId(`${n.label || 'cap'}_out`, usedIds);
        wireDecls.push(`  wire ${wName};`);
        outNet[`${n.id}:0`] = wName;
      } else if (def.category === 'out') {
        const pName = makeUniqueId(n.label || n.id, usedIds);
        nodePortName[n.id] = pName;
        const w = outputPortWidth(n.type);
        ports.push(w > 1 ? `  output wire [${w - 1}:0] ${pName}` : `  output wire ${pName}`);
        outputPorts.push(pName);
      } else if (def.category === 'seq' || n.type === 'IC_555') {
        if (n.type === 'COUNTER4') {
          const rName = makeUniqueId(`${n.label || n.id}_cnt`, usedIds);
          regDecls.push(`  reg [3:0] ${rName} = 4'd0;`);
          nodePortName[n.id] = rName;
          outNet[`${n.id}:0`] = `${rName}[3]`;
          outNet[`${n.id}:1`] = `${rName}[2]`;
          outNet[`${n.id}:2`] = `${rName}[1]`;
          outNet[`${n.id}:3`] = `${rName}[0]`;
        } else if (n.type === 'IC_555') {
          const wName = makeUniqueId(`${n.label || n.id}_out`, usedIds);
          regDecls.push(`  reg ${wName} = 1'b0;`);
          nodePortName[n.id] = wName;
          outNet[`${n.id}:0`] = wName;
        } else {
          const rName = makeUniqueId(`${n.label || n.id}_q`, usedIds);
          const nqName = makeUniqueId(`${n.label || n.id}_nq`, usedIds);
          regDecls.push(`  reg ${rName} = 1'b0;`);
          wireDecls.push(`  wire ${nqName};`);
          assigns.push(`  assign ${nqName} = ~${rName};`);
          nodePortName[n.id] = rName;
          outNet[`${n.id}:0`] = rName;
          outNet[`${n.id}:1`] = nqName;
        }
      } else {
        const outs = def.outputs || [];
        outs.forEach((lbl, idx) => {
          const wName = makeUniqueId(`${n.label || n.type}_${lbl || idx}`, usedIds);
          wireDecls.push(`  wire ${wName};`);
          outNet[`${n.id}:${idx}`] = wName;
        });
      }
    });

    const getSrc = (nodeId, inPin) => {
      const w = inputMap[`${nodeId}:${inPin}`];
      if (!w) return "1'b0";
      return outNet[`${w.from}:${w.fromPin || 0}`] || "1'b0";
    };

    // Second pass: emit equations and sequential blocks
    ordered.forEach((n) => {
      const def = C.getNodeDef(n, customChips);
      if (!def) return;
      if (def.category === 'gate') {
        const args = (def.inputs || []).map((_, idx) => getSrc(n.id, idx));
        const target = outNet[`${n.id}:0`];
        if (target) assigns.push(`  assign ${target} = ${gateExpr(n.type, args)}; // ${n.label || n.type}`);
      } else if (n.type === 'CAPACITOR') {
        const target = outNet[`${n.id}:0`];
        if (target) assigns.push(`  assign ${target} = ${getSrc(n.id, 0)}; // CAPACITOR ${n.label || 'CAP'} (filtro RC)`);
      } else if (def.category === 'dip' && Array.isArray(def.gates)) {
        def.gates.forEach((g, gi) => {
          const args = g.inIdxs.map((idx) => getSrc(n.id, idx));
          const target = outNet[`${n.id}:${g.outIdx}`];
          if (target) assigns.push(`  assign ${target} = ${gateExpr(g.kind, args)}; // ${def.chipCode} U${gi + 1}`);
        });
      } else if (n.type === 'IC_555') {
        const target = nodePortName[n.id];
        const trig = getSrc(n.id, 0);
        const rstConnected = Boolean(inputMap[`${n.id}:1`]);
        const rst = rstConnected ? getSrc(n.id, 1) : "1'b1";
        if (n.mode === 'mono') {
          seqBlocks.push(
            `  // NE555 (${n.label || 'NE555'}) modo monoestable simplificado\n` +
            `  always @(posedge ${trig} or negedge ${rst}) begin\n` +
            `    if (!${rst}) ${target} <= 1'b0;\n` +
            `    else ${target} <= 1'b1;\n` +
            `  end`
          );
        } else {
          const clkRef = hasClock ? inputPorts.find((p) => /clk/i.test(p)) || "1'b0" : "1'b0";
          seqBlocks.push(
            `  // NE555 (${n.label || 'NE555'}) modo astable (divisor /2 sobre reloj base)\n` +
            `  always @(posedge ${clkRef} or negedge ${rst}) begin\n` +
            `    if (!${rst}) ${target} <= 1'b0;\n` +
            `    else ${target} <= ~${target};\n` +
            `  end`
          );
        }
      } else if (n.type === 'D_FF') {
        const d = getSrc(n.id, 0);
        const clk = getSrc(n.id, 1);
        const q = nodePortName[n.id];
        seqBlocks.push(`  always @(posedge ${clk}) begin\n    ${q} <= ${d};\n  end`);
      } else if (n.type === 'T_FF') {
        const t = getSrc(n.id, 0);
        const clk = getSrc(n.id, 1);
        const q = nodePortName[n.id];
        seqBlocks.push(`  always @(posedge ${clk}) begin\n    if (${t}) ${q} <= ~${q};\n  end`);
      } else if (n.type === 'JK_FF') {
        const j = getSrc(n.id, 0);
        const clk = getSrc(n.id, 1);
        const k = getSrc(n.id, 2);
        const q = nodePortName[n.id];
        seqBlocks.push(
          `  always @(posedge ${clk}) begin\n` +
          `    case ({${j}, ${k}})\n` +
          `      2'b10: ${q} <= 1'b1;\n` +
          `      2'b01: ${q} <= 1'b0;\n` +
          `      2'b11: ${q} <= ~${q};\n` +
          `      default: ${q} <= ${q};\n` +
          `    endcase\n` +
          `  end`
        );
      } else if (n.type === 'COUNTER4') {
        const clk = getSrc(n.id, 0);
        const rst = getSrc(n.id, 1);
        const r = nodePortName[n.id];
        seqBlocks.push(
          `  always @(posedge ${clk} or posedge ${rst}) begin\n` +
          `    if (${rst}) ${r} <= 4'd0;\n` +
          `    else ${r} <= ${r} + 4'd1;\n` +
          `  end`
        );
      } else if (def.category === 'ic' && def.chip) {
        const chip = def.chip;
        if (chip.id === 'ic_half_adder') {
          const a = getSrc(n.id, 0);
          const b = getSrc(n.id, 1);
          if (outNet[`${n.id}:0`]) assigns.push(`  assign ${outNet[`${n.id}:0`]} = (${a} ^ ${b}); // HALF_ADD.S`);
          if (outNet[`${n.id}:1`]) assigns.push(`  assign ${outNet[`${n.id}:1`]} = (${a} & ${b}); // HALF_ADD.C`);
        } else if (chip.id === 'ic_full_adder') {
          const a = getSrc(n.id, 0);
          const b = getSrc(n.id, 1);
          const cin = getSrc(n.id, 2);
          if (outNet[`${n.id}:0`]) assigns.push(`  assign ${outNet[`${n.id}:0`]} = (${a} ^ ${b} ^ ${cin}); // FULL_ADD.S`);
          if (outNet[`${n.id}:1`]) assigns.push(`  assign ${outNet[`${n.id}:1`]} = ((${a} & ${b}) | (${cin} & (${a} ^ ${b}))); // FULL_ADD.Cout`);
        } else {
          // Flatten custom IC combinational nodes with prefixed nets
          const prefix = sanitizeVerilogId(n.label || n.id, 'ic');
          const innerNet = Object.create(null);
          const innerInMap = Object.create(null);
          (chip.wires || []).forEach((cw) => { innerInMap[`${cw.to}:${cw.toPin || 0}`] = cw; });
          (chip.inputNodeIds || []).forEach((inId, idx) => { innerNet[`${inId}:0`] = getSrc(n.id, idx); });
          const innerNodes = chip.nodes || [];
          innerNodes.forEach((cn) => {
            if ((chip.inputNodeIds || []).includes(cn.id)) return;
            const cdef = C.getNodeDef(cn, customChips);
            if (!cdef || cdef.category === 'out') return;
            (cdef.outputs || []).forEach((lbl, oi) => {
              const nm = makeUniqueId(`${prefix}_${cn.id}_${oi}`, usedIds);
              wireDecls.push(`  wire ${nm};`);
              innerNet[`${cn.id}:${oi}`] = nm;
            });
          });
          const getInnerSrc = (cid, p) => {
            const cw = innerInMap[`${cid}:${p}`];
            return cw ? (innerNet[`${cw.from}:${cw.fromPin || 0}`] || "1'b0") : "1'b0";
          };
          innerNodes.forEach((cn) => {
            const cdef = C.getNodeDef(cn, customChips);
            if (!cdef) return;
            if (cdef.category === 'gate') {
              const args = (cdef.inputs || []).map((_, pi) => getInnerSrc(cn.id, pi));
              assigns.push(`  assign ${innerNet[`${cn.id}:0`]} = ${gateExpr(cn.type, args)}; // ${chip.name}`);
            }
          });
          (chip.outputNodeIds || []).forEach((outId, oi) => {
            const target = outNet[`${n.id}:${oi}`];
            if (target) assigns.push(`  assign ${target} = ${getInnerSrc(outId, 0)}; // ${chip.name}.O${oi}`);
          });
        }
      } else if (def.category === 'out') {
        const pName = nodePortName[n.id];
        const w = outputPortWidth(n.type);
        if (w === 1) {
          assigns.push(`  assign ${pName} = ${getSrc(n.id, 0)};`);
        } else {
          const bits = [];
          for (let i = 0; i < w; i += 1) bits.push(getSrc(n.id, i));
          assigns.push(`  assign ${pName} = {${bits.join(', ')}};`);
        }
      }
    });

    const lines = [
      `// Generado por Laboratorio de Compuertas Lógicas v2.0 (RDev x Gemini Hub)`,
      `// Fecha: ${new Date().toISOString()}`,
      `module ${modName} (`,
      ports.length ? ports.join(',\n') : `  // sin puertos externos`,
      `);`,
    ];
    if (wireDecls.length) {
      lines.push('');
      lines.push('  // Redes internas');
      lines.push(...wireDecls);
    }
    if (regDecls.length) {
      lines.push('');
      lines.push('  // Registros secuenciales');
      lines.push(...regDecls);
    }
    if (assigns.length) {
      lines.push('');
      lines.push('  // Lógica combinacional y conexiones');
      lines.push(...assigns);
    }
    if (seqBlocks.length) {
      lines.push('');
      lines.push('  // Lógica secuencial (flanco positivo)');
      lines.push(...seqBlocks);
    }
    lines.push('');
    lines.push('endmodule');
    lines.push('');

    const verilog = lines.join('\n');
    return {
      ok: true,
      verilog,
      moduleName: modName,
      inputCount: inputPorts.length,
      outputCount: outputPorts.length,
      lineCount: lines.length,
    };
  }

  return {
    sanitizeVerilogId,
    exportCircuitJSON,
    importCircuitJSON,
    exportCircuitVerilog,
  };
})();
