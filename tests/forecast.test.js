'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { forecast, expandEvents, recurrentDates, DEFAULT_SCENARIOS } = require('../js/forecast.js');

const hefame = [
  { id: 'h10', name: 'HEFAME compras', kind: 'pago', amount: 14000, day: 10, category: 'farmacia', active: true },
  { id: 'h20', name: 'HEFAME compras', kind: 'pago', amount: 14000, day: 20, category: 'farmacia', active: true },
  { id: 'hfin', name: 'HEFAME compras', kind: 'pago', amount: 14000, day: 'last', category: 'farmacia', active: true }
];
const soe = { id: 'soe', name: 'SOE Colegio', kind: 'cobro', amount: 18500, day: 5, category: 'farmacia', tag: 'soe', active: true };

test('recurrente de fin de mes cae el último día, también en febrero', () => {
  assert.deepEqual(recurrentDates({ day: 'last' }, '2027-01-15', '2027-03-15'),
    ['2027-01-31', '2027-02-28']);
  assert.deepEqual(recurrentDates({ day: 31 }, '2027-02-01', '2027-02-28'), ['2027-02-28']);
});

test('patrón HEFAME: tres recibos de 14.000 € al mes (días 10, 20 y fin de mes)', () => {
  const events = expandEvents(hefame, [], '2027-01-01', 31, DEFAULT_SCENARIOS.base);
  assert.deepEqual(events.map((e) => e.date), ['2027-01-10', '2027-01-20', '2027-01-31']);
  assert.equal(events.reduce((sum, e) => sum + e.amount, 0), -42000);
});

test('previsión: saldo mínimo, su fecha y días bajo el colchón de 14.000 €', () => {
  const result = forecast({
    openingBalance: 30000, startDate: '2027-01-01', days: 31, cushion: 14000,
    recurrents: [...hefame, soe], oneoffs: [], scenario: DEFAULT_SCENARIOS.base
  });
  // 30.000 + 18.500 (día 5) − 14.000 (10) − 14.000 (20) − 14.000 (31) = 6.500
  assert.equal(result.endBalance, 6500);
  assert.equal(result.minBalance, 6500);
  assert.equal(result.minDate, '2027-01-31');
  assert.equal(result.daysBelowCushion, 1);
  assert.equal(result.firstBelowDate, '2027-01-31');
  assert.equal(result.daily.length, 31);
});

test('escenario prudente: cobros −5 %, pagos +5 % y SOE con 10 días de retraso', () => {
  const base = forecast({
    openingBalance: 30000, startDate: '2027-01-01', days: 31, cushion: 14000,
    recurrents: [...hefame, soe], oneoffs: [], scenario: DEFAULT_SCENARIOS.base
  });
  const prudente = forecast({
    openingBalance: 30000, startDate: '2027-01-01', days: 31, cushion: 14000,
    recurrents: [...hefame, soe], oneoffs: [], scenario: DEFAULT_SCENARIOS.prudente
  });
  const soeEvent = prudente.events.find((e) => e.name === 'SOE Colegio');
  assert.equal(soeEvent.date, '2027-01-15');
  assert.equal(soeEvent.amount, 17575);
  assert.ok(prudente.minBalance < base.minBalance);
  assert.ok(prudente.daysBelowCushion >= base.daysBelowCushion);
});

test('simulador: sueldo, obra, equipo, imprevisto y vacaciones sin tocar los datos', () => {
  const recurrents = [...hefame, soe];
  const snapshot = JSON.stringify(recurrents);
  const plain = forecast({
    openingBalance: 60000, startDate: '2027-01-01', days: 90, cushion: 14000,
    recurrents, oneoffs: [], scenario: DEFAULT_SCENARIOS.base
  });
  const simulated = forecast({
    openingBalance: 60000, startDate: '2027-01-01', days: 90, cushion: 14000,
    recurrents, oneoffs: [], scenario: DEFAULT_SCENARIOS.base,
    simulation: {
      extraSalaryMonthly: 1000,
      staffMonthly: 1800,
      investment: { amount: 20000, date: '2027-02-15' },
      surprise: { amount: 3000, date: '2027-02-01' },
      holidays: { amount: 2500, date: '2027-03-10' }
    }
  });
  // 3 meses × (1.000 + 1.800) + 20.000 + 3.000 + 2.500 = 33.900 menos al final.
  assert.equal(plain.endBalance - simulated.endBalance, 33900);
  assert.ok(simulated.minBalance < plain.minBalance);
  assert.equal(JSON.stringify(recurrents), snapshot, 'la simulación no muta los recurrentes');
});

test('puntuales e inactivos: solo cuentan los activos dentro del horizonte', () => {
  const events = expandEvents([], [
    { id: 'a', name: 'Obra', kind: 'pago', amount: 5000, date: '2027-01-15', category: 'farmacia', active: true },
    { id: 'b', name: 'Fuera', kind: 'pago', amount: 9000, date: '2027-06-15', category: 'farmacia', active: true },
    { id: 'c', name: 'Apagado', kind: 'cobro', amount: 7000, date: '2027-01-20', category: 'farmacia', active: false }
  ], '2027-01-01', 31, DEFAULT_SCENARIOS.base);
  assert.deepEqual(events.map((e) => e.name), ['Obra']);
  assert.equal(events[0].amount, -5000);
});
