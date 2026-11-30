(() => {
  'use strict';
  // Drafts stay in the tab's session storage and are bound to their owner.
  // Logout clears them; legacy unowned values are never read automatically.
  function key(name) {
    const id = window.ERP_CURRENT_PROFILE?.id;
    if (!id) throw Error('Inicia sesión para guardar o recuperar datos.');
    return `erp-private:${encodeURIComponent(id)}:${name}`;
  }
  window.ERPPrivateStorage = Object.freeze({
    getItem: name => sessionStorage.getItem(key(name)),
    setItem: (name, value) => sessionStorage.setItem(key(name), value),
    removeItem: name => sessionStorage.removeItem(key(name)),
    clearSession() {
      for (let index = sessionStorage.length - 1; index >= 0; index--) {
        const name = sessionStorage.key(index);
        if (name?.startsWith('erp-private:')) sessionStorage.removeItem(name);
      }
    },
  });
})();
