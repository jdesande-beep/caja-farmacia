'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseNorma43, parseCsv, parseStatement, parseSpanishNumber } = require('../js/parser.js');

function padEnd(s, n) { return String(s).padEnd(n, ' ').slice(0, n); }
function amount14(euros) { return String(Math.round(euros * 100)).padStart(14, '0'); }

function sampleNorma43() {
  const lines = [
    // 11: cabecera de cuenta, saldo inicial 28.500,00 € (haber)
    '11' + '0049' + '1234' + '0123456789' + '261201' + '261231' + '2' +
      amount14(28500) + '978' + '1' + padEnd('FARMACIA EJEMPLO', 26) + '   ',
    // 22: cargo HEFAME 14.000,00 € el 10/12/2026
    '22' + '    ' + '1234' + '261210' + '261210' + '01' + '001' + '1' +
      amount14(14000) + padEnd('DOC1', 10) + padEnd('REF1', 12) + padEnd('', 16),
    '23' + '01' + padEnd('RECIBO HEFAME COMPRAS', 38) + padEnd('DOMICILIADO', 38),
    // 22: abono SOE Colegio 18.500,00 € el 05/12/2026
    '22' + '    ' + '1234' + '261205' + '261205' + '02' + '002' + '2' +
      amount14(18500) + padEnd('DOC2', 10) + padEnd('REF2', 12) + padEnd('', 16),
    '23' + '01' + padEnd('ABONO SOE COLEGIO FARMACEUTICOS', 38) + padEnd('', 38),
    // 33: final de cuenta, saldo 33.000,00 €
    '33' + '0049' + '1234' + '0123456789' +
      '00001' + amount14(14000) + '00001' + amount14(18500) +
      '2' + amount14(33000) + '978' + '    ',
    '88' + '      ' + '000006' + padEnd('', 66)
  ];
  lines.forEach((l) => assert.equal(l.length, 80, 'cada registro Norma 43 mide 80: ' + l));
  return lines.join('\r\n');
}

test('Norma 43: cabecera, movimientos con concepto 23 y saldo final', () => {
  const result = parseNorma43(sampleNorma43());
  assert.deepEqual(result.errors, []);
  assert.equal(result.accounts.length, 1);
  const account = result.accounts[0];
  assert.equal(account.bank, '0049');
  assert.equal(account.account, '0123456789');
  assert.equal(account.openingBalance, 28500);
  assert.equal(account.closingBalance, 33000);
  assert.equal(account.debitTotal, 14000);
  assert.equal(account.creditTotal, 18500);
  assert.equal(account.startDate, '2026-12-01');
  assert.equal(account.endDate, '2026-12-31');

  assert.equal(result.movements.length, 2);
  const [hefame, soe] = result.movements;
  assert.equal(hefame.date, '2026-12-10');
  assert.equal(hefame.amount, -14000);
  assert.match(hefame.concept, /HEFAME/);
  assert.equal(soe.date, '2026-12-05');
  assert.equal(soe.amount, 18500);
  assert.match(soe.concept, /SOE COLEGIO/);
});

test('Norma 43: saldo deudor y líneas recortadas sin espacios finales', () => {
  const text = sampleNorma43().split('\r\n')
    .map((l) => l.replace(/\s+$/, '')).join('\n');
  const result = parseNorma43(text);
  assert.equal(result.movements.length, 2);
  assert.equal(result.accounts[0].closingBalance, 33000);
});

test('CSV con punto y coma, números españoles y cabecera tras filas previas', () => {
  const csv = [
    'Extracto de cuenta;ES00 0000',
    'Fecha;Concepto;Importe;Saldo',
    '10/12/2026;RECIBO HEFAME;-14.000,00;14.500,00',
    '05/12/2026;ABONO SOE COLEGIO;18.500,00;28.500,00',
    '02/12/2026;SUPERMERCADO;-86,40;10.086,40'
  ].join('\n');
  const result = parseCsv(csv);
  assert.equal(result.movements.length, 3);
  assert.equal(result.movements[0].date, '2026-12-10');
  assert.equal(result.movements[0].amount, -14000);
  assert.equal(result.movements[1].amount, 18500);
  assert.equal(result.movements[2].amount, -86.4);
});

test('CSV con cargo y abono en columnas separadas', () => {
  const csv = 'Fecha,Concepto,Cargo,Abono\n20/12/2026,HEFAME,"14.000,00",\n05/12/2026,SOE,,"18.500,00"';
  const result = parseCsv(csv);
  assert.equal(result.movements.length, 2);
  assert.equal(result.movements[0].amount, -14000);
  assert.equal(result.movements[1].amount, 18500);
});

test('parseStatement detecta el formato y parseSpanishNumber entiende el formato es-ES', () => {
  assert.equal(parseStatement(sampleNorma43(), 'extracto.n43').format, 'Norma 43');
  assert.equal(parseStatement('Fecha;Concepto;Importe\n01/12/2026;X;10,00', 'x.csv').format, 'CSV');
  assert.equal(parseSpanishNumber('1.234,56'), 1234.56);
  assert.equal(parseSpanishNumber('-14.000,00 €'), -14000);
  assert.equal(parseSpanishNumber('(250,00)'), -250);
});
