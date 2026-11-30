(() => {
  "use strict";

  const form = document.getElementById("userForm");
  const tableBody = document.getElementById("usersTableBody");
  const formStatus = document.getElementById("userFormStatus");
  const listStatus = document.getElementById("usersListStatus");
  const total = document.getElementById("usersTotal");
  const active = document.getElementById("usersActive");
  const refresh = document.getElementById("refreshUsers");
  const cancel = document.getElementById("cancelEdit");
  const save = document.getElementById("saveUser");
  const title = document.getElementById("userFormTitle");
  const hint = document.getElementById("userFormHint");
  const passwordHint = document.getElementById("passwordHint");
  const repository = new window.ERPUsersRepository();
  const moduleNames = Object.fromEntries(window.ERPModules.permissions.map(({ id, label }) => [id, label]));
  const disabledInputs = new Map();
  let authRevision = 0;
  let users = [];
  let ready = false;
  let saving = false;

  function setStatus(element, text = "", type = "") {
    element.textContent = text;
    element.className = `users-status ${type ? `is-${type}` : ""}`.trim();
  }

  function setBusy(busy) {
    saving = busy;
    for (const input of form.querySelectorAll('input, select')) {
      if (busy) { disabledInputs.set(input, input.disabled); input.disabled = true; }
      else if (disabledInputs.has(input)) input.disabled = disabledInputs.get(input);
    }
    if (!busy) disabledInputs.clear();
    form.setAttribute("aria-busy", String(busy));
    save.disabled = busy;
    cancel.disabled = busy;
    refresh.disabled = busy;
    for (const button of tableBody.querySelectorAll("button")) button.disabled = busy;
    save.textContent = busy ? "Guardando…" : (form.elements.userId.value ? "Guardar cambios" : "Crear usuario");
  }

  function selectedPermissions() {
    return [...form.querySelectorAll('input[name="permissions"]:checked')].map((input) => input.value);
  }

  function syncRolePermissions() {
    const isAdmin = form.elements.role.value === "administrador";
    for (const input of form.querySelectorAll('input[name="permissions"]')) {
      if (isAdmin) input.checked = true;
      if (window.ERPModules.byId[input.value]?.adminOnly) {
        input.checked = isAdmin;
        input.disabled = true;
      }
    }
  }

  function resetForm() {
    form.reset();
    form.elements.userId.value = "";
    form.elements.username.disabled = false;
    form.elements.password.required = true;
    form.elements.isActive.checked = true;
    form.querySelector('[name="permissions"][value="cruce_datos"]').checked = true;
    syncRolePermissions();
    cancel.hidden = true;
    title.textContent = "Crear nuevo usuario";
    hint.textContent = "Registra una cuenta y define sus módulos disponibles.";
    passwordHint.textContent = "Mínimo 8 caracteres.";
    save.textContent = "Crear usuario";
    setStatus(formStatus);
  }

  function formatDate(value) {
    if (!value || Number.isNaN(new Date(value).getTime())) return "—";
    return new Intl.DateTimeFormat("es-EC", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
  }

  function renderUsers() {
    tableBody.replaceChildren();
    total.textContent = String(users.length);
    active.textContent = `${users.filter((user) => user.is_active).length} activos`;
    if (!users.length) {
      const row = tableBody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 5;
      cell.className = "users-empty";
      cell.textContent = "No hay usuarios registrados.";
      return;
    }

    for (const user of users) {
      const row = tableBody.insertRow();
      const username = row.insertCell();
      const role = row.insertCell();
      const permissions = row.insertCell();
      const state = row.insertCell();
      const action = row.insertCell();

      const accountName = document.createElement('strong');
      accountName.textContent = user.username;
      const fullName = document.createElement('small');
      fullName.textContent = user.full_name || 'Sin nombre';
      username.className = 'user-identity';
      username.title = `Creación: ${formatDate(user.created_at)}`;
      username.append(accountName, fullName);
      const roleBadge = document.createElement("span");
      roleBadge.className = `user-badge ${user.role === "administrador" ? "user-badge--admin" : ""}`.trim();
      roleBadge.textContent = user.role;
      role.appendChild(roleBadge);
      permissions.className = "user-permissions";
      const assigned = user.role === 'administrador'
        ? Object.values(moduleNames)
        : (user.permissions || []).map((key) => moduleNames[key] || key);
      if (assigned.length) {
        // La lista completa se despliega sin llenar cada fila de texto.
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = `${assigned.length} ${assigned.length === 1 ? 'acceso' : 'accesos'}`;
        const list = document.createElement('ul');
        for (const name of assigned) {
          const item = document.createElement('li');
          item.textContent = name;
          list.appendChild(item);
        }
        details.append(summary, list);
        permissions.appendChild(details);
      } else permissions.textContent = 'Sin módulos';
      state.className = `user-state ${user.is_active ? "" : "user-state--off"}`.trim();
      state.textContent = user.is_active ? "Activo" : "Inactivo";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "user-edit";
      edit.textContent = "Editar";
      edit.setAttribute('aria-label', `Editar usuario ${user.username}`);
      edit.addEventListener("click", () => editUser(user));
      action.appendChild(edit);
    }
  }

  function editUser(user) {
    if (saving) return;
    form.elements.userId.value = user.id;
    form.elements.username.value = user.username;
    form.elements.username.disabled = true;
    form.elements.fullName.value = user.full_name || "";
    form.elements.password.value = "";
    window.ERPPasswordVisibility.hide(form);
    form.elements.password.required = false;
    form.elements.role.value = user.role;
    form.elements.isActive.checked = user.is_active;
    for (const input of form.querySelectorAll('input[name="permissions"]')) {
      input.checked = (user.permissions || []).includes(input.value);
    }
    syncRolePermissions();
    title.textContent = `Editar usuario: ${user.username}`;
    hint.textContent = "Actualiza el rol, los módulos permitidos, el estado o la contraseña.";
    passwordHint.textContent = "Déjala vacía para conservar la contraseña actual.";
    cancel.hidden = false;
    save.textContent = "Guardar cambios";
    setStatus(formStatus);
    document.querySelector(".users-editor").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function loadUsers() {
    if (!ready) return;
    const revision = authRevision;
    setStatus(listStatus, "Consultando usuarios…");
    refresh.disabled = true;
    try {
      const data = await repository.list();
      if (revision !== authRevision) return;
      users = data;
      renderUsers();
      setStatus(listStatus);
    } catch {
      if (revision !== authRevision) return;
      setStatus(listStatus, "No se pudieron cargar los usuarios. Revisa la conexión e intenta actualizar.", "error");
    } finally {
      refresh.disabled = saving;
      for (const button of tableBody.querySelectorAll("button")) button.disabled = saving;
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving || !ready) return;
    const values = new FormData(form);
    const userId = String(form.elements.userId.value || "");
    const payload = {
      action: userId ? "update" : "create",
      userId,
      username: String(form.elements.username.value || "").trim().toLowerCase(),
      fullName: String(values.get("fullName") || "").trim(),
      password: String(values.get("password") || ""),
      role: String(values.get("role") || "consulta"),
      isActive: form.elements.isActive.checked,
      permissions: selectedPermissions(),
    };
    setBusy(true);
    setStatus(formStatus, userId ? "Actualizando usuario…" : "Creando usuario…");
    const revision = authRevision;
    let completed = false;
    try {
      await repository.save(payload);
      if (revision !== authRevision) return;
      completed = true;
      await loadUsers();
    } catch (error) {
      if (revision === authRevision) setStatus(formStatus, error.message, "error");
    } finally {
      setBusy(false);
    }
    if (completed && revision === authRevision) {
      resetForm();
      setStatus(formStatus, userId ? "Usuario actualizado correctamente." : "Usuario creado correctamente.", "success");
    }
  });

  form.elements.role.addEventListener("change", syncRolePermissions);
  // Marcar la accion habilita su modulo; quitar el modulo revoca la accion.
  form.addEventListener('change', (event) => {
    const target = event.target;
    if (target.name !== 'permissions') return;
    const parent = form.querySelector('[name="permissions"][value="productos_cerrados"]');
    const child = form.querySelector('[name="permissions"][value="parametrizar_productos_cerrados"]');
    if (target === child && child.checked) parent.checked = true;
    if (target === parent && !parent.checked) child.checked = false;
  });
  refresh.addEventListener("click", loadUsers);
  cancel.addEventListener("click", resetForm);
  window.addEventListener("erp:auth-ready", (event) => {
    authRevision++;
    ready = event.detail?.profile?.role === "administrador";
    if (ready) loadUsers();
    else {
      users = [];
      tableBody.replaceChildren();
      total.textContent = "0";
      active.textContent = "0 activos";
      form.elements.password.value = "";
      setStatus(listStatus);
    }
  });
  if (window.ERP_CURRENT_PROFILE?.role === "administrador") {
    ready = true;
    loadUsers();
  }
  syncRolePermissions();
})();

