(() => {
  'use strict';
  const numericFields = ['min', 'minMes', 'minDia', 'maxNuevo', 'maxNuevoMes', 'maxNuevoDia',
    'maxPerm', 'maxPermMes', 'maxPermDia', 'limite', 'newOnlyFromY', 'newOnlyFromM',
    'newOnlyFromD', 'newOnlyToY', 'newOnlyToM', 'newOnlyToD', 'newOnlyAmount'];
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  function number(value, key, money = false) {
    if (money && typeof value === 'string') {
      value = value.replace(/^(?:USD\s*|\$\s*)/i, '').trim();
      if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(value)) value = value.replaceAll('.', '').replace(',', '.');
      else if (/^\d+,\d+$/.test(value)) value = value.replace(',', '.');
    }
    if (!['string', 'number'].includes(typeof value) || (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value.trim()))) throw Error('Parámetro numérico inválido: ' + key);
    const result = Number(value);
    const maximum = /Mes$|M$/.test(key) ? 11 : /Dia$|D$/.test(key) ? 30 : /Y$|^(?:min|maxNuevo|maxPerm)$/.test(key) ? 150 : 1e12;
    if (!Number.isFinite(result) || result < 0 || result > maximum || (maximum <= 150 && !Number.isInteger(result))) throw Error('Parámetro fuera de rango: ' + key);
    return result;
  }
  function text(value = '') {
    if (typeof value !== 'string' || value.length > 4000) throw Error('Observación inválida o demasiado extensa.');
    return value;
  }
  function normalizeSnapshot(snapshot) {
    if (!record(snapshot) || !record(snapshot.fields) || !record(snapshot.ranges)) throw Error('La póliza no contiene parámetros válidos.');
    const fields = {};
    for (const key of numericFields) {
      const value = snapshot.fields[key];
      if (value !== undefined) fields[key] = value === '' ? '' : number(value, key, ['limite', 'newOnlyAmount'].includes(key));
    }
    fields.newOnlyObs = text(snapshot.fields.newOnlyObs);
    if (snapshot.fields.newOnlyEnabled !== undefined && typeof snapshot.fields.newOnlyEnabled !== 'boolean') throw Error('Indicador de requisitos inválido.');
    fields.newOnlyEnabled = snapshot.fields.newOnlyEnabled === true;
    if (snapshot.fields.allowNewEntries !== undefined && !['si', 'no'].includes(snapshot.fields.allowNewEntries)) throw Error('Modo de ingresos inválido.');
    fields.allowNewEntries = snapshot.fields.allowNewEntries === 'no' ? 'no' : 'si';
    const ranges = {};
    const groups = {
      age: ['fromY', 'fromM', 'fromD', 'toY', 'toM', 'toD', 'limit'],
      guarantees: ['from', 'to'],
      combined: ['fromY', 'fromM', 'fromD', 'toY', 'toM', 'toD', 'amountFrom', 'amountTo'],
    };
    for (const [group, keys] of Object.entries(groups)) {
      const rows = snapshot.ranges[group] ?? [];
      if (!Array.isArray(rows) || rows.length > 1000) throw Error('Cantidad de rangos inválida.');
      ranges[group] = rows.map(row => {
        if (!record(row)) throw Error('Rango inválido.');
        return { ...Object.fromEntries(keys.map(key => [key, number(row[key], key)])), obs: text(row.obs) };
      });
    }
    return { fields, ranges };
  }
  window.ERPPolicyValidation = Object.freeze({ normalizeSnapshot });
})();
