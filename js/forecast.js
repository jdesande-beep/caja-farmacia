/*
 * CajaFarmacia — motor de previsión de caja.
 * Sin dependencias. Funciona en el navegador (window.CajaForecast) y en Node.
 *
 * Conceptos:
 *  - recurrente: { id, name, kind: 'pago'|'cobro', amount (>0), day (1-31 o 'last'),
 *                  category: 'farmacia'|'personal', tag?: 'soe', active }
 *  - puntual:    { id, name, kind, amount (>0), date: 'YYYY-MM-DD', category, tag?, active }
 *  - escenario:  { incomeFactor, expenseFactor, soeDelayDays }
 *  - simulación: { extraSalaryMonthly, staffMonthly, investment: {amount,date},
 *                  surprise: {amount,date}, holidays: {amount,date} }
 */
(function (global) {
  'use strict';

  function toISO(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, '0');
    var d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }
  function fromISO(iso) {
    var p = String(iso).split('-');
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  }
  function addDays(iso, days) {
    var d = fromISO(iso);
    d.setDate(d.getDate() + days);
    return toISO(d);
  }
  function daysInMonth(year, monthIdx) {
    return new Date(year, monthIdx + 1, 0).getDate();
  }
  function round2(n) { return Math.round(n * 100) / 100; }

  // Fechas en las que cae un recurrente dentro de [startISO, endISO].
  function recurrentDates(rec, startISO, endISO) {
    var dates = [];
    var start = fromISO(startISO);
    var end = fromISO(endISO);
    var cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      var y = cursor.getFullYear();
      var m = cursor.getMonth();
      var last = daysInMonth(y, m);
      var day = rec.day === 'last' ? last : Math.min(parseInt(rec.day, 10) || 1, last);
      var iso = toISO(new Date(y, m, day));
      if (iso >= startISO && iso <= endISO) dates.push(iso);
      cursor = new Date(y, m + 1, 1);
    }
    return dates;
  }

  function isSoe(item) {
    if (item.tag === 'soe') return true;
    return /soe|colegio/i.test(item.name || '');
  }

  /*
   * Expande recurrentes y puntuales a eventos con signo dentro del horizonte,
   * aplicando el escenario (factores y retraso del ingreso SOE/Colegio).
   * Evento: { date, name, amount (con signo), kind, category, source }
   */
  function expandEvents(recurrents, oneoffs, startISO, days, scenario) {
    var sc = scenario || {};
    var incomeFactor = sc.incomeFactor == null ? 1 : sc.incomeFactor;
    var expenseFactor = sc.expenseFactor == null ? 1 : sc.expenseFactor;
    var soeDelay = sc.soeDelayDays || 0;
    var endISO = addDays(startISO, days - 1);
    var events = [];

    function push(item, date) {
      var factor = item.kind === 'cobro' ? incomeFactor : expenseFactor;
      var amount = round2(Math.abs(item.amount) * factor);
      var finalDate = date;
      if (item.kind === 'cobro' && isSoe(item) && soeDelay) {
        finalDate = addDays(date, soeDelay);
      }
      events.push({
        date: finalDate,
        name: item.name,
        amount: item.kind === 'cobro' ? amount : -amount,
        kind: item.kind,
        category: item.category || 'farmacia',
        source: item.id || null
      });
    }

    (recurrents || []).forEach(function (rec) {
      if (rec.active === false) return;
      recurrentDates(rec, startISO, endISO).forEach(function (date) { push(rec, date); });
    });
    (oneoffs || []).forEach(function (item) {
      if (item.active === false) return;
      if (item.date >= startISO && item.date <= addDays(endISO, Math.max(0, soeDelay))) {
        push(item, item.date);
      }
    });

    events = events.filter(function (e) { return e.date >= startISO && e.date <= endISO; });
    events.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return events;
  }

  // Eventos extra del simulador «juega con tu caja». No tocan los datos reales.
  function simulationEvents(sim, startISO, days) {
    if (!sim) return [];
    var endISO = addDays(startISO, days - 1);
    var events = [];
    function monthly(amount, name) {
      if (!amount) return;
      var rec = { name: name, kind: 'pago', amount: amount, day: 1, category: 'farmacia' };
      recurrentDates(rec, startISO, endISO).forEach(function (date) {
        events.push({ date: date, name: name, amount: -Math.abs(amount), kind: 'pago', category: 'farmacia', source: 'sim' });
      });
    }
    function once(part, name) {
      if (!part || !part.amount || !part.date) return;
      if (part.date >= startISO && part.date <= endISO) {
        events.push({ date: part.date, name: name, amount: -Math.abs(part.amount), kind: 'pago', category: 'farmacia', source: 'sim' });
      }
    }
    monthly(sim.extraSalaryMonthly, 'Sueldo extra (simulación)');
    monthly(sim.staffMonthly, 'Persona más en el equipo (simulación)');
    once(sim.investment, 'Obra / inversión (simulación)');
    once(sim.surprise, 'Imprevisto (simulación)');
    once(sim.holidays, 'Vacaciones (simulación)');
    return events;
  }

  /*
   * Previsión diaria.
   * opts: { openingBalance, startDate, days, cushion, recurrents, oneoffs,
   *         scenario, simulation }
   * Devuelve { daily: [{date, balance, delta}], events, minBalance, minDate,
   *            daysBelowCushion, firstBelowDate, endBalance }
   */
  function forecast(opts) {
    var days = opts.days || 90;
    var startISO = opts.startDate;
    var cushion = opts.cushion || 0;
    var events = expandEvents(opts.recurrents, opts.oneoffs, startISO, days, opts.scenario)
      .concat(simulationEvents(opts.simulation, startISO, days));
    events.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

    var byDate = {};
    events.forEach(function (e) { byDate[e.date] = round2((byDate[e.date] || 0) + e.amount); });

    var balance = round2(opts.openingBalance || 0);
    var daily = [];
    var minBalance = Infinity;
    var minDate = startISO;
    var daysBelow = 0;
    var firstBelow = null;

    for (var i = 0; i < days; i++) {
      var iso = addDays(startISO, i);
      var delta = byDate[iso] || 0;
      balance = round2(balance + delta);
      daily.push({ date: iso, balance: balance, delta: delta });
      if (balance < minBalance) { minBalance = balance; minDate = iso; }
      if (balance < cushion) {
        daysBelow++;
        if (!firstBelow) firstBelow = iso;
      }
    }

    return {
      daily: daily,
      events: events,
      minBalance: minBalance,
      minDate: minDate,
      daysBelowCushion: daysBelow,
      firstBelowDate: firstBelow,
      endBalance: balance,
      cushion: cushion
    };
  }

  // Escenarios por defecto: base / prudente / optimista.
  var DEFAULT_SCENARIOS = {
    base: { label: 'Base', incomeFactor: 1, expenseFactor: 1, soeDelayDays: 0 },
    prudente: { label: 'Prudente', incomeFactor: 0.95, expenseFactor: 1.05, soeDelayDays: 10 },
    optimista: { label: 'Optimista', incomeFactor: 1.05, expenseFactor: 0.98, soeDelayDays: 0 }
  };

  var api = {
    forecast: forecast,
    expandEvents: expandEvents,
    simulationEvents: simulationEvents,
    recurrentDates: recurrentDates,
    addDays: addDays,
    toISO: toISO,
    DEFAULT_SCENARIOS: DEFAULT_SCENARIOS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CajaForecast = api;
})(typeof window !== 'undefined' ? window : globalThis);
