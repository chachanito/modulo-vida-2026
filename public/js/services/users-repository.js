(() => {
  'use strict';

  // La pantalla administra controles; este servicio administra sesión, datos y
  // transporte. Las dependencias se pueden sustituir sin acceder a la nube.
  class UsersRepository {
    constructor({ client = () => window.erpSupabase, config = () => window.ERP_SUPABASE_CONFIG,
      fetchImpl = (...args) => fetch(...args), timeoutMs = 15000 } = {}) {
      this.client = client;
      this.config = config;
      this.fetchImpl = fetchImpl;
      this.timeoutMs = timeoutMs;
    }

    async request(operation) {
      const controller = new AbortController();
      let timer;
      try {
        return await Promise.race([
          Promise.resolve().then(() => operation(controller.signal)),
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              reject(new Error('La operación excedió el tiempo de espera. Comprueba el listado antes de volver a guardar.'));
              controller.abort();
            }, this.timeoutMs);
          }),
        ]);
      } finally { clearTimeout(timer); }
    }

    async list() {
      const { data, error } = await this.request((signal) => {
        const query = this.client().from('profiles')
          .select('id,username,full_name,role,is_active,permissions,created_at')
          .order('created_at', { ascending: true });
        return typeof query.abortSignal === 'function' ? query.abortSignal(signal) : query;
      });
      if (error) throw new Error(error.message || 'No se pudieron consultar los usuarios.');
      if (!Array.isArray(data)) throw new Error('La respuesta del listado de usuarios no es válida.');
      return data;
    }

    normalize(payload) {
      const input = {
        action: payload.userId ? 'update' : 'create',
        userId: String(payload.userId || ''),
        username: String(payload.username || '').trim().toLowerCase(),
        fullName: String(payload.fullName || '').trim(),
        password: String(payload.password || ''),
        role: String(payload.role || 'consulta'),
        isActive: payload.isActive !== false,
        permissions: [...new Set(payload.permissions || [])],
      };
      if (!/^[a-z0-9._-]{3,32}$/.test(input.username)) throw new Error('El usuario debe tener entre 3 y 32 caracteres válidos.');
      if (!input.fullName || input.fullName.length > 100) throw new Error('Ingresa un nombre completo de hasta 100 caracteres.');
      if (!['administrador', 'editor', 'consulta'].includes(input.role)) throw new Error('El rol seleccionado no es válido.');
      if ((!input.userId || input.password) && input.password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
      if (input.permissions.some((id) => !Object.hasOwn(window.ERPModules.byId, id))) throw new Error('Se recibió un permiso no reconocido.');
      if (input.role !== 'administrador' && input.permissions.includes('parametrizar_productos_cerrados') && !input.permissions.includes('productos_cerrados')) {
        throw new Error('Para asignar Parametrización habilita también Productos cerrados.');
      }
      input.permissions = window.ERPModules.permissions
        .filter((entry) => input.role === 'administrador' || (!entry.adminOnly && input.permissions.includes(entry.id)))
        .map((entry) => entry.id);
      return input;
    }

    async save(payload) {
      const input = this.normalize(payload);
      const { data, error } = await this.request(() => this.client().auth.getSession());
      if (error || !data?.session?.access_token) throw new Error('La sesión venció. Cierra sesión e ingresa nuevamente.');
      const config = this.config();
      // No se reintentan escrituras: una respuesta perdida no implica que el
      // servidor haya descartado la creación de la cuenta.
      return this.request(async (signal) => {
        let response;
        try {
          response = await this.fetchImpl(`${config.url}/functions/v1/admin-users`, {
            method: 'POST', signal,
            headers: { apikey: config.publishableKey, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          });
        } catch {
          throw new Error('No se pudo conectar con Supabase. Revisa el listado antes de volver a guardar.');
        }
        let body;
        try { body = await response.json(); } catch { throw new Error(`Supabase devolvió una respuesta no válida (HTTP ${response.status}). Comprueba el listado.`); }
        if (!response.ok) throw new Error(body?.error || `Supabase respondió con HTTP ${response.status}.`);
        if (!body?.user) throw new Error('No se recibió la confirmación del usuario. Comprueba el listado.');
        return body.user;
      });
    }
  }

  window.ERPUsersRepository = UsersRepository;
})();
