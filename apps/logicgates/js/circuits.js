/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS v1.3 · MOTOR Y PRESETS (window.LOGIC_CIRCUITS)
 * - 20 componentes + Chips IC encapsulados reutilizables (combinacionales y secuenciales)
 * - Evaluación iterativa (combinacionales, latches, secuenciales por flanco ↑ y subcircuitos)
 * - 13 circuitos de ejemplo + generador automático de Tabla de Verdad
 * =========================================================================
 */
window.LOGIC_CIRCUITS = (function () {
  'use strict';

  const NODE_TYPES = {
    INPUT: { type: 'INPUT', label: '0/1', name: 'Switch con LED', category: 'in', inputs: ['+', '-'], outputs: ['Q'], vccPin: 0, gndPin: 1, width: 108, height: 72 },
    BUTTON: { type: 'BUTTON', label: 'BTN', name: 'Pulsador momentáneo', category: 'in', inputs: ['+', '-'], outputs: ['Q'], vccPin: 0, gndPin: 1, width: 96, height: 72 },
    TOGGLE_SW: { type: 'TOGGLE_SW', label: 'PAL', name: 'Palanca Metálica (Toggle SPDT)', category: 'in', inputs: ['+', '-'], outputs: ['Q'], vccPin: 0, gndPin: 1, width: 108, height: 78 },
    ROCKER_SW: { type: 'ROCKER_SW', label: 'I/O', name: 'Interruptor Basculante Rojo/Negro', category: 'in', inputs: ['+', '-'], outputs: ['Q'], vccPin: 0, gndPin: 1, width: 108, height: 78 },
    DIP_2: { type: 'DIP_2', label: 'DIP2', name: 'DIP Switch 2 posiciones', category: 'in', inputs: ['+', '-'], outputs: ['1', '2'], vccPin: 0, gndPin: 1, width: 112, height: 84 },
    DIP_4: { type: 'DIP_4', label: 'DIP4', name: 'DIP Switch 4 posiciones (Nibble)', category: 'in', inputs: ['+', '-'], outputs: ['1', '2', '3', '4'], vccPin: 0, gndPin: 1, width: 120, height: 132 },
    DIP_8: { type: 'DIP_8', label: 'DIP8', name: 'DIP Switch 8 posiciones (Byte)', category: 'in', inputs: ['+', '-'], outputs: ['1', '2', '3', '4', '5', '6', '7', '8'], vccPin: 0, gndPin: 1, width: 124, height: 220 },
    HEX_PAD: { type: 'HEX_PAD', label: 'HEX', name: 'Selector Hexadecimal 0–F (4 bits)', category: 'in', inputs: ['+', '-'], outputs: ['8', '4', '2', '1'], vccPin: 0, gndPin: 1, width: 122, height: 124 },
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
    MUX2: { type: 'MUX2', label: 'MUX', name: 'Multiplexor 2:1', category: 'gate', inputs: ['D0', 'D1', 'S'], outputs: ['Y'], width: 112, height: 96 },
    D_FF: { type: 'D_FF', label: 'D-FF', name: 'Flip-Flop D (flanco ↑)', category: 'seq', inputs: ['D', 'CLK'], outputs: ['Q', '¬Q'], width: 112, height: 84 },
    JK_FF: { type: 'JK_FF', label: 'JK-FF', name: 'Flip-Flop JK (flanco ↑)', category: 'seq', inputs: ['J', 'CLK', 'K'], outputs: ['Q', '¬Q'], width: 114, height: 102 },
    T_FF: { type: 'T_FF', label: 'T-FF', name: 'Flip-Flop T (flanco ↑)', category: 'seq', inputs: ['T', 'CLK'], outputs: ['Q', '¬Q'], width: 112, height: 84 },
    COUNTER4: { type: 'COUNTER4', label: 'CNT4', name: 'Contador Binario 4 bits', category: 'seq', inputs: ['CLK', 'RST'], outputs: ['8', '4', '2', '1'], width: 124, height: 146 },
    VCC: { type: 'VCC', label: '+5V', name: 'Fuente +5V (VCC)', category: 'pwr', inputs: [], outputs: ['+5V'], width: 88, height: 64 },
    GND: { type: 'GND', label: 'GND', name: 'Tierra (GND 0V)', category: 'pwr', inputs: [], outputs: ['GND'], width: 88, height: 64 },
    BATTERY: { type: 'BATTERY', label: 'BAT 5V', name: 'Batería / Fuente DC (+ / -)', category: 'pwr', inputs: [], outputs: ['+', '-'], width: 112, height: 82 },
    CAPACITOR: { type: 'CAPACITOR', label: 'CAP', name: 'Capacitor (Retardo / Filtro RC)', category: 'pwr', inputs: ['+', '-'], outputs: ['OUT'], gndPin: 1, width: 110, height: 74 },
    LED: { type: 'LED', label: 'LED', name: 'Salida LED', category: 'out', inputs: ['+', '-'], outputs: [], gndPin: 1, width: 96, height: 74 },
    LED_RGB: { type: 'LED_RGB', label: 'RGB', name: 'LED RGB (R, G, B, -)', category: 'out', inputs: ['R', 'G', 'B', '-'], outputs: [], gndPin: 3, width: 112, height: 102 },
    LED_BAR: { type: 'LED_BAR', label: 'BAR8', name: 'Barra de 8 LEDs (Byte)', category: 'out', inputs: ['7', '6', '5', '4', '3', '2', '1', '0'], outputs: [], width: 112, height: 214 },
    SEVEN_SEG: { type: 'SEVEN_SEG', label: '7-SEG', name: 'Display 7 Segmentos', category: 'out', inputs: ['8', '4', '2', '1', '-'], outputs: [], gndPin: 4, width: 122, height: 162 },
    SEVEN_SEG_RGB: { type: 'SEVEN_SEG_RGB', label: '7-RGB', name: 'Display 7-Seg RGB (Hex + R,G,B)', category: 'out', inputs: ['8', '4', '2', '1', 'R', 'G', 'B', '-'], outputs: [], gndPin: 7, width: 130, height: 210 },
    LED_MATRIX: { type: 'LED_MATRIX', label: 'MTX4', name: 'Matriz LED 4×4 (Filas + Cols)', category: 'out', inputs: ['R0', 'R1', 'R2', 'R3', 'C0', 'C1', 'C2', 'C3'], outputs: [], width: 148, height: 214 },
    BUZZER: { type: 'BUZZER', label: 'BUZ', name: 'Zumbador / Buzzer Activo', category: 'out', inputs: ['+', '-'], outputs: [], gndPin: 1, width: 104, height: 78 },
    PROBE: { type: 'PROBE', label: 'H/L', name: 'Sonda Lógica (HIGH / LOW)', category: 'out', inputs: ['IN'], outputs: [], width: 96, height: 64 },
  };

  function buildQuadDip14(type, code, gateKind, mode) {
    let pins;
    if (mode === 'nor7402') {
      pins = [
        { num: 1, side: 'left', row: 0, dir: 'out', idx: 0, label: '1Y' },
        { num: 2, side: 'left', row: 1, dir: 'in', idx: 0, label: '1A' },
        { num: 3, side: 'left', row: 2, dir: 'in', idx: 1, label: '1B' },
        { num: 4, side: 'left', row: 3, dir: 'out', idx: 1, label: '2Y' },
        { num: 5, side: 'left', row: 4, dir: 'in', idx: 2, label: '2A' },
        { num: 6, side: 'left', row: 5, dir: 'in', idx: 3, label: '2B' },
        { num: 7, side: 'left', row: 6, dir: 'in', idx: 8, label: 'GND', role: 'gnd' },
        { num: 14, side: 'right', row: 0, dir: 'in', idx: 9, label: 'VCC', role: 'vcc' },
        { num: 13, side: 'right', row: 1, dir: 'out', idx: 3, label: '4Y' },
        { num: 12, side: 'right', row: 2, dir: 'in', idx: 7, label: '4B' },
        { num: 11, side: 'right', row: 3, dir: 'in', idx: 6, label: '4A' },
        { num: 10, side: 'right', row: 4, dir: 'out', idx: 2, label: '3Y' },
        { num: 9, side: 'right', row: 5, dir: 'in', idx: 5, label: '3B' },
        { num: 8, side: 'right', row: 6, dir: 'in', idx: 4, label: '3A' },
      ];
    } else if (mode === 'xnor74266') {
      pins = [
        { num: 1, side: 'left', row: 0, dir: 'in', idx: 0, label: '1A' },
        { num: 2, side: 'left', row: 1, dir: 'in', idx: 1, label: '1B' },
        { num: 3, side: 'left', row: 2, dir: 'out', idx: 0, label: '1Y' },
        { num: 4, side: 'left', row: 3, dir: 'out', idx: 1, label: '2Y' },
        { num: 5, side: 'left', row: 4, dir: 'in', idx: 2, label: '2A' },
        { num: 6, side: 'left', row: 5, dir: 'in', idx: 3, label: '2B' },
        { num: 7, side: 'left', row: 6, dir: 'in', idx: 8, label: 'GND', role: 'gnd' },
        { num: 14, side: 'right', row: 0, dir: 'in', idx: 9, label: 'VCC', role: 'vcc' },
        { num: 13, side: 'right', row: 1, dir: 'in', idx: 6, label: '4A' },
        { num: 12, side: 'right', row: 2, dir: 'in', idx: 7, label: '4B' },
        { num: 11, side: 'right', row: 3, dir: 'out', idx: 3, label: '4Y' },
        { num: 10, side: 'right', row: 4, dir: 'out', idx: 2, label: '3Y' },
        { num: 9, side: 'right', row: 5, dir: 'in', idx: 4, label: '3A' },
        { num: 8, side: 'right', row: 6, dir: 'in', idx: 5, label: '3B' },
      ];
    } else {
      pins = [
        { num: 1, side: 'left', row: 0, dir: 'in', idx: 0, label: '1A' },
        { num: 2, side: 'left', row: 1, dir: 'in', idx: 1, label: '1B' },
        { num: 3, side: 'left', row: 2, dir: 'out', idx: 0, label: '1Y' },
        { num: 4, side: 'left', row: 3, dir: 'in', idx: 2, label: '2A' },
        { num: 5, side: 'left', row: 4, dir: 'in', idx: 3, label: '2B' },
        { num: 6, side: 'left', row: 5, dir: 'out', idx: 1, label: '2Y' },
        { num: 7, side: 'left', row: 6, dir: 'in', idx: 8, label: 'GND', role: 'gnd' },
        { num: 14, side: 'right', row: 0, dir: 'in', idx: 9, label: 'VCC', role: 'vcc' },
        { num: 13, side: 'right', row: 1, dir: 'in', idx: 7, label: '4B' },
        { num: 12, side: 'right', row: 2, dir: 'in', idx: 6, label: '4A' },
        { num: 11, side: 'right', row: 3, dir: 'out', idx: 3, label: '4Y' },
        { num: 10, side: 'right', row: 4, dir: 'in', idx: 5, label: '3B' },
        { num: 9, side: 'right', row: 5, dir: 'in', idx: 4, label: '3A' },
        { num: 8, side: 'right', row: 6, dir: 'out', idx: 2, label: '3Y' },
      ];
    }
    return {
      type,
      label: code,
      name: `${code} (4× ${gateKind} DIP-14)`,
      category: 'dip',
      chipCode: code,
      gateKind,
      dipMode: mode || 'std',
      pinCount: 14,
      topPad: 26,
      rowStep: 28,
      width: 176,
      height: 220,
      inputs: ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B', 'GND', 'VCC'],
      outputs: ['1Y', '2Y', '3Y', '4Y'],
      gndPin: 8,
      vccPin: 9,
      gates: [
        { kind: gateKind, inIdxs: [0, 1], outIdx: 0 },
        { kind: gateKind, inIdxs: [2, 3], outIdx: 1 },
        { kind: gateKind, inIdxs: [4, 5], outIdx: 2 },
        { kind: gateKind, inIdxs: [6, 7], outIdx: 3 },
      ],
      pins,
    };
  }

  NODE_TYPES.IC_7408 = buildQuadDip14('IC_7408', '7408', 'AND', 'std');
  NODE_TYPES.IC_7432 = buildQuadDip14('IC_7432', '7432', 'OR', 'std');
  NODE_TYPES.IC_7400 = buildQuadDip14('IC_7400', '7400', 'NAND', 'std');
  NODE_TYPES.IC_7486 = buildQuadDip14('IC_7486', '7486', 'XOR', 'std');
  NODE_TYPES.IC_7402 = buildQuadDip14('IC_7402', '7402', 'NOR', 'nor7402');
  NODE_TYPES.IC_74266 = buildQuadDip14('IC_74266', '74266', 'XNOR', 'xnor74266');
  NODE_TYPES.IC_7404 = {
    type: 'IC_7404',
    label: '7404',
    name: '7404 (6× NOT DIP-14)',
    category: 'dip',
    chipCode: '7404',
    gateKind: 'NOT',
    dipMode: 'hexnot',
    pinCount: 14,
    topPad: 26,
    rowStep: 28,
    width: 176,
    height: 220,
    inputs: ['1A', '2A', '3A', '4A', '5A', '6A', 'GND', 'VCC'],
    outputs: ['1Y', '2Y', '3Y', '4Y', '5Y', '6Y'],
    gndPin: 6,
    vccPin: 7,
    gates: [
      { kind: 'NOT', inIdxs: [0], outIdx: 0 },
      { kind: 'NOT', inIdxs: [1], outIdx: 1 },
      { kind: 'NOT', inIdxs: [2], outIdx: 2 },
      { kind: 'NOT', inIdxs: [3], outIdx: 3 },
      { kind: 'NOT', inIdxs: [4], outIdx: 4 },
      { kind: 'NOT', inIdxs: [5], outIdx: 5 },
    ],
    pins: [
      { num: 1, side: 'left', row: 0, dir: 'in', idx: 0, label: '1A' },
      { num: 2, side: 'left', row: 1, dir: 'out', idx: 0, label: '1Y' },
      { num: 3, side: 'left', row: 2, dir: 'in', idx: 1, label: '2A' },
      { num: 4, side: 'left', row: 3, dir: 'out', idx: 1, label: '2Y' },
      { num: 5, side: 'left', row: 4, dir: 'in', idx: 2, label: '3A' },
      { num: 6, side: 'left', row: 5, dir: 'out', idx: 2, label: '3Y' },
      { num: 7, side: 'left', row: 6, dir: 'in', idx: 6, label: 'GND', role: 'gnd' },
      { num: 14, side: 'right', row: 0, dir: 'in', idx: 7, label: 'VCC', role: 'vcc' },
      { num: 13, side: 'right', row: 1, dir: 'in', idx: 5, label: '6A' },
      { num: 12, side: 'right', row: 2, dir: 'out', idx: 5, label: '6Y' },
      { num: 11, side: 'right', row: 3, dir: 'in', idx: 4, label: '5A' },
      { num: 10, side: 'right', row: 4, dir: 'out', idx: 4, label: '5Y' },
      { num: 9, side: 'right', row: 5, dir: 'in', idx: 3, label: '4A' },
      { num: 8, side: 'right', row: 6, dir: 'out', idx: 3, label: '4Y' },
    ],
  };
  NODE_TYPES.IC_555 = {
    type: 'IC_555',
    label: 'NE555',
    name: 'Temporizador NE555 (DIP-8)',
    category: 'dip',
    chipCode: 'NE555',
    gateKind: 'TIMER555',
    dipMode: 'timer555',
    pinCount: 8,
    topPad: 24,
    rowStep: 30,
    width: 164,
    height: 138,
    inputs: ['TRIG', 'RST', 'GND', 'VCC'],
    outputs: ['OUT'],
    gndPin: 2,
    vccPin: 3,
    pins: [
      { num: 1, side: 'left', row: 0, dir: 'in', idx: 2, label: 'GND', role: 'gnd' },
      { num: 2, side: 'left', row: 1, dir: 'in', idx: 0, label: 'TRIG' },
      { num: 3, side: 'left', row: 2, dir: 'out', idx: 0, label: 'OUT' },
      { num: 4, side: 'left', row: 3, dir: 'in', idx: 1, label: 'RST' },
      { num: 8, side: 'right', row: 0, dir: 'in', idx: 3, label: 'VCC', role: 'vcc' },
      { num: 7, side: 'right', row: 1, dir: 'pwr', idx: -1, label: 'DIS', role: 'aux' },
      { num: 6, side: 'right', row: 2, dir: 'pwr', idx: -1, label: 'THR', role: 'aux' },
      { num: 5, side: 'right', row: 3, dir: 'pwr', idx: -1, label: 'CTRL', role: 'aux' },
    ],
  };

  const DEFAULT_CHIPS = [
    {
      id: 'ic_half_adder',
      name: 'HALF_ADD',
      title: 'Medio Sumador',
      color: 'cyan',
      builtin: true,
      inputs: ['A', 'B'],
      outputs: ['S', 'C'],
      inputNodeIds: ['ha_a', 'ha_b'],
      outputNodeIds: ['ha_s', 'ha_c'],
      nodes: [
        { id: 'ha_a', type: 'INPUT', label: 'A', x: 84, y: 120, value: 0 },
        { id: 'ha_b', type: 'INPUT', label: 'B', x: 84, y: 264, value: 0 },
        { id: 'ha_xor', type: 'XOR', label: 'XOR', x: 324, y: 108 },
        { id: 'ha_and', type: 'AND', label: 'AND', x: 324, y: 276 },
        { id: 'ha_s', type: 'LED', label: 'S', x: 564, y: 108 },
        { id: 'ha_c', type: 'LED', label: 'C', x: 564, y: 276 },
      ],
      wires: [
        { id: 'haw1', from: 'ha_a', fromPin: 0, to: 'ha_xor', toPin: 0 },
        { id: 'haw2', from: 'ha_b', fromPin: 0, to: 'ha_xor', toPin: 1 },
        { id: 'haw3', from: 'ha_a', fromPin: 0, to: 'ha_and', toPin: 0 },
        { id: 'haw4', from: 'ha_b', fromPin: 0, to: 'ha_and', toPin: 1 },
        { id: 'haw5', from: 'ha_xor', fromPin: 0, to: 'ha_s', toPin: 0 },
        { id: 'haw6', from: 'ha_and', fromPin: 0, to: 'ha_c', toPin: 0 },
      ],
    },
    {
      id: 'ic_full_adder',
      name: 'FULL_ADD',
      title: 'Sumador Completo',
      color: 'violet',
      builtin: true,
      inputs: ['A', 'B', 'Cin'],
      outputs: ['S', 'Cout'],
      inputNodeIds: ['fa_a', 'fa_b', 'fa_cin'],
      outputNodeIds: ['fa_ls', 'fa_lc'],
      nodes: [
        { id: 'fa_a', type: 'INPUT', label: 'A', x: 60, y: 84, value: 0 },
        { id: 'fa_b', type: 'INPUT', label: 'B', x: 60, y: 192, value: 0 },
        { id: 'fa_cin', type: 'INPUT', label: 'Cin', x: 60, y: 312, value: 0 },
        { id: 'fa_x1', type: 'XOR', label: 'XOR', x: 264, y: 108 },
        { id: 'fa_a1', type: 'AND', label: 'AND', x: 264, y: 252 },
        { id: 'fa_x2', type: 'XOR', label: 'XOR', x: 480, y: 132 },
        { id: 'fa_a2', type: 'AND', label: 'AND', x: 480, y: 288 },
        { id: 'fa_o1', type: 'OR', label: 'OR', x: 684, y: 276 },
        { id: 'fa_ls', type: 'LED', label: 'S', x: 876, y: 132 },
        { id: 'fa_lc', type: 'LED', label: 'Cout', x: 876, y: 276 },
      ],
      wires: [
        { id: 'faw1', from: 'fa_a', fromPin: 0, to: 'fa_x1', toPin: 0 },
        { id: 'faw2', from: 'fa_b', fromPin: 0, to: 'fa_x1', toPin: 1 },
        { id: 'faw3', from: 'fa_a', fromPin: 0, to: 'fa_a1', toPin: 0 },
        { id: 'faw4', from: 'fa_b', fromPin: 0, to: 'fa_a1', toPin: 1 },
        { id: 'faw5', from: 'fa_x1', fromPin: 0, to: 'fa_x2', toPin: 0 },
        { id: 'faw6', from: 'fa_cin', fromPin: 0, to: 'fa_x2', toPin: 1 },
        { id: 'faw7', from: 'fa_x1', fromPin: 0, to: 'fa_a2', toPin: 0 },
        { id: 'faw8', from: 'fa_cin', fromPin: 0, to: 'fa_a2', toPin: 1 },
        { id: 'faw9', from: 'fa_a2', fromPin: 0, to: 'fa_o1', toPin: 0 },
        { id: 'faw10', from: 'fa_a1', fromPin: 0, to: 'fa_o1', toPin: 1 },
        { id: 'faw11', from: 'fa_x2', fromPin: 0, to: 'fa_ls', toPin: 0 },
        { id: 'faw12', from: 'fa_o1', fromPin: 0, to: 'fa_lc', toPin: 0 },
      ],
    },
  ];

  function getChipMap(customChips) {
    const map = Object.create(null);
    DEFAULT_CHIPS.forEach((c) => { map[c.id] = c; });
    if (Array.isArray(customChips)) {
      customChips.forEach((c) => {
        if (c && c.id) map[c.id] = c;
      });
    }
    return map;
  }

  function getNodeDef(node, customChips) {
    if (!node) return null;
    if (node.type !== 'IC') return NODE_TYPES[node.type] || null;
    const map = getChipMap(customChips);
    const chip = map[node.chipId] || null;
    if (!chip) {
      return {
        type: 'IC',
        label: node.label || 'CHIP?',
        name: 'Chip no encontrado',
        category: 'ic',
        color: 'rose',
        inputs: [],
        outputs: [],
        width: 132,
        height: 76,
        chip: null,
        missing: true,
      };
    }
    const ins = Array.isArray(chip.inputs) ? chip.inputs : [];
    const outs = Array.isArray(chip.outputs) ? chip.outputs : [];
    const nameStr = String(chip.name || 'CHIP');
    const maxPins = Math.max(ins.length, outs.length, 2);
    return {
      type: 'IC',
      label: nameStr,
      name: chip.title || nameStr,
      category: 'ic',
      color: chip.color || 'cyan',
      inputs: ins,
      outputs: outs,
      width: Math.max(128, Math.min(186, 92 + nameStr.length * 6)),
      height: Math.max(76, maxPins * 26 + 24),
      chip,
      missing: false,
    };
  }

  function packageCircuitAsChip(nodes, wires, options, customChips) {
    const opts = options && typeof options === 'object' ? options : {};
    const rawName = String(opts.name || '').trim().toUpperCase().replace(/[^A-Z0-9_\- ]+/g, '').slice(0, 14).trim();
    if (!rawName) return { ok: false, error: 'Escribe un nombre corto válido para el chip (ej. ALU_1B).' };

    const validColors = ['cyan', 'emerald', 'amber', 'violet', 'rose'];
    const color = validColors.includes(opts.color) ? opts.color : 'cyan';
    const title = String(opts.title || '').trim().slice(0, 40) || rawName;
    const sortByPos = (a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x);

    const selArr = opts.selectedIds
      ? (opts.selectedIds instanceof Set ? Array.from(opts.selectedIds) : (Array.isArray(opts.selectedIds) ? opts.selectedIds : []))
      : [];
    const useSelection = selArr.length >= 2;
    const selSet = new Set(useSelection ? selArr : nodes.map((n) => n.id));
    const chosenNodes = nodes.filter((n) => selSet.has(n.id));
    if (!chosenNodes.length) return { ok: false, error: 'No hay componentes para empaquetar.' };

    const hasLogicNode = chosenNodes.some((n) => {
      const def = getNodeDef(n, customChips);
      return def && (def.category === 'gate' || def.category === 'seq' || def.category === 'ic');
    });
    if (!hasLogicNode) {
      return { ok: false, error: 'Incluye al menos una compuerta, Flip-Flop o Chip IC dentro del empaque.' };
    }

    const clonedNodes = JSON.parse(JSON.stringify(chosenNodes));
    const clonedWires = [];
    const inputNodes = chosenNodes.filter((n) => n.type === 'INPUT' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW').sort(sortByPos);
    const outputNodes = chosenNodes.filter((n) => n.type === 'LED').sort(sortByPos);
    const inputNodeIds = inputNodes.map((n) => n.id);
    const outputNodeIds = outputNodes.map((n) => n.id);
    const inputLabels = inputNodes.map((n, i) => String(n.label || `IN${i}`).slice(0, 6));
    const outputLabels = outputNodes.map((n, i) => String(n.label || `OUT${i}`).slice(0, 6));

    if (!useSelection) {
      wires.forEach((w) => {
        if (selSet.has(w.from) && selSet.has(w.to)) {
          clonedWires.push(JSON.parse(JSON.stringify(w)));
        }
      });
    } else {
      const extInMap = new Map();
      const extOutMap = new Map();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      chosenNodes.forEach((n) => {
        const d = getNodeDef(n, customChips) || { width: 112, height: 68 };
        minX = Math.min(minX, n.x);
        maxX = Math.max(maxX, n.x + d.width);
        minY = Math.min(minY, n.y);
      });

      wires.forEach((w, idx) => {
        const fromIn = selSet.has(w.from);
        const toIn = selSet.has(w.to);
        if (fromIn && toIn) {
          clonedWires.push(JSON.parse(JSON.stringify(w)));
        } else if (!fromIn && toIn) {
          const srcKey = `${w.from}:${w.fromPin || 0}`;
          let vInId = extInMap.get(srcKey);
          if (!vInId) {
            const pIdx = extInMap.size;
            vInId = `vin_${pIdx}_${Date.now().toString(36)}`;
            extInMap.set(srcKey, vInId);
            const srcNode = nodes.find((x) => x.id === w.from);
            const lbl = srcNode && srcNode.label ? String(srcNode.label).slice(0, 6) : `I${inputNodeIds.length}`;
            clonedNodes.push({ id: vInId, type: 'INPUT', label: lbl, x: Math.max(24, minX - 180), y: Math.max(24, minY + pIdx * 96), value: 0 });
            inputNodeIds.push(vInId);
            inputLabels.push(lbl);
          }
          clonedWires.push({ id: `vw_in_${idx}_${Date.now().toString(36)}`, from: vInId, fromPin: 0, to: w.to, toPin: w.toPin || 0 });
        } else if (fromIn && !toIn) {
          const outKey = `${w.from}:${w.fromPin || 0}`;
          let vOutId = extOutMap.get(outKey);
          if (!vOutId) {
            const pIdx = extOutMap.size;
            vOutId = `vout_${pIdx}_${Date.now().toString(36)}`;
            extOutMap.set(outKey, vOutId);
            const dstNode = nodes.find((x) => x.id === w.to);
            const lbl = dstNode && dstNode.label ? String(dstNode.label).slice(0, 6) : `O${outputNodeIds.length}`;
            clonedNodes.push({ id: vOutId, type: 'LED', label: lbl, x: maxX + 108, y: Math.max(24, minY + pIdx * 96) });
            outputNodeIds.push(vOutId);
            outputLabels.push(lbl);
          }
          clonedWires.push({ id: `vw_out_${idx}_${Date.now().toString(36)}`, from: w.from, fromPin: w.fromPin || 0, to: vOutId, toPin: 0 });
        }
      });
    }

    if (inputNodeIds.length < 1 || inputNodeIds.length > 8) {
      return { ok: false, error: `El chip debe tener entre 1 y 8 entradas (detectadas: ${inputNodeIds.length}).` };
    }
    if (outputNodeIds.length < 1 || outputNodeIds.length > 8) {
      return { ok: false, error: `El chip debe tener entre 1 y 8 salidas LED (detectadas: ${outputNodeIds.length}).` };
    }

    const slug = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'chip';
    const id = opts.id || `ic_${slug}_${Date.now().toString(36)}`;
    return {
      ok: true,
      chip: {
        id,
        name: rawName,
        title,
        color,
        builtin: false,
        inputs: inputLabels,
        outputs: outputLabels,
        inputNodeIds,
        outputNodeIds,
        nodes: clonedNodes,
        wires: clonedWires,
      },
    };
  }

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

  const RGB_TABLE = {
    0: { hex: '#1e293b', glow: null, label: 'OFF', on: false },
    1: { hex: '#3b82f6', glow: 'rgba(59, 130, 246, 0.82)', label: 'Azul', on: true },
    2: { hex: '#22c55e', glow: 'rgba(34, 197, 94, 0.82)', label: 'Verde', on: true },
    3: { hex: '#22d3ee', glow: 'rgba(34, 211, 238, 0.82)', label: 'Cian', on: true },
    4: { hex: '#ef4444', glow: 'rgba(239, 68, 68, 0.82)', label: 'Rojo', on: true },
    5: { hex: '#e879f9', glow: 'rgba(232, 121, 249, 0.82)', label: 'Magenta', on: true },
    6: { hex: '#facc15', glow: 'rgba(250, 204, 21, 0.82)', label: 'Amarillo', on: true },
    7: { hex: '#f8fafc', glow: 'rgba(248, 250, 252, 0.82)', label: 'Blanco', on: true },
  };

  function decodeRgbChannels(r, g, b) {
    const code = ((r ? 1 : 0) << 2) | ((g ? 1 : 0) << 1) | (b ? 1 : 0);
    return RGB_TABLE[code] || RGB_TABLE[0];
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
      case 'MUX2': return ins[2] ? (ins[1] ? 1 : 0) : (ins[0] ? 1 : 0);
      default: return 0;
    }
  }

  function getSeqOutputs(type, st) {
    if (type === 'COUNTER4') {
      const c = st.count & 15;
      return [(c >> 3) & 1, (c >> 2) & 1, (c >> 1) & 1, c & 1];
    }
    const q = st.q ? 1 : 0;
    return [q, q ? 0 : 1];
  }

  function evaluateCircuit(nodes, wires, clockState, seedOutputs, prevSeqState, customChips, depth, powerMode) {
    const curDepth = depth || 0;
    const requirePower = Boolean(powerMode);
    const nodeOutputs = Object.create(null);
    const nodeInputs = Object.create(null);
    const wireValues = Object.create(null);
    const seqState = Object.create(null);
    const nodeRailOut = Object.create(null);
    const nodeRailIn = Object.create(null);
    const nodePowered = Object.create(null);
    const baseInnerSeq = Object.create(null);
    const curInnerOut = Object.create(null);

    nodes.forEach((n) => {
      const def = getNodeDef(n, customChips);
      if (!def) return;
      nodeRailOut[n.id] = new Array(def.outputs.length).fill(null);
      nodeRailIn[n.id] = new Array(def.inputs.length).fill(null);
      nodePowered[n.id] = true;

      if (n.type === 'INPUT' || n.type === 'BUTTON' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW') {
        nodeOutputs[n.id] = [n.value ? 1 : 0];
      } else if (n.type === 'DIP_2' || n.type === 'DIP_4' || n.type === 'DIP_8') {
        const bits = Array.isArray(n.bits) ? n.bits : [];
        nodeOutputs[n.id] = def.outputs.map((_, bi) => (bits[bi] ? 1 : 0));
      } else if (n.type === 'HEX_PAD') {
        const hv = (Number(n.value) || 0) & 15;
        nodeOutputs[n.id] = [(hv >> 3) & 1, (hv >> 2) & 1, (hv >> 1) & 1, hv & 1];
      } else if (n.type === 'VCC') {
        nodeOutputs[n.id] = [1];
        nodeRailOut[n.id] = ['vcc'];
      } else if (n.type === 'GND') {
        nodeOutputs[n.id] = [0];
        nodeRailOut[n.id] = ['gnd'];
      } else if (n.type === 'BATTERY') {
        const active = n.value !== 0;
        nodeOutputs[n.id] = [active ? 1 : 0, 0];
        nodeRailOut[n.id] = active ? ['vcc', 'gnd'] : [null, null];
      } else if (n.type === 'CAPACITOR') {
        const prev = prevSeqState && prevSeqState[n.id];
        seqState[n.id] = {
          charge: prev && typeof prev.charge === 'number' ? prev.charge : 0,
          prevClk: prev && prev.prevClk ? 1 : 0,
        };
        nodeOutputs[n.id] = [seqState[n.id].charge > 0 ? 1 : 0];
      } else if (n.type === 'CLOCK') {
        nodeOutputs[n.id] = [clockState ? 1 : 0];
      } else if (def.category === 'dip') {
        if (n.type === 'IC_555') {
          const prev = prevSeqState && prevSeqState[n.id];
          seqState[n.id] = {
            phase: prev && prev.phase ? 1 : 0,
            prevClk: prev && prev.prevClk ? 1 : 0,
            prevTrig: prev && prev.prevTrig ? 1 : 0,
            monoTicks: prev && typeof prev.monoTicks === 'number' ? prev.monoTicks : 0,
            out: prev && prev.out ? 1 : 0,
          };
          nodeOutputs[n.id] = [seqState[n.id].out ? 1 : 0];
        } else {
          nodeOutputs[n.id] = new Array(def.outputs.length).fill(0);
        }
      } else if (def.category === 'seq') {
        const prev = prevSeqState && prevSeqState[n.id];
        seqState[n.id] = {
          q: prev && prev.q ? 1 : 0,
          count: prev && typeof prev.count === 'number' ? (prev.count & 15) : 0,
          prevClk: prev && prev.prevClk ? 1 : 0,
        };
        nodeOutputs[n.id] = getSeqOutputs(n.type, seqState[n.id]);
      } else if (def.category === 'ic') {
        const prev = prevSeqState && prevSeqState[n.id];
        baseInnerSeq[n.id] = prev && prev.innerSeq ? prev.innerSeq : null;
        curInnerOut[n.id] = prev && prev.innerOutputs ? prev.innerOutputs : null;
        seqState[n.id] = {
          innerOutputs: curInnerOut[n.id],
          innerSeq: baseInnerSeq[n.id],
        };
        const outCount = def.outputs.length;
        if (seedOutputs && Array.isArray(seedOutputs[n.id]) && seedOutputs[n.id].length === outCount) {
          nodeOutputs[n.id] = seedOutputs[n.id].map((v) => (v ? 1 : 0));
        } else {
          nodeOutputs[n.id] = new Array(outCount).fill(0);
        }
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

    const checkPowered = (n, def) => {
      if (!requirePower) return true;
      const rIn = nodeRailIn[n.id];
      if (!rIn) return true;
      const hasVcc = def.vccPin == null || rIn[def.vccPin] === 'vcc';
      const hasGnd = def.gndPin == null || rIn[def.gndPin] === 'gnd';
      return hasVcc && hasGnd;
    };

    const evalIcNode = (n, def, commitSeq) => {
      if (!def.chip || curDepth >= 6) return false;
      const chip = def.chip;
      const inVals = nodeInputs[n.id];
      const innerNodes = chip.nodes.map((cn) => {
        const idx = chip.inputNodeIds.indexOf(cn.id);
        if (idx !== -1) return { ...cn, value: inVals[idx] ? 1 : 0 };
        return cn;
      });
      const innerRes = evaluateCircuit(
        innerNodes,
        chip.wires,
        clockState,
        curInnerOut[n.id],
        baseInnerSeq[n.id],
        customChips,
        curDepth + 1,
        false
      );
      curInnerOut[n.id] = innerRes.nodeOutputs;
      if (commitSeq) {
        seqState[n.id] = {
          innerOutputs: innerRes.nodeOutputs,
          innerSeq: innerRes.seqState,
        };
      }
      let changed = false;
      for (let oi = 0; oi < chip.outputNodeIds.length; oi += 1) {
        const outId = chip.outputNodeIds[oi];
        const v = (innerRes.nodeInputs[outId] && innerRes.nodeInputs[outId][0]) ? 1 : 0;
        if (nodeOutputs[n.id][oi] !== v) {
          nodeOutputs[n.id][oi] = v;
          changed = true;
        }
      }
      return changed;
    };

    const settleCombinational = () => {
      for (let pass = 0; pass < 16; pass += 1) {
        let changed = false;
        nodes.forEach((n) => {
          const def = getNodeDef(n, customChips);
          if (!def) return;
          const ins = nodeInputs[n.id];
          const rIn = nodeRailIn[n.id];
          for (let p = 0; p < def.inputs.length; p += 1) {
            const w = inputMap[`${n.id}:${p}`];
            if (w && nodeOutputs[w.from]) {
              const fp = w.fromPin || 0;
              const v = nodeOutputs[w.from][fp] ? 1 : 0;
              const rail = nodeRailOut[w.from] ? (nodeRailOut[w.from][fp] || null) : null;
              if (ins[p] !== v) {
                ins[p] = v;
                changed = true;
              }
              if (rIn[p] !== rail) {
                rIn[p] = rail;
                changed = true;
              }
            } else {
              if (ins[p] !== 0) {
                ins[p] = 0;
                changed = true;
              }
              if (rIn[p] !== null) {
                rIn[p] = null;
                changed = true;
              }
            }
          }
          const powered = checkPowered(n, def);
          nodePowered[n.id] = powered;

          if (n.type === 'INPUT' || n.type === 'BUTTON' || n.type === 'TOGGLE_SW' || n.type === 'ROCKER_SW') {
            const outVal = (powered && n.value) ? 1 : 0;
            if (nodeOutputs[n.id][0] !== outVal) {
              nodeOutputs[n.id][0] = outVal;
              changed = true;
            }
          } else if (n.type === 'DIP_2' || n.type === 'DIP_4' || n.type === 'DIP_8') {
            const bits = Array.isArray(n.bits) ? n.bits : [];
            for (let bi = 0; bi < def.outputs.length; bi += 1) {
              const outVal = (powered && bits[bi]) ? 1 : 0;
              if (nodeOutputs[n.id][bi] !== outVal) {
                nodeOutputs[n.id][bi] = outVal;
                changed = true;
              }
            }
          } else if (n.type === 'HEX_PAD') {
            const hv = powered ? ((Number(n.value) || 0) & 15) : 0;
            for (let bi = 0; bi < 4; bi += 1) {
              const outVal = (hv >> (3 - bi)) & 1;
              if (nodeOutputs[n.id][bi] !== outVal) {
                nodeOutputs[n.id][bi] = outVal;
                changed = true;
              }
            }
          } else if (def.category === 'gate') {
            const outVal = evalGate(n.type, ins);
            if (nodeOutputs[n.id][0] !== outVal) {
              nodeOutputs[n.id][0] = outVal;
              changed = true;
            }
          } else if (def.category === 'dip' && Array.isArray(def.gates)) {
            for (let gi = 0; gi < def.gates.length; gi += 1) {
              const g = def.gates[gi];
              const gIns = g.inIdxs.map((idx) => (ins[idx] ? 1 : 0));
              const outVal = powered ? evalGate(g.kind, gIns) : 0;
              if (nodeOutputs[n.id][g.outIdx] !== outVal) {
                nodeOutputs[n.id][g.outIdx] = outVal;
                changed = true;
              }
            }
          } else if (def.category === 'ic' && evalIcNode(n, def, false)) {
            changed = true;
          }
        });
        if (!changed) break;
      }
    };

    for (let seqPass = 0; seqPass < 4; seqPass += 1) {
      settleCombinational();
      let seqChanged = false;
      nodes.forEach((n) => {
        const def = getNodeDef(n, customChips);
        if (!def) return;
        if (def.category === 'ic') {
          if (evalIcNode(n, def, true)) seqChanged = true;
          return;
        }
        if (n.type === 'CAPACITOR') {
          const st = seqState[n.id];
          const ins = nodeInputs[n.id];
          const powered = nodePowered[n.id] !== false;
          const prevOut = nodeOutputs[n.id][0];
          const clkNow = clockState ? 1 : 0;
          const clkEdge = st.prevClk === 0 && clkNow === 1;
          if (!powered) {
            st.charge = 0;
          } else if (ins[0]) {
            st.charge = 3;
          } else if (clkEdge && st.charge > 0) {
            st.charge -= 1;
          }
          st.prevClk = clkNow;
          const nextOut = st.charge > 0 ? 1 : 0;
          if (nextOut !== prevOut) {
            nodeOutputs[n.id] = [nextOut];
            seqChanged = true;
          }
          return;
        }
        if (n.type === 'IC_555') {
          const st = seqState[n.id];
          const ins = nodeInputs[n.id];
          const prevOut = st.out;
          const powered = nodePowered[n.id] !== false;
          const rstConnected = Boolean(inputMap[`${n.id}:1`]);
          const rstLow = rstConnected && !ins[1];
          const clkNow = clockState ? 1 : 0;
          const trigNow = ins[0] ? 1 : 0;
          const mode555 = n.mode === 'mono' ? 'mono' : 'astable';
          const clkEdge = st.prevClk === 0 && clkNow === 1;

          if (!powered || rstLow) {
            st.out = 0;
            st.monoTicks = 0;
          } else if (mode555 === 'mono') {
            if (st.prevTrig === 0 && trigNow === 1) st.monoTicks = 3;
            else if (clkEdge && st.monoTicks > 0) st.monoTicks -= 1;
            st.out = st.monoTicks > 0 ? 1 : 0;
          } else {
            const div = Number(n.div) === 2 ? 2 : 1;
            if (div === 2) {
              if (clkEdge) st.phase = st.phase ? 0 : 1;
              st.out = st.phase;
            } else {
              st.out = clkNow;
            }
          }
          st.prevClk = clkNow;
          st.prevTrig = trigNow;
          if (st.out !== prevOut) {
            nodeOutputs[n.id] = [st.out];
            seqChanged = true;
          }
          return;
        }
        if (def.category !== 'seq') return;
        const st = seqState[n.id];
        const ins = nodeInputs[n.id];
        const prevQ = st.q;
        const prevCount = st.count;

        if (n.type === 'D_FF') {
          const clk = ins[1] ? 1 : 0;
          if (st.prevClk === 0 && clk === 1) {
            st.q = ins[0] ? 1 : 0;
          }
          st.prevClk = clk;
        } else if (n.type === 'JK_FF') {
          const clk = ins[1] ? 1 : 0;
          if (st.prevClk === 0 && clk === 1) {
            const j = ins[0] ? 1 : 0;
            const k = ins[2] ? 1 : 0;
            if (j && k) st.q = st.q ? 0 : 1;
            else if (j) st.q = 1;
            else if (k) st.q = 0;
          }
          st.prevClk = clk;
        } else if (n.type === 'T_FF') {
          const clk = ins[1] ? 1 : 0;
          if (st.prevClk === 0 && clk === 1 && ins[0]) {
            st.q = st.q ? 0 : 1;
          }
          st.prevClk = clk;
        } else if (n.type === 'COUNTER4') {
          const clk = ins[0] ? 1 : 0;
          const rst = ins[1] ? 1 : 0;
          if (rst) {
            st.count = 0;
          } else if (st.prevClk === 0 && clk === 1) {
            st.count = (st.count + 1) & 15;
          }
          st.prevClk = clk;
        }

        if (st.q !== prevQ || st.count !== prevCount) {
          nodeOutputs[n.id] = getSeqOutputs(n.type, st);
          seqChanged = true;
        }
      });
      if (!seqChanged) break;
    }

    settleCombinational();
    nodes.forEach((n) => {
      const def = getNodeDef(n, customChips);
      if (def && def.category === 'ic') evalIcNode(n, def, true);
      nodePowered[n.id] = checkPowered(n, def || {});
    });

    wires.forEach((w) => {
      wireValues[w.id] = (nodeOutputs[w.from] && nodeOutputs[w.from][w.fromPin || 0]) ? 1 : 0;
    });

    return { nodeOutputs, nodeInputs, wireValues, seqState, nodePowered, nodeRailOut };
  }

  function isManualSwitchType(type) {
    return type === 'INPUT' || type === 'TOGGLE_SW' || type === 'ROCKER_SW';
  }

  function isDipSwitchType(type) {
    if (type === 'DIP_2') return 2;
    if (type === 'DIP_4') return 4;
    if (type === 'DIP_8') return 8;
    return 0;
  }

  function computeTruthTable(nodes, wires, clockState, customChips, powerMode) {
    const sortByPos = (a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x);
    const allInputs = nodes.filter((n) => isManualSwitchType(n.type)).sort(sortByPos);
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
      const res = evaluateCircuit(cloned, wires, clockState, null, null, customChips, 0, Boolean(powerMode));
      const outVals = outputs.map((out) => (res.nodePowered[out.id] !== false && res.nodeInputs[out.id] && res.nodeInputs[out.id][0] ? 1 : 0));
      rows.push({ inVals, outVals });
    }

    return { inputs, outputs, rows, truncated };
  }

  function computeKarnaughMap(truthTable, outputIdx) {
    if (!truthTable || !Array.isArray(truthTable.inputs) || !Array.isArray(truthTable.outputs) || !Array.isArray(truthTable.rows)) {
      return { supported: false, reason: 'Sin tabla de verdad válida.' };
    }
    const nVars = truthTable.inputs.length;
    if (nVars < 2 || nVars > 4) {
      return { supported: false, reason: 'El Mapa de Karnaugh requiere entre 2 y 4 entradas (Switch 0/1).' };
    }
    if (!truthTable.outputs.length) {
      return { supported: false, reason: 'Agrega al menos una salida LED para generar el Mapa de Karnaugh.' };
    }
    const outIdx = Math.max(0, Math.min(truthTable.outputs.length - 1, Number(outputIdx) || 0));
    const varNames = truthTable.inputs.map((inp, i) => String(inp.label || String.fromCharCode(65 + i)).trim() || String.fromCharCode(65 + i));
    const outName = String(truthTable.outputs[outIdx].label || 'F');

    let rowLabels;
    let colLabels;
    let rowVarNames;
    let colVarNames;
    if (nVars === 2) {
      rowLabels = ['0', '1'];
      colLabels = ['0', '1'];
      rowVarNames = [varNames[0]];
      colVarNames = [varNames[1]];
    } else if (nVars === 3) {
      rowLabels = ['0', '1'];
      colLabels = ['00', '01', '11', '10'];
      rowVarNames = [varNames[0]];
      colVarNames = [varNames[1], varNames[2]];
    } else {
      rowLabels = ['00', '01', '11', '10'];
      colLabels = ['00', '01', '11', '10'];
      rowVarNames = [varNames[0], varNames[1]];
      colVarNames = [varNames[2], varNames[3]];
    }

    const rowMap = Object.create(null);
    truthTable.rows.forEach((row) => {
      const key = row.inVals.join('');
      rowMap[key] = row.outVals[outIdx] ? 1 : 0;
    });

    const R = rowLabels.length;
    const C = colLabels.length;
    const grid = [];
    const onesSet = new Set();
    const minterms = [];

    for (let r = 0; r < R; r += 1) {
      const gRow = [];
      for (let c = 0; c < C; c += 1) {
        const bits = rowLabels[r] + colLabels[c];
        const minterm = parseInt(bits, 2);
        const val = rowMap[bits] ? 1 : 0;
        gRow.push({ r, c, bits, minterm, val });
        if (val) {
          onesSet.add(minterm);
          minterms.push(minterm);
        }
      }
      grid.push(gRow);
    }
    minterms.sort((a, b) => a - b);

    if (minterms.length === 0) {
      return {
        supported: true,
        nVars,
        varNames,
        outName,
        rowVarNames,
        colVarNames,
        rowLabels,
        colLabels,
        grid,
        minterms,
        groups: [],
        expression: `${outName} = 0`,
      };
    }
    if (minterms.length === (1 << nVars)) {
      const allCells = [];
      for (let r = 0; r < R; r += 1) for (let c = 0; c < C; c += 1) allCells.push({ r, c, minterm: grid[r][c].minterm });
      return {
        supported: true,
        nVars,
        varNames,
        outName,
        rowVarNames,
        colVarNames,
        rowLabels,
        colLabels,
        grid,
        minterms,
        groups: [{ cells: allCells, term: '1', literals: [], colorIdx: 0 }],
        expression: `${outName} = 1`,
      };
    }

    const sizes = [];
    for (let h = 1; h <= R; h *= 2) {
      for (let w = 1; w <= C; w *= 2) {
        sizes.push([h, w]);
      }
    }
    sizes.sort((a, b) => (b[0] * b[1]) - (a[0] * a[1]));

    const candMap = new Map();
    for (let si = 0; si < sizes.length; si += 1) {
      const [h, w] = sizes[si];
      for (let r0 = 0; r0 < R; r0 += 1) {
        for (let c0 = 0; c0 < C; c0 += 1) {
          let ok = true;
          const cells = [];
          const mSet = new Set();
          for (let dr = 0; dr < h && ok; dr += 1) {
            for (let dc = 0; dc < w; dc += 1) {
              const rr = (r0 + dr) % R;
              const cc = (c0 + dc) % C;
              const cell = grid[rr][cc];
              if (!cell.val) { ok = false; break; }
              cells.push({ r: rr, c: cc, bits: cell.bits, minterm: cell.minterm });
              mSet.add(cell.minterm);
            }
          }
          if (!ok) continue;
          const sortedM = Array.from(mSet).sort((a, b) => a - b);
          const key = sortedM.join(',');
          if (!candMap.has(key)) {
            candMap.set(key, { key, minterms: sortedM, mSet, cells });
          }
        }
      }
    }

    const allCands = Array.from(candMap.values());
    // Keep only maximal prime implicants
    const primes = allCands.filter((a) => !allCands.some((b) => (
      b !== a && b.mSet.size > a.mSet.size && a.minterms.every((m) => b.mSet.has(m))
    )));

    const uncovered = new Set(onesSet);
    const chosen = [];

    // 1. Essential prime implicants
    let progress = true;
    while (progress && uncovered.size > 0) {
      progress = false;
      for (const m of Array.from(uncovered)) {
        const owners = primes.filter((p) => p.mSet.has(m));
        if (owners.length === 1 && !chosen.includes(owners[0])) {
          chosen.push(owners[0]);
          owners[0].minterms.forEach((x) => uncovered.delete(x));
          progress = true;
        }
      }
    }

    // 2. Greedy cover for remaining minterms
    while (uncovered.size > 0) {
      let best = null;
      let bestScore = -1;
      for (let i = 0; i < primes.length; i += 1) {
        const p = primes[i];
        if (chosen.includes(p)) continue;
        let cov = 0;
        p.minterms.forEach((m) => { if (uncovered.has(m)) cov += 1; });
        const score = cov * 100 + p.minterms.length;
        if (cov > 0 && score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (!best) break;
      chosen.push(best);
      best.minterms.forEach((x) => uncovered.delete(x));
    }

    const groups = chosen.map((g, gi) => {
      const lits = [];
      const literals = [];
      for (let bi = 0; bi < nVars; bi += 1) {
        const first = g.cells[0].bits[bi];
        if (g.cells.every((cl) => cl.bits[bi] === first)) {
          const negated = first !== '1';
          lits.push(negated ? `¬${varNames[bi]}` : varNames[bi]);
          literals.push({ varIdx: bi, negated });
        }
      }
      return {
        cells: g.cells.map((cl) => ({ r: cl.r, c: cl.c, minterm: cl.minterm })),
        term: lits.length ? lits.join('·') : '1',
        literals,
        colorIdx: gi % 6,
      };
    });

    const expression = `${outName} = ${groups.map((g) => g.term).join(' + ')}`;
    return {
      supported: true,
      nVars,
      varNames,
      outName,
      rowVarNames,
      colVarNames,
      rowLabels,
      colLabels,
      grid,
      minterms,
      groups,
      expression,
    };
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
      desc: 'Indica A > B, A = B y A < B (NOT, AND y XNOR)',
      nodes: [
        { id: 'ca', type: 'INPUT', label: 'A', x: 60, y: 108, value: 1 },
        { id: 'cb', type: 'INPUT', label: 'B', x: 60, y: 288, value: 0 },
        { id: 'nb', type: 'NOT', label: '¬B', x: 240, y: 84 },
        { id: 'na', type: 'NOT', label: '¬A', x: 240, y: 312 },
        { id: 'cgt', type: 'AND', label: 'AND', x: 432, y: 72 },
        { id: 'ceq', type: 'XNOR', label: 'XNOR', x: 432, y: 204 },
        { id: 'clt', type: 'AND', label: 'AND', x: 432, y: 336 },
        { id: 'lgt', type: 'LED', label: 'A > B', x: 648, y: 72 },
        { id: 'leq', type: 'LED', label: 'A = B', x: 648, y: 204 },
        { id: 'llt', type: 'LED', label: 'A < B', x: 648, y: 336 },
      ],
      wires: [
        { id: 'cp1', from: 'cb', fromPin: 0, to: 'nb', toPin: 0 },
        { id: 'cp2', from: 'ca', fromPin: 0, to: 'na', toPin: 0 },
        { id: 'cp3', from: 'ca', fromPin: 0, to: 'cgt', toPin: 0 },
        { id: 'cp4', from: 'nb', fromPin: 0, to: 'cgt', toPin: 1 },
        { id: 'cp5', from: 'ca', fromPin: 0, to: 'ceq', toPin: 0 },
        { id: 'cp6', from: 'cb', fromPin: 0, to: 'ceq', toPin: 1 },
        { id: 'cp7', from: 'na', fromPin: 0, to: 'clt', toPin: 0 },
        { id: 'cp8', from: 'cb', fromPin: 0, to: 'clt', toPin: 1 },
        { id: 'cp9', from: 'cgt', fromPin: 0, to: 'lgt', toPin: 0 },
        { id: 'cp10', from: 'ceq', fromPin: 0, to: 'leq', toPin: 0 },
        { id: 'cp11', from: 'clt', fromPin: 0, to: 'llt', toPin: 0 },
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
      desc: 'Alterna dos LEDs con reloj 1 Hz y NOT',
      nodes: [
        { id: 'ck', type: 'CLOCK', label: 'CLK', x: 96, y: 192 },
        { id: 'nt', type: 'NOT', label: 'NOT', x: 324, y: 264 },
        { id: 'la', type: 'LED', label: 'Fase A', x: 540, y: 120 },
        { id: 'lb', type: 'LED', label: 'Fase B', x: 540, y: 264 },
      ],
      wires: [
        { id: 'cb1', from: 'ck', fromPin: 0, to: 'la', toPin: 0 },
        { id: 'cb2', from: 'ck', fromPin: 0, to: 'nt', toPin: 0 },
        { id: 'cb3', from: 'nt', fromPin: 0, to: 'lb', toPin: 0 },
      ],
    },
    imply_demo: {
      id: 'imply_demo',
      name: 'Implicación Lógica (A→B y A⇸B)',
      desc: 'Compuertas especiales: IMPLY y NIMPLY',
      special: true,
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
    buffer_chain_demo: {
      id: 'buffer_chain_demo',
      name: 'Seguidor y Aislamiento (BUFFER)',
      desc: 'Compara señal directa (BUF) e invertida (NOT)',
      special: true,
      nodes: [
        { id: 'bf_sw', type: 'INPUT', label: 'Entrada', x: 72, y: 108, value: 1 },
        { id: 'bf_clk', type: 'CLOCK', label: 'CLK 1 Hz', x: 72, y: 288 },
        { id: 'bf_1', type: 'BUFFER', label: 'BUF', x: 312, y: 96 },
        { id: 'bf_2', type: 'BUFFER', label: 'BUF', x: 312, y: 228 },
        { id: 'bf_nt', type: 'NOT', label: 'NOT', x: 312, y: 348 },
        { id: 'bf_la', type: 'LED', label: 'Directa', x: 552, y: 96 },
        { id: 'bf_lb', type: 'LED', label: 'Pulso BUF', x: 552, y: 228 },
        { id: 'bf_lc', type: 'LED', label: 'Invertida', x: 552, y: 348 },
      ],
      wires: [
        { id: 'bfd1', from: 'bf_sw', fromPin: 0, to: 'bf_1', toPin: 0 },
        { id: 'bfd2', from: 'bf_1', fromPin: 0, to: 'bf_la', toPin: 0 },
        { id: 'bfd3', from: 'bf_clk', fromPin: 0, to: 'bf_2', toPin: 0, color: 'amber' },
        { id: 'bfd4', from: 'bf_2', fromPin: 0, to: 'bf_lb', toPin: 0, color: 'cyan' },
        { id: 'bfd5', from: 'bf_clk', fromPin: 0, to: 'bf_nt', toPin: 0, color: 'amber' },
        { id: 'bfd6', from: 'bf_nt', fromPin: 0, to: 'bf_lc', toPin: 0, color: 'rose' },
      ],
    },
    comparator_nimply: {
      id: 'comparator_nimply',
      name: 'Comparador Compacto (NIMPLY)',
      desc: 'Comparador de 1 bit reducido con NIMPLY y XNOR',
      special: true,
      nodes: [
        { id: 'nca', type: 'INPUT', label: 'A', x: 84, y: 120, value: 1 },
        { id: 'ncb', type: 'INPUT', label: 'B', x: 84, y: 288, value: 0 },
        { id: 'ncgt', type: 'NIMPLY', label: 'NIMPLY', x: 336, y: 72 },
        { id: 'nceq', type: 'XNOR', label: 'XNOR', x: 336, y: 204 },
        { id: 'nclt', type: 'NIMPLY', label: 'NIMPLY', x: 336, y: 336 },
        { id: 'nlgt', type: 'LED', label: 'A > B', x: 588, y: 72 },
        { id: 'nleq', type: 'LED', label: 'A = B', x: 588, y: 204 },
        { id: 'nllt', type: 'LED', label: 'A < B', x: 588, y: 336 },
      ],
      wires: [
        { id: 'ncp1', from: 'nca', fromPin: 0, to: 'ncgt', toPin: 0 },
        { id: 'ncp2', from: 'ncb', fromPin: 0, to: 'ncgt', toPin: 1 },
        { id: 'ncp3', from: 'nca', fromPin: 0, to: 'nceq', toPin: 0 },
        { id: 'ncp4', from: 'ncb', fromPin: 0, to: 'nceq', toPin: 1 },
        { id: 'ncp5', from: 'ncb', fromPin: 0, to: 'nclt', toPin: 0 },
        { id: 'ncp6', from: 'nca', fromPin: 0, to: 'nclt', toPin: 1 },
        { id: 'ncp7', from: 'ncgt', fromPin: 0, to: 'nlgt', toPin: 0 },
        { id: 'ncp8', from: 'nceq', fromPin: 0, to: 'nleq', toPin: 0 },
        { id: 'ncp9', from: 'nclt', fromPin: 0, to: 'nllt', toPin: 0 },
      ],
    },
    counter_4bit_hex: {
      id: 'counter_4bit_hex',
      name: 'Contador Binario 0–F (CNT4 + 7-SEG)',
      desc: 'Cuenta en hexadecimal con reloj 1 Hz y botón Reset',
      nodes: [
        { id: 'ck_c', type: 'CLOCK', label: 'CLK', x: 84, y: 120 },
        { id: 'rst_c', type: 'BUTTON', label: 'Reset', x: 84, y: 240, value: 0 },
        { id: 'cnt_c', type: 'COUNTER4', label: 'CNT4', x: 312, y: 108 },
        { id: 'disp_c', type: 'SEVEN_SEG', label: 'HEX', x: 564, y: 108 },
      ],
      wires: [
        { id: 'ct1', from: 'ck_c', fromPin: 0, to: 'cnt_c', toPin: 0 },
        { id: 'ct2', from: 'rst_c', fromPin: 0, to: 'cnt_c', toPin: 1 },
        { id: 'ct3', from: 'cnt_c', fromPin: 0, to: 'disp_c', toPin: 0 },
        { id: 'ct4', from: 'cnt_c', fromPin: 1, to: 'disp_c', toPin: 1 },
        { id: 'ct5', from: 'cnt_c', fromPin: 2, to: 'disp_c', toPin: 2 },
        { id: 'ct6', from: 'cnt_c', fromPin: 3, to: 'disp_c', toPin: 3 },
      ],
    },
    flipflop_demo: {
      id: 'flipflop_demo',
      name: 'Flip-Flops D y T (Registro y Divisor)',
      desc: 'Almacena 1 bit con pulsador CLK y divide el reloj ÷2',
      nodes: [
        { id: 'fd_d', type: 'INPUT', label: 'Dato D', x: 72, y: 72, value: 1 },
        { id: 'fd_clk', type: 'BUTTON', label: 'Pulso CLK', x: 72, y: 168, value: 0 },
        { id: 'ff_d', type: 'D_FF', label: 'D-FF', x: 300, y: 96 },
        { id: 'led_dq', type: 'LED', label: 'Q', x: 528, y: 60 },
        { id: 'led_dnq', type: 'LED', label: '¬Q', x: 528, y: 156 },
        { id: 'ft_t', type: 'INPUT', label: 'T = 1', x: 72, y: 288, value: 1 },
        { id: 'ft_clk', type: 'CLOCK', label: 'CLK 1 Hz', x: 72, y: 384 },
        { id: 'ff_t', type: 'T_FF', label: 'T-FF ÷2', x: 300, y: 312 },
        { id: 'led_tq', type: 'LED', label: 'Reloj ÷2', x: 528, y: 312 },
      ],
      wires: [
        { id: 'ff1', from: 'fd_d', fromPin: 0, to: 'ff_d', toPin: 0 },
        { id: 'ff2', from: 'fd_clk', fromPin: 0, to: 'ff_d', toPin: 1, color: 'amber' },
        { id: 'ff3', from: 'ff_d', fromPin: 0, to: 'led_dq', toPin: 0, color: 'cyan' },
        { id: 'ff4', from: 'ff_d', fromPin: 1, to: 'led_dnq', toPin: 0, color: 'violet' },
        { id: 'ff5', from: 'ft_t', fromPin: 0, to: 'ff_t', toPin: 0 },
        { id: 'ff6', from: 'ft_clk', fromPin: 0, to: 'ff_t', toPin: 1, color: 'amber' },
        { id: 'ff7', from: 'ff_t', fromPin: 0, to: 'led_tq', toPin: 0, color: 'rose' },
      ],
    },
    adder_2bit_ic: {
      id: 'adder_2bit_ic',
      name: 'Sumador 2 bits (Chips IC)',
      desc: 'Encadena HALF_ADD y FULL_ADD hacia display 7 segmentos (0–6)',
      nodes: [
        { id: 'a1', type: 'INPUT', label: 'A1 (2)', x: 60, y: 60, value: 1 },
        { id: 'a0', type: 'INPUT', label: 'A0 (1)', x: 60, y: 156, value: 0 },
        { id: 'b1', type: 'INPUT', label: 'B1 (2)', x: 60, y: 264, value: 0 },
        { id: 'b0', type: 'INPUT', label: 'B0 (1)', x: 60, y: 360, value: 1 },
        { id: 'ic_ha', type: 'IC', chipId: 'ic_half_adder', label: 'HALF_ADD', x: 288, y: 264 },
        { id: 'ic_fa', type: 'IC', chipId: 'ic_full_adder', label: 'FULL_ADD', x: 504, y: 84 },
        { id: 'disp_ic', type: 'SEVEN_SEG', label: 'SUMA', x: 756, y: 156 },
      ],
      wires: [
        { id: 'a2b1', from: 'a0', fromPin: 0, to: 'ic_ha', toPin: 0, color: 'cyan' },
        { id: 'a2b2', from: 'b0', fromPin: 0, to: 'ic_ha', toPin: 1, color: 'cyan' },
        { id: 'a2b3', from: 'a1', fromPin: 0, to: 'ic_fa', toPin: 0, color: 'violet' },
        { id: 'a2b4', from: 'b1', fromPin: 0, to: 'ic_fa', toPin: 1, color: 'violet' },
        { id: 'a2b5', from: 'ic_ha', fromPin: 1, to: 'ic_fa', toPin: 2, color: 'amber' },
        { id: 'a2b6', from: 'ic_fa', fromPin: 1, to: 'disp_ic', toPin: 1, color: 'rose' },
        { id: 'a2b7', from: 'ic_fa', fromPin: 0, to: 'disp_ic', toPin: 2, color: 'violet' },
        { id: 'a2b8', from: 'ic_ha', fromPin: 0, to: 'disp_ic', toPin: 3, color: 'cyan' },
      ],
    },
    ttl_7408_555_demo: {
      id: 'ttl_7408_555_demo',
      name: 'Laboratorio TTL 74xx + CI 555',
      desc: 'NE555 astable + 7408 (AND) + 7404 (NOT) listo para Osciloscopio',
      nodes: [
        { id: 'sw_en', type: 'INPUT', label: 'Habilitar', x: 60, y: 84, value: 1 },
        { id: 't555', type: 'IC_555', label: 'NE555', x: 108, y: 228, mode: 'astable', div: 1 },
        { id: 'u7408', type: 'IC_7408', label: '7408', x: 408, y: 132 },
        { id: 'u7404', type: 'IC_7404', label: '7404', x: 708, y: 168 },
        { id: 'led_and', type: 'LED', label: 'Pulso AND', x: 720, y: 24 },
        { id: 'led_inv', type: 'LED', label: 'Invertido', x: 960, y: 180 },
      ],
      wires: [
        { id: 'tl1', from: 'sw_en', fromPin: 0, to: 'u7408', toPin: 0, color: 'emerald' },
        { id: 'tl2', from: 't555', fromPin: 0, to: 'u7408', toPin: 1, color: 'amber' },
        { id: 'tl3', from: 'u7408', fromPin: 0, to: 'led_and', toPin: 0, color: 'cyan' },
        { id: 'tl4', from: 'u7408', fromPin: 0, to: 'u7404', toPin: 0, color: 'cyan' },
        { id: 'tl5', from: 'u7404', fromPin: 0, to: 'led_inv', toPin: 0, color: 'rose' },
      ],
    },
    alu_4bit_demo: {
      id: 'alu_4bit_demo',
      name: 'ALU de 4 bits (Sumador + Flags)',
      desc: '4× FULL_ADD encadenados con suma Hex, Carry y indicador Zero',
      cpuGallery: true,
      nodes: [
        { id: 'a3', type: 'INPUT', label: 'A3', x: 60, y: 60, value: 0 },
        { id: 'a2', type: 'INPUT', label: 'A2', x: 60, y: 156, value: 1 },
        { id: 'a1', type: 'INPUT', label: 'A1', x: 60, y: 252, value: 0 },
        { id: 'a0', type: 'INPUT', label: 'A0', x: 60, y: 348, value: 1 },
        { id: 'b3', type: 'INPUT', label: 'B3', x: 60, y: 456, value: 0 },
        { id: 'b2', type: 'INPUT', label: 'B2', x: 60, y: 552, value: 0 },
        { id: 'b1', type: 'INPUT', label: 'B1', x: 60, y: 648, value: 1 },
        { id: 'b0', type: 'INPUT', label: 'B0', x: 60, y: 744, value: 1 },
        { id: 'fa0', type: 'IC', chipId: 'ic_full_adder', label: 'FA0', x: 324, y: 612 },
        { id: 'fa1', type: 'IC', chipId: 'ic_full_adder', label: 'FA1', x: 540, y: 444 },
        { id: 'fa2', type: 'IC', chipId: 'ic_full_adder', label: 'FA2', x: 756, y: 276 },
        { id: 'fa3', type: 'IC', chipId: 'ic_full_adder', label: 'FA3', x: 972, y: 108 },
        { id: 'hex_sum', type: 'SEVEN_SEG', label: 'SUMA', x: 1236, y: 168 },
        { id: 'led_cout', type: 'LED', label: 'Carry', x: 1248, y: 60, color: '#ef4444' },
        { id: 'bar_sum', type: 'LED_BAR', label: 'BUS 4b', x: 1236, y: 360 },
        { id: 'prb_lsb', type: 'PROBE', label: 'Impar', x: 1248, y: 624 },
      ],
      wires: [
        { id: 'al1', from: 'a0', fromPin: 0, to: 'fa0', toPin: 0, color: '#22d3ee' },
        { id: 'al2', from: 'b0', fromPin: 0, to: 'fa0', toPin: 1, color: '#38bdf8' },
        { id: 'al3', from: 'a1', fromPin: 0, to: 'fa1', toPin: 0, color: '#34d399' },
        { id: 'al4', from: 'b1', fromPin: 0, to: 'fa1', toPin: 1, color: '#10b981' },
        { id: 'al5', from: 'fa0', fromPin: 1, to: 'fa1', toPin: 2, color: '#fbbf24' },
        { id: 'al6', from: 'a2', fromPin: 0, to: 'fa2', toPin: 0, color: '#a78bfa' },
        { id: 'al7', from: 'b2', fromPin: 0, to: 'fa2', toPin: 1, color: '#8b5cf6' },
        { id: 'al8', from: 'fa1', fromPin: 1, to: 'fa2', toPin: 2, color: '#fbbf24' },
        { id: 'al9', from: 'a3', fromPin: 0, to: 'fa3', toPin: 0, color: '#fb7185' },
        { id: 'al10', from: 'b3', fromPin: 0, to: 'fa3', toPin: 1, color: '#f43f5e' },
        { id: 'al11', from: 'fa2', fromPin: 1, to: 'fa3', toPin: 2, color: '#fbbf24' },
        { id: 'al12', from: 'fa3', fromPin: 1, to: 'led_cout', toPin: 0, color: '#ef4444' },
        { id: 'al13', from: 'fa3', fromPin: 0, to: 'hex_sum', toPin: 0, color: '#fb7185' },
        { id: 'al14', from: 'fa2', fromPin: 0, to: 'hex_sum', toPin: 1, color: '#a78bfa' },
        { id: 'al15', from: 'fa1', fromPin: 0, to: 'hex_sum', toPin: 2, color: '#34d399' },
        { id: 'al16', from: 'fa0', fromPin: 0, to: 'hex_sum', toPin: 3, color: '#22d3ee' },
        { id: 'al17', from: 'fa3', fromPin: 0, to: 'bar_sum', toPin: 4, color: '#fb7185' },
        { id: 'al18', from: 'fa2', fromPin: 0, to: 'bar_sum', toPin: 5, color: '#a78bfa' },
        { id: 'al19', from: 'fa1', fromPin: 0, to: 'bar_sum', toPin: 6, color: '#34d399' },
        { id: 'al20', from: 'fa0', fromPin: 0, to: 'bar_sum', toPin: 7, color: '#22d3ee' },
        { id: 'al21', from: 'fa0', fromPin: 0, to: 'prb_lsb', toPin: 0, color: '#22d3ee' },
      ],
    },
    cpu_4bit_mini: {
      id: 'cpu_4bit_mini',
      name: 'Mini-CPU de 4 bits (PC + ALU + Bus)',
      desc: 'Contador de Programa (CNT4) sumado con operando hacia Bus Hex y LED RGB',
      cpuGallery: true,
      nodes: [
        { id: 'cpu_clk', type: 'CLOCK', label: 'CLK', x: 60, y: 84 },
        { id: 'cpu_rst', type: 'BUTTON', label: 'RST', x: 60, y: 192, value: 0 },
        { id: 'cpu_op1', type: 'INPUT', label: 'OP1', x: 60, y: 312, value: 0 },
        { id: 'cpu_op0', type: 'INPUT', label: 'OP0', x: 60, y: 408, value: 1 },
        { id: 'cpu_pc', type: 'COUNTER4', label: 'PC 4b', x: 252, y: 84 },
        { id: 'cpu_ha', type: 'IC', chipId: 'ic_half_adder', label: 'ALU_L', x: 504, y: 276 },
        { id: 'cpu_fa', type: 'IC', chipId: 'ic_full_adder', label: 'ALU_H', x: 744, y: 168 },
        { id: 'cpu_hex', type: 'SEVEN_SEG', label: 'BUS', x: 1008, y: 72 },
        { id: 'cpu_rgb', type: 'LED_RGB', label: 'FLAGS', x: 1008, y: 264 },
        { id: 'cpu_bar', type: 'LED_BAR', label: 'PC/ALU', x: 1008, y: 408 },
      ],
      wires: [
        { id: 'cp_w1', from: 'cpu_clk', fromPin: 0, to: 'cpu_pc', toPin: 0, color: '#fbbf24' },
        { id: 'cp_w2', from: 'cpu_rst', fromPin: 0, to: 'cpu_pc', toPin: 1, color: '#fb7185' },
        { id: 'cp_w3', from: 'cpu_pc', fromPin: 3, to: 'cpu_ha', toPin: 0, color: '#22d3ee' },
        { id: 'cp_w4', from: 'cpu_op0', fromPin: 0, to: 'cpu_ha', toPin: 1, color: '#34d399' },
        { id: 'cp_w5', from: 'cpu_pc', fromPin: 2, to: 'cpu_fa', toPin: 0, color: '#a78bfa' },
        { id: 'cp_w6', from: 'cpu_op1', fromPin: 0, to: 'cpu_fa', toPin: 1, color: '#38bdf8' },
        { id: 'cp_w7', from: 'cpu_ha', fromPin: 1, to: 'cpu_fa', toPin: 2, color: '#fbbf24' },
        { id: 'cp_w8', from: 'cpu_pc', fromPin: 0, to: 'cpu_hex', toPin: 0, color: '#fb7185' },
        { id: 'cp_w9', from: 'cpu_fa', fromPin: 1, to: 'cpu_hex', toPin: 1, color: '#fbbf24' },
        { id: 'cp_w10', from: 'cpu_fa', fromPin: 0, to: 'cpu_hex', toPin: 2, color: '#a78bfa' },
        { id: 'cp_w11', from: 'cpu_ha', fromPin: 0, to: 'cpu_hex', toPin: 3, color: '#22d3ee' },
        { id: 'cp_w12', from: 'cpu_fa', fromPin: 1, to: 'cpu_rgb', toPin: 0, color: '#ef4444' },
        { id: 'cp_w13', from: 'cpu_fa', fromPin: 0, to: 'cpu_rgb', toPin: 1, color: '#22c55e' },
        { id: 'cp_w14', from: 'cpu_ha', fromPin: 0, to: 'cpu_rgb', toPin: 2, color: '#3b82f6' },
        { id: 'cp_w15', from: 'cpu_pc', fromPin: 0, to: 'cpu_bar', toPin: 0, color: '#fb7185' },
        { id: 'cp_w16', from: 'cpu_pc', fromPin: 1, to: 'cpu_bar', toPin: 1, color: '#f97316' },
        { id: 'cp_w17', from: 'cpu_pc', fromPin: 2, to: 'cpu_bar', toPin: 2, color: '#fbbf24' },
        { id: 'cp_w18', from: 'cpu_pc', fromPin: 3, to: 'cpu_bar', toPin: 3, color: '#34d399' },
        { id: 'cp_w19', from: 'cpu_fa', fromPin: 1, to: 'cpu_bar', toPin: 5, color: '#fbbf24' },
        { id: 'cp_w20', from: 'cpu_fa', fromPin: 0, to: 'cpu_bar', toPin: 6, color: '#a78bfa' },
        { id: 'cp_w21', from: 'cpu_ha', fromPin: 0, to: 'cpu_bar', toPin: 7, color: '#22d3ee' },
      ],
    },
    register_4bit_demo: {
      id: 'register_4bit_demo',
      name: 'Registro de 4 bits (4× D-FF)',
      desc: 'Almacena un nibble binario al pulsar CARGAR y lo muestra en 7-Seg y Barra',
      cpuGallery: true,
      nodes: [
        { id: 'rd3', type: 'INPUT', label: 'D3', x: 60, y: 48, value: 1, hotkey: '1' },
        { id: 'rd2', type: 'INPUT', label: 'D2', x: 60, y: 156, value: 0, hotkey: '2' },
        { id: 'rd1', type: 'INPUT', label: 'D1', x: 60, y: 264, value: 1, hotkey: '3' },
        { id: 'rd0', type: 'INPUT', label: 'D0', x: 60, y: 372, value: 0, hotkey: '4' },
        { id: 'rclk', type: 'BUTTON', label: 'CARGAR', x: 60, y: 492, value: 0, hotkey: 'C' },
        { id: 'dff3', type: 'D_FF', label: 'Q3', x: 348, y: 48 },
        { id: 'dff2', type: 'D_FF', label: 'Q2', x: 348, y: 168 },
        { id: 'dff1', type: 'D_FF', label: 'Q1', x: 348, y: 288 },
        { id: 'dff0', type: 'D_FF', label: 'Q0', x: 348, y: 408 },
        { id: 'rhex', type: 'SEVEN_SEG', label: 'REG', x: 636, y: 84 },
        { id: 'rbar', type: 'LED_BAR', label: 'BITS', x: 636, y: 288 },
      ],
      wires: [
        { id: 'rg1', from: 'rd3', fromPin: 0, to: 'dff3', toPin: 0, color: '#fb7185' },
        { id: 'rg2', from: 'rd2', fromPin: 0, to: 'dff2', toPin: 0, color: '#a78bfa' },
        { id: 'rg3', from: 'rd1', fromPin: 0, to: 'dff1', toPin: 0, color: '#34d399' },
        { id: 'rg4', from: 'rd0', fromPin: 0, to: 'dff0', toPin: 0, color: '#22d3ee' },
        { id: 'rg5', from: 'rclk', fromPin: 0, to: 'dff3', toPin: 1, color: '#fbbf24' },
        { id: 'rg6', from: 'rclk', fromPin: 0, to: 'dff2', toPin: 1, color: '#fbbf24' },
        { id: 'rg7', from: 'rclk', fromPin: 0, to: 'dff1', toPin: 1, color: '#fbbf24' },
        { id: 'rg8', from: 'rclk', fromPin: 0, to: 'dff0', toPin: 1, color: '#fbbf24' },
        { id: 'rg9', from: 'dff3', fromPin: 0, to: 'rhex', toPin: 0, color: '#fb7185' },
        { id: 'rg10', from: 'dff2', fromPin: 0, to: 'rhex', toPin: 1, color: '#a78bfa' },
        { id: 'rg11', from: 'dff1', fromPin: 0, to: 'rhex', toPin: 2, color: '#34d399' },
        { id: 'rg12', from: 'dff0', fromPin: 0, to: 'rhex', toPin: 3, color: '#22d3ee' },
        { id: 'rg13', from: 'dff3', fromPin: 0, to: 'rbar', toPin: 4, color: '#fb7185' },
        { id: 'rg14', from: 'dff2', fromPin: 0, to: 'rbar', toPin: 5, color: '#a78bfa' },
        { id: 'rg15', from: 'dff1', fromPin: 0, to: 'rbar', toPin: 6, color: '#34d399' },
        { id: 'rg16', from: 'dff0', fromPin: 0, to: 'rbar', toPin: 7, color: '#22d3ee' },
      ],
    },
    rgb_outputs_demo: {
      id: 'rgb_outputs_demo',
      name: 'Salidas Avanzadas (RGB, Matriz, Buzzer)',
      desc: 'Prueba LED RGB, Display 7-Seg RGB, Matriz 4×4, Barra 8 LEDs, Sonda y Buzzer',
      cpuGallery: true,
      nodes: [
        { id: 'sr', type: 'INPUT', label: 'R', x: 60, y: 60, value: 1, hotkey: 'R' },
        { id: 'sg', type: 'INPUT', label: 'G', x: 60, y: 156, value: 0, hotkey: 'G' },
        { id: 'sb', type: 'INPUT', label: 'B', x: 60, y: 252, value: 1, hotkey: 'B' },
        { id: 'sclk', type: 'CLOCK', label: 'CLK', x: 60, y: 360 },
        { id: 'scnt', type: 'COUNTER4', label: 'HEX', x: 264, y: 300 },
        { id: 'o_rgb', type: 'LED_RGB', label: 'RGB', x: 528, y: 48 },
        { id: 'o_srgb', type: 'SEVEN_SEG_RGB', label: '7-RGB', x: 528, y: 180 },
        { id: 'o_mtx', type: 'LED_MATRIX', label: 'MTX 4x4', x: 528, y: 420 },
        { id: 'o_bar', type: 'LED_BAR', label: 'BAR8', x: 792, y: 192 },
        { id: 'o_prb', type: 'PROBE', label: 'SONDA', x: 792, y: 48 },
        { id: 'o_buz', type: 'BUZZER', label: 'BEEP', x: 792, y: 456 },
      ],
      wires: [
        { id: 'ro1', from: 'sclk', fromPin: 0, to: 'scnt', toPin: 0, color: '#fbbf24' },
        { id: 'ro2', from: 'sr', fromPin: 0, to: 'o_rgb', toPin: 0, color: '#ef4444' },
        { id: 'ro3', from: 'sg', fromPin: 0, to: 'o_rgb', toPin: 1, color: '#22c55e' },
        { id: 'ro4', from: 'sb', fromPin: 0, to: 'o_rgb', toPin: 2, color: '#3b82f6' },
        { id: 'ro5', from: 'scnt', fromPin: 0, to: 'o_srgb', toPin: 0, color: '#fb7185' },
        { id: 'ro6', from: 'scnt', fromPin: 1, to: 'o_srgb', toPin: 1, color: '#a78bfa' },
        { id: 'ro7', from: 'scnt', fromPin: 2, to: 'o_srgb', toPin: 2, color: '#34d399' },
        { id: 'ro8', from: 'scnt', fromPin: 3, to: 'o_srgb', toPin: 3, color: '#22d3ee' },
        { id: 'ro9', from: 'sr', fromPin: 0, to: 'o_srgb', toPin: 4, color: '#ef4444' },
        { id: 'ro10', from: 'sg', fromPin: 0, to: 'o_srgb', toPin: 5, color: '#22c55e' },
        { id: 'ro11', from: 'sb', fromPin: 0, to: 'o_srgb', toPin: 6, color: '#3b82f6' },
        { id: 'ro12', from: 'sr', fromPin: 0, to: 'o_mtx', toPin: 0, color: '#ef4444' },
        { id: 'ro13', from: 'sg', fromPin: 0, to: 'o_mtx', toPin: 1, color: '#22c55e' },
        { id: 'ro14', from: 'sb', fromPin: 0, to: 'o_mtx', toPin: 2, color: '#3b82f6' },
        { id: 'ro15', from: 'scnt', fromPin: 0, to: 'o_mtx', toPin: 4, color: '#fb7185' },
        { id: 'ro16', from: 'scnt', fromPin: 1, to: 'o_mtx', toPin: 5, color: '#a78bfa' },
        { id: 'ro17', from: 'scnt', fromPin: 2, to: 'o_mtx', toPin: 6, color: '#34d399' },
        { id: 'ro18', from: 'scnt', fromPin: 3, to: 'o_mtx', toPin: 7, color: '#22d3ee' },
        { id: 'ro19', from: 'scnt', fromPin: 0, to: 'o_bar', toPin: 4, color: '#fb7185' },
        { id: 'ro20', from: 'scnt', fromPin: 1, to: 'o_bar', toPin: 5, color: '#a78bfa' },
        { id: 'ro21', from: 'scnt', fromPin: 2, to: 'o_bar', toPin: 6, color: '#34d399' },
        { id: 'ro22', from: 'scnt', fromPin: 3, to: 'o_bar', toPin: 7, color: '#22d3ee' },
        { id: 'ro23', from: 'sr', fromPin: 0, to: 'o_prb', toPin: 0, color: '#ef4444' },
        { id: 'ro24', from: 'scnt', fromPin: 0, to: 'o_buz', toPin: 0, color: '#fbbf24' },
      ],
    },
    power_realistic_demo: {
      id: 'power_realistic_demo',
      name: 'Filtro RC (Capacitor + 7408 + RGB)',
      desc: 'Capacitor de retardo RC con 7408 (AND), LED y LED RGB (adapta +5V/GND según modo)',
      cpuGallery: true,
      nodes: [
        { id: 'p_en', type: 'INPUT', label: 'Habilitar', x: 48, y: 72, value: 1, hotkey: '2' },
        { id: 'p_sw', type: 'INPUT', label: 'Pulso', x: 48, y: 204, value: 1, hotkey: '1' },
        { id: 'p_cap', type: 'CAPACITOR', label: 'C1 RC', x: 252, y: 204 },
        { id: 'p_u1', type: 'IC_7408', label: '7408', x: 492, y: 96 },
        { id: 'p_led', type: 'LED', label: 'Salida', x: 804, y: 72, color: '#34d399' },
        { id: 'p_rgb', type: 'LED_RGB', label: 'RGB', x: 804, y: 228 },
      ],
      wires: [
        { id: 'pw3', from: 'p_sw', fromPin: 0, to: 'p_cap', toPin: 0, color: '#fbbf24' },
        { id: 'pw5', from: 'p_en', fromPin: 0, to: 'p_u1', toPin: 0, color: '#34d399' },
        { id: 'pw6', from: 'p_cap', fromPin: 0, to: 'p_u1', toPin: 1, color: '#fbbf24' },
        { id: 'pw7', from: 'p_u1', fromPin: 0, to: 'p_led', toPin: 0, color: '#22d3ee' },
        { id: 'pw9', from: 'p_u1', fromPin: 0, to: 'p_rgb', toPin: 0, color: '#ef4444' },
        { id: 'pw10', from: 'p_cap', fromPin: 0, to: 'p_rgb', toPin: 2, color: '#3b82f6' },
      ],
    },
  };

  const SIDE_ORDER = ['right', 'bottom', 'left', 'top'];

  function normalizeRot(rot) {
    const r = Math.round((Number(rot) || 0) / 90) * 90;
    return ((r % 360) + 360) % 360;
  }

  function getNodeBounds(node, customChips) {
    const def = getNodeDef(node, customChips);
    if (!def) {
      return { left: node.x, right: node.x, top: node.y, bottom: node.y, width: 0, height: 0, cx: node.x, cy: node.y };
    }
    const rot = normalizeRot(node.rot);
    const cx = node.x + def.width / 2;
    const cy = node.y + def.height / 2;
    const w = (rot === 90 || rot === 270) ? def.height : def.width;
    const h = (rot === 90 || rot === 270) ? def.width : def.height;
    return {
      left: cx - w / 2,
      right: cx + w / 2,
      top: cy - h / 2,
      bottom: cy + h / 2,
      width: w,
      height: h,
      cx,
      cy,
    };
  }

  function rotateSide(baseSide, rot) {
    const steps = normalizeRot(rot) / 90;
    const idx = SIDE_ORDER.indexOf(baseSide);
    if (idx === -1) return baseSide;
    return SIDE_ORDER[(idx + steps) % 4];
  }

  function getPinSide(node, side, pinIdx, customChips) {
    const def = getNodeDef(node, customChips);
    let base = side === 'out' ? 'right' : 'left';
    if (def && Array.isArray(def.pins)) {
      const wantDir = side === 'out' ? 'out' : 'in';
      const pin = def.pins.find((p) => p.dir === wantDir && p.idx === pinIdx);
      if (pin) base = pin.side;
    }
    return rotateSide(base, node ? node.rot : 0);
  }

  function getPinCoords(node, side, pinIdx, customChips) {
    const def = getNodeDef(node, customChips);
    if (!def) return { x: node.x, y: node.y };
    let lx;
    let ly;
    if (Array.isArray(def.pins)) {
      const wantDir = side === 'out' ? 'out' : 'in';
      const pin = def.pins.find((p) => p.dir === wantDir && p.idx === pinIdx);
      if (pin) {
        const topPad = def.topPad || 26;
        const rowStep = def.rowStep || 28;
        lx = pin.side === 'right' ? def.width : 0;
        ly = topPad + pin.row * rowStep;
      }
    }
    if (lx == null) {
      const list = side === 'out' ? def.outputs : def.inputs;
      const count = Math.max(1, list.length);
      const step = def.height / (count + 1);
      lx = side === 'out' ? def.width : 0;
      ly = step * (pinIdx + 1);
    }
    const rot = normalizeRot(node.rot);
    const cx = node.x + def.width / 2;
    const cy = node.y + def.height / 2;
    const dx = lx - def.width / 2;
    const dy = ly - def.height / 2;
    if (rot === 90) return { x: cx - dy, y: cy + dx };
    if (rot === 180) return { x: cx - dx, y: cy - dy };
    if (rot === 270) return { x: cx + dy, y: cy - dx };
    return { x: cx + dx, y: cy + dy };
  }

  function simplifyRoutePts(pts) {
    if (!pts || pts.length <= 2) return pts ? pts.slice() : [];
    const dedup = [{ x: Math.round(pts[0].x), y: Math.round(pts[0].y) }];
    for (let i = 1; i < pts.length; i += 1) {
      const prev = dedup[dedup.length - 1];
      const cx = Math.round(pts[i].x);
      const cy = Math.round(pts[i].y);
      if (Math.hypot(cx - prev.x, cy - prev.y) >= 0.8) {
        dedup.push({ x: cx, y: cy });
      }
    }
    if (dedup.length >= 2) {
      dedup[dedup.length - 1] = { x: Math.round(pts[pts.length - 1].x), y: Math.round(pts[pts.length - 1].y) };
    }
    let changed = true;
    while (changed && dedup.length > 2) {
      changed = false;
      for (let i = 1; i < dedup.length - 1; i += 1) {
        const a = dedup[i - 1];
        const b = dedup[i];
        const c = dedup[i + 1];
        const colH = Math.abs(a.y - b.y) < 0.8 && Math.abs(b.y - c.y) < 0.8;
        const colV = Math.abs(a.x - b.x) < 0.8 && Math.abs(b.x - c.x) < 0.8;
        if (colH || colV) {
          dedup.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    return dedup;
  }

  function segHitsBox(a, b, box) {
    const EPS = 0.5;
    if (Math.abs(a.y - b.y) < 0.8) {
      const y = a.y;
      const xMin = Math.min(a.x, b.x);
      const xMax = Math.max(a.x, b.x);
      return y > box.top + EPS && y < box.bottom - EPS && xMax > box.left + EPS && xMin < box.right - EPS;
    }
    if (Math.abs(a.x - b.x) < 0.8) {
      const x = a.x;
      const yMin = Math.min(a.y, b.y);
      const yMax = Math.max(a.y, b.y);
      return x > box.left + EPS && x < box.right - EPS && yMax > box.top + EPS && yMin < box.bottom - EPS;
    }
    return false;
  }

  function dirToVec(d) {
    if (d && typeof d === 'object' && typeof d.dx === 'number' && typeof d.dy === 'number') {
      return { dx: d.dx, dy: d.dy };
    }
    if (d === 'left' || d === -1) return { dx: -1, dy: 0 };
    if (d === 'top' || d === 'up') return { dx: 0, dy: -1 };
    if (d === 'bottom' || d === 'down') return { dx: 0, dy: 1 };
    return { dx: 1, dy: 0 };
  }

  function routeOrthogonalWire(p1, p2, d1, d2, obstacles, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const fromId = o.fromId || null;
    const toId = o.toId || null;
    const laneIdx = Number(o.laneIdx) || 0;
    const laneOff = (laneIdx % 5) * 8;
    const obs = Array.isArray(obstacles) ? obstacles : [];

    const v1 = dirToVec(d1);
    const v2 = dirToVec(d2);
    const stub = 20 + (laneIdx % 4) * 6;
    const rP1 = { x: Math.round(p1.x), y: Math.round(p1.y) };
    const rP2 = { x: Math.round(p2.x), y: Math.round(p2.y) };
    const s1 = { x: Math.round(p1.x + v1.dx * stub), y: Math.round(p1.y + v1.dy * stub) };
    const s2 = { x: Math.round(p2.x + v2.dx * stub), y: Math.round(p2.y + v2.dy * stub) };
    const s1x = s1.x;
    const s2x = s2.x;
    const bothHoriz = v1.dy === 0 && v2.dy === 0;
    const bothVert = v1.dx === 0 && v2.dx === 0;

    const countPathHits = (pts) => {
      let hits = 0;
      const lastSeg = pts.length - 2;
      for (let i = 0; i <= lastSeg; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        for (let k = 0; k < obs.length; k += 1) {
          const box = obs[k];
          if (i === 0 && fromId && box.id === fromId) {
            const dot1 = (b.x - rP1.x) * v1.dx + (b.y - rP1.y) * v1.dy;
            if (dot1 > 0) continue;
          }
          if (i === lastSeg && toId && box.id === toId) {
            const dot2 = (a.x - rP2.x) * v2.dx + (a.y - rP2.y) * v2.dy;
            if (dot2 > 0) continue;
          }
          if (segHitsBox(a, b, box)) hits += 1;
        }
      }
      return hits;
    };

    const scoreCandidate = (rawPts, bonus) => {
      const pts = simplifyRoutePts(rawPts);
      const hits = countPathHits(pts);
      let len = 0;
      for (let i = 0; i < pts.length - 1; i += 1) {
        len += Math.abs(pts[i + 1].x - pts[i].x) + Math.abs(pts[i + 1].y - pts[i].y);
      }
      const bends = Math.max(0, pts.length - 2);
      const score = hits * 1000000 + len + bends * 18 - (bonus || 0);
      return { pts, hits, score };
    };

    let best = null;
    const tryRoute = (rawPts, bonus) => {
      const c = scoreCandidate(rawPts, bonus);
      if (!best || c.score < best.score) best = c;
      return c;
    };

    // 1. Direct straight line if collinear and directions align
    if (bothHoriz && Math.abs(rP1.y - rP2.y) < 1) {
      if ((v1.dx === 1 && v2.dx === -1 && rP2.x >= rP1.x + 8) || (v1.dx === -1 && v2.dx === 1 && rP1.x >= rP2.x + 8)) {
        const direct = tryRoute([rP1, rP2], 20);
        if (direct.hits === 0) return direct.pts;
      }
    }
    if (bothVert && Math.abs(rP1.x - rP2.x) < 1) {
      if ((v1.dy === 1 && v2.dy === -1 && rP2.y >= rP1.y + 8) || (v1.dy === -1 && v2.dy === 1 && rP1.y >= rP2.y + 8)) {
        const direct = tryRoute([rP1, rP2], 20);
        if (direct.hits === 0) return direct.pts;
      }
    }

    // 2. Z-route candidates for opposing horizontal directions
    if (bothHoriz) {
      const canZForward = v1.dx === 1 && v2.dx === -1 && s2x >= s1x;
      const canZBackward = v1.dx === -1 && v2.dx === 1 && s1x >= s2x;
      if (canZForward || canZBackward) {
        const minMx = canZForward ? rP1.x + 14 : rP2.x + 14;
        const maxMx = canZForward ? rP2.x - 14 : rP1.x - 14;
        const mxSet = new Set();
        const addMx = (val, isPref) => {
          if (val == null || Number.isNaN(val)) return;
          const m = Math.round(val);
          if (m >= minMx && m <= maxMx) mxSet.add(isPref ? `P:${m}` : `N:${m}`);
        };
        if (typeof o.preferredMidX === 'number') addMx(o.preferredMidX, true);
        addMx((s1x + s2x) / 2, false);
        addMx(s1x, false);
        addMx(s2x, false);
        for (let k = 0; k < obs.length; k += 1) {
          const box = obs[k];
          if (box.bottom < Math.min(rP1.y, rP2.y) || box.top > Math.max(rP1.y, rP2.y)) continue;
          addMx(box.left - 6 - laneOff, false);
          addMx(box.right + 6 + laneOff, false);
          addMx(box.left - 2, false);
          addMx(box.right + 2, false);
        }
        mxSet.forEach((entry) => {
          const isPref = entry.startsWith('P:');
          const mx = Number(entry.slice(2));
          tryRoute([rP1, { x: mx, y: rP1.y }, { x: mx, y: rP2.y }, rP2], isPref ? 26 : 0);
        });
        if (best && best.hits === 0 && best.pts.length <= 4) {
          return best.pts;
        }
      }
    }

    // 2b. Vertical Z-routes & L-routes when at least one pin is vertical
    let gMinTop = Math.min(rP1.y, rP2.y, s1.y, s2.y);
    let gMaxBot = Math.max(rP1.y, rP2.y, s1.y, s2.y);
    let gMinLeft = Math.min(rP1.x, rP2.x, s1.x, s2.x);
    let gMaxRight = Math.max(rP1.x, rP2.x, s1.x, s2.x);

    const ySet = new Set([s1.y, s2.y]);
    const xSet = new Set([s1.x, s2.x]);
    const addY = (v) => { if (typeof v === 'number' && !Number.isNaN(v)) ySet.add(Math.round(v)); };
    const addX = (v) => { if (typeof v === 'number' && !Number.isNaN(v)) xSet.add(Math.round(v)); };

    addY((rP1.y + rP2.y) / 2);
    addY(Math.min(rP1.y, rP2.y) - 32 - laneOff);
    addY(Math.max(rP1.y, rP2.y) + 32 + laneOff);
    addX((rP1.x + rP2.x) / 2);
    addX(Math.min(rP1.x, rP2.x) - 32 - laneOff);
    addX(Math.max(rP1.x, rP2.x) + 32 + laneOff);

    obs.forEach((box) => {
      if (box.top < gMinTop) gMinTop = box.top;
      if (box.bottom > gMaxBot) gMaxBot = box.bottom;
      if (box.left < gMinLeft) gMinLeft = box.left;
      if (box.right > gMaxRight) gMaxRight = box.right;
      addY(box.top - 2);
      addY(box.bottom + 2);
      addY(box.top - 4 - laneOff);
      addY(box.bottom + 4 + laneOff);
      addX(box.left - 2);
      addX(box.right + 2);
      addX(box.left - 4 - laneOff);
      addX(box.right + 4 + laneOff);
    });
    addY(gMinTop - 10 - laneOff);
    addY(gMaxBot + 10 + laneOff);
    addX(gMinLeft - 10 - laneOff);
    addX(gMaxRight + 10 + laneOff);

    if (bothVert) {
      const canZDown = v1.dy === 1 && v2.dy === -1 && s2.y >= s1.y;
      const canZUp = v1.dy === -1 && v2.dy === 1 && s1.y >= s2.y;
      if (canZDown || canZUp) {
        const minMy = canZDown ? rP1.y + 14 : rP2.y + 14;
        const maxMy = canZDown ? rP2.y - 14 : rP1.y - 14;
        ySet.forEach((my) => {
          if (my >= minMy && my <= maxMy) {
            tryRoute([rP1, { x: rP1.x, y: my }, { x: rP2.x, y: my }, rP2], 12);
          }
        });
      }
    }

    if (!bothHoriz) {
      // Single-bend and stubbed L-routes
      tryRoute([rP1, { x: rP2.x, y: rP1.y }, rP2], 14);
      tryRoute([rP1, { x: rP1.x, y: rP2.y }, rP2], 14);
      tryRoute([rP1, s1, { x: s2.x, y: s1.y }, s2, rP2], 8);
      tryRoute([rP1, s1, { x: s1.x, y: s2.y }, s2, rP2], 8);

      const yListAll = Array.from(ySet);
      const xListAll = Array.from(xSet);
      for (let yi = 0; yi < yListAll.length; yi += 1) {
        const yb = yListAll[yi];
        tryRoute([rP1, s1, { x: s1.x, y: yb }, { x: s2.x, y: yb }, s2, rP2], 0);
      }
      for (let xi = 0; xi < xListAll.length; xi += 1) {
        const xb = xListAll[xi];
        tryRoute([rP1, s1, { x: xb, y: s1.y }, { x: xb, y: s2.y }, s2, rP2], 0);
      }

      if (best && best.hits === 0) return best.pts;

      // 2-rail escape around fromId/toId and global outer rails
      const railXs = new Set([Math.round(gMinLeft - 10 - laneOff), Math.round(gMaxRight + 10 + laneOff)]);
      const railYs = new Set([Math.round(gMinTop - 10 - laneOff), Math.round(gMaxBot + 10 + laneOff)]);
      obs.forEach((box) => {
        if (box.id === fromId || box.id === toId) {
          railXs.add(Math.round(box.left - 4 - laneOff));
          railXs.add(Math.round(box.right + 4 + laneOff));
          railYs.add(Math.round(box.top - 4 - laneOff));
          railYs.add(Math.round(box.bottom + 4 + laneOff));
        }
      });
      railXs.forEach((xb) => {
        railYs.forEach((yb) => {
          tryRoute([rP1, s1, { x: xb, y: s1.y }, { x: xb, y: yb }, { x: s2.x, y: yb }, s2, rP2], 0);
          tryRoute([rP1, s1, { x: s1.x, y: yb }, { x: xb, y: yb }, { x: xb, y: s2.y }, s2, rP2], 0);
        });
      });
      return best ? best.pts : simplifyRoutePts([rP1, s1, { x: s1.x, y: s2.y }, s2, rP2]);
    }

    // 3. Horizontal C / U / bus routes around obstacles
    const x1Set = new Set([s1x]);
    const x2Set = new Set([s2x]);
    obs.forEach((box) => {
      if (box.id !== fromId && rP1.y > box.top - 1 && rP1.y < box.bottom + 1) {
        const xl = Math.round(box.left - 4 - laneOff);
        const xr = Math.round(box.right + 4 + laneOff);
        if (v1.dx === 1 && xl >= rP1.x + 12) x1Set.add(xl);
        if (v1.dx === -1 && xr <= rP1.x - 12) x1Set.add(xr);
      }
      if (box.id !== toId && rP2.y > box.top - 1 && rP2.y < box.bottom + 1) {
        const xl = Math.round(box.left - 4 - laneOff);
        const xr = Math.round(box.right + 4 + laneOff);
        if (v2.dx === 1 && xl >= rP2.x + 12) x2Set.add(xl);
        if (v2.dx === -1 && xr <= rP2.x - 12) x2Set.add(xr);
      }
      if (box.id === fromId) {
        if (v1.dx === 1) x1Set.add(Math.round(box.right + 4 + laneOff));
        else x1Set.add(Math.round(box.left - 4 - laneOff));
      }
      if (box.id === toId) {
        if (v2.dx === 1) x2Set.add(Math.round(box.right + 4 + laneOff));
        else x2Set.add(Math.round(box.left - 4 - laneOff));
      }
    });

    const x1List = Array.from(x1Set).filter((x) => (v1.dx === 1 ? x >= rP1.x + 12 : x <= rP1.x - 12)).slice(0, 6);
    const x2List = Array.from(x2Set).filter((x) => (v2.dx === 1 ? x >= rP2.x + 12 : x <= rP2.x - 12)).slice(0, 6);
    if (!x1List.length) x1List.push(s1x);
    if (!x2List.length) x2List.push(s2x);

    const yList = Array.from(ySet);
    for (let i = 0; i < x1List.length; i += 1) {
      const x1 = x1List[i];
      for (let j = 0; j < x2List.length; j += 1) {
        const x2 = x2List[j];
        for (let yi = 0; yi < yList.length; yi += 1) {
          const yb = yList[yi];
          tryRoute([
            rP1,
            { x: x1, y: rP1.y },
            { x: x1, y: yb },
            { x: x2, y: yb },
            { x: x2, y: rP2.y },
            rP2,
          ], 0);
        }
      }
    }

    return best ? best.pts : simplifyRoutePts([rP1, { x: s1x, y: rP1.y }, { x: s1x, y: rP2.y }, rP2]);
  }

  function computeWireBridgeData(pts, allWireInfos, netKey, hasJunction, cornerR, bridgeR) {
    if (!pts || pts.length < 2) return { d: '', bridges: [] };
    const cR = cornerR == null ? 8 : cornerR;
    const bR = bridgeR == null ? 7 : bridgeR;
    const bridges = [];
    const radii = new Array(pts.length).fill(0);
    for (let i = 1; i < pts.length - 1; i += 1) {
      if (hasJunction && hasJunction(pts[i].x, pts[i].y, netKey)) {
        radii[i] = 0;
        continue;
      }
      const len1 = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      const len2 = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      radii[i] = (len1 < 0.5 || len2 < 0.5) ? 0 : Math.min(cR, len1 / 2, len2 / 2);
    }

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 0.5) continue;

      const ux = dx / segLen;
      const uy = dy / segLen;
      const startOff = i > 0 ? radii[i] : 0;
      const endOff = i + 1 < pts.length - 1 ? radii[i + 1] : 0;
      const sx = a.x + ux * startOff;
      const sy = a.y + uy * startOff;
      const ex = b.x - ux * endOff;
      const ey = b.y - uy * endOff;

      if (Math.abs(dy) < 1 && allWireInfos && allWireInfos.length) {
        const yH = a.y;
        const segMinX = Math.min(sx, ex);
        const segMaxX = Math.max(sx, ex);
        const crossings = [];

        allWireInfos.forEach((other) => {
          if (other.netKey === netKey || !other.pts) return;
          const op = other.pts;
          for (let j = 0; j < op.length - 1; j += 1) {
            const c = op[j];
            const f = op[j + 1];
            if (Math.abs(c.x - f.x) >= 1) continue;
            const xV = c.x;
            const yMin = Math.min(c.y, f.y);
            const yMax = Math.max(c.y, f.y);
            if (xV > segMinX + 4 && xV < segMaxX - 4 && yH > yMin + 1 && yH < yMax - 1) {
              crossings.push(xV);
            }
          }
        });

        crossings.sort((p, q) => p - q);
        const dedup = [];
        crossings.forEach((xc) => {
          if (!dedup.length || Math.abs(xc - dedup[dedup.length - 1]) > 1.5) {
            dedup.push(xc);
          }
        });

        const clusters = [];
        dedup.forEach((xc) => {
          if (!clusters.length || xc - clusters[clusters.length - 1].max > bR * 2 + 2) {
            clusters.push({ min: xc, max: xc });
          } else {
            clusters[clusters.length - 1].max = xc;
          }
        });

        const dir = ex >= sx ? 1 : -1;
        if (dir < 0) clusters.reverse();

        let lastFoot = dir > 0 ? segMinX : segMaxX;
        clusters.forEach((cl) => {
          const availLeft = dir > 0 ? cl.min - lastFoot - 1 : cl.min - segMinX - 1;
          const availRight = dir > 0 ? segMaxX - cl.max - 1 : lastFoot - cl.max - 1;
          const r = Math.min(bR, Math.floor(Math.min(availLeft, availRight)));
          if (r < 3.5) return;

          if (cl.max - cl.min < 1.5) {
            const xc = (cl.min + cl.max) / 2;
            const xStart = dir > 0 ? xc - r : xc + r;
            const xEnd = dir > 0 ? xc + r : xc - r;
            const sweep = dir > 0 ? 1 : 0;
            const segStr = `L ${xStart.toFixed(1)} ${yH.toFixed(1)} A ${r} ${r} 0 0 ${sweep} ${xEnd.toFixed(1)} ${yH.toFixed(1)}`;
            d += ` ${segStr}`;
            bridges.push(`M ${xStart.toFixed(1)} ${yH.toFixed(1)} A ${r} ${r} 0 0 ${sweep} ${xEnd.toFixed(1)} ${yH.toFixed(1)}`);
            lastFoot = xEnd;
          } else if (dir > 0) {
            const x0 = cl.min - r;
            const x1 = cl.max + r;
            const arch = `M ${x0.toFixed(1)} ${yH.toFixed(1)} A ${r} ${r} 0 0 1 ${cl.min.toFixed(1)} ${(yH - r).toFixed(1)} L ${cl.max.toFixed(1)} ${(yH - r).toFixed(1)} A ${r} ${r} 0 0 1 ${x1.toFixed(1)} ${yH.toFixed(1)}`;
            d += ` L ${x0.toFixed(1)} ${yH.toFixed(1)} A ${r} ${r} 0 0 1 ${cl.min.toFixed(1)} ${(yH - r).toFixed(1)} L ${cl.max.toFixed(1)} ${(yH - r).toFixed(1)} A ${r} ${r} 0 0 1 ${x1.toFixed(1)} ${yH.toFixed(1)}`;
            bridges.push(arch);
            lastFoot = x1;
          } else {
            const x0 = cl.max + r;
            const x1 = cl.min - r;
            const arch = `M ${x0.toFixed(1)} ${yH.toFixed(1)} A ${r} ${r} 0 0 0 ${cl.max.toFixed(1)} ${(yH - r).toFixed(1)} L ${cl.min.toFixed(1)} ${(yH - r).toFixed(1)} A ${r} ${r} 0 0 0 ${x1.toFixed(1)} ${yH.toFixed(1)}`;
            d += ` L ${x0.toFixed(1)} ${yH.toFixed(1)} A ${r} ${r} 0 0 0 ${cl.max.toFixed(1)} ${(yH - r).toFixed(1)} L ${cl.min.toFixed(1)} ${(yH - r).toFixed(1)} A ${r} ${r} 0 0 0 ${x1.toFixed(1)} ${yH.toFixed(1)}`;
            bridges.push(arch);
            lastFoot = x1;
          }
        });
      }

      d += ` L ${ex.toFixed(1)} ${ey.toFixed(1)}`;

      if (i + 1 < pts.length - 1 && radii[i + 1] > 0.5) {
        const nextPt = pts[i + 2];
        const nvx = nextPt.x - b.x;
        const nvy = nextPt.y - b.y;
        const nlen = Math.hypot(nvx, nvy);
        if (nlen >= 0.5) {
          const nsx = b.x + (nvx / nlen) * radii[i + 1];
          const nsy = b.y + (nvy / nlen) * radii[i + 1];
          d += ` Q ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${nsx.toFixed(1)} ${nsy.toFixed(1)}`;
        }
      }
    }
    return { d, bridges };
  }

  function computeWireBridgePath(pts, allWireInfos, netKey, hasJunction, cornerR, bridgeR) {
    return computeWireBridgeData(pts, allWireInfos, netKey, hasJunction, cornerR, bridgeR).d;
  }

  function adaptCircuitForPowerMode(baseNodes, baseWires, powerMode, customChips) {
    const chips = customChips || DEFAULT_CHIPS;
    const rawNodes = Array.isArray(baseNodes) ? baseNodes : [];
    const rawWires = Array.isArray(baseWires) ? baseWires : [];
    const nodes = JSON.parse(JSON.stringify(rawNodes.filter((n) => n && !n.autoPower)));
    const wires = JSON.parse(JSON.stringify(rawWires.filter((w) => w && !w.autoPower)));
    if (!powerMode) {
      return { nodes, wires, adapted: false };
    }

    const wiredIn = new Set(wires.map((w) => `${w.to}:${w.toPin || 0}`));
    const needVcc = [];
    const needGnd = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    nodes.forEach((n) => {
      const def = getNodeDef(n, chips);
      const b = getNodeBounds(n, chips);
      if (b.left < minX) minX = b.left;
      if (b.right > maxX) maxX = b.right;
      if (b.top < minY) minY = b.top;
      if (b.bottom > maxY) maxY = b.bottom;
      if (!def) return;
      if (def.vccPin != null && !wiredIn.has(`${n.id}:${def.vccPin}`)) {
        needVcc.push({ node: n, pin: def.vccPin, b });
      }
      if (def.gndPin != null && !wiredIn.has(`${n.id}:${def.gndPin}`)) {
        needGnd.push({ node: n, pin: def.gndPin, b });
      }
    });

    const snap12 = (v) => Math.round(v / 12) * 12;
    let wIdx = 1;

    if (needVcc.length) {
      const vccX = snap12(minX - 168);
      const vccY = snap12(minY - 84);
      nodes.push({ id: 'auto_vcc', type: 'VCC', label: '+5V', x: vccX, y: vccY, autoPower: true });
      needVcc
        .sort((a, b) => a.b.left - b.b.left || a.b.top - b.b.top)
        .forEach((t) => {
          wires.push({
            id: `auto_vcc_w${wIdx++}`,
            from: 'auto_vcc',
            fromPin: 0,
            to: t.node.id,
            toPin: t.pin,
            color: '#ef4444',
            autoPower: true,
          });
        });
    }

    if (needGnd.length) {
      const gndX = snap12(minX - 168);
      const gndY = snap12(maxY + 36);
      nodes.push({ id: 'auto_gnd', type: 'GND', label: 'GND', x: gndX, y: gndY, autoPower: true });
      needGnd
        .sort((a, b) => a.b.left - b.b.left || b.b.top - a.b.top)
        .forEach((t) => {
          wires.push({
            id: `auto_gnd_w${wIdx++}`,
            from: 'auto_gnd',
            fromPin: 0,
            to: t.node.id,
            toPin: t.pin,
            color: '#10b981',
            autoPower: true,
          });
        });
    }

    return { nodes, wires, adapted: Boolean(needVcc.length || needGnd.length) };
  }

  function getAdaptedPreset(presetId, powerMode, customChips) {
    const p = PRESETS[presetId];
    if (!p) return null;
    return adaptCircuitForPowerMode(p.nodes, p.wires, Boolean(powerMode), customChips || DEFAULT_CHIPS);
  }

  function matchesPresetStructure(nodes, wires, presetId) {
    const p = PRESETS[presetId];
    if (!p || !Array.isArray(nodes) || !Array.isArray(wires)) return false;
    const baseNodes = nodes.filter((n) => n && !n.autoPower);
    const baseWires = wires.filter((w) => w && !w.autoPower);
    if (baseNodes.length !== p.nodes.length || baseWires.length !== p.wires.length) return false;
    const nodeMap = Object.create(null);
    for (let i = 0; i < baseNodes.length; i += 1) {
      nodeMap[baseNodes[i].id] = baseNodes[i].type;
    }
    for (let i = 0; i < p.nodes.length; i += 1) {
      const pn = p.nodes[i];
      if (nodeMap[pn.id] !== pn.type) return false;
    }
    const wireSig = (w) => `${w.from}:${w.fromPin || 0}->${w.to}:${w.toPin || 0}`;
    const sigA = baseWires.map(wireSig).sort();
    const sigB = p.wires.map(wireSig).sort();
    for (let i = 0; i < sigA.length; i += 1) {
      if (sigA[i] !== sigB[i]) return false;
    }
    return true;
  }

  function buildCircuitFromKarnaughMaps(kmaps, powerMode) {
    const validMaps = (Array.isArray(kmaps) ? kmaps : []).filter(
      (km) => km && km.supported && Array.isArray(km.varNames) && km.varNames.length > 0
    );
    if (!validMaps.length) return null;

    const snap12 = (v) => Math.round(v / 12) * 12;
    const nodes = [];
    const wires = [];
    let wIdx = 1;
    let gIdx = 1;
    const addWire = (from, to, toPin, color) => {
      wires.push({ id: `k_w${wIdx++}`, from, fromPin: 0, to, toPin: toPin || 0, color });
    };

    const varNames = validMaps[0].varNames;
    const nVars = varNames.length;
    const inIds = [];
    for (let i = 0; i < nVars; i += 1) {
      const id = `k_in_${i}`;
      inIds.push(id);
      nodes.push({
        id,
        type: 'INPUT',
        label: String(varNames[i] || String.fromCharCode(65 + i)),
        x: 60,
        y: snap12(60 + i * 108),
        value: 0,
      });
    }

    // Shared NOT gates only for variables negated in ANY output map
    const needNot = new Set();
    validMaps.forEach((km) => {
      (km.groups || []).forEach((g) => {
        (g.literals || []).forEach((lit) => {
          if (lit.negated) needNot.add(lit.varIdx);
        });
      });
    });

    const notIds = Object.create(null);
    let globalMaxGateX = 60;
    if (needNot.size > 0) {
      Array.from(needNot).sort((a, b) => a - b).forEach((vi) => {
        const nid = `k_not_${vi}`;
        notIds[vi] = nid;
        nodes.push({
          id: nid,
          type: 'NOT',
          label: `¬${varNames[vi] || vi}`,
          x: 264,
          y: snap12(60 + vi * 108),
        });
        addWire(inIds[vi], nid, 0, '#fb7185');
      });
      globalMaxGateX = 264;
    }

    const andStartX = needNot.size > 0 ? 468 : 264;
    const termColors = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#38bdf8'];
    const outColors = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#38bdf8'];
    const colLastY = Object.create(null);
    const placeInCol = (colX, desiredY, minGap) => {
      const gap = minGap || 96;
      const y = colLastY[colX] == null ? snap12(desiredY) : Math.max(snap12(desiredY), colLastY[colX] + gap);
      colLastY[colX] = y;
      return y;
    };

    let nextTermRowY = 60;
    const branches = [];

    validMaps.forEach((km, mi) => {
      if (mi > 0) nextTermRowY += 24;
      const outLabel = String(km.outName || `F${mi}`);
      const outCol = outColors[mi % outColors.length];
      const groups = Array.isArray(km.groups) ? km.groups : [];

      // Constant 0
      if (groups.length === 0) {
        const cy = placeInCol(andStartX, nextTermRowY, 96);
        const cid = `k_const_0_${mi}`;
        nodes.push({ id: cid, type: 'GND', label: 'GND 0', x: andStartX, y: cy });
        branches.push({ finalId: cid, y: cy, outLabel, color: outCol });
        globalMaxGateX = Math.max(globalMaxGateX, andStartX);
        nextTermRowY = cy + 108;
        return;
      }

      // Constant 1
      if (groups.length === 1 && Array.isArray(groups[0].literals) && groups[0].literals.length === 0) {
        const cy = placeInCol(andStartX, nextTermRowY, 96);
        const cid = `k_const_1_${mi}`;
        nodes.push({ id: cid, type: 'VCC', label: '+5V', x: andStartX, y: cy });
        branches.push({ finalId: cid, y: cy, outLabel, color: outCol });
        globalMaxGateX = Math.max(globalMaxGateX, andStartX);
        nextTermRowY = cy + 108;
        return;
      }

      let branchMaxAndX = globalMaxGateX;
      const termOutputs = [];

      groups.forEach((g, gi) => {
        const lits = Array.isArray(g.literals) ? g.literals : [];
        const tCol = termColors[(mi + gi) % termColors.length];
        if (!lits.length) {
          const vy = placeInCol(andStartX, nextTermRowY, 96);
          const vid = `k_vcc_${mi}_${gi}`;
          nodes.push({ id: vid, type: 'VCC', label: '+5V', x: andStartX, y: vy });
          termOutputs.push({ id: vid, y: vy });
          branchMaxAndX = Math.max(branchMaxAndX, andStartX);
          nextTermRowY = Math.max(nextTermRowY, vy) + 96;
          return;
        }
        const sigs = lits.map((lit) => ({
          id: lit.negated ? notIds[lit.varIdx] : inIds[lit.varIdx],
          color: lit.negated ? '#fb7185' : tCol,
        }));
        if (sigs.length === 1) {
          const ry = snap12(nextTermRowY);
          termOutputs.push({ id: sigs[0].id, y: ry });
          nextTermRowY += 96;
          return;
        }
        // Build balanced binary tree of 2-input AND gates for this product term
        let level = sigs.map((s, idx) => ({ id: s.id, color: s.color, y: snap12(nextTermRowY + idx * 96) }));
        let colX = andStartX;
        let maxPlacedY = nextTermRowY;
        while (level.length > 1) {
          const nextLevel = [];
          for (let i = 0; i < level.length; i += 2) {
            if (i + 1 >= level.length) {
              nextLevel.push(level[i]);
              continue;
            }
            const aid = `k_and_${gIdx++}`;
            const ay = placeInCol(colX, (level[i].y + level[i + 1].y) / 2, 96);
            maxPlacedY = Math.max(maxPlacedY, ay);
            nodes.push({ id: aid, type: 'AND', label: 'AND', x: colX, y: ay });
            addWire(level[i].id, aid, 0, level[i].color);
            addWire(level[i + 1].id, aid, 1, level[i + 1].color);
            nextLevel.push({ id: aid, color: tCol, y: ay });
          }
          branchMaxAndX = Math.max(branchMaxAndX, colX);
          level = nextLevel;
          colX += 192;
        }
        nextTermRowY = maxPlacedY + 96;
        termOutputs.push({ id: level[0].id, y: level[0].y });
      });

      globalMaxGateX = Math.max(globalMaxGateX, branchMaxAndX);
      let finalId = termOutputs[0].id;
      let finalY = termOutputs[0].y;
      if (termOutputs.length > 1) {
        let orLevel = termOutputs.slice();
        let colX = branchMaxAndX + 192;
        while (orLevel.length > 1) {
          const nextOr = [];
          for (let i = 0; i < orLevel.length; i += 2) {
            if (i + 1 >= orLevel.length) {
              nextOr.push(orLevel[i]);
              continue;
            }
            const oid = `k_or_${gIdx++}`;
            const oy = placeInCol(colX, (orLevel[i].y + orLevel[i + 1].y) / 2, 96);
            nodes.push({ id: oid, type: 'OR', label: 'OR', x: colX, y: oy });
            addWire(orLevel[i].id, oid, 0, outCol);
            addWire(orLevel[i + 1].id, oid, 1, '#34d399');
            nextOr.push({ id: oid, y: oy });
          }
          globalMaxGateX = Math.max(globalMaxGateX, colX);
          orLevel = nextOr;
          colX += 192;
        }
        finalId = orLevel[0].id;
        finalY = orLevel[0].y;
      }

      branches.push({ finalId, y: finalY, outLabel, color: outCol });
    });

    const outX = globalMaxGateX + 204;
    let prevLedY = null;
    branches.forEach((br, idx) => {
      const ledY = prevLedY == null ? snap12(br.y) : Math.max(snap12(br.y), prevLedY + 96);
      prevLedY = ledY;
      const ledId = validMaps.length === 1 ? 'k_out' : `k_out_${idx}`;
      nodes.push({ id: ledId, type: 'LED', label: br.outLabel, x: outX, y: ledY, color: br.color });
      addWire(br.finalId, ledId, 0, br.color);
    });

    return powerMode ? adaptCircuitForPowerMode(nodes, wires, true) : { nodes, wires };
  }

  function buildCircuitFromKarnaughMap(km, powerMode) {
    return buildCircuitFromKarnaughMaps(km ? [km] : [], powerMode);
  }

  return {
    NODE_TYPES,
    DEFAULT_CHIPS,
    PRESETS,
    isManualSwitchType,
    isDipSwitchType,
    getChipMap,
    getNodeDef,
    packageCircuitAsChip,
    decodeSevenSeg,
    decodeRgbChannels,
    evaluateCircuit,
    computeTruthTable,
    computeKarnaughMap,
    buildCircuitFromKarnaughMaps,
    buildCircuitFromKarnaughMap,
    normalizeRot,
    getNodeBounds,
    getPinCoords,
    getPinSide,
    routeOrthogonalWire,
    computeWireBridgeData,
    computeWireBridgePath,
    adaptCircuitForPowerMode,
    getAdaptedPreset,
    matchesPresetStructure,
  };
})();
