(() => {
  'use strict';
  let panel;
  function clear() { panel?.remove(); panel = null; }
  async function ensure(client, { isCurrent, onVerified }) {
    const { data: assurance, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!isCurrent()) return false;
    if (error) throw Error('No se pudo comprobar el segundo factor.');
    clear();
    if (assurance?.currentLevel === 'aal2') return true;
    const { data: factors, error: factorsError } = await client.auth.mfa.listFactors();
    if (!isCurrent()) return false;
    if (factorsError) throw Error('No se pudieron comprobar los factores de seguridad.');
    let factorId = factors.totp?.find(factor => factor.status === 'verified')?.id;
    panel = document.createElement('section');
    panel.className = 'auth-mfa';
    panel.setAttribute('aria-label', 'Verificación en dos pasos');
    const title = document.createElement('h2');
    title.textContent = 'Verificación en dos pasos';
    const hint = document.createElement('p');
    hint.textContent = factorId ? 'Ingresa el código de tu aplicación de autenticación.' : 'Para proteger tu cuenta administrativa, vincula una aplicación como Google Authenticator o Microsoft Authenticator.';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const form = document.createElement('form');
    form.className = 'auth-form';
    const label = document.createElement('label');
    label.textContent = 'Código de 6 dígitos';
    const input = document.createElement('input');
    Object.assign(input, { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxLength: 6, required: true });
    label.append(input);
    const verify = document.createElement('button');
    verify.type = 'submit'; verify.className = 'auth-submit'; verify.textContent = 'Verificar';
    form.append(label, verify); form.hidden = !factorId;
    const enroll = document.createElement('button');
    enroll.type = 'button'; enroll.className = 'auth-submit'; enroll.textContent = 'Vincular autenticador'; enroll.hidden = !!factorId;
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.textContent = 'Cerrar sesión';
    cancel.addEventListener('click', async () => {
      cancel.disabled = true;
      try {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw error;
      } catch { status.textContent = 'No se pudo cerrar la sesión. Inténtalo nuevamente.'; cancel.disabled = false; }
    });
    enroll.addEventListener('click', async () => {
      enroll.disabled = true;
      try {
        // Remove only this account's unfinished ERP enrollments before retrying.
        for (const factor of factors.all || factors.totp || []) {
          if (factor.factor_type === 'totp' && factor.status === 'unverified' && factor.friendly_name?.startsWith('ERP Emisión')) {
            const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
            if (error) throw error;
          }
        }
        const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'ERP Emisión ' + Date.now() });
        if (!isCurrent()) return;
        if (error) throw error;
        factorId = data.id;
        const qr = document.createElement('img');
        qr.className = 'auth-mfa__qr'; qr.alt = 'Código QR para vincular tu autenticador';
        // Render the provider's SVG as an image, never as executable HTML.
        qr.src = data.totp.qr_code.startsWith('data:image/') ? data.totp.qr_code : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data.totp.qr_code);
        form.before(qr);
        hint.textContent = 'Escanea el QR con tu autenticador e ingresa el código que genere. No compartas este QR.';
        enroll.hidden = true; form.hidden = false; input.focus();
      } catch { status.textContent = 'No se pudo vincular el autenticador. Inténtalo nuevamente.'; enroll.disabled = false; }
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!factorId || !/^[0-9]{6}$/.test(input.value) || verify.disabled) return;
      verify.disabled = true; status.textContent = 'Verificando…';
      try {
        const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code: input.value });
        input.value = '';
        if (error) throw error;
        if (isCurrent()) { clear(); await onVerified(); }
      } catch { if (isCurrent()) status.textContent = 'No se pudo verificar el código. Revisa la hora de tu teléfono e inténtalo nuevamente.'; }
      finally { verify.disabled = false; }
    });
    panel.append(title, hint, enroll, form, status, cancel);
    document.getElementById('authLoginForm').after(panel);
    document.getElementById('authLoginForm').hidden = true;
    document.documentElement.classList.remove('auth-validating');
    if (factorId) input.focus();
    return false;
  }
  window.ERPAdminMfa = Object.freeze({ ensure, clear });
})();
