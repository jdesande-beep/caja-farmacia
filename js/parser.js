/*
 * CajaFarmacia — parser de extractos bancarios.
 * Norma 43 (AEB) y CSV bancario. Sin dependencias.
 * Funciona en el navegador (window.CajaParser) y en Node (module.exports).
 */
(function (global) {
  'use strict';

  function parseAmount14(raw) {
    var digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return 0;
    return parseInt(digits, 10) / 100;
  }

  // Fechas Norma 43: AAMMDD. Siglo: 70-99 -> 19xx, 00-69 -> 20xx.
  function parseDate6(raw) {
    var s = String(raw || '').trim();
    if (!/^\d{6}$/.test(s)) return null;
    var yy = parseInt(s.slice(0, 2), 10);
    var year = yy >= 70 ? 1900 + yy : 2000 + yy;
    return year + '-' + s.slice(2, 4) + '-' + s.slice(4, 6);
  }

  /*
   * Parsea un fichero Norma 43.
   * Registros: 11 cabecera de cuenta, 22 movimiento,
   * 23 concepto complementario, 33 final de cuenta, 88 fin de fichero.
   * Devuelve { accounts: [...], movements: [...], errors: [...] }
   * Cada movimiento: { date, valueDate, concept, amount, document, account }
   * amount con signo: negativo = cargo (debe), positivo = abono (haber).
   */
  function parseNorma43(text) {
    var accounts = [];
    var movements = [];
    var errors = [];
    var currentAccount = null;
    var lastMovement = null;

    var lines = String(text || '').split(/\r\n|\r|\n/);
    lines.forEach(function (rawLine, idx) {
      var line = rawLine.replace(/\s+$/, '');
      if (!line.trim()) return;
      // Rellenar a 80 posiciones: algunos bancos recortan los espacios finales.
      while (line.length < 80) line += ' ';
      var code = line.slice(0, 2);

      if (code === '11') {
        var sign = line.charAt(32); // 1 = debe, 2 = haber
        var balance = parseAmount14(line.slice(33, 47));
        currentAccount = {
          bank: line.slice(2, 6).trim(),
          branch: line.slice(6, 10).trim(),
          account: line.slice(10, 20).trim(),
          startDate: parseDate6(line.slice(20, 26)),
          endDate: parseDate6(line.slice(26, 32)),
          openingBalance: sign === '1' ? -balance : balance,
          currency: line.slice(47, 50).trim(),
          name: line.slice(51, 77).trim(),
          closingBalance: null,
          debitCount: null,
          debitTotal: null,
          creditCount: null,
          creditTotal: null
        };
        accounts.push(currentAccount);
        lastMovement = null;
      } else if (code === '22') {
        var dc = line.charAt(27); // 1 = debe (cargo), 2 = haber (abono)
        var amount = parseAmount14(line.slice(28, 42));
        lastMovement = {
          date: parseDate6(line.slice(10, 16)),
          valueDate: parseDate6(line.slice(16, 22)),
          concept: '',
          commonConcept: line.slice(22, 24).trim(),
          ownConcept: line.slice(24, 27).trim(),
          amount: dc === '1' ? -amount : amount,
          document: line.slice(42, 52).trim(),
          reference: (line.slice(52, 64).trim() + ' ' + line.slice(64, 80).trim()).trim(),
          account: currentAccount ? currentAccount.account : null
        };
        movements.push(lastMovement);
      } else if (code === '23') {
        if (lastMovement) {
          var concept = (line.slice(4, 42).trim() + ' ' + line.slice(42, 80).trim()).trim();
          lastMovement.concept = (lastMovement.concept + ' ' + concept).trim();
        }
      } else if (code === '33') {
        if (currentAccount) {
          var closeSign = line.charAt(58);
          var closeBalance = parseAmount14(line.slice(59, 73));
          currentAccount.debitCount = parseInt(line.slice(20, 25), 10) || 0;
          currentAccount.debitTotal = parseAmount14(line.slice(25, 39));
          currentAccount.creditCount = parseInt(line.slice(39, 44), 10) || 0;
          currentAccount.creditTotal = parseAmount14(line.slice(44, 58));
          currentAccount.closingBalance = closeSign === '1' ? -closeBalance : closeBalance;
        }
        lastMovement = null;
      } else if (code === '88') {
        lastMovement = null;
      } else {
        errors.push('Línea ' + (idx + 1) + ': registro «' + code + '» no reconocido, ignorado.');
      }
    });

    movements.forEach(function (m) {
      if (!m.concept) m.concept = m.reference || '(sin concepto)';
    });
    return { accounts: accounts, movements: movements, errors: errors };
  }

  // ---- CSV bancario -------------------------------------------------------

  function parseSpanishNumber(raw) {
    if (raw === null || raw === undefined) return NaN;
    var s = String(raw).trim().replace(/[€\s]/g, '');
    if (!s) return NaN;
    var negative = false;
    if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
    if (s.indexOf(',') !== -1) {
      // 1.234,56 -> 1234.56
      s = s.replace(/\./g, '').replace(',', '.');
    }
    var n = parseFloat(s);
    return negative ? -n : n;
  }

  function parseCsvDate(raw) {
    var s = String(raw || '').trim();
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
    if (m) {
      var year = m[3].length === 2 ? '20' + m[3] : m[3];
      return year + '-' + pad(m[2]) + '-' + pad(m[1]);
    }
    return null;
  }
  function pad(n) { return String(n).length === 1 ? '0' + n : String(n); }

  function splitCsvLine(line, delimiter) {
    var out = [];
    var cur = '';
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (ch === '"') {
        if (inQuotes && line.charAt(i + 1) === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur); cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out.map(function (c) { return c.trim(); });
  }

  function detectDelimiter(lines) {
    var candidates = [';', '\t', ','];
    var best = ';';
    var bestScore = -1;
    candidates.forEach(function (d) {
      var score = 0;
      lines.slice(0, 5).forEach(function (l) { score += l.split(d).length - 1; });
      if (score > bestScore) { bestScore = score; best = d; }
    });
    return best;
  }

  function findColumn(headers, keywords) {
    for (var i = 0; i < headers.length; i++) {
      var h = headers[i].toLowerCase();
      for (var j = 0; j < keywords.length; j++) {
        if (h.indexOf(keywords[j]) !== -1) return i;
      }
    }
    return -1;
  }

  /*
   * Parsea un CSV de movimientos bancarios con cabecera.
   * Busca columnas de fecha, concepto e importe (o cargo/abono separados).
   * Devuelve { movements: [...], errors: [...] } con el mismo formato que Norma 43.
   */
  function parseCsv(text) {
    var errors = [];
    var movements = [];
    var lines = String(text || '').split(/\r\n|\r|\n/).filter(function (l) { return l.trim(); });
    if (!lines.length) return { movements: movements, errors: ['El fichero está vacío.'] };
    var delimiter = detectDelimiter(lines);

    // Localizar la fila de cabecera: la primera que menciona fecha e importe/concepto.
    var headerIdx = -1;
    var headers = null;
    for (var i = 0; i < Math.min(lines.length, 15); i++) {
      var cells = splitCsvLine(lines[i], delimiter);
      var joined = cells.join(' ').toLowerCase();
      if (joined.indexOf('fecha') !== -1 &&
          (joined.indexOf('importe') !== -1 || joined.indexOf('concepto') !== -1 ||
           joined.indexOf('cargo') !== -1 || joined.indexOf('abono') !== -1)) {
        headerIdx = i; headers = cells; break;
      }
    }
    if (headerIdx === -1) {
      return { movements: movements, errors: ['No encuentro la fila de cabecera (fecha, concepto, importe) en el CSV.'] };
    }

    var dateCol = findColumn(headers, ['fecha valor', 'fecha']);
    var conceptCol = findColumn(headers, ['concepto', 'descripci', 'movimiento', 'detalle']);
    var amountCol = findColumn(headers, ['importe', 'cantidad']);
    var debitCol = findColumn(headers, ['cargo', 'debe']);
    var creditCol = findColumn(headers, ['abono', 'haber']);
    if (dateCol === -1 || (amountCol === -1 && debitCol === -1 && creditCol === -1)) {
      return { movements: movements, errors: ['Faltan columnas de fecha o importe en el CSV.'] };
    }

    for (var r = headerIdx + 1; r < lines.length; r++) {
      var row = splitCsvLine(lines[r], delimiter);
      var date = parseCsvDate(row[dateCol]);
      if (!date) continue;
      var amount;
      if (amountCol !== -1) {
        amount = parseSpanishNumber(row[amountCol]);
      } else {
        var debit = debitCol !== -1 ? Math.abs(parseSpanishNumber(row[debitCol]) || 0) : 0;
        var credit = creditCol !== -1 ? Math.abs(parseSpanishNumber(row[creditCol]) || 0) : 0;
        amount = credit - debit;
      }
      if (isNaN(amount)) continue;
      movements.push({
        date: date,
        valueDate: date,
        concept: conceptCol !== -1 ? row[conceptCol] : '(sin concepto)',
        amount: Math.round(amount * 100) / 100,
        document: '',
        reference: '',
        account: null
      });
    }
    if (!movements.length) errors.push('No se ha podido leer ningún movimiento del CSV.');
    return { movements: movements, errors: errors };
  }

  function parseStatement(text, filename) {
    var name = String(filename || '').toLowerCase();
    var looksN43 = /^\s*(11|22|33|88)\d/.test(String(text || ''));
    if (looksN43 || /\.(n43|txt|dat|43)$/.test(name)) {
      var n43 = parseNorma43(text);
      if (n43.movements.length || n43.accounts.length) return Object.assign({ format: 'Norma 43' }, n43);
    }
    var csv = parseCsv(text);
    return Object.assign({ format: 'CSV', accounts: [] }, csv);
  }

  var api = {
    parseNorma43: parseNorma43,
    parseCsv: parseCsv,
    parseStatement: parseStatement,
    parseSpanishNumber: parseSpanishNumber,
    parseCsvDate: parseCsvDate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CajaParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
