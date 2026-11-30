(() => {
'use strict';
// Formulas conservadas del V47. No accede al DOM ni modifica los productos de entrada.
function isAmparoPlus(p) { return !!p && ['CROSS PLUS', 'CROSS PLUS DE 11 A 20 AÑOS', 'CROSS PLUS MARCAS DIFERENCIADAS', 'CROSS PLUS ELECTRICO', 'CAMIONETAS PARTICULARES PLUS', 'CAMIONETAS P. D-MAX / BT50 - NORMAL', 'CAMIONETAS P. D-MAX / BT50 - PLUS', 'CROSS NORMAL MARCAS DIFERENCIADAS'].includes(p.name); }
function isFurgonetaProduct(p) { return !!p && (p.name || '').toUpperCase().includes('FURGONETA ESCOLARES-TURISMO'); }

function calculate(active, { insured, total, passengers = 17 }){ const furgonetaPassengerCount = () => passengers;
    const valid = insured > 0 && total > 0;
    const fee = x => x <= 250.99 ? 0.5 : x <= 500.99 ? 1 : x <= 1000.99 ? 3 : x <= 2000.99 ? 5 : x <= 4000.99 ? 7 : 9;
    function netIndividual(p, discount) { const base = (p - discount) / 1.15; return (base - fee(base)) / 1.04; }
    function netContenedor(p, discount) { return ((p - discount) / 1.15 - 0.90) / 1.04; }
    let targetNet = 0;
    const normalizedPlan = (active.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    const normalizedSheet = (active.sheet || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    const isPlus = /(^|[^A-Z])PLUS([^A-Z]|$)/.test(normalizedPlan);
    const isUltra = /(^|[^A-Z])ULTRA([^A-Z]|$)/.test(normalizedPlan);
    const isNormal = /(^|[^A-Z])NORMAL([^A-Z]|$)/.test(normalizedPlan);
    // STOR: los tres planes comparten formulas, sin descuento previo de USD 46.
    // Incluye las hojas STOR y la hoja PESADOS CONTENEDOR.
    const isStor = normalizedSheet.startsWith('STOR') || normalizedSheet === 'PESADOS CONTENEDOR' || normalizedPlan.startsWith('STOR ');
    if (valid) {
        if (isFurgonetaProduct(active)) {
            targetNet = active.operation === 'Contenedor' ? netContenedor(total, 0) : netIndividual(total, 0);
        }
        else if (isStor) {
            targetNet = active.operation === 'Contenedor' ? netContenedor(total, 0) : netIndividual(total, 0);
        }
        else if (isNormal || isPlus || isUltra) {
            const discount = (isPlus || isUltra) ? 46 : 0;
            targetNet = active.operation === 'Contenedor' ? netContenedor(total, discount) : netIndividual(total, discount);
        }
        else {
            const ratio = active && active.examplePremium > 0 ? active.exampleNet / active.examplePremium : 0;
            targetNet = total * ratio;
        }
        targetNet = Math.max(0, targetNet);
    }
    // Las primas de Amparo Patrimonial y Cero Deducible son desgloses
    // de la prima neta total y no cargos adicionales.
    const amparoEnabled = (isAmparoPlus(active) || active.name === 'CROSS ULTRA' || active.category === 'Pesados') && active.coverages.some(c => c.code === '63');
    const ceroEnabled = ['CROSS ULTRA', 'STYLE ULTRA'].includes(active.name) && active.coverages.some(c => c.code === '64');
    const lucroEnabled = active.category === 'Pesados' && /ULTRA/i.test(active.name) && active.coverages.some(c => c.code === '07');
    const furgonetaApEnabled = isFurgonetaProduct(active) && active.coverages.some(c => c.code === '94');
    const amparoRate = Number(active.coverages.find(c => c.code === '63')?.rate ?? 0.3);
    const amparo = amparoEnabled && insured > 0 && amparoRate > 0 ? Math.round(insured * (amparoRate / 100) * 100) / 100 : 0;
    const furgonetaPassengers = furgonetaApEnabled ? furgonetaPassengerCount() : 0;
    const furgonetaApLimit = Math.max(0, furgonetaPassengers * 5000 - 10000);
    const furgonetaApPremium = furgonetaPassengers * 4.18;
    const ceroRate = Number(active.coverages.find(c => c.code === '64')?.rate ?? 1);
    const cero = ceroEnabled && insured > 0 ? Math.round(insured * (ceroRate / 100) * 100) / 100 : 0;
    const lucro = lucroEnabled ? Number(active.coverages.find(c => c.code === '07')?.premium ?? 200) : 0;
    const primaVehiculo = valid ? Math.max(0, targetNet - amparo - cero - lucro - (furgonetaApEnabled ? furgonetaApPremium : 0)) : 0;

return { valid, targetNet, amparoEnabled, ceroEnabled, lucroEnabled, furgonetaApEnabled, amparoRate, amparo, furgonetaPassengers, furgonetaApLimit, furgonetaApPremium, ceroRate, cero, lucro, primaVehiculo };}

function defaults(product, variant = 'base', passengers = product.operation === 'Contenedor' ? 11 : 17) {
 const copy = JSON.parse(JSON.stringify(product));
 if (isFurgonetaProduct(copy)) {
   const heavy = variant === 'heavy';
   const apLimit = Math.max(0, passengers * 5000 - 10000), apPremium = passengers * 4.18;
    const common = [
        { code: '01', name: 'Vehículo', note: '', limit: null, rate: null, premium: null },
        { code: '02', name: 'Responsabilidad Civil (Daños a terceros)', note: '', limit: 25000, rate: null, premium: null },
        { code: '03', name: 'Muerte Accidental por Ocupante (Chofer y Acompañante)', note: 'LÍMITE POR OCUPANTE $5.000,00', limit: 10000, rate: null, premium: null },
        { code: '04', name: 'Gastos de remolque', note: '', limit: 250, rate: null, premium: null }
    ];
    const lightRows = [...common,
        { code: '08', name: 'Asistencia Vehicular', note: 'RESPALDO T-ASISTE', limit: 0, rate: null, premium: null },
        { code: '11', name: 'Gastos judiciales', note: 'EN PROCESO PENAL', limit: 1000, rate: null, premium: null },
        { code: '38', name: 'Gastos Médicos por Accidente (Chofer y Acompañante)', note: 'LÍMITE POR OCUPANTE $2.000,00', limit: 4000, rate: null, premium: null },
        { code: '94', name: 'Otros Rubros', note: '', limit: apLimit, rate: null, premium: apPremium }
    ];
    const heavyRows = [...common.map(c => c.code === '04' ? { ...c, code: '12', name: 'Gastos de wincha' } : c),
        { code: '11', name: 'Gastos judiciales', note: 'EN PROCESO PENAL', limit: 1000, rate: null, premium: null },
        { code: '38', name: 'Gastos Médicos por Accidente (Chofer y Acompañante)', note: 'LÍMITE POR OCUPANTE $2.000,00', limit: 4000, rate: null, premium: null },
        { code: '94', name: 'Otros Rubros', note: '', limit: apLimit, rate: null, premium: apPremium }
    ];

   copy.coverages = heavy ? heavyRows : lightRows;
   const partial = copy.deductibles.find(d => d.name.toUpperCase().startsWith('PERDIDA PARCIAL'));
   if (partial) Object.assign(partial, { claimPct: 0.10, insuredPct: heavy ? 0.02 : 0.01, minimum: heavy ? 750 : 250 });
   const total = copy.deductibles.find(d => d.name.toUpperCase().startsWith('PERDIDA TOTAL'));
   if (total) Object.assign(total, { insuredPct: null, claimPct: 0.15, minimum: null });
   copy.textId = heavy ? '132' : '185';
 }
 return copy;
}

function parseNumber(value) {
  let text = String(value ?? '').trim().replace(/USD|\$|\s/gi, '');
  if (!/^-?\d+(?:[.,]\d+)*$/.test(text)) return NaN;
  if (text.includes(',') && text.includes('.')) {
    text = text.lastIndexOf(',') > text.lastIndexOf('.') ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '');
  } else if (text.includes(',')) text = text.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  const number = Number(text);
  return Number.isFinite(number) ? number : NaN;
}

function normalizeConfiguration(config, product) {
  if (!config || !Array.isArray(config.coverages) || !Array.isArray(config.deductibles)) throw new Error('El archivo no contiene coberturas y deducibles válidos.');
  if (!config.coverages.length || config.coverages.length > 100 || config.deductibles.length > 100) throw new Error('Se admiten de 1 a 100 coberturas y hasta 100 deducibles.');
  function text(value, limit, required = false) {
    if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) throw new Error('Revisa los nombres y las observaciones de los parámetros.');
    return value.trim();
  }
  function number(value, maximum = 1e12) {
    if (value == null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > maximum) throw new Error('Revisa los importes, tasas y porcentajes: hay un valor inválido o fuera de rango.');
    return value;
  }
  const codes = new Set();
  const coverages = config.coverages.map((coverage) => {
    const code = text(coverage.code, 3, true).padStart(2, '0');
    if (!/^\d{2,3}$/.test(code) || codes.has(code)) throw new Error('Los códigos de cobertura deben ser numéricos y no repetirse.');
    codes.add(code);
    return {
      code, name: text(coverage.name, 200, true), note: text(coverage.note ?? '', 2000),
      limit: number(coverage.limit), rate: number(coverage.rate, 100), premium: number(coverage.premium),
      included: coverage.included !== false, customNote: coverage.customNote === true,
    };
  });
  if (!codes.has('01')) throw new Error('La cobertura 01 – Vehículo es obligatoria.');
  for (const coverage of product?.coverages || []) {
    if (['63', '64', '07', '94'].includes(coverage.code) && !codes.has(coverage.code)) throw new Error(`No se puede eliminar la cobertura calculada ${coverage.code}.`);
  }
  const deductibles = config.deductibles.map((deductible) => ({
    name: text(deductible.name, 200, true), claimPct: number(deductible.claimPct, 1),
    insuredPct: number(deductible.insuredPct, 1), minimum: number(deductible.minimum), minHigh: number(deductible.minHigh),
  }));
  return { coverages, deductibles };
}

function variant(product, tonnage) { return isFurgonetaProduct(product) ? (tonnage === 'heavy' ? 'heavy' : 'light') : 'base'; }
function settingKey(product, tonnage) { const kind = variant(product, tonnage); return product.sheet + (kind === 'base' ? '' : `|${kind}`); }
window.ERPClosedProducts = Object.freeze({ calculate, defaults, isFurgonetaProduct, isAmparoPlus, parseNumber, normalizeConfiguration, variant, settingKey });
})();
