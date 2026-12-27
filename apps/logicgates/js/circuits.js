/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS · MOTOR Y PRESETS (window.LOGIC_CIRCUITS)
 * - 15 componentes: Switch 0/1 (con LED), Pulsador, Reloj 1 Hz,
 *   BUFFER, NOT, AND, OR, NAND, NOR, XOR, XNOR, IMPLY, NIMPLY, LED, 7-SEG
 * - Evaluación iterativa (combinacionales y latches secuenciales)
 * - 10 circuitos de ejemplo + generador automático de Tabla de Verdad
 * =========================================================================
 */
window.LOGIC_CIRCUITS = (function () {
  'use strict';

  const NODE_TYPES = {
    INPUT: { type: 'INPUT', label: '0/1', name: 'Switch con LED', category: 'in', inputs: [], outputs: ['Q'], width: 108, height: 72 },
    BUTTON: { type: 'BUTTON', label: 'BTN', name: 'Pulsador momentáneo', category: 'in', inputs: [], outputs: ['Q'], width: 96, height: 72 },
    CLOCK: { type: 'CLOCK', label: 'CLK', name: 'Reloj 1 Hz', category: 'in', inputs: [], outputs: ['Q'], width: 96, height: 68 },
    BUFFER: { type: 'BUFFER', label: 'BUF', name: 'Buffer (Seguidor)', category: 'gate', inputs: ['A'], outputs: ['Q'], width: 102, height: 62 },
    NOT: { type: 'NOT', label: 'NOT', name: 'Inversor NOT', category: 'gate', inputs: ['A'], outputs: ['Q'], width: 102, height: 62 },
    AND: { type: 'AND', label: 'AND', name: 'Compuerta AND', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 112, height: 68 },
    OR: { type: 'OR', label: 'OR', name: 'Compuerta OR', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 112, height: 68 },
    NAND: { type: 'NAND', label: 'NAND', name: 'Compuerta NAND', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 116, height: 68 },
    NOR: { type: 'NOR', label: 'NOR', name: 'Compuerta NOR', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 114, height: 68 },
    XOR: { type: 'XOR', label: 'XOR', name: 'Compuerta XOR', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 114, height: 68 },
    XNOR: { type: 'XNOR', label: 'XNOR', name: 'Compuerta XNOR', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 118, height: 68 },
    IMPLY: { type: 'IMPLY', label: 'IMPLY', name: 'Implicación (A→B)', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 118, height: 68 },
    NIMPLY: { type: 'NIMPLY', label: 'NIMPLY', name: 'No implicación (A⇸B)', category: 'gate', inputs: ['A', 'B'], outputs: ['Q'], width: 120, height: 68 },
    LED: { type: 'LED', label: 'LED', name: 'Salida LED', category: 'out', inputs: ['D'], outputs: [], width: 92, height: 68 },
    SEVEN_SEG: { type: 'SEVEN_SEG', label: '7-SEG', name: 'Display 7 Segmentos', category: 'out', inputs: ['8', '4', '2', '1'], outputs: [], width: 120, height: 146 },
  };

  // Segment order: [a, b, c, d, e, f, g]
  const HEX_SEGMENTS = [
    [1, 1, 1, 1, 1, 1, 0], // 0
    [0, 1, 1, 0, 0, 0, 0], // 1
    [1, 1, 0, 1, 1, 0, 1], // 2
    [1, 1, 1, 1, 0, 0, 1], // 3
    [0, 1, 1, 0, 0, 1, 1], // 4
    [1, 0, 1, 1, 0, 1, 1], // 5
    [1, 0, 1, 1, 1, 1, 1], // 6
    [1, 1, 1, 0, 0, 0, 0], // 7
    [1, 1, 1, 1, 1, 1, 1], // 8
    [1, 1, 1, 1, 0, 1, 1], // 9
    [1, 1, 1, 0, 1, 1, 1], // A
    [0, 0, 1, 1, 1, 1, 1], // b
    [1, 0, 0, 1, 1, 1, 0], // C
    [0, 1, 1, 1, 1, 0, 1], // d
    [1, 0, 0, 1, 1, 1, 1], // E
    [1, 0, 0, 0, 1, 1, 1], // F
  ];

  function decodeSevenSeg(bits) {
    const val = ((bits[0] ? 1 : 0) << 3) | ((bits[1] ? 1 : 0) << 2) | ((bits[2] ? 1 : 0) << 1) | (bits[3] ? 1 : 0);
    return {
      value: val,
      hex: val.toString(16).toUpperCase(),
      segments: HEX_SEGMENTS[val] || HEX_SEGMENTS[0],
    };
  }

  function evalGate(type, ins) {
    const a = ins[0] ? 1 : 0;
    const b = ins[1] ? 1 : 0;
    switch (type) {
      case 'BUFFER': return a;
      case 'NOT': return a ? 0 : 1;
      case 'AND': return a & b;
      case 'OR': return a | b;
      case 'NAND': return (a & b) ? 0 : 1;
      case 'NOR': return (a | b) ? 0 : 1;
      case 'XOR': return a ^ b;
      case 'XNOR': return (a ^ b) ? 0 : 1;
      case 'IMPLY': return (!a || b) ? 1 : 0;
      case 'NIMPLY': return (a && !b) ? 1 : 0;
      default: return 0;
    }
  }

  function evaluateCircuit(nodes, wires, clockState, seedOutputs) {
    const nodeOutputs = Object.create(null);
    const nodeInputs = Object.create(null);
    const wireValues = Object.create(null);

    nodes.forEach((n) => {
      const def = NODE_TYPES[n.type];
      if (!def) return;
      if (n.type === 'INPUT' || n.type === 'BUTTON') {
        nodeOutputs[n.id] = [n.value ? 1 : 0];
      } else if (n.type === 'CLOCK') {
        nodeOutputs[n.id] = [clockState ? 1 : 0];
      } else if (seedOutputs && Array.isArray(seedOutputs[n.id])) {
        nodeOutputs[n.id] = [seedOutputs[n.id][0] ? 1 : 0];
      } else {
        nodeOutputs[n.id] = def.outputs.length ? [0] : [];
      }
      nodeInputs[n.id] = new Array(def.inputs.length).fill(0);
    });

    const inputMap = Object.create(null);
    wires.forEach((w) => {
      inputMap[`${w.to}:${w.toPin}`] = w;
    });

    for (let pass = 0; pass < 16; pass += 1) {
      let changed = false;
      nodes.forEach((n) => {
        const def = NODE_TYPES[n.type];
        if (!def) return;
        const ins = nodeInputs[n.id];
        for (let p = 0; p < def.inputs.length; p += 1) {
          const w = inputMap[`${n.id}:${p}`];
          if (w && nodeOutputs[w.from]) {
            const v = nodeOutputs[w.from][w.fromPin || 0] ? 1 : 0;
            if (ins[p] !== v) {
              ins[p] = v;
              changed = true;
            }
          } else if (ins[p] !== 0) {
            ins[p] = 0;
            changed = true;
          }
        }
        if (def.category === 'gate') {
          const outVal = evalGate(n.type, ins);
          if (nodeOutputs[n.id][0] !== outVal) {
            nodeOutputs[n.id][0] = outVal;
            changed = true;
          }
        }
      });
      if (!changed) break;
    }

    wires.forEach((w) => {
      wireValues[w.id] = (nodeOutputs[w.from] && nodeOutputs[w.from][w.fromPin || 0]) ? 1 : 0;
    });

    return { nodeOutputs, nodeInputs, wireValues };
  }

  function computeTruthTable(nodes, wires, clockState) {
    const sortByPos = (a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x);
    const allInputs = nodes.filter((n) => n.type === 'INPUT').sort(sortByPos);
    const truncated = allInputs.length > 4;
    const inputs = allInputs.slice(0, 4);
    const outputs = nodes.filter((n) => n.type === 'LED').sort(sortByPos);
    const rows = [];

    if (!inputs.length || !outputs.length) {
      return { inputs, outputs, rows, truncated };
    }

    const totalRows = 1 << inputs.length;
    for (let mask = 0; mask < totalRows; mask += 1) {
      const cloned = nodes.map((n) => ({ ...n }));
      const inVals = [];
      inputs.forEach((inp, idx) => {
        const bit = (mask >> (inputs.length - 1 - idx)) & 1;
        inVals.push(bit);
        const target = cloned.find((c) => c.id === inp.id);
        if (target) target.value = bit;
      });
      const res = evaluateCircuit(cloned, wires, clockState, null);
      const outVals = outputs.map((out) => (res.nodeInputs[out.id] && res.nodeInputs[out.id][0] ? 1 : 0));
      rows.push({ inVals, outVals });
    }

    return { inputs, outputs, rows, truncated };
  }

  const PRESETS = {
    half_adder: {
      id: 'half_adder',
      name: 'Medio Sumador (Half Adder)',
      desc: 'XOR (Suma) + AND (Acarreo)',
      nodes: [
        { id: 'in_a', type: 'INPUT', label: 'A', x: 84, y: 120, value: 1 },
        { id: 'in_b', type: 'INPUT', label: 'B', x: 84, y: 264, value: 0 },
        { id: 'g_xor', type: 'XOR', label: 'XOR', x: 324, y: 108 },
        { id: 'g_and', type: 'AND', label: 'AND', x: 324, y: 276 },
        { id: 'led_s', type: 'LED', label: 'Suma', x: 564, y: 108 },
        { id: 'led_c', type: 'LED', label: 'Carry', x: 564, y: 276 },
      ],
      wires: [
        { id: 'w1', from: 'in_a', fromPin: 0, to: 'g_xor', toPin: 0 },
        { id: 'w2', from: 'in_b', fromPin: 0, to: 'g_xor', toPin: 1 },
        { id: 'w3', from: 'in_a', fromPin: 0, to: 'g_and', toPin: 0 },
        { id: 'w4', from: 'in_b', fromPin: 0, to: 'g_and', toPin: 1 },
        { id: 'w5', from: 'g_xor', fromPin: 0, to: 'led_s', toPin: 0 },
        { id: 'w6', from: 'g_and', fromPin: 0, to: 'led_c', toPin: 0 },
      ],
    },
    full_adder: {
      id: 'full_adder',
      name: 'Sumador Completo (Full Adder)',
      desc: 'Suma de 3 bits (A, B, Cin)',
      nodes: [
        { id: 'a', type: 'INPUT', label: 'A', x: 60, y: 84, value: 1 },
        { id: 'b', type: 'INPUT', label: 'B', x: 60, y: 192, value: 1 },
        { id: 'cin', type: 'INPUT', label: 'Cin', x: 60, y: 312, value: 0 },
        { id: 'x1', type: 'XOR', label: 'XOR', x: 264, y: 108 },
        { id: 'a1', type: 'AND', label: 'AND', x: 264, y: 252 },
        { id: 'x2', type: 'XOR', label: 'XOR', x: 480, y: 132 },
        { id: 'a2', type: 'AND', label: 'AND', x: 480, y: 288 },
        { id: 'o1', type: 'OR', label: 'OR', x: 684, y: 276 },
        { id: 'ls', type: 'LED', label: 'Suma', x: 876, y: 132 },
        { id: 'lc', type: 'LED', label: 'Cout', x: 876, y: 276 },
      ],
      wires: [
        { id: 'fa1', from: 'a', fromPin: 0, to: 'x1', toPin: 0 },
        { id: 'fa2', from: 'b', fromPin: 0, to: 'x1', toPin: 1 },
        { id: 'fa3', from: 'a', fromPin: 0, to: 'a1', toPin: 0 },
        { id: 'fa4', from: 'b', fromPin: 0, to: 'a1', toPin: 1 },
        { id: 'fa5', from: 'x1', fromPin: 0, to: 'x2', toPin: 0 },
        { id: 'fa6', from: 'cin', fromPin: 0, to: 'x2', toPin: 1 },
        { id: 'fa7', from: 'x1', fromPin: 0, to: 'a2', toPin: 0 },
        { id: 'fa8', from: 'cin', fromPin: 0, to: 'a2', toPin: 1 },
        { id: 'fa9', from: 'a2', fromPin: 0, to: 'o1', toPin: 0 },
        { id: 'fa10', from: 'a1', fromPin: 0, to: 'o1', toPin: 1 },
        { id: 'fa11', from: 'x2', fromPin: 0, to: 'ls', toPin: 0 },
        { id: 'fa12', from: 'o1', fromPin: 0, to: 'lc', toPin: 0 },
      ],
    },
    bcd_display: {
      id: 'bcd_display',
      name: 'Display 7 Segmentos (BCD / Hex)',
      desc: 'Decodificador binario 4 bits (0–F)',
      nodes: [
        { id: 'b8', type: 'INPUT', label: 'Bit 8', x: 84, y: 72, value: 0 },
        { id: 'b4', type: 'INPUT', label: 'Bit 4', x: 84, y: 168, value: 1 },
        { id: 'b2', type: 'INPUT', label: 'Bit 2', x: 84, y: 264, value: 0 },
        { id: 'b1', type: 'INPUT', label: 'Bit 1', x: 84, y: 360, value: 1 },
        { id: 'disp', type: 'SEVEN_SEG', label: '7-SEG', x: 372, y: 156 },
        { id: 'led_impar', type: 'LED', label: 'Impar', x: 384, y: 360 },
      ],
      wires: [
        { id: 'bc1', from: 'b8', fromPin: 0, to: 'disp', toPin: 0 },
        { id: 'bc2', from: 'b4', fromPin: 0, to: 'disp', toPin: 1 },
        { id: 'bc3', from: 'b2', fromPin: 0, to: 'disp', toPin: 2 },
        { id: 'bc4', from: 'b1', fromPin: 0, to: 'disp', toPin: 3 },
        { id: 'bc5', from: 'b1', fromPin: 0, to: 'led_impar', toPin: 0 },
      ],
    },
    xor_from_nand: {
      id: 'xor_from_nand',
      name: 'XOR solo con NAND',
      desc: 'Universalidad de la compuerta NAND',
      nodes: [
        { id: 'xa', type: 'INPUT', label: 'A', x: 72, y: 120, value: 1 },
        { id: 'xb', type: 'INPUT', label: 'B', x: 72, y: 276, value: 0 },
        { id: 'n1', type: 'NAND', label: 'NAND', x: 264, y: 192 },
        { id: 'n2', type: 'NAND', label: 'NAND', x: 456, y: 108 },
        { id: 'n3', type: 'NAND', label: 'NAND', x: 456, y: 288 },
        { id: 'n4', type: 'NAND', label: 'NAND', x: 660, y: 192 },
        { id: 'xo', type: 'LED', label: 'A⊕B', x: 852, y: 192 },
      ],
      wires: [
        { id: 'xn1', from: 'xa', fromPin: 0, to: 'n1', toPin: 0 },
        { id: 'xn2', from: 'xb', fromPin: 0, to: 'n1', toPin: 1 },
        { id: 'xn3', from: 'xa', fromPin: 0, to: 'n2', toPin: 0 },
        { id: 'xn4', from: 'n1', fromPin: 0, to: 'n2', toPin: 1 },
        { id: 'xn5', from: 'n1', fromPin: 0, to: 'n3', toPin: 0 },
        { id: 'xn6', from: 'xb', fromPin: 0, to: 'n3', toPin: 1 },
        { id: 'xn7', from: 'n2', fromPin: 0, to: 'n4', toPin: 0 },
        { id: 'xn8', from: 'n3', fromPin: 0, to: 'n4', toPin: 1 },
        { id: 'xn9', from: 'n4', fromPin: 0, to: 'xo', toPin: 0 },
      ],
    },
    sr_latch: {
      id: 'sr_latch',
      name: 'Memoria SR Latch (NOR cruzadas)',
      desc: 'Celda de memoria de 1 bit',
      nodes: [
        { id: 'set', type: 'INPUT', label: 'Reset', x: 84, y: 108, value: 0 },
        { id: 'rst', type: 'INPUT', label: 'Set', x: 84, y: 288, value: 1 },
        { id: 'nr1', type: 'NOR', label: 'NOR', x: 336, y: 120 },
        { id: 'nr2', type: 'NOR', label: 'NOR', x: 336, y: 276 },
        { id: 'q', type: 'LED', label: 'Q', x: 600, y: 120 },
        { id: 'nq', type: 'LED', label: '¬Q', x: 600, y: 276 },
      ],
      wires: [
        { id: 'sr1', from: 'set', fromPin: 0, to: 'nr1', toPin: 0 },
        { id: 'sr2', from: 'nr2', fromPin: 0, to: 'nr1', toPin: 1 },
        { id: 'sr3', from: 'nr1', fromPin: 0, to: 'nr2', toPin: 0 },
        { id: 'sr4', from: 'rst', fromPin: 0, to: 'nr2', toPin: 1 },
        { id: 'sr5', from: 'nr1', fromPin: 0, to: 'q', toPin: 0 },
        { id: 'sr6', from: 'nr2', fromPin: 0, to: 'nq', toPin: 0 },
      ],
    },
    mux_2to1: {
      id: 'mux_2to1',
      name: 'Multiplexor 2 a 1 (MUX)',
      desc: 'Selector elige entre D0 y D1',
      nodes: [
        { id: 'd0', type: 'INPUT', label: 'D0', x: 60, y: 72, value: 1 },
        { id: 'sel', type: 'INPUT', label: 'SEL', x: 60, y: 192, value: 0 },
        { id: 'd1', type: 'INPUT', label: 'D1', x: 60, y: 312, value: 0 },
        { id: 'inv', type: 'NOT', label: 'NOT', x: 240, y: 192 },
        { id: 'ma0', type: 'AND', label: 'AND', x: 420, y: 108 },
        { id: 'ma1', type: 'AND', label: 'AND', x: 420, y: 288 },
        { id: 'mo', type: 'OR', label: 'OR', x: 624, y: 192 },
        { id: 'my', type: 'LED', label: 'Salida', x: 816, y: 192 },
      ],
      wires: [
        { id: 'mx1', from: 'sel', fromPin: 0, to: 'inv', toPin: 0 },
        { id: 'mx2', from: 'd0', fromPin: 0, to: 'ma0', toPin: 0 },
        { id: 'mx3', from: 'inv', fromPin: 0, to: 'ma0', toPin: 1 },
        { id: 'mx4', from: 'sel', fromPin: 0, to: 'ma1', toPin: 0 },
        { id: 'mx5', from: 'd1', fromPin: 0, to: 'ma1', toPin: 1 },
        { id: 'mx6', from: 'ma0', fromPin: 0, to: 'mo', toPin: 0 },
        { id: 'mx7', from: 'ma1', fromPin: 0, to: 'mo', toPin: 1 },
        { id: 'mx8', from: 'mo', fromPin: 0, to: 'my', toPin: 0 },
      ],
    },
    comparator_1bit: {
      id: 'comparator_1bit',
      name: 'Comparador de 1 bit',
      desc: 'Indica A > B, A = B y A < B',
      nodes: [
        { id: 'ca', type: 'INPUT', label: 'A', x: 84, y: 120, value: 1 },
        { id: 'cb', type: 'INPUT', label: 'B', x: 84, y: 288, value: 0 },
        { id: 'cgt', type: 'NIMPLY', label: 'NIMPLY', x: 336, y: 72 },
        { id: 'ceq', type: 'XNOR', label: 'XNOR', x: 336, y: 204 },
        { id: 'clt', type: 'NIMPLY', label: 'NIMPLY', x: 336, y: 336 },
        { id: 'lgt', type: 'LED', label: 'A > B', x: 588, y: 72 },
        { id: 'leq', type: 'LED', label: 'A = B', x: 588, y: 204 },
        { id: 'llt', type: 'LED', label: 'A < B', x: 588, y: 336 },
      ],
      wires: [
        { id: 'cp1', from: 'ca', fromPin: 0, to: 'cgt', toPin: 0 },
        { id: 'cp2', from: 'cb', fromPin: 0, to: 'cgt', toPin: 1 },
        { id: 'cp3', from: 'ca', fromPin: 0, to: 'ceq', toPin: 0 },
        { id: 'cp4', from: 'cb', fromPin: 0, to: 'ceq', toPin: 1 },
        { id: 'cp5', from: 'cb', fromPin: 0, to: 'clt', toPin: 0 },
        { id: 'cp6', from: 'ca', fromPin: 0, to: 'clt', toPin: 1 },
        { id: 'cp7', from: 'cgt', fromPin: 0, to: 'lgt', toPin: 0 },
        { id: 'cp8', from: 'ceq', fromPin: 0, to: 'leq', toPin: 0 },
        { id: 'cp9', from: 'clt', fromPin: 0, to: 'llt', toPin: 0 },
      ],
    },
    parity_3bit: {
      id: 'parity_3bit',
      name: 'Detector de Paridad (3 bits)',
      desc: 'Activa LED si hay cantidad impar de 1s',
      nodes: [
        { id: 'p1', type: 'INPUT', label: 'Bit 1', x: 72, y: 96, value: 1 },
        { id: 'p2', type: 'INPUT', label: 'Bit 2', x: 72, y: 204, value: 0 },
        { id: 'p3', type: 'INPUT', label: 'Bit 3', x: 72, y: 324, value: 0 },
        { id: 'px1', type: 'XOR', label: 'XOR', x: 300, y: 144 },
        { id: 'px2', type: 'XOR', label: 'XOR', x: 516, y: 216 },
        { id: 'pl', type: 'LED', label: 'Impar', x: 720, y: 216 },
      ],
      wires: [
        { id: 'pr1', from: 'p1', fromPin: 0, to: 'px1', toPin: 0 },
        { id: 'pr2', from: 'p2', fromPin: 0, to: 'px1', toPin: 1 },
        { id: 'pr3', from: 'px1', fromPin: 0, to: 'px2', toPin: 0 },
        { id: 'pr4', from: 'p3', fromPin: 0, to: 'px2', toPin: 1 },
        { id: 'pr5', from: 'px2', fromPin: 0, to: 'pl', toPin: 0 },
      ],
    },
    clock_blinker: {
      id: 'clock_blinker',
      name: 'Oscilador Alterno (Reloj 1 Hz)',
      desc: 'Alterna dos LEDs con BUFFER y NOT',
      nodes: [
        { id: 'ck', type: 'CLOCK', label: 'CLK', x: 96, y: 192 },
        { id: 'bf', type: 'BUFFER', label: 'BUF', x: 324, y: 120 },
        { id: 'nt', type: 'NOT', label: 'NOT', x: 324, y: 264 },
        { id: 'la', type: 'LED', label: 'Fase A', x: 540, y: 120 },
        { id: 'lb', type: 'LED', label: 'Fase B', x: 540, y: 264 },
      ],
      wires: [
        { id: 'cb1', from: 'ck', fromPin: 0, to: 'bf', toPin: 0 },
        { id: 'cb2', from: 'ck', fromPin: 0, to: 'nt', toPin: 0 },
        { id: 'cb3', from: 'bf', fromPin: 0, to: 'la', toPin: 0 },
        { id: 'cb4', from: 'nt', fromPin: 0, to: 'lb', toPin: 0 },
      ],
    },
    imply_demo: {
      id: 'imply_demo',
      name: 'Implicación Lógica (A→B y A⇸B)',
      desc: 'Explora IMPLY, NIMPLY y BUFFER',
      nodes: [
        { id: 'ia', type: 'INPUT', label: 'A', x: 84, y: 120, value: 1 },
        { id: 'ib', type: 'INPUT', label: 'B', x: 84, y: 288, value: 0 },
        { id: 'gi', type: 'IMPLY', label: 'IMPLY', x: 324, y: 108 },
        { id: 'gn', type: 'NIMPLY', label: 'NIMPLY', x: 324, y: 276 },
        { id: 'li', type: 'LED', label: 'A → B', x: 576, y: 108 },
        { id: 'ln', type: 'LED', label: 'A ⇸ B', x: 576, y: 276 },
      ],
      wires: [
        { id: 'im1', from: 'ia', fromPin: 0, to: 'gi', toPin: 0 },
        { id: 'im2', from: 'ib', fromPin: 0, to: 'gi', toPin: 1 },
        { id: 'im3', from: 'ia', fromPin: 0, to: 'gn', toPin: 0 },
        { id: 'im4', from: 'ib', fromPin: 0, to: 'gn', toPin: 1 },
        { id: 'im5', from: 'gi', fromPin: 0, to: 'li', toPin: 0 },
        { id: 'im6', from: 'gn', fromPin: 0, to: 'ln', toPin: 0 },
      ],
    },
  };

  function getPinCoords(node, side, pinIdx) {
    const def = NODE_TYPES[node.type];
    if (!def) return { x: node.x, y: node.y };
    const list = side === 'out' ? def.outputs : def.inputs;
    const count = Math.max(1, list.length);
    const step = def.height / (count + 1);
    return {
      x: side === 'out' ? node.x + def.width : node.x,
      y: node.y + step * (pinIdx + 1),
    };
  }

  return {
    NODE_TYPES,
    PRESETS,
    decodeSevenSeg,
    evaluateCircuit,
    computeTruthTable,
    getPinCoords,
  };
})();
