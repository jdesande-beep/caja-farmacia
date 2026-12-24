/*
 * CajaFarmacia — interfaz. Datos solo en localStorage de este navegador.
 */
(function () {
  'use strict';
  var STORAGE_KEY = 'cajafarmacia-v1';
  var eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  var dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  var uid = function () { return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); };
  var todayISO = function () { return CajaForecast.toISO(new Date()); };

  function defaultRules() {
    return [
      'HEFAME = farmacia', 'COFARES = farmacia', 'BIDAFARMA = farmacia',
      'ALLIANCE = farmacia', 'COLEGIO = farmacia', 'SOE = farmacia',
      'HACIENDA = farmacia', 'SEGURIDAD SOCIAL = farmacia', 'TGSS = farmacia',
      'NOMINA = farmacia', 'FARMATIC = farmacia', 'LABORATORIO = farmacia',
      'SUPERMERCADO = personal', 'MERCADONA = personal', 'RESTAURANTE = personal',
      'NETFLIX = personal', 'AMAZON = personal'
    ].join('\n');
  }

  // Datos de EJEMPLO ficticios, con el patrón de HEFAME de José como recurrentes editables.
  function exampleState() {
    return {
      isExample: true,
      settings: { balance: 28500, startDate: todayISO(), cushion: 14000, days: 90 },
      scenarios: JSON.parse(JSON.stringify(CajaForecast.DEFAULT_SCENARIOS)),
      rules: defaultRules(),
      movements: [
        { id: uid(), date: CajaForecast.addDays(todayISO(), -6), concept: 'RECIBO HEFAME COMPRAS (ejemplo)', amount: -13980, category: 'farmacia' },
        { id: uid(), date: CajaForecast.addDays(todayISO(), -4), concept: 'ABONO SOE COLEGIO FARMACEUTICOS (ejemplo)', amount: 18400, category: 'farmacia' },
        { id: uid(), date: CajaForecast.addDays(todayISO(), -3), concept: 'VENTAS TARJETA FARMACIA (ejemplo)', amount: 3210, category: 'farmacia' },
        { id: uid(), date: CajaForecast.addDays(todayISO(), -2), concept: 'SUPERMERCADO (ejemplo)', amount: -86.4, category: 'personal' },
        { id: uid(), date: CajaForecast.addDays(todayISO(), -1), concept: 'RECIBO LUZ FARMACIA (ejemplo)', amount: -412, category: 'farmacia' }
      ],
      recurrents: [
        { id: uid(), name: 'HEFAME compras (día 10)', kind: 'pago', amount: 14000, day: 10, category: 'farmacia', active: true },
        { id: uid(), name: 'HEFAME compras (día 20)', kind: 'pago', amount: 14000, day: 20, category: 'farmacia', active: true },
        { id: uid(), name: 'HEFAME compras (fin de mes)', kind: 'pago', amount: 14000, day: 'last', category: 'farmacia', active: true },
        { id: uid(), name: 'HEFAME recibos menores (ejemplo)', kind: 'pago', amount: 1000, day: 15, category: 'farmacia', active: true },
        { id: uid(), name: 'SOE Colegio — cobro recetas (ejemplo)', kind: 'cobro', amount: 18500, day: 5, category: 'farmacia', tag: 'soe', active: true },
        { id: uid(), name: 'Ventas y caja farmacia (ejemplo)', kind: 'cobro', amount: 9500, day: 28, category: 'farmacia', active: true },
        { id: uid(), name: 'Nóminas equipo (ejemplo)', kind: 'pago', amount: 6200, day: 30, category: 'farmacia', active: true },
        { id: uid(), name: 'Alquiler y gastos fijos (ejemplo)', kind: 'pago', amount: 2400, day: 1, category: 'farmacia', active: true },
        { id: uid(), name: 'Hacienda / Seguridad Social (ejemplo)', kind: 'pago', amount: 3100, day: 20, category: 'farmacia', active: true },
        { id: uid(), name: 'Otros proveedores (ejemplo)', kind: 'pago', amount: 4500, day: 25, category: 'farmacia', active: true }
      ],
      oneoffs: [],
      simulation: null
    };
  }

  function emptyState() {
    var s = exampleState();
    s.isExample = false;
    s.settings.balance = 0;
    s.movements = [];
    s.oneoffs = [];
    // Se conservan los recurrentes de HEFAME como plantilla editable.
    s.recurrents = s.recurrents.filter(function (r) { return r.name.indexOf('HEFAME') === 0; })
      .map(function (r) { r.name = r.name.replace(' (ejemplo)', ''); return r; });
    return s;
  }

  var state = load();
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* localStorage no disponible: se trabaja en memoria */ }
    return exampleState();
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* sin persistencia */ }
  }

  // ---- utilidades de interfaz ---------------------------------------------
  function $(id) { return document.getElementById(id); }
  function fmtMoney(n) { return eur.format(n || 0); }
  function fmtDate(iso) { return iso ? dateFmt.format(new Date(iso + 'T12:00:00')) : '—'; }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  var noticeTimer = null;
  function notice(msg, isError) {
    var el = $('notice');
    el.textContent = msg;
    el.className = 'notice' + (isError ? ' error' : '');
    el.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { el.hidden = true; }, 9000);
  }

  function parseRules(text) {
    return String(text || '').split('\n').map(function (line) {
      var m = line.split('=');
      if (m.length < 2) return null;
      var keyword = m[0].trim().toUpperCase();
      var category = m[1].trim().toLowerCase();
      if (!keyword || (category !== 'farmacia' && category !== 'personal')) return null;
      return { keyword: keyword, category: category };
    }).filter(Boolean);
  }
  function categorize(concept, rules) {
    var upper = String(concept || '').toUpperCase();
    for (var i = 0; i < rules.length; i++) {
      if (upper.indexOf(rules[i].keyword) !== -1) return rules[i].category;
    }
    return 'farmacia';
  }

  function runForecast(scenario, simulation) {
    return CajaForecast.forecast({
      openingBalance: state.settings.balance,
      startDate: state.settings.startDate || todayISO(),
      days: state.settings.days || 90,
      cushion: state.settings.cushion,
      recurrents: state.recurrents,
      oneoffs: state.oneoffs,
      scenario: scenario,
      simulation: simulation || null
    });
  }

  // ---- gráfico en canvas ----------------------------------------------------
  function drawChart(canvas, series, cushion) {
    if (!canvas) return;
    var dpr = window.devicePixelRatio || 1;
    var width = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
    var height = parseInt(canvas.getAttribute('height'), 10) || 260;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.height = height + 'px';
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    var all = [];
    series.forEach(function (s) { s.daily.forEach(function (d) { all.push(d.balance); }); });
    all.push(cushion, 0);
    var min = Math.min.apply(null, all);
    var max = Math.max.apply(null, all);
    var pad = Math.max(1000, (max - min) * 0.08);
    min -= pad; max += pad;

    var left = 64, right = 12, top = 12, bottom = 28;
    var plotW = width - left - right;
    var plotH = height - top - bottom;
    var x = function (i, n) { return left + (n <= 1 ? 0 : (i / (n - 1)) * plotW); };
    var y = function (v) { return top + (1 - (v - min) / (max - min)) * plotH; };

    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#5c6b63';
    ctx.strokeStyle = '#dde5de';
    [min + pad, cushion, max - pad].forEach(function (v) {
      ctx.beginPath(); ctx.moveTo(left, y(v)); ctx.lineTo(width - right, y(v)); ctx.stroke();
      ctx.fillText(eur.format(Math.round(v)), 4, y(v) + 4);
    });
    // Eje de fechas: inicio, mitad, fin.
    var ref = series[0] ? series[0].daily : [];
    if (ref.length) {
      [0, Math.floor(ref.length / 2), ref.length - 1].forEach(function (i) {
        ctx.fillText(fmtDate(ref[i].date), Math.min(x(i, ref.length), width - 86), height - 8);
      });
    }
    // Colchón discontinuo.
    ctx.strokeStyle = '#b3261e';
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(left, y(cushion)); ctx.lineTo(width - right, y(cushion)); ctx.stroke();
    ctx.setLineDash([]);
    // Series.
    series.forEach(function (s) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      s.daily.forEach(function (d, i) {
        if (i === 0) ctx.moveTo(x(i, s.daily.length), y(d.balance));
        else ctx.lineTo(x(i, s.daily.length), y(d.balance));
      });
      ctx.stroke();
      // Punto del saldo mínimo.
      var minIdx = 0;
      s.daily.forEach(function (d, i) { if (d.balance < s.daily[minIdx].balance) minIdx = i; });
      if (s.daily.length) {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(x(minIdx, s.daily.length), y(s.daily[minIdx].balance), 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.lineWidth = 1;
  }

  // ---- render ---------------------------------------------------------------
  function render() {
    $('example-banner').hidden = !state.isExample;
    var base = runForecast(state.scenarios.base);
    var prudente = runForecast(state.scenarios.prudente);
    var optimista = runForecast(state.scenarios.optimista);

    // Panel
    $('kpi-balance').textContent = fmtMoney(state.settings.balance);
    $('kpi-balance-note').textContent = 'A ' + fmtDate(state.settings.startDate);
    var farm = 0, pers = 0;
    state.movements.forEach(function (m) {
      if (m.category === 'personal') pers += m.amount; else farm += m.amount;
    });
    $('kpi-pharmacy').textContent = fmtMoney(farm);
    $('kpi-personal').textContent = fmtMoney(pers);
    $('kpi-cushion').textContent = fmtMoney(state.settings.cushion);
    $('kpi-min').textContent = fmtMoney(base.minBalance);
    $('kpi-min-note').textContent = 'El ' + fmtDate(base.minDate) + ' (escenario base)';
    $('kpi-min-card').className = 'kpi' + (base.minBalance < 0 ? ' danger' : base.minBalance < state.settings.cushion ? ' alert' : '');
    $('kpi-below').textContent = base.daysBelowCushion + (base.daysBelowCushion === 1 ? ' día' : ' días');
    $('kpi-below-note').textContent = base.firstBelowDate
      ? 'Primero el ' + fmtDate(base.firstBelowDate)
      : 'La caja se mantiene sobre el colchón';
    $('kpi-below-card').className = 'kpi' + (base.daysBelowCushion ? ' alert' : '');

    var upcoming = base.events.filter(function (e) {
      return e.date <= CajaForecast.addDays(state.settings.startDate, 30);
    }).slice(0, 14);
    $('upcoming-empty').hidden = upcoming.length > 0;
    $('upcoming-list').innerHTML = upcoming.map(function (e) {
      return '<li><span>' + esc(e.name) +
        '<span class="event-when">' + fmtDate(e.date) + ' · ' + esc(e.category) + '</span></span>' +
        '<span class="amount ' + (e.amount >= 0 ? 'pos' : 'neg') + '">' +
        (e.amount >= 0 ? '+' : '') + fmtMoney(e.amount) + '</span></li>';
    }).join('');

    drawChart($('chart-panel'), [{ daily: base.daily, color: '#177245' }], state.settings.cushion);
    drawChart($('chart-forecast'), [
      { daily: base.daily, color: '#177245' },
      { daily: prudente.daily, color: '#b7791f' },
      { daily: optimista.daily, color: '#2456a6' }
    ], state.settings.cushion);

    var rows = [
      ['Base', base], ['Prudente', prudente], ['Optimista', optimista]
    ];
    document.querySelector('#scenario-table tbody').innerHTML = rows.map(function (r) {
      var f = r[1];
      return '<tr><td><strong>' + r[0] + '</strong></td>' +
        '<td class="num">' + fmtMoney(f.minBalance) + '</td>' +
        '<td>' + fmtDate(f.minDate) + '</td>' +
        '<td class="num">' + f.daysBelowCushion + '</td>' +
        '<td class="num">' + fmtMoney(f.endBalance) + '</td></tr>';
    }).join('');

    renderTables();
    renderMovements();
    renderSimulation(base);
  }

  function itemRow(item, isRecurrent) {
    var when = isRecurrent
      ? (item.day === 'last' ? 'Último día' : 'Día ' + item.day)
      : fmtDate(item.date);
    return '<tr><td>' + esc(item.name) + '</td><td>' + (item.kind === 'cobro' ? 'Cobro' : 'Pago') + '</td>' +
      '<td class="num amount ' + (item.kind === 'cobro' ? 'pos' : 'neg') + '">' +
      (item.kind === 'cobro' ? '+' : '−') + fmtMoney(item.amount) + '</td>' +
      '<td>' + when + '</td><td>' + esc(item.category) + '</td>' +
      '<td><input type="checkbox" data-toggle="' + item.id + '" ' + (item.active === false ? '' : 'checked') +
      ' aria-label="Activo"></td>' +
      '<td class="row-actions"><button type="button" data-edit="' + item.id + '">Editar</button>' +
      '<button type="button" data-delete="' + item.id + '">Borrar</button></td></tr>';
  }

  function renderTables() {
    document.querySelector('#recurrent-table tbody').innerHTML =
      state.recurrents.map(function (r) { return itemRow(r, true); }).join('') ||
      '<tr><td colspan="7" class="empty">Sin recurrentes todavía.</td></tr>';
    document.querySelector('#oneoff-table tbody').innerHTML =
      state.oneoffs.map(function (r) { return itemRow(r, false); }).join('') ||
      '<tr><td colspan="7" class="empty">Sin puntuales todavía.</td></tr>';
  }

  function renderMovements() {
    var filter = $('mov-filter').value;
    var search = $('mov-search').value.trim().toUpperCase();
    var list = state.movements.slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    }).filter(function (m) {
      if (filter !== 'todos' && m.category !== filter) return false;
      if (search && String(m.concept).toUpperCase().indexOf(search) === -1) return false;
      return true;
    });
    $('mov-empty').hidden = state.movements.length > 0;
    document.querySelector('#movement-table tbody').innerHTML = list.slice(0, 300).map(function (m) {
      return '<tr><td>' + fmtDate(m.date) + '</td><td>' + esc(m.concept) + '</td>' +
        '<td class="num amount ' + (m.amount >= 0 ? 'pos' : 'neg') + '">' +
        (m.amount >= 0 ? '+' : '') + fmtMoney(m.amount) + '</td>' +
        '<td><select data-mov-category="' + m.id + '" aria-label="Categoría del movimiento">' +
        '<option value="farmacia"' + (m.category === 'farmacia' ? ' selected' : '') + '>Farmacia</option>' +
        '<option value="personal"' + (m.category === 'personal' ? ' selected' : '') + '>Personal</option>' +
        '</select></td></tr>';
    }).join('');
  }

  function renderSimulation(base) {
    var sim = state.simulation;
    var withSim = runForecast(state.scenarios.base, sim);
    var hasSim = !!sim && Object.keys(sim).some(function (k) {
      var v = sim[k];
      return typeof v === 'number' ? v > 0 : v && v.amount > 0;
    });
    var cards = [
      ['Saldo mínimo sin simular', fmtMoney(base.minBalance), fmtDate(base.minDate), ''],
      ['Saldo mínimo con la simulación', fmtMoney(withSim.minBalance), fmtDate(withSim.minDate),
        withSim.minBalance < 0 ? ' danger' : withSim.minBalance < state.settings.cushion ? ' alert' : ''],
      ['Días bajo el colchón', String(withSim.daysBelowCushion),
        withSim.firstBelowDate ? 'Primero el ' + fmtDate(withSim.firstBelowDate) : 'Sin bajar del colchón',
        withSim.daysBelowCushion ? ' alert' : ''],
      ['Saldo a 90 días', fmtMoney(withSim.endBalance),
        'Diferencia: ' + fmtMoney(withSim.endBalance - base.endBalance), '']
    ];
    $('sim-results').innerHTML = cards.map(function (c) {
      return '<article class="kpi' + c[3] + '"><h2>' + c[0] + '</h2>' +
        '<p class="kpi-value">' + c[1] + '</p><p class="kpi-note">' + c[2] + '</p></article>';
    }).join('') + (hasSim ? '' : '<p class="empty">Rellena alguna cantidad y pulsa «Ver el efecto».</p>');
    drawChart($('chart-sim'), [
      { daily: base.daily, color: '#177245' },
      { daily: withSim.daily, color: '#6b4fa1' }
    ], state.settings.cushion);
  }

  // ---- formularios y eventos ------------------------------------------------
  function fillForms() {
    $('set-balance').value = state.settings.balance;
    $('set-start').value = state.settings.startDate;
    $('set-cushion').value = state.settings.cushion;
    $('set-days').value = state.settings.days;
    $('rules-text').value = state.rules;
    $('sc-pru-income').value = Math.round(state.scenarios.prudente.incomeFactor * 100);
    $('sc-pru-expense').value = Math.round(state.scenarios.prudente.expenseFactor * 100);
    $('sc-pru-delay').value = state.scenarios.prudente.soeDelayDays;
    $('sc-opt-income').value = Math.round(state.scenarios.optimista.incomeFactor * 100);
    $('sc-opt-expense').value = Math.round(state.scenarios.optimista.expenseFactor * 100);
    $('sc-opt-delay').value = state.scenarios.optimista.soeDelayDays;
    var simDate = CajaForecast.addDays(todayISO(), 30);
    ['sim-investment-date', 'sim-surprise-date', 'sim-holidays-date'].forEach(function (id) {
      if (!$(id).value) $(id).value = simDate;
    });
  }

  function update(mutator, message) {
    mutator();
    save();
    fillForms();
    render();
    if (message) notice(message);
  }

  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t === tab); });
      document.querySelectorAll('.tab-panel').forEach(function (p) {
        p.classList.toggle('active', p.id === 'tab-' + tab.dataset.tab);
      });
      render(); // redibuja los gráficos con el ancho real de la pestaña visible
    });
  });
  window.addEventListener('resize', render);

  // Importar extracto Norma 43 / CSV
  $('file-input').addEventListener('change', function (event) {
    var file = event.target.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var result = CajaParser.parseStatement(text, file.name);
      if (!result.movements.length) {
        notice('No he podido leer movimientos de «' + file.name + '».\n' +
          (result.errors || []).join('\n'), true);
        return;
      }
      var rules = parseRules(state.rules);
      update(function () {
        state.isExample = false;
        state.movements = result.movements.map(function (m) {
          return {
            id: uid(), date: m.date, concept: m.concept, amount: m.amount,
            category: categorize(m.concept, rules)
          };
        });
        var account = result.accounts && result.accounts[result.accounts.length - 1];
        if (account && account.closingBalance !== null && account.closingBalance !== undefined) {
          state.settings.balance = account.closingBalance;
          if (account.endDate) state.settings.startDate = account.endDate;
        } else {
          var last = state.movements.slice().sort(function (a, b) {
            return a.date < b.date ? -1 : 1;
          }).pop();
          if (last) state.settings.startDate = last.date;
        }
      }, 'Extracto ' + result.format + ' importado: ' + result.movements.length +
        ' movimientos, separados en farmacia y personal con tus reglas. Revisa el saldo de hoy en Ajustes.');
    }).catch(function (err) {
      notice('No he podido leer el fichero: ' + err.message, true);
    });
    event.target.value = '';
  });

  // Copia de seguridad JSON
  $('btn-export').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'caja-farmacia-copia-' + todayISO() + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('backup-input').addEventListener('change', function (event) {
    var file = event.target.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var data = JSON.parse(text);
      if (!data.settings || !Array.isArray(data.recurrents)) {
        throw new Error('ese JSON no parece una copia de CajaFarmacia');
      }
      state = data;
      save(); fillForms(); render();
      notice('Copia importada. Tus datos vuelven a estar como en la copia.');
    }).catch(function (err) {
      notice('No he podido importar la copia: ' + err.message, true);
    });
    event.target.value = '';
  });

  $('btn-clear-example').addEventListener('click', function () {
    state = emptyState();
    save(); fillForms(); render();
    notice('Datos de ejemplo borrados. Quedan los recibos de HEFAME como plantilla editable; ajusta importes y añade tu SOE, nóminas y demás proveedores.');
  });
  $('btn-example').addEventListener('click', function () {
    state = exampleState();
    save(); fillForms(); render();
    notice('Datos de ejemplo cargados (ficticios).');
  });
  $('btn-wipe').addEventListener('click', function () {
    if (!window.confirm('¿Borrar todos los datos guardados en este navegador?')) return;
    state = emptyState();
    save(); fillForms(); render();
    notice('Datos borrados de este navegador.');
  });

  $('settings-form').addEventListener('submit', function (event) {
    event.preventDefault();
    update(function () {
      state.settings.balance = parseFloat($('set-balance').value) || 0;
      state.settings.startDate = $('set-start').value || todayISO();
      state.settings.cushion = parseFloat($('set-cushion').value) || 0;
      state.settings.days = Math.min(365, Math.max(30, parseInt($('set-days').value, 10) || 90));
    }, 'Ajustes guardados.');
  });

  $('scenario-form').addEventListener('submit', function (event) {
    event.preventDefault();
    update(function () {
      state.scenarios.prudente = {
        label: 'Prudente',
        incomeFactor: (parseFloat($('sc-pru-income').value) || 100) / 100,
        expenseFactor: (parseFloat($('sc-pru-expense').value) || 100) / 100,
        soeDelayDays: parseInt($('sc-pru-delay').value, 10) || 0
      };
      state.scenarios.optimista = {
        label: 'Optimista',
        incomeFactor: (parseFloat($('sc-opt-income').value) || 100) / 100,
        expenseFactor: (parseFloat($('sc-opt-expense').value) || 100) / 100,
        soeDelayDays: parseInt($('sc-opt-delay').value, 10) || 0
      };
    }, 'Escenarios actualizados.');
  });

  $('sim-form').addEventListener('submit', function (event) {
    event.preventDefault();
    update(function () {
      state.simulation = {
        extraSalaryMonthly: parseFloat($('sim-salary').value) || 0,
        staffMonthly: parseFloat($('sim-staff').value) || 0,
        investment: { amount: parseFloat($('sim-investment').value) || 0, date: $('sim-investment-date').value },
        surprise: { amount: parseFloat($('sim-surprise').value) || 0, date: $('sim-surprise-date').value },
        holidays: { amount: parseFloat($('sim-holidays').value) || 0, date: $('sim-holidays-date').value }
      };
    }, 'Simulación aplicada sobre el escenario base. Tus datos reales no han cambiado.');
  });
  $('sim-reset').addEventListener('click', function () {
    ['sim-salary', 'sim-staff', 'sim-investment', 'sim-surprise', 'sim-holidays']
      .forEach(function (id) { $(id).value = 0; });
    update(function () { state.simulation = null; }, 'Simulación limpia.');
  });

  // CRUD recurrentes y puntuales
  function bindCrud(config) {
    $(config.form).addEventListener('submit', function (event) {
      event.preventDefault();
      var id = $(config.id).value;
      var item = config.read();
      update(function () {
        if (id) {
          var existing = state[config.list].find(function (x) { return x.id === id; });
          if (existing) Object.assign(existing, item);
        } else {
          item.id = uid();
          item.active = true;
          state[config.list].push(item);
        }
      }, id ? 'Cambios guardados.' : 'Añadido a tu previsión.');
      event.target.reset();
      $(config.id).value = '';
      $(config.submit).textContent = config.addLabel;
      $(config.cancel).hidden = true;
      fillForms();
    });
    $(config.cancel).addEventListener('click', function () {
      $(config.form).reset();
      $(config.id).value = '';
      $(config.submit).textContent = config.addLabel;
      $(config.cancel).hidden = true;
    });
    document.querySelector('#' + config.table + ' tbody').addEventListener('click', function (event) {
      var editId = event.target.dataset && event.target.dataset.edit;
      var deleteId = event.target.dataset && event.target.dataset.delete;
      if (editId) {
        var item = state[config.list].find(function (x) { return x.id === editId; });
        if (item) {
          config.fill(item);
          $(config.submit).textContent = 'Guardar cambios';
          $(config.cancel).hidden = false;
          $(config.form).scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      if (deleteId) {
        update(function () {
          state[config.list] = state[config.list].filter(function (x) { return x.id !== deleteId; });
        }, 'Borrado de tu previsión.');
      }
    });
    document.querySelector('#' + config.table + ' tbody').addEventListener('change', function (event) {
      var toggleId = event.target.dataset && event.target.dataset.toggle;
      if (toggleId) {
        update(function () {
          var item = state[config.list].find(function (x) { return x.id === toggleId; });
          if (item) item.active = event.target.checked;
        });
      }
    });
  }

  // Selector de día del mes
  (function fillDaySelect() {
    var options = '';
    for (var d = 1; d <= 31; d++) options += '<option value="' + d + '">Día ' + d + '</option>';
    options += '<option value="last">Último día del mes</option>';
    $('rec-day').innerHTML = options;
  })();

  bindCrud({
    form: 'recurrent-form', table: 'recurrent-table', list: 'recurrents',
    id: 'rec-id', submit: 'rec-submit', cancel: 'rec-cancel', addLabel: 'Añadir recurrente',
    read: function () {
      var name = $('rec-name').value.trim();
      return {
        name: name,
        kind: $('rec-kind').value,
        amount: Math.abs(parseFloat($('rec-amount').value) || 0),
        day: $('rec-day').value === 'last' ? 'last' : parseInt($('rec-day').value, 10),
        category: $('rec-category').value,
        tag: /soe|colegio/i.test(name) ? 'soe' : undefined
      };
    },
    fill: function (item) {
      $('rec-id').value = item.id;
      $('rec-name').value = item.name;
      $('rec-kind').value = item.kind;
      $('rec-amount').value = item.amount;
      $('rec-day').value = String(item.day);
      $('rec-category').value = item.category;
    }
  });

  bindCrud({
    form: 'oneoff-form', table: 'oneoff-table', list: 'oneoffs',
    id: 'one-id', submit: 'one-submit', cancel: 'one-cancel', addLabel: 'Añadir puntual',
    read: function () {
      var name = $('one-name').value.trim();
      return {
        name: name,
        kind: $('one-kind').value,
        amount: Math.abs(parseFloat($('one-amount').value) || 0),
        date: $('one-date').value,
        category: $('one-category').value,
        tag: /soe|colegio/i.test(name) ? 'soe' : undefined
      };
    },
    fill: function (item) {
      $('one-id').value = item.id;
      $('one-name').value = item.name;
      $('one-kind').value = item.kind;
      $('one-amount').value = item.amount;
      $('one-date').value = item.date;
      $('one-category').value = item.category;
    }
  });

  // Movimientos: filtro, búsqueda, categoría manual y reglas
  $('mov-filter').addEventListener('change', renderMovements);
  $('mov-search').addEventListener('input', renderMovements);
  document.querySelector('#movement-table tbody').addEventListener('change', function (event) {
    var id = event.target.dataset && event.target.dataset.movCategory;
    if (!id) return;
    update(function () {
      var mov = state.movements.find(function (m) { return m.id === id; });
      if (mov) mov.category = event.target.value;
    });
  });
  $('rules-apply').addEventListener('click', function () {
    update(function () {
      state.rules = $('rules-text').value;
      var rules = parseRules(state.rules);
      state.movements.forEach(function (m) { m.category = categorize(m.concept, rules); });
    }, 'Reglas guardadas y aplicadas a todos los movimientos.');
  });

  fillForms();
  render();
})();
