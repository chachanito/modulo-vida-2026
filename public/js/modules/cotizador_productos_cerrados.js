(async () => {
'use strict';
const pricing = window.ERPClosedProducts;
const catalogData = window.ERPCatalogs ? await window.ERPCatalogs.loadProductosCerrados(DATA) : DATA;
const ORIGINAL_CONFIG = JSON.parse(JSON.stringify(catalogData));
const repository = new window.ERPProductParametersRepository();
const paramOverrides = Object.create(null);
let parameterRows = new Map();
let parametersAvailable = false;
let parametersBusy = false;
let dirtyParameters = false;
const deepCopy = value => JSON.parse(JSON.stringify(value));
const settingKey = (product, heavy) => pricing.settingKey(product, heavy ? 'heavy' : 'light');
function applyParamOverrides(product) {
 const configuration = paramOverrides[settingKey(product, $('furgonetaTonnage').value === 'heavy')];
 if (configuration) Object.assign(product, deepCopy(configuration));
}
const $ = id => document.getElementById(id);
const fmt = n => Number(n || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true });
const unique = a => [...new Set(a)];
let active = null;
function putOptions(el, items) { el.innerHTML = ''; items.forEach(t => el.add(new Option(t, t))); }
putOptions($('category'), unique(catalogData.map(x => x.category)));
function choices() { let o = catalogData.filter(p => p.category === $('category').value && p.operation === $('operation').value); return o.length ? o : catalogData.filter(p => p.category === $('category').value); }
function refresh() { const list = choices(); $('product').innerHTML = ''; list.forEach((p, i) => $('product').add(new Option(p.name + ' · ' + p.operation, i))); render(); }
const parse = value => pricing.parseNumber(value) || 0;
const isAmparoPlus = pricing.isAmparoPlus;
let furgonetaPassengerDefaults = { Individual: 17, Contenedor: 11 };
const isFurgonetaProduct = pricing.isFurgonetaProduct;
function furgonetaPassengerCount() { const v = parse($('furgonetaPassengers')?.value); return Math.max(1, Math.floor(v || (active?.operation === 'Contenedor' ? 11 : 17))); }
// 🟠 02 · FURGONETA: PASAJEROS Y CLASIFICACIÓN
function syncFurgonetaControls() { const enabled = isFurgonetaProduct(active); $('furgonetaOptions').hidden = !enabled; if (!enabled)
    return; const op = active.operation; const input = $('furgonetaPassengers'); if (!input.dataset.initialized) {
    input.value = String(furgonetaPassengerDefaults[op] || 17);
    input.dataset.initialized = '1';
}
else if (input.dataset.operation !== op) {
    input.value = String(furgonetaPassengerDefaults[op] || 17);
} input.dataset.operation = op; updateFurgonetaRules(); }
function updateFurgonetaRules() {
 if (isFurgonetaProduct(active)) active = pricing.defaults(active, pricing.variant(active, $('furgonetaTonnage').value), furgonetaPassengerCount());
}
function coverage63Observation(product, coverage) { if (coverage?.code === '63' && coverage.customNote === true)
    return coverage.note || ''; if (isFurgonetaProduct(product) && coverage?.code === '94')
    return 'COBERTURA DE AP PARA ' + furgonetaPassengerCount() + ' PASAJEROS'; if (!coverage || coverage.code !== '63')
    return coverage?.note || ''; const name = (product?.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(); if (name.includes('NORMAL'))
    return 'SE EXCLUYE LA FUGA DEL CONDUCTOR'; if (name.includes('PLUS') || name.includes('ULTRA'))
    return 'CON FUGA DEL CONDUCTOR'; return coverage.note || ''; }
// 🟢 03 · PRESENTACIÓN DE COBERTURAS Y DEDUCIBLES
function render(preserve = true) { const savedInsured = preserve ? $('insuredHeader').value : ''; const savedTotal = preserve ? $('totalPremium').value : ''; active = deepCopy(choices()[Number($('product').value)] || null); if (!active)
    return; const baseline = ORIGINAL_CONFIG.find(p => p.sheet === active.sheet); if (baseline) {
    active.coverages = deepCopy(baseline.coverages);
    active.deductibles = deepCopy(baseline.deductibles);
    active.textId = baseline.textId;
} syncFurgonetaControls(); applyParamOverrides(active); $('productTitle').textContent = active.name.toUpperCase(); $('source').textContent = 'Hoja del producto: ' + active.sheet + (active.coverageSource ? ' · Tabla de coberturas: ' + active.coverageSource : ' · Sin tabla de coberturas completa vinculada'); $('source').textContent += window.ERP_CATALOG_SOURCE?.source === 'supabase' ? ' · Catálogo compartido' : ' · Catálogo local de respaldo'; const body = $('coverBody'); body.innerHTML = ''; active.coverages.forEach((c, i) => { const tr = document.createElement('tr'); const is63 = c.code === '63'; const special63 = is63 && (isAmparoPlus(active) || active.name === 'CROSS ULTRA' || active.category === 'Pesados'); const special64 = c.code === '64' && ['CROSS ULTRA', 'STYLE ULTRA'].includes(active.name); const special07 = c.code === '07' && active.category === 'Pesados' && /ULTRA/i.test(active.name); const specialFurgonetaAp = isFurgonetaProduct(active) && c.code === '94'; const columns = [c.code || '', c.name || '', (c.code === '01' || /^(veh[ií]culo)$/i.test((c.name || '').trim()) || c.included === false) ? '' : 'X', null, null, null, coverage63Observation(active, c)]; columns.forEach((v, j) => { const td = document.createElement('td'); if (j === 0)
    td.className = 'code'; if (j === 3 && !(c.code === '01' || /^(veh[ií]culo)$/i.test((c.name || '').trim()))) {
    td.className = 'fixed-value';
    if (specialFurgonetaAp) {
        td.dataset.furgonetaAp = 'limit';
        td.textContent = '';
    }
    else if (is63) {
        td.dataset.amparo = 'limit';
        td.textContent = '';
    }
    else if (special64) {
        td.dataset.cero = 'limit';
        td.textContent = '';
    }
    else if (special07) {
        td.dataset.lucro = 'limit';
        td.textContent = '';
    }
    else
        td.textContent = c.limit == null ? '' : fmt(c.limit);
}
else if (j >= 3 && j <= 5) {
    if (!(c.code === '01' || /^(veh[ií]culo)$/i.test((c.name || '').trim()))) {
        td.textContent = '';
        td.className = 'fixed-blank';
        if (specialFurgonetaAp && j === 5) {
            td.dataset.furgonetaAp = 'premium';
            td.className = 'special-premium';
        }
        if (special63 && j === 4) {
            td.dataset.amparo = 'rate';
            td.className = 'special-rate';
        }
        if (special63 && j === 5) {
            td.dataset.amparo = 'premium';
            td.className = 'special-premium';
        }
        if (special64 && j === 4) {
            td.dataset.cero = 'rate';
            td.className = 'special-rate';
        }
        if (special64 && j === 5) {
            td.dataset.cero = 'premium';
            td.className = 'special-premium';
        }
        if (special07 && j === 5) {
            td.dataset.lucro = 'premium';
            td.className = 'special-premium';
        }
    }
    else {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'num locked';
        inp.readOnly = true;
        inp.tabIndex = -1;
        inp.dataset.field = ['limit', 'rate', 'premium'][j - 3];
        inp.dataset.idx = i;
        inp.value = '';
        inp.setAttribute('aria-label', 'Dato sincronizado desde el encabezado');
        td.append(inp);
    }
}
else {
    td.textContent = v ?? '';
    if (j === 2) {
        td.className = 'fixed-x';
        if (i === 0)
            td.textContent = '';
    }
    if (j === 6 && specialFurgonetaAp)
        td.dataset.furgonetaObservation = 'true';
} tr.append(td); }); body.append(tr); }); $('dedBody').innerHTML = ''; active.deductibles.forEach(d => { const tr = document.createElement('tr'); [d.name, d.claimPct == null ? '' : fmt(d.claimPct * 100) + '%', d.insuredPct == null ? '' : fmt(d.insuredPct * 100) + '%', d.minimum == null ? '' : fmt(d.minimum)].forEach((v, j) => { let td = document.createElement('td'); td.textContent = v; if (active.category === 'Pesados' && j === 3 && d.name.toUpperCase().startsWith('PERDIDA PARCIAL')) {
    if ((active.sheet || '').toUpperCase().includes('NQR'))
        td.dataset.storHinoMinimum = 'true';
    else
        td.dataset.storMinimum = 'true';
} tr.append(td); }); $('dedBody').append(tr); }); if (!active.deductibles.length)
    $('dedBody').innerHTML = '<tr><td colspan="4">No se pudo vincular automáticamente el cuadro de deducibles. Revisar hoja original.</td></tr>'; $('totalPremium').value = savedTotal; $('insuredHeader').value = savedInsured; $('textHeader').textContent = active.textId || '—'; $('productHeader').textContent = active.name.toUpperCase(); calc(); } // 🟢 04 · MOTOR DE CÁLCULO: PRIMA NETA, TASA Y DESGLOSE
function calc() {
    const insured = parse($('insuredHeader').value);
    const total = parse($('totalPremium').value);
    const vehicle = document.querySelector('#coverBody input[data-field=limit]');
    const vehiclePremium = document.querySelector('#coverBody input[data-field=premium]');
    const vehicleRate = document.querySelector('#coverBody input[data-field=rate]');
    if (!active) return;
    const { valid, targetNet, amparoEnabled, ceroEnabled, lucroEnabled, furgonetaApEnabled, amparoRate, amparo, furgonetaPassengers, furgonetaApLimit, furgonetaApPremium, ceroRate, cero, lucro, primaVehiculo } = pricing.calculate(active, { insured, total, passengers: furgonetaPassengerCount() });
    for (const [field, value] of [['limit', insured > 0 ? fmt(insured) : ''], ['rate', amparoEnabled && !furgonetaApEnabled ? (amparoRate.toFixed(4).replace('.', ',')) : ''], ['premium', amparoEnabled && !furgonetaApEnabled && valid ? fmt(amparo) : '']]) {
        const node = document.querySelector('#coverBody [data-amparo="' + field + '"]');
        if (node)
            node.textContent = value;
    }
    const fapLimit = document.querySelector('#coverBody [data-furgoneta-ap="limit"]');
    if (fapLimit)
        fapLimit.textContent = fmt(furgonetaApLimit);
    const fapPremium = document.querySelector('#coverBody [data-furgoneta-ap="premium"]');
    if (fapPremium)
        fapPremium.textContent = fmt(furgonetaApPremium);
    const fapObservation = document.querySelector('#coverBody [data-furgoneta-observation="true"]');
    if (fapObservation)
        fapObservation.textContent = 'COBERTURA DE AP PARA ' + furgonetaPassengers + ' PASAJEROS';
    for (const [field, value] of [['limit', insured > 0 ? fmt(insured) : ''], ['rate', ceroEnabled ? ceroRate.toFixed(4).replace('.', ',') : ''], ['premium', ceroEnabled && valid ? fmt(cero) : '']]) {
        const node = document.querySelector('#coverBody [data-cero="' + field + '"]');
        if (node)
            node.textContent = value;
    }
    for (const [field, value] of [['limit', lucroEnabled ? fmt(active.coverages.find(c => c.code === '07')?.limit ?? 4000) : ''], ['premium', lucroEnabled ? fmt(lucro) : '']]) {
        const node = document.querySelector('#coverBody [data-lucro="' + field + '"]');
        if (node)
            node.textContent = value;
    }
    const partialRule = active.deductibles.find(d => d.name.toUpperCase().startsWith('PERDIDA PARCIAL'));
    const storMinimumCell = document.querySelector('#dedBody [data-stor-minimum="true"]');
    if (storMinimumCell)
        storMinimumCell.textContent = fmt(insured > 50000.99 ? (partialRule?.minHigh ?? 1000) : (partialRule?.minimum ?? 600));
    const storHinoMinimumCell = document.querySelector('#dedBody [data-stor-hino-minimum="true"]');
    if (storHinoMinimumCell)
        storHinoMinimumCell.textContent = fmt(insured > 50000.99 ? (partialRule?.minHigh ?? 1500) : (partialRule?.minimum ?? 750));
    if (vehicle)
        vehicle.value = insured > 0 ? fmt(insured) : '';
    if (vehiclePremium)
        vehiclePremium.value = valid ? fmt(primaVehiculo) : '';
    if (vehicleRate)
        vehicleRate.value = valid ? (primaVehiculo / insured * 100).toFixed(4).replace('.', ',') : '';
    $('netTotal').textContent = valid ? fmt(targetNet) : '';
    $('netHeader').textContent = valid ? fmt(targetNet) : '';
    $('rateHeader').textContent = valid ? ((targetNet - (lucroEnabled ? lucro : 0) - (furgonetaApEnabled ? furgonetaApPremium : 0)) / insured * 100).toFixed(4).replace('.', ',') : '';
}
['insuredHeader', 'totalPremium'].forEach(id => { $(id).addEventListener('input', calc); $(id).addEventListener('blur', () => { $(id).value = $(id).value.trim() ? fmt(parse($(id).value)) : ''; calc(); }); $(id).addEventListener('focus', () => { $(id).select(); }); });
$('category').addEventListener('change', refresh);
$('operation').addEventListener('change', () => { if (isFurgonetaProduct(active))
    furgonetaPassengerDefaults[active.operation] = $('furgonetaPassengers').value; refresh(); });
$('product').addEventListener('change', () => render(true));
$('furgonetaTonnage').addEventListener('change', () => { updateFurgonetaRules(); $('textHeader').textContent = active.textId; render(true); });
$('furgonetaPassengers').addEventListener('input', () => { if (isFurgonetaProduct(active)) {
    furgonetaPassengerDefaults[active.operation] = $('furgonetaPassengers').value;
    calc();
} });
$('resetBtn').onclick = () => render(false);

putOptions($('pCategory'), unique(catalogData.map(x => x.category)));
function pChoices() { const list = ORIGINAL_CONFIG.filter(p => p.category === $('pCategory').value && p.operation === $('pOperation').value); return list.length ? list : ORIGINAL_CONFIG.filter(p => p.category === $('pCategory').value); }
function refreshPProducts() { const list = pChoices(); $('pProduct').innerHTML = ''; list.forEach((p, i) => $('pProduct').add(new Option(p.name + ' · ' + p.operation, String(i)))); updateParamTonnage(); loadParamForm(); }
function selectedParamProduct() { return pChoices()[Number($('pProduct').value)] || null; }
function updateParamTonnage() { const p = selectedParamProduct(); const fur = isFurgonetaProduct(p); $('pTonnageWrap').hidden = !fur; if (fur)
    $('pTonnage').value = $('furgonetaTonnage').value; }
function syncParamSelection() {
    const category = $('category').value, op = $('operation').value;
    $('pCategory').value = category;
    $('pOperation').value = op;
    const list = pChoices();
    $('pProduct').innerHTML = '';
    list.forEach((p, i) => $('pProduct').add(new Option(p.name + ' · ' + p.operation, String(i))));
    const index = list.findIndex(p => p.sheet === active?.sheet);
    $('pProduct').value = String(index >= 0 ? index : 0);
    updateParamTonnage();
}
$('pCategory').addEventListener('change', refreshPProducts);
$('pOperation').addEventListener('change', refreshPProducts);
$('pProduct').addEventListener('change', () => { updateParamTonnage(); loadParamForm(); });
$('pTonnage').addEventListener('change', loadParamForm);
function defaultForParam(product) {
 const value = pricing.defaults(product, pricing.variant(product, $('pTonnage').value));
 return { coverages: value.coverages, deductibles: value.deductibles };
}
let editParams = null;
function currentParamKey() { const p = selectedParamProduct(); return p ? settingKey(p, $('pTonnage').value === 'heavy') : null; }
function loadParamForm() { const p = selectedParamProduct(); if (!p)
    return; const key = currentParamKey(); editParams = deepCopy(paramOverrides[key] || defaultForParam(p)); drawParamForms(); $('paramStatus').textContent = (paramOverrides[key] ? 'Configuración personalizada guardada' : 'Configuración original') + ' · ' + p.name + ' · ' + p.operation + (isFurgonetaProduct(p) ? ' · ' + ($('pTonnage').value === 'heavy' ? 'PESADOS' : 'LIVIANOS') : ''); $('saveFeedback').textContent = ''; }
function makeInput(value, className = '', disabled = false) { const input = document.createElement('input'); input.type = 'text'; input.value = value == null ? '' : String(value); input.className = className; input.disabled = disabled; if (className.includes('num-param')) input.inputMode = 'decimal'; return input; }
function makeCell(control) { const td = document.createElement('td'); td.append(control); return td; }
function createRowInput(row, prop, value, cl, locked) { const input = makeInput(value, cl, locked); input.dataset.prop = prop; input.setAttribute('aria-label', ({ code: 'Codigo de cobertura', name: 'Descripcion', limit: 'Valor asegurado', rate: 'Tasa porcentual', premium: 'Prima fija', note: 'Observaciones', claimPct: 'Porcentaje sobre siniestro', insuredPct: 'Porcentaje sobre valor asegurado', minimum: 'Minimo', minHigh: 'Minimo superior' })[prop] || prop); return makeCell(input); }
// 🟣 07 · FORMULARIOS EDITABLES Y VALIDACIONES
function drawParamForms() {
    const cb = $('configCoverageRows');
    cb.innerHTML = '';
    editParams.coverages.forEach((c, i) => {
        const tr = document.createElement('tr');
        tr.dataset.index = String(i);
        const protectedCode = ['01', '63', '64', '07', '94'].includes(c.code);
        const lockedLimit = ['01', '63', '64', '94'].includes(c.code);
        const dynamicRate = ['01', '94'].includes(c.code);
        const dynamicPremium = ['01', '63', '64', '94'].includes(c.code);
        tr.append(createRowInput(tr, 'code', c.code, 'code-param', protectedCode));
        tr.append(createRowInput(tr, 'name', c.name, 'desc-param', false));
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = c.code !== '01' && c.included !== false;
        check.disabled = c.code === '01';
        check.dataset.prop = 'included';
        tr.append(makeCell(check));
        tr.append(createRowInput(tr, 'limit', lockedLimit ? 'Automático' : c.limit == null ? '' : fmt(c.limit), 'num-param', lockedLimit));
        tr.append(createRowInput(tr, 'rate', dynamicRate || !['63', '64'].includes(c.code) ? '' : c.rate == null ? (['63'].includes(c.code) ? '0,30' : '1,00') : String(c.rate).replace('.', ','), 'num-param', dynamicRate || !['63', '64'].includes(c.code)));
        tr.append(createRowInput(tr, 'premium', c.code === '07' ? fmt(c.premium ?? 200) : '', 'num-param', dynamicPremium || c.code !== '07'));
        tr.append(createRowInput(tr, 'note', c.code === '94' ? 'Automática según pasajeros' : c.code === '63' ? coverage63Observation(selectedParamProduct(), c) : (c.note || ''), 'note-param', c.code === '94'));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.className = 'del-param';
        remove.title = 'Eliminar cobertura';
        remove.disabled = protectedCode;
        remove.onclick = () => { readParamsFromForm(); editParams.coverages.splice(i, 1); drawParamForms(); };
        tr.append(makeCell(remove));
        cb.append(tr);
    });
    const db = $('configDeductibleRows');
    db.innerHTML = '';
    editParams.deductibles.forEach((d, i) => {
        const tr = document.createElement('tr');
        tr.dataset.index = String(i);
        const p = selectedParamProduct();
        const tier = p?.category === 'Pesados' && !isFurgonetaProduct(p) && d.name.toUpperCase().startsWith('PERDIDA PARCIAL');
        const defaultHigh = (p?.sheet || '').toUpperCase().includes('NQR') ? 1500 : 1000;
        tr.append(createRowInput(tr, 'name', d.name, 'desc-param', false));
        tr.append(createRowInput(tr, 'claimPct', d.claimPct == null ? '' : String(+(d.claimPct * 100).toFixed(5)).replace('.', ','), 'num-param', false));
        tr.append(createRowInput(tr, 'insuredPct', d.insuredPct == null ? '' : String(+(d.insuredPct * 100).toFixed(5)).replace('.', ','), 'num-param', false));
        tr.append(createRowInput(tr, 'minimum', d.minimum == null ? '' : fmt(d.minimum), 'num-param', false));
        tr.append(createRowInput(tr, 'minHigh', tier ? fmt(d.minHigh ?? defaultHigh) : '', 'num-param', !tier));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.className = 'del-param';
        remove.onclick = () => { readParamsFromForm(); editParams.deductibles.splice(i, 1); drawParamForms(); };
        tr.append(makeCell(remove));
        db.append(tr);
    });
}
function optionalNumber(value) { return String(value ?? '').trim() === '' ? null : pricing.parseNumber(value); }
function readParamsFromForm() {
    if (!editParams)
        return;
    editParams.coverages = Array.from($('configCoverageRows').children).map(tr => {
        const prev = editParams.coverages[+tr.dataset.index] || {};
        const c = { ...prev };
        for (const el of tr.querySelectorAll('[data-prop]')) {
            const prop = el.dataset.prop;
            if (el.disabled)
                continue;
            if (prop === 'included')
                c.included = el.checked;
            else if (['limit', 'rate', 'premium'].includes(prop))
                c[prop] = optionalNumber(el.value);
            else {
                c[prop] = el.value.trim();
                if (prop === 'note' && c.code === '63') {
                    const automatic = coverage63Observation(selectedParamProduct(), { ...c, customNote: false });
                    c.customNote = c.note !== automatic;
                }
            }
        }
        return c;
    });
    editParams.deductibles = Array.from($('configDeductibleRows').children).map(tr => { const d = { ...(editParams.deductibles[+tr.dataset.index] || {}) }; for (const el of tr.querySelectorAll('[data-prop]')) {
        if (el.disabled)
            continue;
        const prop = el.dataset.prop;
        if (prop === 'name')
            d.name = el.value.trim();
        else if (prop === 'claimPct' || prop === 'insuredPct') {
            const n = optionalNumber(el.value);
            d[prop] = n == null ? null : n / 100;
        }
        else
            d[prop] = optionalNumber(el.value);
    } return d; });
}

// Los borradores permanecen en memoria. Solo una respuesta confirmada del
// repositorio cambia la configuración usada por el cotizador.
function canManageParameters() {
  return window.ERPModules.canAccess(window.ERP_CURRENT_PROFILE, 'parametrizar_productos_cerrados');
}
function updateParameterAccess() {
  const allowed = canManageParameters();
  $('tabParametros').hidden = !allowed;
  $('tabParametros').disabled = !allowed || parametersBusy;
  $('settingsTab').inert = !allowed;
  $('saveParams').disabled = !allowed || parametersBusy || !parametersAvailable;
  $('restoreParams').disabled = !allowed || parametersBusy || !parametersAvailable;
  if (!allowed) {
    dirtyParameters = false;
    $('settingsTab').hidden = true; $('quoteTab').hidden = false;
    $('tabCotizador').classList.add('active'); $('tabParametros').classList.remove('active');
    $('tabCotizador').setAttribute('aria-selected', 'true'); $('tabParametros').setAttribute('aria-selected', 'false');
  }
}
function showTab(tab) {
  if (tab === 'params' && !canManageParameters()) return;
  if (tab !== 'params' && dirtyParameters && !confirm('Hay cambios sin guardar. ¿Deseas descartarlos?')) return;
  const config = tab === 'params';
  $('quoteTab').hidden = config; $('settingsTab').hidden = !config;
  $('tabCotizador').classList.toggle('active', !config); $('tabParametros').classList.toggle('active', config);
  $('tabCotizador').setAttribute('aria-selected', String(!config)); $('tabParametros').setAttribute('aria-selected', String(config));
  if (config) { syncParamSelection(); loadParamForm(); }
  else { dirtyParameters = false; render(true); }
}
const originalLoadParamForm = loadParamForm;
let parameterSelection = {};
loadParamForm = function () {
  originalLoadParamForm(); dirtyParameters = false;
  for (const id of ['pCategory', 'pOperation', 'pProduct', 'pTonnage']) parameterSelection[id] = $(id).value;
  const record = parameterRows.get(currentParamKey());
  $('paramStatus').textContent += record ? ` · Versión compartida ${record.revision}` : ' · Condiciones del catálogo';
  updateParameterAccess();
};
const disabledControls = new Map();
function setParameterBusy(busy) {
  parametersBusy = busy;
  $('settingsTab').setAttribute('aria-busy', String(busy));
  for (const control of $('settingsTab').querySelectorAll('input, select, button')) {
    if (busy) { disabledControls.set(control, control.disabled); control.disabled = true; }
    else if (disabledControls.has(control)) control.disabled = disabledControls.get(control);
  }
  if (!busy) disabledControls.clear();
  $('tabCotizador').disabled = busy; $('tabParametros').disabled = busy;
  updateParameterAccess();
}
async function loadSharedParameters() {
  const userId = window.ERP_CURRENT_PROFILE?.id;
  try {
    const rows = await repository.load(catalogData);
    if (userId !== window.ERP_CURRENT_PROFILE?.id) return;
    parameterRows = rows;
    for (const key of Object.keys(paramOverrides)) delete paramOverrides[key];
    for (const [key, record] of rows) paramOverrides[key] = deepCopy(record.configuration);
    parametersAvailable = true;
    $('parametersQuoteNotice').hidden = true;
    $('paramsConnectionStatus').textContent = 'Parámetros compartidos sincronizados. Los cambios guardados se aplican a todos los usuarios de este módulo.';
  } catch (error) {
    parametersAvailable = false;
    $('parametersQuoteNotice').hidden = false;
    $('parametersQuoteNotice').textContent = parameterRows.size
      ? 'No se pudieron verificar los parámetros compartidos. Se conservan los últimos parámetros cargados en esta sesión.'
      : 'No se pudieron verificar los parámetros compartidos. Se usan las condiciones base del catálogo; confirma su vigencia antes de cotizar.';
    $('paramsConnectionStatus').textContent = `${error.message} El guardado compartido permanece deshabilitado.`;
  }
  updateParameterAccess();
}
function validatedDraft() {
  readParamsFromForm();
  const product = selectedParamProduct();
  return pricing.normalizeConfiguration(editParams, pricing.defaults(product, pricing.variant(product, $('pTonnage').value)));
}
$('tabCotizador').onclick = () => showTab('quote');
$('tabParametros').onclick = () => showTab('params');
$('printQuote').onclick = () => window.print();
$('settingsTab').addEventListener('change', (event) => {
  if (Object.hasOwn(parameterSelection, event.target.id) && dirtyParameters && !confirm('Hay cambios sin guardar. ¿Deseas descartarlos?')) {
    event.target.value = parameterSelection[event.target.id]; event.stopImmediatePropagation();
  }
}, true);
$('settingsTab').addEventListener('input', (event) => {
  if (event.target.closest('#configCoverageRows, #configDeductibleRows')) dirtyParameters = true;
});
$('settingsTab').addEventListener('click', (event) => {
  if (event.target.closest('.del-param')) dirtyParameters = true;
});
$('addCoverage').onclick = () => {
  if (editParams.coverages.length >= 100) { $('saveFeedback').textContent = 'Máximo 100 coberturas.'; return; }
  readParamsFromForm(); const used = new Set(editParams.coverages.map((row) => row.code));
  let code = 100; while (used.has(String(code))) code++;
  editParams.coverages.push({ code: String(code), name: 'Nueva cobertura', note: '', limit: null, rate: null, premium: null, included: true });
  dirtyParameters = true; drawParamForms();
};
$('addDeductible').onclick = () => {
  if (editParams.deductibles.length >= 100) { $('saveFeedback').textContent = 'Máximo 100 deducibles.'; return; }
  readParamsFromForm(); editParams.deductibles.push({ name: 'NUEVO DEDUCIBLE', claimPct: null, insuredPct: null, minimum: null });
  dirtyParameters = true; drawParamForms();
};
$('saveParams').onclick = async () => {
  if (parametersBusy || !parametersAvailable || !canManageParameters()) return;
  let config;
  try { config = validatedDraft(); } catch (error) { $('saveFeedback').textContent = `No se guardó: ${error.message}`; return; }
  const product = selectedParamProduct(), key = currentParamKey(), variant = pricing.variant(product, $('pTonnage').value);
  const userId = window.ERP_CURRENT_PROFILE.id;
  setParameterBusy(true); $('saveFeedback').textContent = 'Guardando parámetros compartidos…';
  try {
    const record = await repository.save(product, variant, config, parameterRows.get(key));
    if (userId !== window.ERP_CURRENT_PROFILE?.id) return;
    parameterRows.set(key, record); paramOverrides[key] = deepCopy(config);
    loadParamForm(); render(true);
    $('saveFeedback').textContent = `Cambios compartidos guardados. Versión ${record.revision}.`;
  } catch (error) { $('saveFeedback').textContent = error.message; }
  finally { setParameterBusy(false); }
};
$('restoreParams').onclick = async () => {
  if (parametersBusy || !parametersAvailable || !canManageParameters() || !confirm('¿Restaurar las condiciones del catálogo para este producto y clasificación? El cambio será compartido.')) return;
  const product = selectedParamProduct(), key = currentParamKey(), variant = pricing.variant(product, $('pTonnage').value);
  setParameterBusy(true);
  try {
    await repository.reset(product, variant, parameterRows.get(key));
    parameterRows.delete(key); delete paramOverrides[key]; loadParamForm(); render(true);
    $('saveFeedback').textContent = 'Condiciones del catálogo restauradas.';
  } catch (error) { $('saveFeedback').textContent = error.message; }
  finally { setParameterBusy(false); }
};
$('reloadParams').onclick = async () => {
  if (parametersBusy || !canManageParameters() || (dirtyParameters && !confirm('¿Descartar el borrador y consultar los parámetros compartidos?'))) return;
  setParameterBusy(true);
  try { await loadSharedParameters(); if (parametersAvailable) { loadParamForm(); render(true); } }
  finally { setParameterBusy(false); }
};
$('exportParams').onclick = () => {
  if (!canManageParameters()) return;
  const file = new Blob([JSON.stringify({ format: 'COTIZADOR_PRODUCTOS_CERRADOS_PARAMS', version: 1, overrides: paramOverrides }, null, 2)], { type: 'application/json;charset=utf-8' });
  const uri = URL.createObjectURL(file), link = document.createElement('a');
  link.href = uri; link.download = 'productos-cerrados-parametros.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(uri), 1500);
};
$('importParams').onclick = () => { if (canManageParameters() && !parametersBusy) $('importParamsFile').click(); };
$('importParamsFile').onchange = async (event) => {
  const file = event.target.files?.[0]; if (!file || !canManageParameters() || parametersBusy) return;
  setParameterBusy(true);
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('El respaldo supera los 2 MB.');
    const data = JSON.parse(await file.text()), key = currentParamKey();
    if (data.format !== 'COTIZADOR_PRODUCTOS_CERRADOS_PARAMS' || data.version !== 1 || !data.overrides || !Object.hasOwn(data.overrides, key)) throw new Error('El respaldo no contiene parámetros para el producto y clasificación seleccionados.');
    editParams = pricing.normalizeConfiguration(data.overrides[key], pricing.defaults(selectedParamProduct(), $('pTonnage').value));
    drawParamForms(); dirtyParameters = true;
    $('saveFeedback').textContent = 'Borrador importado. Revisa este producto y pulsa Guardar para compartirlo. No se modificaron otros productos.';
  } catch (error) { $('saveFeedback').textContent = `No se pudo importar: ${error.message}`; }
  finally { event.target.value = ''; setParameterBusy(false); }
};
window.addEventListener('erp:auth-ready', updateParameterAccess);
window.addEventListener('beforeunload', (event) => {
  if (!dirtyParameters && !parametersBusy) return;
  event.preventDefault(); event.returnValue = '';
});
setParameterBusy(true);
try {
  await loadSharedParameters();
  refresh();
  document.body.dataset.closedProductsReady = 'true';
} finally { setParameterBusy(false); }
})();
