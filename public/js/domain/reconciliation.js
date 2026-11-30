(() => {
  'use strict';
  // Motor puro: recibe filas y parametros; devuelve resultados y estadisticas.
  // Los importes de las filas se mantienen en centavos durante toda la operacion.
  function cmpAge(a, b) {
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
    return 0;
  }

  // Compatibilidad con la fórmula del Excel: diez dígitos y módulo 10.
  // El tercer dígito 6 es válido aquí; no se acredita la existencia del documento.
  function validCI(s) {
    if (!/^\d{10}$/.test(s)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      let n = Number(s[i]) * (i % 2 ? 1 : 2);
      sum += n > 9 ? n - 9 : n;
    }
    return (10 - (sum % 10)) % 10 === Number(s[9]);
  }

  function age(b, c) {
    if (!/^\d{4}-\d\d-\d\d$/.test(b)) return null;
    let [y, m, d] = b.split("-").map(Number),
      [cy, cm, cd] = c.split("-").map(Number);
    let birth = new Date(Date.UTC(y, m - 1, d));
    if (
      birth.getUTCFullYear() !== y ||
      birth.getUTCMonth() !== m - 1 ||
      birth.getUTCDate() !== d ||
      b > c
    )
      return null;
    let yy = cy - y,
      mm = cm - m,
      dd = cd - d;
    if (dd < 0) {
      mm--;
      dd += new Date(Date.UTC(cy, cm - 1, 0)).getUTCDate();
    }
    if (mm < 0) {
      yy--;
      mm += 12;
    }
    return [yy, mm, dd];
  }

  function observacionBreve(decision, obs, errors, req) {
    if (decision === "APTO PARA CARGA") return "OK SIN NOVEDADES";
    if (decision === "SUPERA LA EDAD MÁXIMA DE INGRESO")
      return "SUPERA LA EDAD MÁXIMA DE INGRESO";
    if (decision === "NO PERMITE INGRESOS NUEVOS")
      return "NO PERMITE INGRESOS NUEVOS";
    if (decision === "SUPERA EL LÍMITE DE CRÉDITO") {
      const etiquetas = obs
        .filter((x) => x.startsWith("APLICA LÍMITE ESPECIAL POR EDAD - "))
        .map((x) => x.slice("APLICA LÍMITE ESPECIAL POR EDAD - ".length).trim())
        .filter(Boolean);
      return etiquetas.length
        ? [...new Set(etiquetas)].join(" | ")
        : "SUPERA EL LÍMITE DE CRÉDITO";
    }
    if (decision === "OTRAS VALIDACIONES / REVISAR")
      return [...new Set(errors)].join(" | ") || "REVISAR DATOS";
    if (decision === "PENDIENTE DE REQUISITOS")
      return (
        [...new Set(req.filter(Boolean))].join(" | ") || "PENDIENTE DE REQUISITOS"
      );
    return (
      [...new Set([...errors, ...req].filter(Boolean))].join(" | ") ||
      "OK SIN NOVEDADES"
    );
  }

  function requisitosParaMostrar(p, global, old, isNew, variation, ageParts) {
    if (!isNew && variation !== "AUMENTO") return [];
    const out = [];
    for (const r of p.guarantees) {
      const lo = Math.round(r.from * 100),
        hi = Math.round(r.to * 100);
      if (global > hi && global >= lo && (isNew || old < lo) && r.obs.trim())
        out.push(r.obs.trim());
    }
    if (ageParts)
      for (const r of p.combined) {
        const lo = Math.round(r.amountFrom * 100),
          hi = Math.round(r.amountTo * 100);
        if (
          global > hi &&
          global >= lo &&
          (isNew || old < lo) &&
          cmpAge(ageParts, [r.fromY, r.fromM, r.fromD]) >= 0 &&
          cmpAge(ageParts, [r.toY, r.toM, r.toD]) <= 0 &&
          r.obs.trim()
        )
          out.push(r.obs.trim());
      }
    return [...new Set(out)];
  }

  function sumMap(rows) {
    let m = new Map();
    for (let r of rows) m.set(r.ci, (m.get(r.ci) || 0) + r.monto);
    return m;
  }
  function reconcile(actual, previous, parameters) {
    let p = parameters,
      a = sumMap(actual),
      b = sumMap(previous);
    const results = actual.map((x) => {
      let n = a.get(x.ci),
        old = b.get(x.ci) || 0,
        isNew = !b.has(x.ci),
        diff = n - old,
        variation = isNew
          ? "NUEVO"
          : diff > 0
            ? "AUMENTO"
            : diff < 0
              ? "DISMINUCIÓN"
              : "SIN VARIACIÓN",
        ap = age(x.fecha, p.corte),
        errors = [],
        req = [],
        obs = [isNew ? "INGRESO NUEVO" : "PERMANENCIA", variation],
        limit = Math.round(p.limite * 100);
      if (isNew && !p.allowNewEntries) errors.push("NO PERMITE INGRESOS NUEVOS");
      if (!validCI(x.ci)) errors.push("CÉDULA INVÁLIDA");
      if (!ap) errors.push("FECHA DE NACIMIENTO INVÁLIDA");
      else {
        if (cmpAge(ap, [p.min, p.minMes, p.minDia]) < 0)
          errors.push("NO CUMPLE EDAD MÍNIMA");
        if (
          isNew &&
          p.allowNewEntries &&
          cmpAge(ap, [p.maxNuevo, p.maxNuevoMes, p.maxNuevoDia]) > 0
        )
          errors.push("SUPERA EDAD MÁXIMA DE INGRESO");
        if (!isNew && cmpAge(ap, [p.maxPerm, p.maxPermMes, p.maxPermDia]) > 0)
          errors.push("SUPERA EDAD MÁXIMA DE PERMANENCIA");
        for (let r of p.age)
          if (
            cmpAge(ap, [r.fromY, r.fromM, r.fromD]) >= 0 &&
            cmpAge(ap, [r.toY, r.toM, r.toD]) <= 0
          ) {
            limit = Math.min(limit, Math.round(r.limit * 100));
            obs.push(
              "APLICA LÍMITE ESPECIAL POR EDAD" + (r.obs ? " - " + r.obs : ""),
            );
          }
      }
      if (n > limit) errors.push("SUPERA EL LÍMITE DE CRÉDITO");
      if (n < 0) errors.push("MONTO NEGATIVO");
      if (isNew || diff > 0) {
        for (let r of p.guarantees) {
          let lo = Math.round(r.from * 100),
            hi = Math.round(r.to * 100);
          if (n >= lo && n <= hi && (isNew || !(old >= lo && old <= hi)))
            req.push(r.obs.trim());
        }
        if (ap)
          for (let r of p.combined) {
            let minAge = [r.fromY, r.fromM, r.fromD],
              maxAge = [r.toY, r.toM, r.toD],
              lo = Math.round(r.amountFrom * 100),
              hi = Math.round(r.amountTo * 100);
            if (
              cmpAge(ap, minAge) >= 0 &&
              cmpAge(ap, maxAge) <= 0 &&
              n >= lo &&
              n <= hi &&
              (isNew || !(old >= lo && old <= hi))
            )
              req.push(r.obs.trim());
          } /* V14: regla adicional independiente, exclusivamente para ingreso NUEVO. */
        if (
          isNew &&
          p.allowNewEntries &&
          ap &&
          p.newOnly.enabled &&
          cmpAge(ap, [p.newOnly.fromY, p.newOnly.fromM, p.newOnly.fromD]) >= 0 &&
          cmpAge(ap, [p.newOnly.toY, p.newOnly.toM, p.newOnly.toD]) <= 0 &&
          n >= Math.round(p.newOnly.amountFrom * 100)
        )
          req.push(p.newOnly.obs);
        if (req.length === 0)
          obs.push(
            "SIN NUEVOS REQUISITOS POR AUMENTO / YA EXIGIDOS EN MES ANTERIOR",
          );
      } else obs.push("SIN NUEVAS GARANTÍAS");
      obs.push(...errors, ...req);
      /* V13: prioridad de exclusion por edad maxima de ingreso antes de limite de credito. No altera observaciones ni calculos. */ let decision =
        errors.includes("NO PERMITE INGRESOS NUEVOS")
          ? "NO PERMITE INGRESOS NUEVOS"
          : errors.includes("SUPERA EDAD MÁXIMA DE INGRESO")
            ? "SUPERA LA EDAD MÁXIMA DE INGRESO"
            : errors.includes("SUPERA EL LÍMITE DE CRÉDITO")
              ? "SUPERA EL LÍMITE DE CRÉDITO"
              : errors.length
                ? "OTRAS VALIDACIONES / REVISAR"
                : req.length
                  ? "PENDIENTE DE REQUISITOS"
                  : "APTO PARA CARGA";
      return {
        ...x,
        global: n,
        old,
        diff,
        estado: isNew ? "INGRESO NUEVO" : "PERMANENCIA",
        variation,
        edad: ap
          ? `${ap[0]} años, ${ap[1]} meses, ${ap[2]} días`
          : "SIN FECHA VÁLIDA",
        ciEstado: validCI(x.ci) ? "CORRECTO" : "INCORRECTO",
        /* V22: obsDetalle conserva todas las causas para filtros; obs solo contiene la observación breve. */ obsDetalle:
          [...new Set(obs)].join(" | "),
        obs: observacionBreve(decision, obs, errors, req),
        limiteSugerido: limit,
        requisitosSoloReporte: [
          ...new Set([
            ...req,
            ...requisitosParaMostrar(p, n, old, isNew, variation, ap),
          ]),
        ],
        decision,
      };
    });
    const previousNames = new Map();
    for (const row of previous) if (!previousNames.has(row.ci)) previousNames.set(row.ci, row.nombre || '');
    const missing = [...b]
      .filter(([ci]) => !a.has(ci))
      .map(([ci, monto]) => ({
        ci,
        monto,
        nombre: previousNames.get(ci) || "",
      }))
      .sort((x, y) => x.ci.localeCompare(y.ci));
    let totalA = actual.reduce((s, x) => s + x.monto, 0),
      totalB = previous.reduce((s, x) => s + x.monto, 0),
      ingresos = 0,
      aumentos = 0,
      disminuciones = 0,
      salidas = missing.reduce((s, x) => s + x.monto, 0);
    for (let [id, n] of a) {
      let old = b.get(id) || 0;
      if (!b.has(id)) ingresos += n;
      else if (n > old) aumentos += n - old;
      else if (n < old) disminuciones += old - n;
    }
    let exportTotal = results.reduce((s, x) => s + x.monto, 0);
    let decisions = {};
    for (let r of results)
      decisions[r.decision] = (decisions[r.decision] || 0) + 1;
    const stats = {
      totalA,
      totalB,
      variacion: totalA - totalB,
      ingresos,
      aumentos,
      disminuciones,
      salidas,
      explicado: ingresos + aumentos - disminuciones - salidas,
      cuadre: totalA - totalB - (ingresos + aumentos - disminuciones - salidas),
      exportTotal,
      regActual: actual.length,
      regAnterior: previous.length,
      cedActual: a.size,
      cedAnterior: b.size,
      nuevas: [...a.keys()].filter((id) => !b.has(id)).length,
      permanencias: [...a.keys()].filter((id) => b.has(id)).length,
      soloAnterior: missing.length,
      duplicadosA: actual.length - a.size,
      duplicadosB: previous.length - b.size,
      decisions,
    };
    return { results, missing, stats };
  }

  window.ERPReconciliation = Object.freeze({ reconcile, cmpAge, validCI, age });
})();
