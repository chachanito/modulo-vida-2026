(() => {
  "use strict";

  const registry = window.ERPModules;
  const modules = registry.byId;

  function ensureAuthInterface() {
    if (!document.getElementById("authGate")) {
      document.body.insertAdjacentHTML(
        "afterbegin",
        `<section class="auth-gate" id="authGate" aria-labelledby="authTitle">
          <div class="auth-shell">
            <div class="auth-intro">
              <span class="auth-kicker">ERP EMISIÓN</span>
              <h1 id="authTitle">Acceso seguro</h1>
              <p>Ingresa con tu usuario autorizado. El sistema validará tu rol y los módulos asignados.</p>
              <div class="auth-features" aria-label="Características del sistema">
                <div><strong>Identidad</strong><span>Credenciales individuales</span></div>
                <div><strong>Permisos</strong><span>Acceso por módulo</span></div>
                <div><strong>Control</strong><span>Cuentas activas y auditables</span></div>
              </div>
            </div>
            <div class="auth-card">
              <span class="auth-kicker auth-kicker--secure">ACCESO SEGURO</span>
              <h2>Iniciar sesión</h2>
              <p class="auth-card__intro">Usa tus credenciales del ERP.</p>
              <div class="auth-setup" id="authSetup" hidden>La conexión con Supabase no está configurada correctamente.</div>
              <form class="auth-form" id="authLoginForm">
                <label><span>Nombre de usuario</span><span class="auth-input">
                  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9a8 8 0 0 1 16 0H4Z" /></svg>
                  <input name="username" type="text" autocomplete="username" placeholder="usuario" minlength="3" maxlength="36" required />
                </span></label>
                <label><span>Contraseña</span><span class="auth-input">
                  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v8H4v-8a2 2 0 0 1 2-2h1Zm3 0h4V8a2 2 0 1 0-4 0v2Z" /></svg>
                  <input name="password" type="password" autocomplete="current-password" minlength="8" required />
                </span></label>
                <button class="auth-submit" type="submit">Entrar</button>
              </form>
              <p class="auth-message" id="authMessage" role="status"></p>
              <small class="auth-restricted">© 2026 ERP Emisión · Acceso restringido.</small>
            </div>
          </div>
        </section>`,
      );
    }

    if (!document.getElementById("authUser")) {
      const session = document.createElement("div");
      session.className = "auth-user auth-user--floating";
      session.id = "authUser";
      session.hidden = true;
      session.innerHTML = `<span id="authUserName"></span><span class="auth-user__role" id="authUserRole"></span><button class="auth-user__logout" id="authLogout" type="button">Cerrar sesión</button>`;
      document.body.appendChild(session);
    }
  }

  ensureAuthInterface();

  // Se comparte entre el acceso de cada modulo y el formulario de Usuarios.
  const passwordControls = new Map();
  function hidePasswords(container = document) {
    for (const [input, update] of passwordControls) {
      if (container === document || container.contains(input)) update(false);
    }
  }
  window.ERPPasswordVisibility = Object.freeze({ hide: hidePasswords });
  for (const input of document.querySelectorAll('input[type="password"]')) {
    const wrapper = document.createElement('span');
    wrapper.className = 'password-field';
    input.before(wrapper);
    wrapper.appendChild(input);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'password-toggle';
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="password-toggle__slash" d="m3 3 18 18"/></svg>';
    const update = visible => {
      input.type = visible ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(visible));
      button.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
      button.title = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
    };
    passwordControls.set(input, update);
    update(false);
    button.addEventListener('click', () => {
      if (input.disabled) return;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      update(input.type === 'password');
      input.focus({ preventScroll: true });
      if (start !== null && end !== null) input.setSelectionRange(start, end);
    });
    input.form?.addEventListener('reset', () => update(false));
    wrapper.appendChild(button);
  }

  const config = window.ERP_SUPABASE_CONFIG || {};
  const gate = document.getElementById("authGate");
  const loginForm = document.getElementById("authLoginForm");
  const message = document.getElementById("authMessage");
  const setup = document.getElementById("authSetup");
  const userBox = document.getElementById("authUser");
  const userName = document.getElementById("authUserName");
  const userRole = document.getElementById("authUserRole");
  const logout = document.getElementById("authLogout");

  const hasValidConfig =
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.url || "") &&
    (/^sb_publishable_/i.test(config.publishableKey || "") ||
      /^eyJ[A-Za-z0-9_-]+\./.test(config.publishableKey || ""));

  function showMessage(text, type = "") {
    message.textContent = text;
    message.className = `auth-message ${type}`.trim();
  }

  function setBusy(form, busy) {
    for (const element of form.elements) element.disabled = busy;
  }

  function usernameEmail(username) {
    const normalized = String(username || "")
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/[\s\u200B-\u200D\uFEFF]/g, "");
    // La interfaz identifica al usuario por su nombre. Se ignora cualquier
    // sufijo escrito y se genera el correo interno exigido por Supabase Auth.
    const match = normalized.match(/^([a-z0-9._-]{3,32})/);
    if (!match) return "";
    return `${match[1]}@erp.invalid`;
  }

  function lockApplication() {
    hidePasswords();
    // Un perfil de una sesion anterior nunca debe habilitar servicios al volver
    // a validar permisos, cerrar sesion o cambiar de cuenta.
    window.ERP_CURRENT_PROFILE = null;
    document.documentElement.classList.add("auth-pending");
    gate.hidden = false;
    userBox.hidden = true;
    delete document.body.dataset.userRole;
  }

  function showLogin(text = "", type = "") {
    lockApplication();
    document.documentElement.classList.remove("auth-validating");
    setup.hidden = true;
    setup.replaceChildren();
    loginForm.hidden = false;
    showMessage(text, type);
  }

  function firstAllowedModule(profile) {
    const module = registry.modules.find((entry) => registry.canAccess(profile, entry.id));
    return module?.route || "";
  }

  function canOpenCurrentModule(profile) {
    const requiredRole = document.body.dataset.requiredRole;
    const requiredPermission = document.body.dataset.requiredPermission;
    if (requiredRole && profile.role !== requiredRole) return false;
    return registry.canAccess(profile, requiredPermission);
  }

  function showRestrictedAccess(profile) {
    const destination = firstAllowedModule(profile);
    const currentFile = location.pathname.split("/").pop().toLowerCase() || "index.html";
    if (destination && destination.toLowerCase() !== currentFile) {
      location.replace(destination);
      return;
    }

    lockApplication();
    document.documentElement.classList.remove("auth-validating");
    loginForm.hidden = true;
    setup.hidden = false;
    setup.replaceChildren();

    const title = document.createElement("strong");
    title.textContent = `Sesión activa: ${profile.username || profile.full_name || "usuario"}`;
    const detail = document.createElement("span");
    const required = modules[document.body.dataset.requiredPermission];
    detail.textContent = required
      ? `Tu cuenta no tiene asignado el permiso ${required.label}.`
      : "Tu cuenta no tiene acceso a esta sección.";
    const actions = document.createElement("div");
    actions.className = "auth-access-actions";
    if (destination) {
      const modulesLink = document.createElement("a");
      modulesLink.href = destination;
      modulesLink.textContent = "Ir a mis módulos";
      modulesLink.className = "auth-access-link";
      actions.appendChild(modulesLink);
    }

    const switchUser = document.createElement("button");
    switchUser.type = "button";
    switchUser.className = "auth-access-switch";
    switchUser.textContent = "Cerrar sesión e ingresar con otra cuenta";
    switchUser.addEventListener("click", async () => {
      switchUser.disabled = true;
      showMessage("Cerrando sesión...");
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) {
        switchUser.disabled = false;
        showMessage(`No se pudo cerrar la sesión. ${error.message}`, "bad");
        return;
      }
      loginForm.reset();
      showLogin("Sesión cerrada. Ingresa con la cuenta que deseas utilizar.", "good");
      loginForm.elements.username.focus();
    });
    actions.appendChild(switchUser);
    setup.append(title, detail, actions);
    showMessage("Tu sesión está activa, pero no tiene el permiso requerido.", "bad");
  }

  function unlockApplication(profile) {
    window.ERP_CURRENT_PROFILE = profile;
    document.body.dataset.userRole = profile.role;
    userName.textContent = profile.full_name || profile.username || profile.email;
    userRole.textContent = profile.role;
    userBox.hidden = false;
    gate.hidden = true;
    document.documentElement.classList.remove("auth-pending");
    document.documentElement.classList.remove("auth-validating");
    window.dispatchEvent(
      new CustomEvent("erp:auth-ready", { detail: { profile } }),
    );
  }

  lockApplication();

  if (!hasValidConfig || !window.supabase?.createClient) {
    document.documentElement.classList.remove("auth-validating");
    setup.hidden = false;
    loginForm.hidden = true;
    showMessage(
      !hasValidConfig
        ? "Falta configurar la clave publicable de Supabase."
        : "No se pudo cargar la biblioteca de Supabase.",
      "bad",
    );
    return;
  }

  const client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  window.erpSupabase = client;
  let sessionRevision = 0;
  let sessionUserId = null;

  async function openSession(session) {
    const revision = ++sessionRevision;
    lockApplication();
    const nextUserId = session?.user?.id || null;
    if (sessionUserId && sessionUserId !== nextUserId) {
      window.ERPPrivateStorage?.clearSession();
      sessionUserId = nextUserId;
      // Reload clears documents, results and catalog objects from the old account.
      // Auth state is already saved by the SDK before this event is dispatched.
      if (window.location?.reload) { window.location.reload(); return; }
    }
    sessionUserId = nextUserId;
    if (!session?.user) {
      window.ERPAdminMfa?.clear();
      window.ERP_CURRENT_PROFILE = null;
      window.dispatchEvent(
        new CustomEvent("erp:auth-ready", { detail: { profile: null } }),
      );
      showLogin();
      return;
    }

    showMessage("Validando permisos...");
    try {
      const { data: profile, error } = await client
        .from("profiles")
        .select("id,email,username,full_name,role,is_active,permissions")
        .eq("id", session.user.id)
        .single();

      // Una consulta lenta no puede reabrir la cuenta que acaba de cerrar sesion.
      if (revision !== sessionRevision) return;

      if (error) {
        lockApplication();
        document.documentElement.classList.remove("auth-validating");
        showMessage(
          'No se pudo validar tu acceso. Contacta al administrador si el problema continúa.',
          "bad",
        );
        return;
      }

      if (!profile.is_active) {
        await client.auth.signOut();
        lockApplication();
        showMessage("Esta cuenta está desactivada. Contacta al administrador.", "bad");
        return;
      }

      if (profile.role === 'administrador') {
        if (!window.ERPAdminMfa) throw Error('Segundo factor no disponible.');
        const verified = await window.ERPAdminMfa.ensure(client, {
          isCurrent: () => revision === sessionRevision,
          onVerified: async () => {
            const { data, error } = await client.auth.getSession();
            if (error) throw error;
            await openSession(data.session);
          },
        });
        if (!verified || revision !== sessionRevision) return;
      }

      if (!canOpenCurrentModule(profile)) {
        showRestrictedAccess(profile);
        return;
      }

      showMessage("");
      unlockApplication(profile);
    } catch {
      if (revision !== sessionRevision) return;
      document.documentElement.classList.remove("auth-validating");
      showMessage("No se pudo validar la sesión. Revisa tu conexión e intenta nuevamente.", "bad");
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = new FormData(loginForm);
    setBusy(loginForm, true);
    showMessage("Iniciando sesión...");

    const email = usernameEmail(values.get("username"));
    if (!email) {
      showMessage(
          "Escribe un usuario válido; por ejemplo, admin.",
        "bad",
      );
      setBusy(loginForm, false);
      return;
    }
    try {
      const { error } = await client.auth.signInWithPassword({
        email,
        password: String(values.get("password") || ""),
      });

      if (error) showMessage("Usuario o contraseña incorrectos.", "bad");
    } catch {
      showMessage("No se pudo iniciar sesión. Revisa tu conexión e intenta nuevamente.", "bad");
    } finally {
      setBusy(loginForm, false);
    }
  });

  logout.addEventListener("click", async () => {
    logout.disabled = true;
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) showMessage(error.message, "bad");
    } catch {
      showMessage("No se pudo cerrar la sesión. Revisa tu conexión e intenta nuevamente.", "bad");
    } finally {
      logout.disabled = false;
    }
  });

  client.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION") return;
    window.setTimeout(() => openSession(session), 0);
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error) {
      showMessage(error.message, "bad");
      return;
    }
    return openSession(data.session);
  }).catch(() => {
    document.documentElement.classList.remove("auth-validating");
    showMessage("No se pudo recuperar la sesión. Revisa tu conexión e intenta nuevamente.", "bad");
  });
})();

