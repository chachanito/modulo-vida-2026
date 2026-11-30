(() => {
  'use strict';

  // Registro compartido por autenticación, navegación y gestión de usuarios.
  // Los permisos efectivos se siguen verificando en Supabase mediante RLS.
  const definitions = [
    { "id": "justificador", "label": "Justificador", "route": "index.html" },
    { "id": "cruce_datos", "label": "Cruce de datos", "route": "cruce-datos.html" },
    { "id": "cotizador_rc", "label": "Cotizador RC", "route": "cotizador.html" },
    { "id": "productos_cerrados", "label": "Productos cerrados", "route": "cotizador-productos-cerrados.html" },
    { "id": "macro_pesados", "label": "Macro pesados", "route": "macro-pesados.html" },
    { "id": "usuarios", "label": "Gestión de usuarios", "route": "usuarios.html", "adminOnly": true }
  ];
  const modules = Object.freeze(definitions.map((entry) => Object.freeze(entry)));
  // Una accion puede depender de un modulo sin crear otra pagina de navegacion.
  const permissions = Object.freeze([...modules, Object.freeze({
    id: 'parametrizar_productos_cerrados', label: 'Parametrización de Productos cerrados',
    parent: 'productos_cerrados'
  })]);
  const byId = Object.freeze(Object.fromEntries(permissions.map((entry) => [entry.id, entry])));
  const byRoute = Object.freeze(Object.fromEntries(modules.map((entry) => [entry.route, entry])));

  function forRoute(route) {
    const file = String(route || '').split(/[?#]/)[0].split('/').pop().toLowerCase() || 'index.html';
    return Object.hasOwn(byRoute, file) ? byRoute[file] : null;
  }

  function canAccess(profile, permission) {
    if (!profile || profile.is_active === false || !Object.hasOwn(byId, permission)) return false;
    if (profile.role === 'administrador') return true;
    const entry = byId[permission];
    return !entry.adminOnly && Array.isArray(profile.permissions) && profile.permissions.includes(permission) &&
      (!entry.parent || profile.permissions.includes(entry.parent));
  }

  window.ERPModules = Object.freeze({ modules, permissions, byId, forRoute, canAccess });
})();
