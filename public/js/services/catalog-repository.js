(() => {
  'use strict';

  // Encapsula la lectura remota y el respaldo local; los controladores solo
  // consumen catalogos, sin conocer tablas ni conversiones de Supabase.
  class CatalogRepository {
    constructor() {
      this.readyTimeoutMs = 30000;
      this.requestTimeoutMs = 15000;
    }

    // Cada consulta tiene un limite propio: una red bloqueada no debe impedir
    // abrir el cotizador con sus datos locales.
    async query(request) {
      const controller = new AbortController();
      let timer;
      try {
        const operation = typeof request.abortSignal === 'function'
          ? request.abortSignal(controller.signal) : request;
        return await Promise.race([
          operation,
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              reject(new Error('La consulta del catalogo excedio el tiempo de espera.'));
              controller.abort();
            }, this.requestTimeoutMs);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    }

    waitForAuthenticatedClient() {
      if (window.erpSupabase && window.ERP_CURRENT_PROFILE) {
        return Promise.resolve(window.erpSupabase);
      }

      return new Promise((resolve) => {
        let settled = false;
        const finish = (client) => {
          if (settled) return;
          settled = true;
          window.removeEventListener('erp:auth-ready', onAuthReady);
          clearTimeout(timeout);
          resolve(client);
        };
        const onAuthReady = (event) => {
          if (event.detail?.profile && window.erpSupabase) finish(window.erpSupabase);
        };
        const timeout = window.ERP_REQUIRE_REMOTE_CATALOGS ? null : setTimeout(() => finish(null), this.readyTimeoutMs);
        window.addEventListener('erp:auth-ready', onAuthReady);
      });
    }

    announce(source, message = '', catalog = '') {
      window.ERP_CATALOG_SOURCE = { source, message, catalog };
      window.dispatchEvent(new CustomEvent('erp:catalog-ready', {
        detail: window.ERP_CATALOG_SOURCE,
      }));
    }

    localFallback(fallback, error, catalog = '') {
      if (window.ERP_REQUIRE_REMOTE_CATALOGS) {
        this.announce('error', 'No se pudo cargar el catálogo autorizado.', catalog);
        const notice = document.createElement('section');
        notice.className = 'catalog-unavailable';
        notice.setAttribute('role', 'alert');
        notice.textContent = 'No se pudo cargar el catálogo. Revisa tu conexión y actualiza la página para volver a intentarlo.';
        document.querySelector('main')?.setAttribute('hidden', '');
        document.body.prepend(notice);
        throw new Error('Catálogo autorizado no disponible.');
      }
      const message = typeof error?.message === 'string' ? error.message : String(error || '');
      console.warn('Se utilizará el catálogo local de respaldo.', error || '');
      this.announce('local', message, catalog);
      return fallback;
    }

    async loadProductosCerrados(fallback) {
      try {
        const client = await this.waitForAuthenticatedClient();
        if (!client) return this.localFallback(fallback, 'Supabase no estuvo disponible a tiempo.', 'productos_cerrados');

        const { data, error } = await this.query(client
          .from('catalog_products')
          .select(`
            id, source_key, name, category, operation, insured_example,
            example_premium, example_net, reference_rate, text_id,
            coverage_source, sort_order,
            coverages:catalog_product_coverages(
              code, name, note, limit_value, rate, premium, sort_order
            ),
            deductibles:catalog_product_deductibles(
              name, insured_pct, claim_pct, minimum_value, sort_order
            )
          `)
          .eq('catalog_key', 'productos_cerrados')
          .eq('is_active', true)
          .order('sort_order'));

        if (error) throw error;
        if (!Array.isArray(data) || data.length === 0) {
          throw new Error('El catálogo remoto está vacío.');
        }

        const products = data.map((product) => ({
          databaseId: product.id || null,
          sheet: product.source_key,
          name: product.name,
          category: product.category,
          operation: product.operation,
          insuredExample: product.insured_example === null ? null : Number(product.insured_example),
          examplePremium: product.example_premium === null ? null : Number(product.example_premium),
          exampleNet: product.example_net === null ? null : Number(product.example_net),
          referenceRate: product.reference_rate === null ? null : Number(product.reference_rate),
          textId: product.text_id,
          coverageSource: product.coverage_source,
          coverages: [...(product.coverages || [])]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((coverage) => ({
              code: coverage.code,
              name: coverage.name,
              note: coverage.note,
              limit: coverage.limit_value === null ? null : Number(coverage.limit_value),
              rate: coverage.rate === null ? null : Number(coverage.rate),
              premium: coverage.premium === null ? null : Number(coverage.premium),
            })),
          deductibles: [...(product.deductibles || [])]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((deductible) => ({
              name: deductible.name,
              insuredPct: deductible.insured_pct === null ? null : Number(deductible.insured_pct),
              claimPct: deductible.claim_pct === null ? null : Number(deductible.claim_pct),
              minimum: deductible.minimum_value === null ? null : Number(deductible.minimum_value),
            })),
        }));

        this.announce('supabase', '', 'productos_cerrados');
        return products;
      } catch (error) {
        return this.localFallback(fallback, error, 'productos_cerrados');
      }
    }

    async loadRcVehicles(fallback) {
      try {
        const client = await this.waitForAuthenticatedClient();
        if (!client) return this.localFallback(fallback, 'Supabase no estuvo disponible a tiempo.', 'rc_vehicle');

        const { data, error } = await this.query(client
          .from('vehicle_brands')
          .select(`
            name, sort_order,
            models:vehicle_models(name, sort_order, is_active)
          `)
          .eq('catalog_key', 'rc_vehicle')
          .eq('is_active', true)
          .order('sort_order'));

        if (error) throw error;
        if (!Array.isArray(data) || data.length === 0) {
          throw new Error('El catálogo remoto de vehículos está vacío.');
        }

        const catalog = Object.fromEntries(data.map((brand) => [
          brand.name,
          [...(brand.models || [])]
            .filter((model) => model.is_active)
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((model) => model.name),
        ]));

        this.announce('supabase', '', 'rc_vehicle');
        return catalog;
      } catch (error) {
        return this.localFallback(fallback, error, 'rc_vehicle');
      }
    }

    async loadMacroHeavy(fallback) {
      try {
        const client = await this.waitForAuthenticatedClient();
        if (!client) return this.localFallback(fallback, 'Supabase no estuvo disponible a tiempo.', 'macro_heavy');

        const [brandsResult, ratesResult, discountsResult] = await Promise.all([
          this.query(client
            .from('vehicle_brands')
            .select('name, sort_order')
            .eq('catalog_key', 'macro_heavy')
            .eq('is_active', true)
            .order('sort_order')),
          this.query(client
            .from('macro_heavy_rates')
            .select('rate_set, vehicle_age, band_order, insured_min, insured_max, rate')
            .eq('catalog_key', 'macro_heavy')
            .order('vehicle_age')
            .order('band_order')),
          this.query(client
            .from('macro_volume_discounts')
            .select('quantity, discount_pct')
            .eq('catalog_key', 'macro_heavy')
            .order('quantity')),
        ]);

        const firstError = brandsResult.error || ratesResult.error || discountsResult.error;
        if (firstError) throw firstError;
        if (!brandsResult.data?.length || !ratesResult.data?.length || !discountsResult.data?.length) {
          throw new Error('La parametrización remota de Macro Pesados está incompleta.');
        }

        const rates = {};
        const hinoRates = {};
        for (const row of ratesResult.data) {
          const age = String(row.vehicle_age);
          if (row.rate_set === 'hino') {
            hinoRates[age] = Number(row.rate);
            continue;
          }
          (rates[age] ??= { bands: [] }).bands.push({
            min: Number(row.insured_min),
            max: Number(row.insured_max),
            rate: Number(row.rate),
          });
        }

        const volumeDiscounts = Object.fromEntries(
          discountsResult.data.map((row) => [String(row.quantity), Number(row.discount_pct)]),
        );
        const result = {
          brands: brandsResult.data.map((brand) => brand.name),
          rates,
          hinoRates,
          volumeDiscounts,
        };

        this.announce('supabase', '', 'macro_heavy');
        return result;
      } catch (error) {
        return this.localFallback(fallback, error, 'macro_heavy');
      }
    }

  }

  const repository = new CatalogRepository();
  // Mantiene la API publica para los tres cotizadores existentes.
  window.ERPCatalogs = Object.freeze({
    loadProductosCerrados: repository.loadProductosCerrados.bind(repository),
    loadRcVehicles: repository.loadRcVehicles.bind(repository),
    loadMacroHeavy: repository.loadMacroHeavy.bind(repository),
  });
})();
