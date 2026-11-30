(() => {
  'use strict';
  const columns = 'id,product_id,variant,configuration,revision,updated_at';
  const conflict = 'Otra persona modificó estos parámetros. Actualiza la configuración y revisa tus cambios antes de guardar.';

  class ProductParametersRepository {
    constructor({ client = () => window.erpSupabase, profile = () => window.ERP_CURRENT_PROFILE, timeoutMs = 15000 } = {}) {
      this.client = client;
      this.profile = profile;
      this.timeoutMs = timeoutMs;
    }

    async request(build) {
      const controller = new AbortController();
      let timer;
      try {
        const query = build(this.client());
        return await Promise.race([
          typeof query.abortSignal === 'function' ? query.abortSignal(controller.signal) : query,
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              reject(new Error('No se recibió confirmación. Actualiza los parámetros antes de volver a guardar.'));
              controller.abort();
            }, this.timeoutMs);
          }),
        ]);
      } finally { clearTimeout(timer); }
    }

    assertWritable(product) {
      const profile = this.profile();
      if (!window.ERPModules.canAccess(profile, 'parametrizar_productos_cerrados')) throw new Error('No tienes permiso de Parametrización de Productos cerrados.');
      if (!product.databaseId || !this.client()) throw new Error('Carga primero el catálogo compartido para guardar parámetros.');
    }

    async load(products) {
      const ids = products.map((product) => product.databaseId).filter(Boolean);
      if (!this.client() || !this.profile() || !ids.length) throw new Error('El catálogo compartido no está disponible. Puedes cotizar con las condiciones de respaldo.');
      const { data, error } = await this.request((client) => client.from('catalog_product_settings').select(columns).in('product_id', ids));
      if (error) throw new Error('No se pudieron cargar los parámetros compartidos. Revisa la conexión y la configuración del módulo.');
      if (!Array.isArray(data)) throw new Error('La respuesta de parámetros compartidos no es válida.');
      const byId = new Map(products.map((product) => [product.databaseId, product]));
      const result = new Map();
      for (const row of data) {
        const product = byId.get(row.product_id);
        if (!product || !['base', 'light', 'heavy'].includes(row.variant) || !row.id || !Number.isInteger(row.revision) || row.revision < 1) throw new Error('Los parámetros compartidos contienen un registro inválido.');
        if (window.ERPClosedProducts.variant(product, row.variant) !== row.variant) throw new Error('La clasificación de parámetros no corresponde al producto.');
        const defaults = window.ERPClosedProducts.defaults(product, row.variant);
        const configuration = window.ERPClosedProducts.normalizeConfiguration(row.configuration, defaults);
        const key = window.ERPClosedProducts.settingKey(product, row.variant);
        if (result.has(key)) throw new Error('El producto tiene parámetros compartidos duplicados.');
        result.set(key, { ...row, configuration });
      }
      return result;
    }

    async save(product, variant, configuration, previous = null) {
      this.assertWritable(product);
      if (window.ERPClosedProducts.variant(product, variant) !== variant) throw new Error('La clasificación no corresponde al producto.');
      const normalized = window.ERPClosedProducts.normalizeConfiguration(configuration, window.ERPClosedProducts.defaults(product, variant));
      const { data, error } = await this.request((client) => {
        const table = client.from('catalog_product_settings');
        // Se compara identidad y revisión; una escritura atrasada nunca pisa una
        // configuración más reciente. No se reintentan escrituras automáticamente.
        const query = previous
          ? table.update({ configuration: normalized }).eq('id', previous.id).eq('revision', previous.revision).eq('product_id', product.databaseId).eq('variant', variant)
          : table.insert({ product_id: product.databaseId, variant, configuration: normalized });
        return query.select(columns).maybeSingle();
      });
      if (error?.code === '23505' || (!error && !data)) throw new Error(conflict);
      if (error) throw new Error('No se pudo confirmar el guardado. Actualiza los parámetros antes de volver a guardar.');
      return data;
    }

    async reset(product, variant, previous) {
      this.assertWritable(product);
      if (window.ERPClosedProducts.variant(product, variant) !== variant) throw new Error('La clasificación no corresponde al producto.');
      if (!previous) return;
      const { data, error } = await this.request((client) => client.from('catalog_product_settings')
        .delete().eq('id', previous.id).eq('revision', previous.revision)
        .eq('product_id', product.databaseId).eq('variant', variant).select('id').maybeSingle());
      if (error) throw new Error('No se pudo restaurar la configuración compartida.');
      if (!data) throw new Error(conflict);
    }
  }
  window.ERPProductParametersRepository = ProductParametersRepository;
})();
