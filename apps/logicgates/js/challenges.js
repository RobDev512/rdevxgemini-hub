/**
 * =========================================================================
 * LABORATORIO DE COMPUERTAS LÓGICAS v1.5 · RETOS GUIADOS (window.LOGIC_CHALLENGES)
 * - 8 retos progresivos (Básico, Intermedio, Avanzado)
 * - Validación automática exhaustiva por Tabla de Verdad
 * - Soporte de restricciones de componentes (ej. XOR solo con NAND)
 * =========================================================================
 */
window.LOGIC_CHALLENGES = (function () {
  'use strict';

  const CHALLENGES = [
    {
      id: 'ch_inverter',
      title: 'Alarma Inversa (NOT)',
      difficulty: 'Básico',
      diffKey: 'basic',
      objective: 'Enciende la salida Alarma únicamente cuando el Sensor esté en 0 (apagado).',
      hint: 'Coloca una compuerta NOT entre el switch Sensor y el LED Alarma.',
      inputs: ['Sensor'],
      outputs: ['Alarma'],
      allowedTypes: null,
      starterHint: 'Conecta Sensor → NOT → Alarma.',
      expectedFn: (ins) => [ins[0] ? 0 : 1],
    },
    {
      id: 'ch_safety_lock',
      title: 'Cerradura de Seguridad',
      difficulty: 'Básico',
      diffKey: 'basic',
      objective: 'Abre la puerta solo si Llave = 1, Código = 1 y la Alarma está desactivada (Alarma = 0).',
      hint: 'Invierte Alarma con NOT y combina Llave, Código y ¬Alarma usando dos compuertas AND.',
      inputs: ['Llave', 'Codigo', 'Alarma'],
      outputs: ['Abrir'],
      allowedTypes: null,
      starterHint: 'Abrir = Llave · Código · ¬Alarma.',
      expectedFn: (ins) => [(ins[0] && ins[1] && !ins[2]) ? 1 : 0],
    },
    {
      id: 'ch_stair_light',
      title: 'Interruptor de Escalera',
      difficulty: 'Básico',
      diffKey: 'basic',
      objective: 'El foco cambia de estado cuando cualquiera de los dos switches (Arriba o Abajo) cambia.',
      hint: 'Usa una compuerta XOR: devuelve 1 cuando exactamente una entrada está activa.',
      inputs: ['Arriba', 'Abajo'],
      outputs: ['Foco'],
      allowedTypes: null,
      starterHint: 'Foco = Arriba ⊕ Abajo.',
      expectedFn: (ins) => [ins[0] ^ ins[1]],
    },
    {
      id: 'ch_half_adder',
      title: 'Medio Sumador (Half Adder)',
      difficulty: 'Intermedio',
      diffKey: 'mid',
      objective: 'Suma dos bits A y B entregando Suma (S) y Acarreo (C).',
      hint: 'Conecta A y B a una compuerta XOR para Suma (S) y a una compuerta AND para Acarreo (C).',
      inputs: ['A', 'B'],
      outputs: ['S', 'C'],
      allowedTypes: null,
      starterHint: 'S = A ⊕ B · C = A · B.',
      expectedFn: (ins) => [ins[0] ^ ins[1], ins[0] & ins[1]],
    },
    {
      id: 'ch_majority_3',
      title: 'Votación por Mayoría (3)',
      difficulty: 'Intermedio',
      diffKey: 'mid',
      objective: 'La salida Aprobado se enciende cuando al menos 2 de los 3 jueces votan 1.',
      hint: 'Combina las parejas (A·B), (B·C) y (A·C) con compuertas AND y únelas con compuertas OR.',
      inputs: ['A', 'B', 'C'],
      outputs: ['Aprobado'],
      allowedTypes: null,
      starterHint: 'Aprobado = (A·B) + (B·C) + (A·C).',
      expectedFn: (ins) => [((ins[0] + ins[1] + ins[2]) >= 2) ? 1 : 0],
    },
    {
      id: 'ch_mux_2to1',
      title: 'Multiplexor 2:1',
      difficulty: 'Intermedio',
      diffKey: 'mid',
      objective: 'Si SEL = 0 deja pasar D0 a la salida Y; si SEL = 1 deja pasar D1.',
      hint: 'Puedes construirlo con NOT, dos AND y una OR: (D0·¬SEL) + (D1·SEL), o usar el bloque MUX2.',
      inputs: ['D0', 'D1', 'SEL'],
      outputs: ['Y'],
      allowedTypes: null,
      starterHint: 'Y = (D0 · ¬SEL) + (D1 · SEL).',
      expectedFn: (ins) => [ins[2] ? ins[1] : ins[0]],
    },
    {
      id: 'ch_xor_nand',
      title: 'XOR solo con NAND',
      difficulty: 'Avanzado',
      diffKey: 'adv',
      objective: 'Implementa la función A ⊕ B utilizando únicamente compuertas NAND (o el chip 7400).',
      hint: 'Necesitas 4 compuertas NAND: n1 = NAND(A,B); n2 = NAND(A,n1); n3 = NAND(B,n1); Q = NAND(n2,n3).',
      inputs: ['A', 'B'],
      outputs: ['Q'],
      allowedTypes: ['INPUT', 'LED', 'NAND', 'IC_7400'],
      allowedLabel: 'Solo NAND / 7400',
      starterHint: 'Prohibido usar XOR u otras compuertas.',
      expectedFn: (ins) => [ins[0] ^ ins[1]],
    },
    {
      id: 'ch_full_adder',
      title: 'Sumador Completo (3 bits)',
      difficulty: 'Avanzado',
      diffKey: 'adv',
      objective: 'Suma A, B y el acarreo de entrada Cin produciendo Suma (S) y Acarreo de salida (Cout).',
      hint: 'S = A ⊕ B ⊕ Cin y Cout = (A·B) + (Cin·(A⊕B)). También puedes armarlo con 2 Half Adders y una OR.',
      inputs: ['A', 'B', 'Cin'],
      outputs: ['S', 'Cout'],
      allowedTypes: null,
      starterHint: 'S = (A + B + Cin) mod 2 · Cout = 1 si suma ≥ 2.',
      expectedFn: (ins) => {
        const sum = (ins[0] ? 1 : 0) + (ins[1] ? 1 : 0) + (ins[2] ? 1 : 0);
        return [sum & 1, sum >= 2 ? 1 : 0];
      },
    },
  ];

  function getChallengeById(id) {
    return CHALLENGES.find((c) => c.id === id) || null;
  }

  function buildStarterCircuit(ch, powerMode) {
    if (!ch) return { nodes: [], wires: [] };
    const nodes = [];
    const inCount = ch.inputs.length;
    const outCount = ch.outputs.length;
    const maxCount = Math.max(inCount, outCount);
    const spanY = Math.max(180, (maxCount - 1) * 108);
    const startY = 84;

    ch.inputs.forEach((lbl, idx) => {
      const y = inCount === 1
        ? startY + Math.round(spanY / 2)
        : startY + Math.round((idx / (inCount - 1)) * spanY);
      nodes.push({
        id: `ch_in_${idx}`,
        type: 'INPUT',
        label: lbl,
        x: 84,
        y: Math.round(y / 12) * 12,
        value: 0,
      });
    });

    ch.outputs.forEach((lbl, idx) => {
      const y = outCount === 1
        ? startY + Math.round(spanY / 2)
        : startY + Math.round((idx / (outCount - 1)) * spanY);
      nodes.push({
        id: `ch_out_${idx}`,
        type: 'LED',
        label: lbl,
        x: 588,
        y: Math.round(y / 12) * 12,
      });
    });

    if (powerMode && window.LOGIC_CIRCUITS && typeof window.LOGIC_CIRCUITS.adaptCircuitForPowerMode === 'function') {
      const adapted = window.LOGIC_CIRCUITS.adaptCircuitForPowerMode(nodes, [], true);
      return { nodes: adapted.nodes, wires: adapted.wires };
    }
    return { nodes, wires: [] };
  }

  function validateChallenge(ch, nodes, wires, customChips, powerMode) {
    if (!ch) {
      return { passed: false, passedRows: 0, totalRows: 0, scorePct: 0, rowResults: [], errors: ['Reto no encontrado.'] };
    }
    const circuits = window.LOGIC_CIRCUITS;
    if (!circuits || typeof circuits.computeTruthTable !== 'function') {
      return { passed: false, passedRows: 0, totalRows: 0, scorePct: 0, rowResults: [], errors: ['Motor lógico no disponible.'] };
    }

    const errors = [];
    if (Array.isArray(ch.allowedTypes) && ch.allowedTypes.length) {
      const allowedSet = new Set(ch.allowedTypes);
      if (powerMode) {
        allowedSet.add('VCC');
        allowedSet.add('GND');
        allowedSet.add('BATTERY');
      }
      const forbidden = nodes.filter((n) => !allowedSet.has(n.type));
      if (forbidden.length) {
        const names = Array.from(new Set(forbidden.map((n) => n.type))).join(', ');
        errors.push(`Componente no permitido en este reto: ${names}. ${ch.allowedLabel || ''}`.trim());
      }
    }

    const tbl = circuits.computeTruthTable(nodes, wires, 0, customChips, Boolean(powerMode));
    const totalRows = 1 << ch.inputs.length;

    if (tbl.inputs.length !== ch.inputs.length) {
      errors.push(`Se requieren exactamente ${ch.inputs.length} switch(es) de entrada (actual: ${tbl.inputs.length}).`);
    }
    if (tbl.outputs.length !== ch.outputs.length) {
      errors.push(`Se requieren exactamente ${ch.outputs.length} LED(s) de salida (actual: ${tbl.outputs.length}).`);
    }

    const rowResults = [];
    let passedRows = 0;

    if (tbl.inputs.length === ch.inputs.length && tbl.outputs.length === ch.outputs.length) {
      tbl.rows.forEach((row) => {
        const expected = ch.expectedFn(row.inVals).map((v) => (v ? 1 : 0));
        const actual = row.outVals.map((v) => (v ? 1 : 0));
        const ok = expected.length === actual.length && expected.every((v, i) => v === actual[i]);
        if (ok) passedRows += 1;
        rowResults.push({ inVals: row.inVals, expected, actual, ok });
      });
    }

    const scorePct = totalRows > 0 ? Math.round((passedRows / totalRows) * 100) : 0;
    const passed = errors.length === 0 && passedRows === totalRows && totalRows > 0;
    return {
      passed,
      passedRows,
      totalRows,
      scorePct,
      rowResults,
      errors,
    };
  }

  return {
    CHALLENGES,
    getChallengeById,
    buildStarterCircuit,
    validateChallenge,
  };
})();
