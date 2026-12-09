/**
 * Panel de Dueños — La Parrillita JAPI
 * Supabase Auth (solo login), control de horario/aviso, CRUD de platillos y Storage (menu-images)
 */

(function () {
  'use strict';

  const state = {
    session: null,
    config: { id: 1, local_abierto: true, aviso_dia: '', categorias: [] },
    categories: [...APP_CONFIG.defaultCategories],
    newCategoryIcon: 'tag',
    editingCategoryOriginalName: null, // null = creando nueva, string = editando esa categoría
    pendingDeleteCategory: null, // nombre de categoría pendiente de confirmar eliminación
    products: [],
    selectedCategory: 'Todos',
    availabilityFilter: 'all', // 'all' | 'available' | 'soldout'
    searchQuery: '',
    pendingDeleteId: null,
    isUploadingImage: false,
    editingOptions: [], // Array de grupos de opciones en edición dentro del modal
    editingIngredients: [] // Array de strings de ingredientes en edición dentro del modal
  };

  const els = {
    toastContainer: document.getElementById('toast-container'),

    // Login
    loginView: document.getElementById('login-view'),
    configMissingAlert: document.getElementById('config-missing-alert'),
    loginForm: document.getElementById('login-form'),
    loginEmail: document.getElementById('login-email'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    loginSubmitBtn: document.getElementById('login-submit-btn'),

    // Admin view
    adminView: document.getElementById('admin-view'),
    adminUserEmail: document.getElementById('admin-user-email'),
    logoutBtn: document.getElementById('logout-btn'),

    // Master config
    masterStatusDot: document.getElementById('master-status-dot'),
    masterStatusDesc: document.getElementById('master-status-desc'),
    masterOpenToggle: document.getElementById('master-open-toggle'),
    toggleNoticeMobileBtn: document.getElementById('toggle-notice-mobile-btn'),
    mobileNoticePreview: document.getElementById('mobile-notice-preview'),
    mobileNoticeChevron: document.getElementById('mobile-notice-chevron'),
    dailyNoticeBody: document.getElementById('daily-notice-body'),
    dailyNoticeInput: document.getElementById('daily-notice-input'),
    clearNoticeBtn: document.getElementById('clear-notice-btn'),
    saveNoticeBtn: document.getElementById('save-notice-btn'),

    // Products list
    adminStats: document.getElementById('admin-stats'),
    addProductBtn: document.getElementById('add-product-btn'),
    fabAddProduct: document.getElementById('fab-add-product'),
    adminSearchInput: document.getElementById('admin-search-input'),
    adminCategoryFilters: document.getElementById('admin-category-filters'),
    adminAvailabilityFilters: document.getElementById('admin-availability-filters'),
    adminProductsList: document.getElementById('admin-products-list'),
    adminEmptyState: document.getElementById('admin-empty-state'),

    // Product modal
    productModal: document.getElementById('product-modal'),
    productModalTitle: document.getElementById('product-modal-title'),
    closeProductModalBtn: document.getElementById('close-product-modal-btn'),
    cancelProductBtn: document.getElementById('cancel-product-btn'),
    productForm: document.getElementById('product-form'),
    prodId: document.getElementById('prod-id'),
    prodImageFile: document.getElementById('prod-image-file'),
    prodImageUrl: document.getElementById('prod-image-url'),
    prodImagePreview: document.getElementById('prod-image-preview'),
    prodImagePlaceholder: document.getElementById('prod-image-placeholder'),
    uploadBtnLabel: document.getElementById('upload-btn-label'),
    uploadStatusText: document.getElementById('upload-status-text'),
    prodName: document.getElementById('prod-name'),
    prodPrice: document.getElementById('prod-price'),
    prodCategory: document.getElementById('prod-category'),
    toggleNewCategoryBtn: document.getElementById('toggle-new-category-btn'),
    newCategoryPanel: document.getElementById('new-category-panel'),
    categoryPanelTitle: document.getElementById('category-panel-title'),
    cancelEditCategoryBtn: document.getElementById('cancel-edit-category-btn'),
    closeNewCategoryBtn: document.getElementById('close-new-category-btn'),
    newCategoryName: document.getElementById('new-category-name'),
    saveNewCategoryBtn: document.getElementById('save-new-category-btn'),
    saveCategoryBtnLabel: document.getElementById('save-category-btn-label'),
    newCategoryIconPicker: document.getElementById('new-category-icon-picker'),
    deleteCategoryConfirm: document.getElementById('delete-category-confirm'),
    deleteCategoryConfirmText: document.getElementById('delete-category-confirm-text'),
    deleteCategoryReassignWrap: document.getElementById('delete-category-reassign-wrap'),
    deleteCategoryTarget: document.getElementById('delete-category-target'),
    cancelDeleteCategoryBtn: document.getElementById('cancel-delete-category-btn'),
    confirmDeleteCategoryBtn: document.getElementById('confirm-delete-category-btn'),
    manageCategoriesList: document.getElementById('manage-categories-list'),
    prodDescription: document.getElementById('prod-description'),
    prodAvailableToggle: document.getElementById('prod-available-toggle'),
    prodFeaturedToggle: document.getElementById('prod-featured-toggle'),
    adminFlavorsSection: document.getElementById('admin-flavors-section'),
    quickFlavorName: document.getElementById('quick-flavor-name'),
    quickAddFlavorBtn: document.getElementById('quick-add-flavor-btn'),
    quickFlavorsList: document.getElementById('quick-flavors-list'),
    quickSizeName: document.getElementById('quick-size-name'),
    quickSizePrice: document.getElementById('quick-size-price'),
    quickAddSizeBtn: document.getElementById('quick-add-size-btn'),
    quickSizesList: document.getElementById('quick-sizes-list'),
    adminIngredientsSection: document.getElementById('admin-ingredients-section'),
    quickIngredientInput: document.getElementById('quick-ingredient-input'),
    quickAddIngredientBtn: document.getElementById('quick-add-ingredient-btn'),
    adminIngredientsList: document.getElementById('admin-ingredients-list'),
    commonIngredientsChips: document.getElementById('common-ingredients-chips'),
    addCustomOptionGroupBtn: document.getElementById('add-custom-option-group-btn'),
    adminOptionsEditor: document.getElementById('admin-options-editor'),
    saveProductBtn: document.getElementById('save-product-btn'),

    // Delete modal
    deleteModal: document.getElementById('delete-modal'),
    deleteModalText: document.getElementById('delete-modal-text'),
    cancelDeleteBtn: document.getElementById('cancel-delete-btn'),
    confirmDeleteBtn: document.getElementById('confirm-delete-btn')
  };

  // =========================================================================
  // Utilidades
  // =========================================================================

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeText(str) {
    return String(str ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  const SIZE_GROUP_REGEX = /tama[nñ]|medida|presentaci|porci|vaso|litro|onza|\boz\b/i;

  function isDrinkCategory(catName) {
    return normalizeText(catName || '').includes('bebida');
  }

  function isSizeGroup(group) {
    return Boolean(group && !group.multiple && SIZE_GROUP_REGEX.test(String(group.titulo || '')));
  }

  // Determina si un grupo de "Solo 1 opción" (que no es Tamaño) debe mostrar/usar precios:
  // Aplica para Bebidas Y para todos los demás platillos.
  // - Si el dueño lo configuró explícitamente (con_precio true/false), se respeta tal cual.
  // - Si es un platillo anterior sin la bandera: si NO tiene grupo Tamaño y ya tiene precios > 0, se conserva con precio.
  function optionGroupHasPrice(groupsList, group) {
    if (!group || group.multiple || isSizeGroup(group)) return false;
    if (group.con_precio === true) return true;
    if (group.con_precio === false) return false;
    const hasSize = Array.isArray(groupsList) && groupsList.some((g) => isSizeGroup(g));
    const hasAnyPositivePrice =
      Array.isArray(group.items) && group.items.some((it) => Number(it.extra) > 0);
    return !hasSize && hasAnyPositivePrice;
  }

  function formatMXN(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: num % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2
    }).format(num);
  }

  let toastTimer = null;
  function showToast(message, type = 'info') {
    const colorClasses = {
      info: 'bg-stone-900 border-white/15 text-stone-100',
      success: 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100',
      error: 'bg-red-950/95 border-red-500/40 text-red-100'
    };

    els.toastContainer.innerHTML = `
      <div class="toast-animate pointer-events-auto rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold shadow-2xl text-center ${colorClasses[type] || colorClasses.info}">
        ${escapeHtml(message)}
      </div>
    `;

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toastContainer.innerHTML = '';
    }, 3200);
  }

  function setSwitchState(btn, checked) {
    btn.setAttribute('aria-checked', checked ? 'true' : 'false');
  }

  function getSwitchState(btn) {
    return btn.getAttribute('aria-checked') === 'true';
  }

  // Optimiza/redimensiona la foto en el navegador antes de subirla (ahorra datos y acelera carga)
  function compressImage(file, maxDimension = 1000, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        let { width, height } = img;

        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('No se pudo procesar la imagen.'));
              return;
            }
            resolve(blob);
          },
          'image/webp',
          quality
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('El archivo seleccionado no es una imagen válida.'));
      };

      img.src = objectUrl;
    });
  }

  // =========================================================================
  // Autenticación (Supabase Auth — sin registro público)
  // =========================================================================

  function showLoginView() {
    els.adminView.classList.add('hidden');
    els.loginView.classList.remove('hidden');
  }

  function showAdminView(session) {
    state.session = session;
    els.adminUserEmail.textContent = session?.user?.email || '';
    els.loginView.classList.add('hidden');
    els.adminView.classList.remove('hidden');
    loadAdminData();
  }

  async function initAuth() {
    if (!supabaseClient) {
      els.configMissingAlert.classList.remove('hidden');
      els.loginSubmitBtn.disabled = true;
      showLoginView();
      return;
    }

    const { data, error } = await supabaseClient.auth.getSession();
    if (error) {
      console.error('Error al leer sesión:', error);
    }

    if (data?.session) {
      showAdminView(data.session);
    } else {
      showLoginView();
    }

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      if (session) {
        if (!state.session || state.session.user.id !== session.user.id) {
          showAdminView(session);
        }
      } else {
        state.session = null;
        showLoginView();
      }
    });
  }

  async function handleLogin(e) {
    e.preventDefault();
    if (!supabaseClient) return;

    const email = els.loginEmail.value.trim();
    const password = els.loginPassword.value;

    els.loginError.classList.add('hidden');
    els.loginSubmitBtn.disabled = true;
    els.loginSubmitBtn.textContent = 'Verificando...';

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

    els.loginSubmitBtn.disabled = false;
    els.loginSubmitBtn.textContent = 'Iniciar sesión';

    if (error) {
      els.loginError.textContent = 'Correo o contraseña incorrectos. Verifica tus datos.';
      els.loginError.classList.remove('hidden');
      return;
    }

    els.loginPassword.value = '';
    showToast('Bienvenido al panel de La Parrillita JAPI', 'success');
  }

  async function handleLogout() {
    if (!supabaseClient) return;
    await supabaseClient.auth.signOut();
    showToast('Sesión cerrada.', 'info');
  }

  // =========================================================================
  // Carga de datos y configuración del local
  // =========================================================================

  async function loadAdminData() {
    if (!supabaseClient) return;

    try {
      let [configRes, productsRes] = await Promise.all([
        supabaseClient
          .from('configuracion')
          .select('id, local_abierto, aviso_dia, categorias')
          .eq('id', 1)
          .maybeSingle(),
        supabaseClient
          .from('productos')
          .select('id, nombre, descripcion, precio, categoria, imagen_url, disponible, destacado, opciones, ingredientes')
          .order('categoria', { ascending: true })
          .order('nombre', { ascending: true })
      ]);

      if (configRes.error && /categorias/i.test(configRes.error.message || '')) {
        configRes = await supabaseClient
          .from('configuracion')
          .select('id, local_abierto, aviso_dia')
          .eq('id', 1)
          .maybeSingle();
      }
      if (productsRes.error && /ingredientes/i.test(productsRes.error.message || '')) {
        productsRes = await supabaseClient
          .from('productos')
          .select('id, nombre, descripcion, precio, categoria, imagen_url, disponible, destacado, opciones')
          .order('categoria', { ascending: true })
          .order('nombre', { ascending: true });
      }
      if (productsRes.error && /opciones/i.test(productsRes.error.message || '')) {
        productsRes = await supabaseClient
          .from('productos')
          .select('id, nombre, descripcion, precio, categoria, imagen_url, disponible, destacado')
          .order('categoria', { ascending: true })
          .order('nombre', { ascending: true });
      }

      if (configRes.error) throw configRes.error;
      if (productsRes.error) throw productsRes.error;

      state.config = configRes.data || { id: 1, local_abierto: true, aviso_dia: '' };
      state.products = (productsRes.data || []).map((p) => ({
        ...p,
        opciones: typeof normalizeProductOptions === 'function' ? normalizeProductOptions(p.opciones) : [],
        ingredientes:
          typeof normalizeProductIngredients === 'function'
            ? normalizeProductIngredients(p.ingredientes)
            : []
      }));
      state.categories = normalizeCategories(state.config.categorias, state.products);

      renderConfigCard();
      renderCategorySelect();
      renderCategoryFilters();
      renderProductsList();
      refreshLucideIcons();
    } catch (err) {
      console.error('Error al cargar datos de admin:', err);
      showToast('Error al cargar los datos. Revisa tus políticas RLS.', 'error');
    }
  }

  function renderConfigCard() {
    const manualOpen = Boolean(state.config.local_abierto);
    const schedule =
      typeof getBusinessScheduleStatus === 'function'
        ? getBusinessScheduleStatus()
        : { isWithinHours: true, nextOpenText: 'Abre Lunes a Viernes 9:00 a.m.' };

    setSwitchState(els.masterOpenToggle, manualOpen);

    if (manualOpen && schedule.isWithinHours) {
      els.masterStatusDot.className = 'h-2.5 w-2.5 rounded-full bg-emerald-400';
      els.masterStatusDesc.textContent =
        'ABIERTO AHORA · Dentro del horario (Lun–Vie 9:00 a.m. – 6:00 p.m.). Los clientes pueden pedir.';
      els.masterStatusDesc.className = 'text-xs text-emerald-300 mt-0.5 font-medium';
    } else if (manualOpen && !schedule.isWithinHours) {
      els.masterStatusDot.className = 'h-2.5 w-2.5 rounded-full bg-japi-yellow';
      els.masterStatusDesc.textContent =
        `AUTOMÁTICO · Fuera de horario (${schedule.nextOpenText}). El menú se abrirá solo en horario Lun–Vie 9:00–18:00.`;
      els.masterStatusDesc.className = 'text-xs text-japi-yellow mt-0.5 font-medium';
    } else {
      els.masterStatusDot.className = 'h-2.5 w-2.5 rounded-full bg-red-500';
      els.masterStatusDesc.textContent =
        'CERRADO MANUALMENTE · Los pedidos están bloqueados incluso dentro del horario habitual.';
      els.masterStatusDesc.className = 'text-xs text-red-300 mt-0.5 font-medium';
    }

    const noticeText = state.config.aviso_dia || '';
    els.dailyNoticeInput.value = noticeText;
    if (els.mobileNoticePreview) {
      els.mobileNoticePreview.textContent =
        noticeText.trim() || 'Sin aviso activo · Toca para escribir uno';
    }
  }

  async function toggleStoreOpen() {
    if (!supabaseClient) return;
    const prev = Boolean(state.config.local_abierto);
    const next = !prev;

    // Actualización optimista
    state.config.local_abierto = next;
    renderConfigCard();
    els.masterOpenToggle.disabled = true;

    const { error } = await supabaseClient.from('configuracion').upsert(
      {
        id: 1,
        local_abierto: next,
        aviso_dia: state.config.aviso_dia || ''
      },
      { onConflict: 'id' }
    );

    els.masterOpenToggle.disabled = false;

    if (error) {
      state.config.local_abierto = prev;
      renderConfigCard();
      console.error(error);
      showToast('No se pudo actualizar el estado del local.', 'error');
      return;
    }

    showToast(next ? 'Local marcado como ABIERTO ✅' : 'Local marcado como CERRADO 🔒', 'success');
  }

  async function saveDailyNotice(customText = null) {
    if (!supabaseClient) return;
    const aviso = customText !== null ? customText : els.dailyNoticeInput.value.trim();

    els.saveNoticeBtn.disabled = true;
    els.saveNoticeBtn.textContent = 'Guardando...';

    const { error } = await supabaseClient.from('configuracion').upsert(
      {
        id: 1,
        local_abierto: Boolean(state.config.local_abierto),
        aviso_dia: aviso
      },
      { onConflict: 'id' }
    );

    els.saveNoticeBtn.disabled = false;
    els.saveNoticeBtn.textContent = 'Guardar aviso';

    if (error) {
      console.error(error);
      showToast('No se pudo guardar el aviso del día.', 'error');
      return;
    }

    state.config.aviso_dia = aviso;
    els.dailyNoticeInput.value = aviso;
    if (els.mobileNoticePreview) {
      els.mobileNoticePreview.textContent =
        aviso.trim() || 'Sin aviso activo · Toca para escribir uno';
    }
    showToast(aviso ? 'Aviso del día actualizado.' : 'Aviso del día eliminado.', 'success');
  }

  // =========================================================================
  // Gestión dinámica de Categorías (con íconos Lucide)
  // =========================================================================

  function renderCategorySelect(selectedValue = null) {
    const current = selectedValue ?? els.prodCategory.value;
    els.prodCategory.innerHTML = state.categories
      .map(
        (cat) =>
          `<option value="${escapeHtml(cat.nombre)}">${escapeHtml(cat.nombre)}</option>`
      )
      .join('');

    if (current && state.categories.some((c) => c.nombre === current)) {
      els.prodCategory.value = current;
    } else if (state.categories.length > 0) {
      els.prodCategory.value = state.categories[0].nombre;
    }
  }

  function resetCategoryEditorMode() {
    state.editingCategoryOriginalName = null;
    state.pendingDeleteCategory = null;
    state.newCategoryIcon = 'tag';
    els.newCategoryName.value = '';
    els.categoryPanelTitle.textContent = 'Nueva categoría';
    els.saveCategoryBtnLabel.textContent = 'Crear';
    els.cancelEditCategoryBtn.classList.add('hidden');
    els.deleteCategoryConfirm.classList.add('hidden');
  }

  function startEditCategory(catName) {
    const found = state.categories.find((c) => c.nombre === catName);
    if (!found) return;
    state.pendingDeleteCategory = null;
    els.deleteCategoryConfirm.classList.add('hidden');
    state.editingCategoryOriginalName = found.nombre;
    state.newCategoryIcon = found.icono || 'tag';
    els.newCategoryName.value = found.nombre;
    els.categoryPanelTitle.textContent = `Editando: ${found.nombre}`;
    els.saveCategoryBtnLabel.textContent = 'Guardar';
    els.cancelEditCategoryBtn.classList.remove('hidden');
    renderCategoryCreatorUI();
    els.newCategoryName.focus();
  }

  function startDeleteCategory(catName) {
    if (state.categories.length <= 1) {
      showToast('Debe quedar al menos una categoría en el menú.', 'error');
      return;
    }

    const others = state.categories.filter((c) => c.nombre !== catName);
    const count = state.products.filter((p) => p.categoria === catName).length;
    state.pendingDeleteCategory = catName;

    if (count > 0) {
      els.deleteCategoryConfirmText.textContent = `¿Eliminar "${catName}"? Tiene ${count} ${count === 1 ? 'platillo' : 'platillos'} que se moverán a otra categoría.`;
      els.deleteCategoryTarget.innerHTML = others
        .map((c) => `<option value="${escapeHtml(c.nombre)}">${escapeHtml(c.nombre)}</option>`)
        .join('');
      els.deleteCategoryReassignWrap.classList.remove('hidden');
      els.confirmDeleteCategoryBtn.textContent = 'Mover y eliminar';
    } else {
      els.deleteCategoryConfirmText.textContent = `¿Eliminar la categoría "${catName}"?`;
      els.deleteCategoryReassignWrap.classList.add('hidden');
      els.confirmDeleteCategoryBtn.textContent = 'Sí, eliminar';
    }

    els.deleteCategoryConfirm.classList.remove('hidden');
  }

  function renderCategoryCreatorUI() {
    const icons = APP_CONFIG.lucideCategoryIcons || ['tag', 'flame', 'utensils', 'cup-soda'];
    els.newCategoryIconPicker.innerHTML = icons
      .map((iconName) => {
        const active = state.newCategoryIcon === iconName;
        return `
          <button
            type="button"
            data-pick-cat-icon="${escapeHtml(iconName)}"
            title="${escapeHtml(iconName)}"
            class="h-9 w-9 rounded-xl border flex items-center justify-center transition active:scale-95 ${
              active
                ? 'bg-japi-yellow text-charcoal-950 border-japi-yellow shadow-sm'
                : 'bg-stone-950 text-stone-300 border-white/10 hover:border-japi-yellow/45'
            }"
          >
            ${lucideIcon(iconName, 'w-4 h-4')}
          </button>
        `;
      })
      .join('');

    const canDeleteAny = state.categories.length > 1;
    els.manageCategoriesList.innerHTML = state.categories
      .map((cat) => {
        const count = state.products.filter((p) => p.categoria === cat.nombre).length;
        const isEditingThis = state.editingCategoryOriginalName === cat.nombre;
        return `
          <span class="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-xl border text-xs transition ${
            isEditingThis
              ? 'bg-japi-yellow/20 border-japi-yellow text-white'
              : 'bg-stone-950 border-white/10 text-stone-200'
          }">
            ${lucideIcon(cat.icono, 'w-3.5 h-3.5 text-japi-yellow shrink-0')}
            <span class="font-semibold">${escapeHtml(cat.nombre)}</span>
            <span class="text-[10px] text-stone-500">(${count})</span>
            <button
              type="button"
              data-edit-category="${escapeHtml(cat.nombre)}"
              title="Editar ${escapeHtml(cat.nombre)}"
              aria-label="Editar categoría ${escapeHtml(cat.nombre)}"
              class="h-6 w-6 rounded-md text-stone-400 hover:text-japi-yellow hover:bg-japi-yellow/15 flex items-center justify-center transition"
            >${lucideIcon('pencil', 'w-3 h-3')}</button>
            ${
              canDeleteAny
                ? `<button
                     type="button"
                     data-delete-category="${escapeHtml(cat.nombre)}"
                     title="Eliminar ${escapeHtml(cat.nombre)}"
                     aria-label="Eliminar categoría ${escapeHtml(cat.nombre)}"
                     class="h-6 w-6 rounded-md text-stone-400 hover:text-red-400 hover:bg-red-500/15 flex items-center justify-center transition"
                   >${lucideIcon('trash-2', 'w-3 h-3')}</button>`
                : ''
            }
          </span>
        `;
      })
      .join('');

    refreshLucideIcons();
  }

  async function saveCategoriesToSupabase(nextCategories) {
    if (!supabaseClient) return false;
    const { error } = await supabaseClient.from('configuracion').upsert(
      {
        id: 1,
        local_abierto: Boolean(state.config.local_abierto),
        aviso_dia: state.config.aviso_dia || '',
        categorias: nextCategories
      },
      { onConflict: 'id' }
    );

    if (error) {
      console.error('Error al guardar categorías:', error);
      if (/categorias/i.test(error.message || '')) {
        showToast('Ejecuta schema.sql (o haz git push) para activar categorías personalizadas.', 'error');
      } else {
        showToast('No se pudieron guardar las categorías.', 'error');
      }
      return false;
    }

    state.config.categorias = nextCategories;
    state.categories = normalizeCategories(nextCategories, state.products);
    return true;
  }

  async function handleSaveCategory() {
    const nombre = els.newCategoryName.value.trim();
    if (!nombre) {
      els.newCategoryName.focus();
      showToast('Escribe el nombre de la categoría.', 'error');
      return;
    }

    const editingOriginal = state.editingCategoryOriginalName;

    // Validar duplicados (excluyendo la propia categoría si estamos editándola)
    const duplicate = state.categories.find(
      (c) =>
        c.nombre.toLowerCase() === nombre.toLowerCase() &&
        (!editingOriginal || c.nombre !== editingOriginal)
    );
    if (duplicate) {
      showToast(`Ya existe la categoría "${duplicate.nombre}".`, 'info');
      return;
    }

    els.saveNewCategoryBtn.disabled = true;

    try {
      if (editingOriginal) {
        // Actualizar nombre/ícono en la lista de categorías
        const nextCategories = state.categories.map((c) =>
          c.nombre === editingOriginal
            ? { nombre, icono: state.newCategoryIcon || 'tag' }
            : c
        );

        // Si cambió el nombre, migrar automáticamente los platillos en Supabase
        if (editingOriginal !== nombre) {
          const { error: prodErr } = await supabaseClient
            .from('productos')
            .update({ categoria: nombre })
            .eq('categoria', editingOriginal);
          if (prodErr) throw prodErr;

          state.products = state.products.map((p) =>
            p.categoria === editingOriginal ? { ...p, categoria: nombre } : p
          );
        }

        const ok = await saveCategoriesToSupabase(nextCategories);
        if (!ok) return;

        if (state.selectedCategory === editingOriginal) {
          state.selectedCategory = nombre;
        }
        const wasSelectedInForm = els.prodCategory.value === editingOriginal;
        renderCategorySelect(wasSelectedInForm ? nombre : null);
        renderCategoryFilters();
        renderProductsList();
        resetCategoryEditorMode();
        renderCategoryCreatorUI();
        updateCategorySpecificSections();
        showToast(`Categoría "${nombre}" actualizada.`, 'success');
      } else {
        const nextCategories = [
          ...state.categories,
          { nombre, icono: state.newCategoryIcon || 'tag' }
        ];
        const ok = await saveCategoriesToSupabase(nextCategories);
        if (!ok) return;

        resetCategoryEditorMode();
        renderCategorySelect(nombre);
        renderCategoryFilters();
        renderCategoryCreatorUI();
        updateCategorySpecificSections();
        showToast(`Categoría "${nombre}" agregada.`, 'success');
      }
    } catch (err) {
      console.error('Error al guardar categoría:', err);
      showToast('No se pudo actualizar la categoría.', 'error');
    } finally {
      els.saveNewCategoryBtn.disabled = false;
    }
  }

  async function confirmDeleteCategory() {
    const catName = state.pendingDeleteCategory;
    if (!catName || !supabaseClient) return;
    if (state.categories.length <= 1) {
      showToast('Debe haber al menos una categoría.', 'error');
      return;
    }

    const affectedCount = state.products.filter((p) => p.categoria === catName).length;
    const targetCat = els.deleteCategoryTarget.value;

    els.confirmDeleteCategoryBtn.disabled = true;
    try {
      if (affectedCount > 0 && targetCat) {
        const { error: moveErr } = await supabaseClient
          .from('productos')
          .update({ categoria: targetCat })
          .eq('categoria', catName);
        if (moveErr) throw moveErr;

        state.products = state.products.map((p) =>
          p.categoria === catName ? { ...p, categoria: targetCat } : p
        );
      }

      const nextCategories = state.categories.filter((c) => c.nombre !== catName);
      const ok = await saveCategoriesToSupabase(nextCategories);
      if (!ok) return;

      if (state.selectedCategory === catName) state.selectedCategory = 'Todos';
      const fallbackSelect = els.prodCategory.value === catName ? targetCat || nextCategories[0]?.nombre : null;

      resetCategoryEditorMode();
      renderCategorySelect(fallbackSelect);
      renderCategoryFilters();
      renderCategoryCreatorUI();
      renderProductsList();
      updateCategorySpecificSections();
      showToast(
        affectedCount > 0
          ? `"${catName}" eliminada y platillos movidos a "${targetCat}".`
          : `Categoría "${catName}" eliminada.`,
        'info'
      );
    } catch (err) {
      console.error('Error al eliminar categoría:', err);
      showToast('No se pudo eliminar la categoría.', 'error');
    } finally {
      els.confirmDeleteCategoryBtn.disabled = false;
    }
  }

  // =========================================================================
  // Lista de Platillos + Toggle rápido de disponibilidad
  // =========================================================================

  function renderCategoryFilters() {
    const tabs = [
      { nombre: 'Todos', icono: 'utensils-crossed' },
      ...state.categories
    ];
    els.adminCategoryFilters.innerHTML = tabs
      .map((cat) => {
        const active = state.selectedCategory === cat.nombre;
        return `
          <button
            type="button"
            data-admin-cat="${escapeHtml(cat.nombre)}"
            class="shrink-0 h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition active:scale-95 ${
              active
                ? 'bg-japi-yellow text-charcoal-950 border-japi-yellow'
                : 'bg-charcoal-900 text-stone-200 border-japi-yellow/15 hover:text-white'
            }"
          >
            ${lucideIcon(cat.icono, 'w-3.5 h-3.5 shrink-0')}
            <span>${escapeHtml(cat.nombre)}</span>
          </button>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function renderAvailabilityFilters(total, availableCount, soldOutCount) {
    if (!els.adminAvailabilityFilters) return;
    const pills = [
      { key: 'all', label: `Todos (${total})` },
      { key: 'available', label: `Disponibles (${availableCount})` },
      { key: 'soldout', label: `Agotados (${soldOutCount})` }
    ];
    els.adminAvailabilityFilters.innerHTML = pills
      .map((pill) => {
        const active = state.availabilityFilter === pill.key;
        return `
          <button
            type="button"
            data-avail-filter="${pill.key}"
            class="px-3 py-1.5 rounded-xl text-xs border active:scale-95 transition ${
              active
                ? 'bg-japi-yellow text-charcoal-950 border-japi-yellow font-bold'
                : 'bg-charcoal-900 text-stone-300 border-white/10 font-semibold hover:text-white'
            }"
          >
            ${pill.label}
          </button>
        `;
      })
      .join('');
  }

  function getFilteredAdminProducts() {
    const q = normalizeText(state.searchQuery.trim());
    return state.products.filter((p) => {
      const catOk = state.selectedCategory === 'Todos' || p.categoria === state.selectedCategory;
      const availOk =
        state.availabilityFilter === 'all' ||
        (state.availabilityFilter === 'available' && Boolean(p.disponible)) ||
        (state.availabilityFilter === 'soldout' && !p.disponible);
      const queryOk =
        !q ||
        normalizeText(p.nombre).includes(q) ||
        normalizeText(p.descripcion).includes(q) ||
        normalizeText(p.categoria).includes(q);
      return catOk && availOk && queryOk;
    });
  }

  function renderProductsList() {
    const total = state.products.length;
    const availableCount = state.products.filter((p) => p.disponible).length;
    const soldOutCount = total - availableCount;
    els.adminStats.textContent = `${total} platillos · ${availableCount} disponibles · ${soldOutCount} agotados`;
    renderAvailabilityFilters(total, availableCount, soldOutCount);

    const list = getFilteredAdminProducts();

    if (list.length === 0) {
      els.adminProductsList.innerHTML = '';
      els.adminEmptyState.classList.remove('hidden');
      return;
    }

    els.adminEmptyState.classList.add('hidden');
    els.adminProductsList.innerHTML = list
      .map((p) => {
        const isAvailable = Boolean(p.disponible);
        const isDrink = isDrinkCategory(p.categoria);
        const optGroups =
          typeof normalizeProductOptions === 'function' ? normalizeProductOptions(p.opciones) : [];
        const ingredients =
          typeof normalizeProductIngredients === 'function'
            ? normalizeProductIngredients(p.ingredientes)
            : [];
        const flavorCount = isDrink
          ? optGroups
              .filter((g) => !g.multiple && !isSizeGroup(g))
              .reduce((sum, g) => sum + g.items.length, 0)
          : 0;
        const optItemsCount = optGroups.reduce((sum, g) => sum + g.items.length, 0);

        const quickSubmenuBtn = isDrink
          ? `<button
               type="button"
               data-action="edit-flavors"
               data-id="${escapeHtml(p.id)}"
               class="h-9 px-2.5 rounded-xl bg-japi-yellow/15 hover:bg-japi-yellow/25 border border-japi-yellow/35 text-xs font-bold text-japi-yellow inline-flex items-center gap-1.5 active:scale-95 transition"
             >
               ${lucideIcon('cup-soda', 'w-3.5 h-3.5 shrink-0')}
               <span>Sabores${flavorCount ? ` (${flavorCount})` : ''}</span>
             </button>`
          : `<button
               type="button"
               data-action="edit-ingredients"
               data-id="${escapeHtml(p.id)}"
               class="h-9 px-2.5 rounded-xl bg-japi-yellow/15 hover:bg-japi-yellow/25 border border-japi-yellow/35 text-xs font-bold text-japi-yellow inline-flex items-center gap-1.5 active:scale-95 transition"
             >
               ${lucideIcon('salad', 'w-3.5 h-3.5 shrink-0')}
               <span>Ingredientes${ingredients.length ? ` (${ingredients.length})` : ''}</span>
             </button>`;

        return `
          <article class="card-surface rounded-2xl p-3.5 flex flex-col gap-3 ${
            isAvailable ? '' : 'opacity-75 border-red-500/20'
          }">
            <div class="flex items-center flex-wrap gap-3">
              <!-- Miniatura -->
              <div class="w-16 h-16 rounded-xl overflow-hidden bg-stone-900 border border-white/10 shrink-0 flex items-center justify-center">
                ${
                  p.imagen_url
                    ? `<img src="${escapeHtml(p.imagen_url)}" alt="${escapeHtml(p.nombre)}" class="w-full h-full object-cover ${isAvailable ? '' : 'grayscale'}" />`
                    : `<img src="Imagenes/Logo.jpeg" alt="${escapeHtml(p.nombre)}" class="w-full h-full object-cover ${isAvailable ? '' : 'grayscale'}" />`
                }
              </div>

              <!-- Info principal -->
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <h3 class="font-display font-bold text-base text-white truncate">${escapeHtml(p.nombre)}</h3>
                  ${p.destacado ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">${lucideIcon('star', 'w-3 h-3 fill-current')}</span>` : ''}
                </div>
                <div class="flex items-center gap-1.5 flex-wrap mt-0.5">
                  <p class="text-[11px] text-stone-400 truncate">${escapeHtml(p.categoria)}</p>
                  ${
                    optGroups.length > 0
                      ? `<span class="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-japi-yellow/15 border border-japi-yellow/30 text-japi-yellow font-semibold">${lucideIcon('sparkles', 'w-3 h-3 shrink-0')}<span>${optItemsCount} opciones</span></span>`
                      : ''
                  }
                </div>
                <p class="font-display font-extrabold text-base text-japi-yellow mt-0.5">${formatMXN(p.precio)}</p>
              </div>

              <!-- Switch rápido de disponibilidad -->
              <div class="flex flex-col items-end gap-1 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked="${isAvailable ? 'true' : 'false'}"
                  aria-label="Cambiar disponibilidad de ${escapeHtml(p.nombre)}"
                  data-action="toggle-available"
                  data-id="${escapeHtml(p.id)}"
                  class="toggle-switch"
                ></button>
                <span class="text-[10px] font-bold uppercase tracking-wider ${
                  isAvailable ? 'text-emerald-400' : 'text-red-400'
                }">
                  ${isAvailable ? 'Disponible' : 'Agotado'}
                </span>
              </div>
            </div>

            <!-- Acciones rápidas (Sabores/Ingredientes, Editar, Eliminar) -->
            <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-white/5 flex-wrap">
              <p class="text-xs text-stone-400 flex items-center gap-1.5 min-w-[120px] flex-1">
                ${
                  isDrink && flavorCount > 0
                    ? `${lucideIcon('cup-soda', 'w-3.5 h-3.5 text-japi-yellow shrink-0')}<span class="truncate">${escapeHtml(optGroups[0].items.map((i) => i.nombre).join(', '))}</span>`
                    : !isDrink && ingredients.length > 0
                      ? `${lucideIcon('salad', 'w-3.5 h-3.5 text-japi-yellow shrink-0')}<span class="truncate">${escapeHtml(ingredients.join(', '))}</span>`
                      : `<span class="truncate">${escapeHtml(p.descripcion || 'Sin descripción')}</span>`
                }
              </p>
              <div class="flex items-center gap-1.5 shrink-0">
                ${quickSubmenuBtn}
                <button
                  type="button"
                  data-action="edit"
                  data-id="${escapeHtml(p.id)}"
                  class="h-9 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 border border-white/10 text-xs font-semibold text-stone-200 inline-flex items-center gap-1.5 active:scale-95 transition"
                >
                  ${lucideIcon('pencil', 'w-3.5 h-3.5 shrink-0')}
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  data-action="delete"
                  data-id="${escapeHtml(p.id)}"
                  aria-label="Eliminar ${escapeHtml(p.nombre)}"
                  class="h-9 w-9 rounded-xl bg-stone-900 hover:bg-red-950/60 border border-white/10 hover:border-red-500/30 text-stone-400 hover:text-red-300 flex items-center justify-center active:scale-95 transition"
                >
                  ${lucideIcon('trash-2', 'w-4 h-4')}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  async function handleQuickToggleAvailable(productId, switchEl) {
    const product = state.products.find((p) => String(p.id) === String(productId));
    if (!product || !supabaseClient) return;

    const prev = Boolean(product.disponible);
    const next = !prev;

    // Optimista
    product.disponible = next;
    renderProductsList();

    const { error } = await supabaseClient
      .from('productos')
      .update({ disponible: next })
      .eq('id', product.id);

    if (error) {
      product.disponible = prev;
      renderProductsList();
      console.error(error);
      showToast('Error al actualizar existencias.', 'error');
      return;
    }

    showToast(
      next ? `${product.nombre}: Disponible` : `${product.nombre}: Marcado como Agotado`,
      'success'
    );
  }

  // =========================================================================
  // Modal: Crear / Editar Platillo + Subida de Imagen a menu-images
  // =========================================================================

  function updateImagePreview(url) {
    if (url && url.trim()) {
      els.prodImagePreview.src = url.trim();
      els.prodImagePreview.classList.remove('hidden');
      els.prodImagePlaceholder.classList.add('hidden');
    } else {
      els.prodImagePreview.src = '';
      els.prodImagePreview.classList.add('hidden');
      els.prodImagePlaceholder.classList.remove('hidden');
    }
  }

  function cloneOptions(options) {
    return JSON.parse(JSON.stringify(options || []));
  }

  function renderAdminOptionsEditor() {
    if (!state.editingOptions.length) {
      els.adminOptionsEditor.innerHTML = `
        <div class="rounded-2xl border border-dashed border-white/10 bg-stone-900/50 px-3.5 py-4 text-center text-xs text-stone-400">
          Sin grupos de opciones. Toca "+ Grupo vacío" si quieres agregar tamaños, salsas o extras.
        </div>
      `;
      return;
    }

    const editingIsDrink = isDrinkCategory(els.prodCategory?.value);

    els.adminOptionsEditor.innerHTML = state.editingOptions
      .map((group, gIdx) => {
        const totalGroups = state.editingOptions.length;
        const isFirstGroup = gIdx === 0;
        const isLastGroup = gIdx === totalGroups - 1;
        const itemsList = group.items || [];
        const isSingleNonSize = !group.multiple && !isSizeGroup(group);
        const groupHasPrice = isSingleNonSize && optionGroupHasPrice(state.editingOptions, group);
        const hidePriceForOption = isSingleNonSize && !groupHasPrice;
        const isSize = isSizeGroup(group);

        const itemsRows = itemsList
          .map((item, iIdx) => {
            const avail = item.disponible !== false;
            const isFirstItem = iIdx === 0;
            const isLastItem = iIdx === itemsList.length - 1;
            const priceInputHtml = hidePriceForOption
              ? ''
              : `
                <div class="relative w-20 shrink-0">
                  <span class="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-stone-400">$</span>
                  <input
                    type="number"
                    inputmode="decimal"
                    min="0"
                    step="any"
                    data-opt-field="item-extra"
                    data-g="${gIdx}"
                    data-i="${iIdx}"
                    value="${Number(item.extra) || 0}"
                    aria-label="${isSize ? (editingIsDrink ? 'Precio del vaso' : 'Precio del tamaño') : 'Precio o extra'}"
                    class="w-full h-9 pl-5 pr-1.5 rounded-lg bg-stone-950 border border-white/10 text-xs text-japi-yellow font-bold focus:outline-none focus:border-japi-yellow"
                  />
                </div>
              `;
            return `
              <div class="flex items-center flex-wrap gap-1.5">
                <div class="inline-flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    data-opt-action="move-item-up"
                    data-g="${gIdx}"
                    data-i="${iIdx}"
                    ${isFirstItem ? 'disabled' : ''}
                    title="Subir opción"
                    aria-label="Subir opción"
                    class="h-9 w-7 rounded-lg bg-stone-950 border border-white/10 text-stone-300 hover:text-japi-yellow hover:border-japi-yellow/40 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center active:scale-90 transition"
                  >${lucideIcon('chevron-up', 'w-3.5 h-3.5')}</button>
                  <button
                    type="button"
                    data-opt-action="move-item-down"
                    data-g="${gIdx}"
                    data-i="${iIdx}"
                    ${isLastItem ? 'disabled' : ''}
                    title="Bajar opción"
                    aria-label="Bajar opción"
                    class="h-9 w-7 rounded-lg bg-stone-950 border border-white/10 text-stone-300 hover:text-japi-yellow hover:border-japi-yellow/40 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center active:scale-90 transition"
                  >${lucideIcon('chevron-down', 'w-3.5 h-3.5')}</button>
                </div>
                <input
                  type="text"
                  data-opt-field="item-nombre"
                  data-g="${gIdx}"
                  data-i="${iIdx}"
                  value="${escapeHtml(item.nombre || '')}"
                  placeholder="${isSize ? (editingIsDrink ? 'Ej. Vaso (500 ml), Litro (1 L)...' : 'Ej. Chico, Mediano, Grande...') : editingIsDrink ? 'Ej. Horchata, Fresa, Oreo...' : 'Ej. Verde, Roja, BBQ, Sin cebolla...'}"
                  class="flex-1 min-w-[7rem] h-9 rounded-lg bg-stone-950 border border-white/10 px-2.5 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-japi-yellow"
                />
                ${priceInputHtml}
                <button
                  type="button"
                  data-opt-action="toggle-item-avail"
                  data-g="${gIdx}"
                  data-i="${iIdx}"
                  title="${avail ? 'Disponible (toca para agotar)' : 'Agotado (toca para activar)'}"
                  class="h-9 px-2 rounded-lg border text-[10px] font-bold shrink-0 transition ${
                    avail
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-red-500/15 border-red-500/35 text-red-300'
                  }"
                >
                  ${avail ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  data-opt-action="remove-item"
                  data-g="${gIdx}"
                  data-i="${iIdx}"
                  aria-label="Quitar opción"
                  class="h-9 w-8 rounded-lg bg-stone-950 border border-white/10 text-stone-400 hover:text-red-400 flex items-center justify-center shrink-0 transition"
                >${lucideIcon('x', 'w-3.5 h-3.5')}</button>
              </div>
            `;
          })
          .join('');

        return `
          <div class="rounded-2xl bg-stone-900/90 border border-japi-yellow/20 p-3 space-y-2.5">
            <div class="flex items-center flex-wrap gap-1.5">
              <span class="h-9 px-2 rounded-lg bg-japi-yellow/15 border border-japi-yellow/35 text-[11px] font-extrabold text-japi-yellow inline-flex items-center justify-center shrink-0">
                #${gIdx + 1}
              </span>
              <input
                type="text"
                data-opt-field="group-titulo"
                data-g="${gIdx}"
                value="${escapeHtml(group.titulo || '')}"
                placeholder="Título del grupo (ej. Elige tu sabor)"
                class="flex-1 min-w-[8rem] h-9 rounded-lg bg-stone-950 border border-white/10 px-2.5 text-xs font-bold text-white placeholder:text-stone-500 focus:outline-none focus:border-japi-yellow"
              />
              <div class="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-opt-action="move-group-up"
                  data-g="${gIdx}"
                  ${isFirstGroup ? 'disabled' : ''}
                  title="Subir grupo"
                  aria-label="Subir grupo"
                  class="h-9 w-8 rounded-lg bg-stone-950 border border-white/10 text-stone-300 hover:text-japi-yellow hover:border-japi-yellow/45 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center active:scale-90 transition"
                >${lucideIcon('arrow-up', 'w-3.5 h-3.5')}</button>
                <button
                  type="button"
                  data-opt-action="move-group-down"
                  data-g="${gIdx}"
                  ${isLastGroup ? 'disabled' : ''}
                  title="Bajar grupo"
                  aria-label="Bajar grupo"
                  class="h-9 w-8 rounded-lg bg-stone-950 border border-white/10 text-stone-300 hover:text-japi-yellow hover:border-japi-yellow/45 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center active:scale-90 transition"
                >${lucideIcon('arrow-down', 'w-3.5 h-3.5')}</button>
                <button
                  type="button"
                  data-opt-action="remove-group"
                  data-g="${gIdx}"
                  aria-label="Eliminar grupo"
                  class="h-9 px-2.5 rounded-lg bg-red-950/50 border border-red-500/30 text-[11px] font-semibold text-red-300 hover:bg-red-950 transition shrink-0"
                >
                  Quitar
                </button>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-opt-action="toggle-required"
                data-g="${gIdx}"
                class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                  group.obligatorio
                    ? 'bg-japi-orange/20 border-japi-orange/50 text-ember-400'
                    : 'bg-stone-950 border-white/10 text-stone-400'
                }"
              >
                ${lucideIcon(group.obligatorio ? 'circle-dot' : 'circle', 'w-3 h-3 shrink-0')}
                <span>${group.obligatorio ? 'Obligatorio' : 'Opcional'}</span>
              </button>
              <button
                type="button"
                data-opt-action="toggle-multiple"
                data-g="${gIdx}"
                class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                  group.multiple
                    ? 'bg-japi-yellow/20 border-japi-yellow/50 text-japi-yellow'
                    : 'bg-stone-950 border-white/10 text-stone-400'
                }"
              >
                ${lucideIcon(group.multiple ? 'check-square' : 'disc', 'w-3 h-3 shrink-0')}
                <span>${group.multiple ? 'Varias opciones' : 'Solo 1 opción'}</span>
              </button>
              ${
                isSingleNonSize
                  ? `<button
                       type="button"
                       data-opt-action="toggle-con-precio"
                       data-g="${gIdx}"
                       title="${groupHasPrice ? 'Con precio por opción (toca para dejar sin precio)' : 'Sin precio (toca para activar precios por opción)'}"
                       class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95 transition ${
                         groupHasPrice
                           ? 'bg-japi-yellow/20 border-japi-yellow/55 text-japi-yellow'
                           : 'bg-stone-950 border-white/10 text-stone-400 hover:border-japi-yellow/40 hover:text-stone-200'
                       }"
                     >
                       ${lucideIcon(groupHasPrice ? 'dollar-sign' : 'tag', 'w-3 h-3 shrink-0')}
                       <span>${groupHasPrice ? 'Con precio' : editingIsDrink ? 'Solo sabor (sin precio)' : 'Solo selección (sin precio)'}</span>
                     </button>`
                  : isSize
                    ? `<span class="px-2 py-1 rounded-lg bg-japi-yellow/12 border border-japi-yellow/30 text-[10px] font-bold text-japi-yellow">${editingIsDrink ? 'Precio del vaso' : 'Precio por tamaño'}</span>`
                    : ''
              }
            </div>

            <div class="space-y-2 pt-1">
              ${itemsRows}
            </div>

            <button
              type="button"
              data-opt-action="add-item"
              data-g="${gIdx}"
              class="w-full h-9 rounded-xl border border-dashed border-japi-yellow/35 text-xs font-bold text-japi-yellow hover:bg-japi-yellow/10 inline-flex items-center justify-center gap-1 transition"
            >
              ${lucideIcon('plus', 'w-3.5 h-3.5 shrink-0')}
              <span>Agregar sabor / opción</span>
            </button>
          </div>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function getFlavorGroupIndex() {
    if (!state.editingOptions.length) return -1;
    const matchIdx = state.editingOptions.findIndex(
      (g) => !g.multiple && !isSizeGroup(g) && /sabor|jugo|agua|frapp|tradicional|especial/i.test(g.titulo || '')
    );
    if (matchIdx !== -1) return matchIdx;
    return state.editingOptions.findIndex((g) => !g.multiple && !isSizeGroup(g));
  }

  function getSizeGroupIndex() {
    if (!state.editingOptions.length) return -1;
    return state.editingOptions.findIndex((g) => isSizeGroup(g));
  }

  function updateCategorySpecificSections() {
    const isDrink = isDrinkCategory(els.prodCategory.value);
    els.adminFlavorsSection.classList.toggle('hidden', !isDrink);
    els.adminIngredientsSection.classList.toggle('hidden', isDrink);
    renderAdminOptionsEditor();
    if (isDrink) {
      renderQuickFlavorsList();
      renderQuickSizesList();
    } else {
      renderAdminIngredientsEditor();
    }
  }

  function renderQuickFlavorsList() {
    const gIdx = getFlavorGroupIndex();
    const group = gIdx !== -1 ? state.editingOptions[gIdx] : null;
    const items = group ? group.items || [] : [];

    if (!items.length) {
      els.quickFlavorsList.innerHTML = `
        <p class="text-[11px] text-stone-500">Aún no hay sabores. Escribe uno arriba y toca "+ Sabor".</p>
      `;
      return;
    }

    const showChipPrices = Boolean(group && optionGroupHasPrice(state.editingOptions, group));
    els.quickFlavorsList.innerHTML = items
      .map((item, iIdx) => {
        const avail = item.disponible !== false;
        const extra = Number(item.extra) || 0;
        return `
          <div class="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-xl border text-xs ${
            avail
              ? 'bg-charcoal-900 border-japi-yellow/35 text-white'
              : 'bg-red-950/35 border-red-500/30 text-stone-400 line-through'
          }">
            <span class="font-semibold">${escapeHtml(item.nombre || 'Sin nombre')}</span>
            ${showChipPrices && extra > 0 ? `<span class="text-[11px] font-extrabold text-japi-yellow">${formatMXN(extra)}</span>` : ''}
            <button
              type="button"
              data-quick-flavor="toggle"
              data-g="${gIdx}"
              data-i="${iIdx}"
              class="px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                avail ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/25 text-red-300'
              }"
            >${avail ? 'ON' : 'OFF'}</button>
            <button
              type="button"
              data-quick-flavor="remove"
              data-g="${gIdx}"
              data-i="${iIdx}"
              aria-label="Quitar sabor"
              class="h-5 w-5 rounded-md text-stone-400 hover:text-red-400 flex items-center justify-center"
            >${lucideIcon('x', 'w-3 h-3')}</button>
          </div>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function addQuickFlavor() {
    const name = els.quickFlavorName.value.trim();
    if (!name) {
      els.quickFlavorName.focus();
      return;
    }

    let gIdx = getFlavorGroupIndex();
    if (gIdx === -1) {
      state.editingOptions.unshift({
        titulo: 'Elige tu sabor',
        obligatorio: true,
        multiple: false,
        items: []
      });
      gIdx = 0;
    }

    const exists = state.editingOptions[gIdx].items.some(
      (it) => String(it.nombre || '').trim().toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      showToast(`El sabor "${name}" ya existe.`, 'info');
      return;
    }

    state.editingOptions[gIdx].items.push({
      nombre: name,
      extra: 0,
      disponible: true
    });

    els.quickFlavorName.value = '';
    els.quickFlavorName.focus();
    renderQuickFlavorsList();
    renderAdminOptionsEditor();
  }

  function renderQuickSizesList() {
    if (!els.quickSizesList) return;
    const gIdx = getSizeGroupIndex();
    const group = gIdx !== -1 ? state.editingOptions[gIdx] : null;
    const items = group ? group.items || [] : [];

    if (!items.length) {
      els.quickSizesList.innerHTML = `
        <p class="text-[11px] text-stone-500">Aún no hay tamaños. Agrega uno arriba (ej. Vaso 500 ml $25, Litro 1 L $35).</p>
      `;
      return;
    }

    els.quickSizesList.innerHTML = items
      .map((item, iIdx) => {
        const avail = item.disponible !== false;
        const price = Number(item.extra) || 0;
        return `
          <div class="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-xl border text-xs ${
            avail
              ? 'bg-charcoal-900 border-japi-yellow/35 text-white'
              : 'bg-red-950/35 border-red-500/30 text-stone-400 line-through'
          }">
            <span class="font-semibold">${escapeHtml(item.nombre || 'Sin nombre')}</span>
            <span class="text-[11px] font-extrabold text-japi-yellow">${formatMXN(price)}</span>
            <button
              type="button"
              data-quick-size="toggle"
              data-g="${gIdx}"
              data-i="${iIdx}"
              class="px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                avail ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/25 text-red-300'
              }"
            >${avail ? 'ON' : 'OFF'}</button>
            <button
              type="button"
              data-quick-size="remove"
              data-g="${gIdx}"
              data-i="${iIdx}"
              aria-label="Quitar tamaño"
              class="h-5 w-5 rounded-md text-stone-400 hover:text-red-400 flex items-center justify-center"
            >${lucideIcon('x', 'w-3 h-3')}</button>
          </div>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function addQuickSize() {
    if (!els.quickSizeName || !els.quickSizePrice) return;
    const name = els.quickSizeName.value.trim();
    const price = Math.max(0, Number(els.quickSizePrice.value) || 0);
    if (!name) {
      els.quickSizeName.focus();
      return;
    }
    if (price <= 0) {
      showToast('Escribe el precio del vaso para este tamaño.', 'error');
      els.quickSizePrice.focus();
      return;
    }

    let gIdx = getSizeGroupIndex();
    if (gIdx === -1) {
      state.editingOptions.push({
        titulo: 'Tamaño',
        obligatorio: true,
        multiple: false,
        items: []
      });
      gIdx = state.editingOptions.length - 1;
    }

    const exists = state.editingOptions[gIdx].items.some(
      (it) => String(it.nombre || '').trim().toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      showToast(`El tamaño "${name}" ya existe.`, 'info');
      return;
    }

    state.editingOptions[gIdx].items.push({
      nombre: name,
      extra: price,
      disponible: true
    });

    els.quickSizeName.value = '';
    els.quickSizePrice.value = '';
    els.quickSizeName.focus();
    renderQuickSizesList();
    renderAdminOptionsEditor();
  }

  const CUSTOM_INGREDIENTS_STORAGE_KEY = 'parrillita_japi_custom_ingredients_v1';

  function loadCustomQuickIngredients() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CUSTOM_INGREDIENTS_STORAGE_KEY) || '[]');
      return Array.isArray(parsed)
        ? parsed.map((s) => String(s || '').trim()).filter(Boolean)
        : [];
    } catch {
      return [];
    }
  }

  function rememberCustomQuickIngredients(names = []) {
    if (!Array.isArray(names) || !names.length) return;
    const saved = loadCustomQuickIngredients();
    const seen = new Set(saved.map((s) => normalizeText(s)));
    let changed = false;
    for (const raw of names) {
      const clean = String(raw || '').trim();
      if (!clean) continue;
      const key = normalizeText(clean);
      if (!seen.has(key)) {
        seen.add(key);
        saved.push(clean);
        changed = true;
      }
    }
    if (changed) {
      try {
        localStorage.setItem(CUSTOM_INGREDIENTS_STORAGE_KEY, JSON.stringify(saved));
      } catch {
        // Ignorar si localStorage está bloqueado
      }
    }
  }

  function getQuickIngredientsCatalog() {
    const result = [];
    const seen = new Set();

    const pushUnique = (raw) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = normalizeText(clean);
      if (!seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    };

    const baseCommon = typeof COMMON_INGREDIENTS !== 'undefined' ? COMMON_INGREDIENTS : [];
    baseCommon.forEach(pushUnique);

    // Ingredientes ya usados en cualquier platillo de Supabase (sincronizado entre celular y PC)
    (state.products || []).forEach((p) => {
      const list =
        typeof normalizeProductIngredients === 'function'
          ? normalizeProductIngredients(p.ingredientes)
          : [];
      list.forEach(pushUnique);
    });

    // Ingredientes personalizados guardados localmente y los del platillo en edición
    loadCustomQuickIngredients().forEach(pushUnique);
    (state.editingIngredients || []).forEach(pushUnique);

    return result;
  }

  function renderAdminIngredientsEditor() {
    if (!state.editingIngredients.length) {
      els.adminIngredientsList.innerHTML = `
        <p class="text-[11px] text-stone-500">Sin ingredientes listados aún. Agrégalos arriba o con los botones rápidos.</p>
      `;
    } else {
      els.adminIngredientsList.innerHTML = state.editingIngredients
        .map(
          (ing, idx) => `
            <span class="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-xl bg-emerald-950/45 border border-emerald-500/35 text-xs font-semibold text-emerald-100">
              <span>${escapeHtml(ing)}</span>
              <button
                type="button"
                data-remove-ingredient="${idx}"
                aria-label="Quitar ${escapeHtml(ing)}"
                class="h-5 w-5 rounded-md text-emerald-300/80 hover:text-red-300 hover:bg-red-500/15 flex items-center justify-center transition"
              >${lucideIcon('x', 'w-3 h-3')}</button>
            </span>
          `
        )
        .join('');
    }

    const activeSet = new Set(state.editingIngredients.map((i) => normalizeText(i)));
    const quickList = getQuickIngredientsCatalog();
    els.commonIngredientsChips.innerHTML = quickList
      .map((ing) => {
        const active = activeSet.has(normalizeText(ing));
        return `
          <button
            type="button"
            data-common-ingredient="${escapeHtml(ing)}"
            class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95 transition ${
              active
                ? 'bg-japi-yellow/20 border-japi-yellow text-japi-yellow'
                : 'bg-charcoal-900 border-white/10 text-stone-300 hover:border-japi-yellow/40'
            }"
          >
            ${lucideIcon(active ? 'check' : 'plus', 'w-3 h-3 shrink-0')}
            <span>${escapeHtml(ing)}</span>
          </button>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function addIngredientsFromInput() {
    const raw = els.quickIngredientInput.value.trim();
    if (!raw) {
      els.quickIngredientInput.focus();
      return;
    }

    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const existingKeys = new Set(state.editingIngredients.map((i) => normalizeText(i)));
    for (const part of parts) {
      const key = normalizeText(part);
      if (!existingKeys.has(key)) {
        state.editingIngredients.push(part);
        existingKeys.add(key);
      }
    }

    rememberCustomQuickIngredients(parts);

    els.quickIngredientInput.value = '';
    els.quickIngredientInput.focus();
    renderAdminIngredientsEditor();
  }

  function openProductModal(product = null, focusSection = null) {
    els.productForm.reset();
    els.prodImageFile.value = '';
    els.quickFlavorName.value = '';
    if (els.quickSizeName) els.quickSizeName.value = '';
    if (els.quickSizePrice) els.quickSizePrice.value = '';
    els.quickIngredientInput.value = '';
    els.newCategoryName.value = '';
    els.newCategoryPanel.classList.add('hidden');
    els.uploadStatusText.textContent = 'Se sube al bucket menu-images (optimizada automáticamente).';
    els.uploadBtnLabel.textContent = 'Subir foto desde celular';

    const defaultCat = state.categories[0]?.nombre || 'Especialidades';

    if (product) {
      els.productModalTitle.textContent = 'Editar platillo';
      els.prodId.value = product.id;
      els.prodName.value = product.nombre || '';
      els.prodPrice.value = product.precio ?? '';
      renderCategorySelect(product.categoria || defaultCat);
      els.prodDescription.value = product.descripcion || '';
      els.prodImageUrl.value = product.imagen_url || '';
      setSwitchState(els.prodAvailableToggle, Boolean(product.disponible));
      setSwitchState(els.prodFeaturedToggle, Boolean(product.destacado));
      updateImagePreview(product.imagen_url || '');
      state.editingOptions = cloneOptions(
        typeof normalizeProductOptions === 'function' ? normalizeProductOptions(product.opciones) : []
      );
      state.editingOptions = state.editingOptions.map((g) =>
        !g.multiple && !isSizeGroup(g)
          ? { ...g, con_precio: optionGroupHasPrice(state.editingOptions, g) }
          : g
      );
      state.editingIngredients = [
        ...(typeof normalizeProductIngredients === 'function'
          ? normalizeProductIngredients(product.ingredientes)
          : [])
      ];
    } else {
      els.productModalTitle.textContent = 'Nuevo platillo';
      els.prodId.value = '';
      renderCategorySelect(
        state.selectedCategory !== 'Todos' ? state.selectedCategory : defaultCat
      );
      setSwitchState(els.prodAvailableToggle, true);
      setSwitchState(els.prodFeaturedToggle, false);
      updateImagePreview('');
      state.editingOptions = [];
      state.editingIngredients = [];
    }

    renderAdminOptionsEditor();
    updateCategorySpecificSections();
    refreshLucideIcons();
    els.productModal.classList.remove('hidden-sheet');
    document.body.style.overflow = 'hidden';

    if (focusSection === 'flavors') {
      setTimeout(() => {
        els.adminFlavorsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        els.quickFlavorName.focus();
      }, 150);
    } else if (focusSection === 'ingredients') {
      setTimeout(() => {
        els.adminIngredientsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        els.quickIngredientInput.focus();
      }, 150);
    }
  }

  function closeProductModal() {
    els.productModal.classList.add('hidden-sheet');
    document.body.style.overflow = '';
  }

  async function handleImageFileSelected(e) {
    const file = e.target.files?.[0];
    if (!file || !supabaseClient) return;

    if (!file.type.startsWith('image/')) {
      showToast('Selecciona un archivo de imagen válido.', 'error');
      return;
    }

    state.isUploadingImage = true;
    els.saveProductBtn.disabled = true;
    els.uploadBtnLabel.textContent = 'Subiendo foto...';
    els.uploadStatusText.textContent = 'Optimizando y subiendo a Supabase Storage...';

    try {
      const optimizedBlob = await compressImage(file, 1000, 0.82);
      const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const filePath = `platillos/${safeName}`;

      const { error: uploadError } = await supabaseClient.storage
        .from(APP_CONFIG.storageBucket)
        .upload(filePath, optimizedBlob, {
          contentType: 'image/webp',
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabaseClient.storage
        .from(APP_CONFIG.storageBucket)
        .getPublicUrl(filePath);

      const publicUrl = publicUrlData?.publicUrl || '';
      els.prodImageUrl.value = publicUrl;
      updateImagePreview(publicUrl);
      els.uploadStatusText.textContent = '✅ Foto subida correctamente.';
      showToast('Foto subida al menú.', 'success');
    } catch (err) {
      console.error('Error al subir imagen:', err);
      els.uploadStatusText.textContent = 'Error al subir la foto. Verifica el bucket menu-images.';
      showToast('No se pudo subir la imagen.', 'error');
    } finally {
      state.isUploadingImage = false;
      els.saveProductBtn.disabled = false;
      els.uploadBtnLabel.textContent = 'Cambiar foto';
    }
  }

  function syncOptionInputsFromDOM() {
    if (!els.adminOptionsEditor) return;
    els.adminOptionsEditor.querySelectorAll('[data-opt-field]').forEach((el) => {
      const field = el.dataset.optField;
      const gIdx = Number(el.dataset.g);
      const iIdx = Number(el.dataset.i);
      const group = state.editingOptions[gIdx];
      if (!group) return;
      if (field === 'group-titulo') {
        group.titulo = el.value;
      } else if (field === 'item-nombre' && group.items?.[iIdx]) {
        group.items[iIdx].nombre = el.value;
      } else if (field === 'item-extra' && group.items?.[iIdx]) {
        const parsed = parseFloat(String(el.value).replace(',', '.'));
        group.items[iIdx].extra = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      }
    });
  }

  function sanitizeEditingOptions(rawOptions) {
    if (!Array.isArray(rawOptions)) return [];
    const normalized = rawOptions
      .filter((g) => g && typeof g === 'object' && Array.isArray(g.items) && g.items.length > 0)
      .map((g) => {
        const cleanItems = g.items
          .filter((it) => it && typeof it === 'object' && String(it.nombre || '').trim())
          .map((it) => {
            const parsed = Number(it.extra);
            return {
              nombre: String(it.nombre).trim(),
              extra: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
              disponible: it.disponible !== false
            };
          });
        return {
          titulo: String(g.titulo || 'Opciones').trim(),
          obligatorio: Boolean(g.obligatorio),
          multiple: Boolean(g.multiple),
          ...(typeof g.con_precio === 'boolean' ? { con_precio: g.con_precio } : {}),
          items: cleanItems
        };
      })
      .filter((g) => g.items.length > 0);

    return normalized.map((group) => {
      if (group.multiple || isSizeGroup(group)) return group;
      // En todos los platillos y bebidas:
      // - con_precio === true (o tiene precios > 0 sin apagarlo) -> conserva sus precios
      // - con_precio === false -> solo selección (extra = 0)
      const keepPrice =
        group.con_precio === true ||
        (group.con_precio !== false && group.items.some((it) => Number(it.extra) > 0));
      return {
        ...group,
        con_precio: keepPrice,
        items: keepPrice ? group.items : group.items.map((it) => ({ ...it, extra: 0 }))
      };
    });
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (!supabaseClient || state.isUploadingImage) return;

    // Leer siempre el último valor escrito en los inputs del editor antes de guardar
    syncOptionInputsFromDOM();

    const id = els.prodId.value.trim();
    const selectedCategory = els.prodCategory.value;
    const isDrink = isDrinkCategory(selectedCategory);
    const cleanedOptions = sanitizeEditingOptions(state.editingOptions);

    const cleanedIngredients =
      typeof normalizeProductIngredients === 'function'
        ? normalizeProductIngredients(state.editingIngredients)
        : [];

    const rawPriceVal = String(els.prodPrice.value ?? '').trim().replace(',', '.');
    let finalPrice = rawPriceVal === '' ? 0 : Number(rawPriceVal);
    if (finalPrice === 0) {
      const optionPrices = cleanedOptions
        .filter((g) => isSizeGroup(g) || (!g.multiple && g.con_precio === true))
        .flatMap((g) => g.items.map((it) => Number(it.extra) || 0))
        .filter((v) => v > 0);
      if (optionPrices.length > 0) {
        finalPrice = Math.min(...optionPrices);
      }
    }

    const payload = {
      nombre: els.prodName.value.trim(),
      precio: finalPrice,
      categoria: selectedCategory,
      descripcion: els.prodDescription.value.trim(),
      imagen_url: els.prodImageUrl.value.trim(),
      disponible: getSwitchState(els.prodAvailableToggle),
      destacado: getSwitchState(els.prodFeaturedToggle),
      opciones: cleanedOptions,
      ingredientes: isDrink ? [] : cleanedIngredients
    };

    if (!payload.nombre) {
      showToast('Escribe el nombre del platillo.', 'error');
      els.prodName.focus();
      return;
    }
    if (Number.isNaN(payload.precio) || payload.precio < 0) {
      showToast('Escribe un precio válido.', 'error');
      els.prodPrice.focus();
      return;
    }

    els.saveProductBtn.disabled = true;
    els.saveProductBtn.textContent = 'Guardando...';

    try {
      if (id) {
        const { data, error } = await supabaseClient
          .from('productos')
          .update(payload)
          .eq('id', id)
          .select()
          .single();

        if (error) throw error;
        const idx = state.products.findIndex((p) => String(p.id) === String(id));
        if (idx !== -1) state.products[idx] = data;
        showToast('Platillo actualizado ✅', 'success');
      } else {
        const { data, error } = await supabaseClient
          .from('productos')
          .insert(payload)
          .select()
          .single();

        if (error) throw error;
        state.products.unshift(data);
        showToast('Platillo agregado al menú 🎉', 'success');
      }

      renderProductsList();
      closeProductModal();
    } catch (err) {
      console.error('Error al guardar platillo:', err);
      if (/opciones|ingredientes/i.test(err?.message || '')) {
        showToast('Ejecuta el schema.sql actualizado (o haz git push) para activar sabores e ingredientes.', 'error');
      } else {
        showToast('No se pudo guardar el platillo.', 'error');
      }
    } finally {
      els.saveProductBtn.disabled = false;
      els.saveProductBtn.textContent = 'Guardar platillo';
    }
  }

  // =========================================================================
  // Eliminar Platillo
  // =========================================================================

  function openDeleteModal(product) {
    state.pendingDeleteId = product.id;
    els.deleteModalText.textContent = `Se eliminará "${product.nombre}" del menú de forma permanente.`;
    els.deleteModal.classList.remove('hidden-sheet');
    document.body.style.overflow = 'hidden';
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    els.deleteModal.classList.add('hidden-sheet');
    document.body.style.overflow = '';
  }

  async function confirmDeleteProduct() {
    if (!supabaseClient || state.pendingDeleteId == null) return;
    const idToDelete = state.pendingDeleteId;

    els.confirmDeleteBtn.disabled = true;
    els.confirmDeleteBtn.textContent = 'Eliminando...';

    const { error } = await supabaseClient.from('productos').delete().eq('id', idToDelete);

    els.confirmDeleteBtn.disabled = false;
    els.confirmDeleteBtn.textContent = 'Sí, eliminar';

    if (error) {
      console.error('Error al eliminar platillo:', error);
      showToast('No se pudo eliminar el platillo.', 'error');
      return;
    }

    state.products = state.products.filter((p) => String(p.id) !== String(idToDelete));
    renderProductsList();
    closeDeleteModal();
    showToast('Platillo eliminado.', 'info');
  }

  // =========================================================================
  // Eventos
  // =========================================================================

  function bindEvents() {
    // Login & Logout
    els.loginForm.addEventListener('submit', handleLogin);
    els.logoutBtn.addEventListener('click', handleLogout);

    // Master config
    els.masterOpenToggle.addEventListener('click', toggleStoreOpen);
    els.saveNoticeBtn.addEventListener('click', () => saveDailyNotice());
    els.clearNoticeBtn.addEventListener('click', () => saveDailyNotice(''));

    // Colapsar/expandir aviso del día en celular
    if (els.toggleNoticeMobileBtn && els.dailyNoticeBody) {
      els.toggleNoticeMobileBtn.addEventListener('click', () => {
        const isOpen = !els.dailyNoticeBody.classList.contains('hidden');
        els.dailyNoticeBody.classList.toggle('hidden', isOpen);
        els.toggleNoticeMobileBtn.setAttribute('aria-expanded', String(!isOpen));
        if (els.mobileNoticeChevron) {
          els.mobileNoticeChevron.style.transform = isOpen ? '' : 'rotate(180deg)';
        }
      });
    }

    // Agregar platillo
    els.addProductBtn.addEventListener('click', () => openProductModal(null));
    els.fabAddProduct.addEventListener('click', () => openProductModal(null));

    // Filtros y búsqueda
    els.adminSearchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderProductsList();
    });

    els.adminCategoryFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-admin-cat]');
      if (!btn) return;
      state.selectedCategory = btn.dataset.adminCat;
      renderCategoryFilters();
      renderProductsList();
    });

    if (els.adminAvailabilityFilters) {
      els.adminAvailabilityFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-avail-filter]');
        if (!btn) return;
        state.availabilityFilter = btn.dataset.availFilter;
        renderProductsList();
      });
    }

    // Acciones por platillo (delegación)
    els.adminProductsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      const product = state.products.find((p) => String(p.id) === String(id));
      if (!product) return;

      if (action === 'toggle-available') {
        handleQuickToggleAvailable(id, btn);
      } else if (action === 'edit') {
        openProductModal(product);
      } else if (action === 'edit-flavors') {
        openProductModal(product, 'flavors');
      } else if (action === 'edit-ingredients') {
        openProductModal(product, 'ingredients');
      } else if (action === 'delete') {
        openDeleteModal(product);
      }
    });

    // Modal de platillo
    els.closeProductModalBtn.addEventListener('click', closeProductModal);
    els.cancelProductBtn.addEventListener('click', closeProductModal);
    els.productModal.addEventListener('click', (e) => {
      if (e.target === els.productModal) closeProductModal();
    });

    els.prodImageFile.addEventListener('change', handleImageFileSelected);
    els.prodImageUrl.addEventListener('input', (e) => updateImagePreview(e.target.value));

    els.prodAvailableToggle.addEventListener('click', () => {
      setSwitchState(els.prodAvailableToggle, !getSwitchState(els.prodAvailableToggle));
    });
    els.prodFeaturedToggle.addEventListener('click', () => {
      setSwitchState(els.prodFeaturedToggle, !getSwitchState(els.prodFeaturedToggle));
    });

    // Cambiar entre sección de Sabores (Bebidas) e Ingredientes (Comida)
    els.prodCategory.addEventListener('change', updateCategorySpecificSections);

    // Gestor rápido de Categorías (crear, editar, eliminar)
    els.toggleNewCategoryBtn.addEventListener('click', () => {
      const opening = els.newCategoryPanel.classList.contains('hidden');
      els.newCategoryPanel.classList.toggle('hidden');
      if (opening) {
        resetCategoryEditorMode();
        renderCategoryCreatorUI();
        els.newCategoryName.focus();
      }
    });
    els.closeNewCategoryBtn.addEventListener('click', () => {
      resetCategoryEditorMode();
      els.newCategoryPanel.classList.add('hidden');
    });
    els.cancelEditCategoryBtn.addEventListener('click', () => {
      resetCategoryEditorMode();
      renderCategoryCreatorUI();
    });
    els.saveNewCategoryBtn.addEventListener('click', handleSaveCategory);
    els.newCategoryName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSaveCategory();
      }
    });
    els.newCategoryIconPicker.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-pick-cat-icon]');
      if (!btn) return;
      state.newCategoryIcon = btn.dataset.pickCatIcon;
      renderCategoryCreatorUI();
    });
    els.manageCategoriesList.addEventListener('click', (e) => {
      const editBtn = e.target.closest('button[data-edit-category]');
      if (editBtn) {
        startEditCategory(editBtn.dataset.editCategory);
        return;
      }
      const delBtn = e.target.closest('button[data-delete-category]');
      if (delBtn) {
        startDeleteCategory(delBtn.dataset.deleteCategory);
      }
    });
    els.cancelDeleteCategoryBtn.addEventListener('click', () => {
      state.pendingDeleteCategory = null;
      els.deleteCategoryConfirm.classList.add('hidden');
    });
    els.confirmDeleteCategoryBtn.addEventListener('click', confirmDeleteCategory);

    // Editor rápido de Sabores y Tamaños para Bebidas
    els.quickAddFlavorBtn.addEventListener('click', addQuickFlavor);
    els.quickFlavorName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addQuickFlavor();
      }
    });
    els.quickFlavorsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-quick-flavor]');
      if (!btn) return;
      const gIdx = Number(btn.dataset.g);
      const iIdx = Number(btn.dataset.i);
      const group = state.editingOptions[gIdx];
      if (!group || !group.items[iIdx]) return;

      if (btn.dataset.quickFlavor === 'toggle') {
        group.items[iIdx].disponible = group.items[iIdx].disponible === false;
      } else if (btn.dataset.quickFlavor === 'remove') {
        group.items.splice(iIdx, 1);
      }
      renderQuickFlavorsList();
      renderAdminOptionsEditor();
    });

    if (els.quickAddSizeBtn) {
      els.quickAddSizeBtn.addEventListener('click', addQuickSize);
    }
    if (els.quickSizeName) {
      els.quickSizeName.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          els.quickSizePrice?.focus();
        }
      });
    }
    if (els.quickSizePrice) {
      els.quickSizePrice.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          addQuickSize();
        }
      });
    }
    if (els.quickSizesList) {
      els.quickSizesList.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-quick-size]');
        if (!btn) return;
        const gIdx = Number(btn.dataset.g);
        const iIdx = Number(btn.dataset.i);
        const group = state.editingOptions[gIdx];
        if (!group || !group.items[iIdx]) return;

        if (btn.dataset.quickSize === 'toggle') {
          group.items[iIdx].disponible = group.items[iIdx].disponible === false;
        } else if (btn.dataset.quickSize === 'remove') {
          group.items.splice(iIdx, 1);
        }
        renderQuickSizesList();
        renderAdminOptionsEditor();
      });
    }

    // Editor rápido de Ingredientes para Platillos
    els.quickAddIngredientBtn.addEventListener('click', addIngredientsFromInput);
    els.quickIngredientInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addIngredientsFromInput();
      }
    });
    els.adminIngredientsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-remove-ingredient]');
      if (!btn) return;
      state.editingIngredients.splice(Number(btn.dataset.removeIngredient), 1);
      renderAdminIngredientsEditor();
    });
    els.commonIngredientsChips.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-common-ingredient]');
      if (!btn) return;
      const ing = btn.dataset.commonIngredient;
      const idx = state.editingIngredients.findIndex(
        (item) => normalizeText(item) === normalizeText(ing)
      );
      if (idx !== -1) state.editingIngredients.splice(idx, 1);
      else state.editingIngredients.push(ing);
      renderAdminIngredientsEditor();
    });

    els.addCustomOptionGroupBtn.addEventListener('click', () => {
      state.editingOptions.push({
        titulo: 'Elige tu opción',
        obligatorio: true,
        multiple: false,
        items: [{ nombre: '', extra: 0, disponible: true }]
      });
      renderAdminOptionsEditor();
    });

    // Eventos del editor visual de opciones (inputs y botones)
    const handleOptionEditorFieldChange = (e) => {
      const el = e.target;
      const field = el.dataset.optField;
      if (!field) return;
      const gIdx = Number(el.dataset.g);
      const iIdx = Number(el.dataset.i);
      const group = state.editingOptions[gIdx];
      if (!group) return;

      if (field === 'group-titulo') {
        const wasSize = isSizeGroup(group);
        group.titulo = el.value;
        if (wasSize !== isSizeGroup(group)) {
          renderAdminOptionsEditor();
        }
      } else if (field === 'item-nombre' && group.items[iIdx]) {
        group.items[iIdx].nombre = el.value;
      } else if (field === 'item-extra' && group.items[iIdx]) {
        const parsed = parseFloat(String(el.value).replace(',', '.'));
        group.items[iIdx].extra = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      }
      if (isDrinkCategory(els.prodCategory.value)) {
        renderQuickFlavorsList();
        renderQuickSizesList();
      }
    };
    els.adminOptionsEditor.addEventListener('input', handleOptionEditorFieldChange);
    els.adminOptionsEditor.addEventListener('change', handleOptionEditorFieldChange);

    els.adminOptionsEditor.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-opt-action]');
      if (!btn) return;
      const action = btn.dataset.optAction;
      const gIdx = Number(btn.dataset.g);
      const iIdx = Number(btn.dataset.i);
      const group = state.editingOptions[gIdx];
      if (!group) return;

      if (action === 'move-group-up' && gIdx > 0) {
        const [moved] = state.editingOptions.splice(gIdx, 1);
        state.editingOptions.splice(gIdx - 1, 0, moved);
      } else if (action === 'move-group-down' && gIdx < state.editingOptions.length - 1) {
        const [moved] = state.editingOptions.splice(gIdx, 1);
        state.editingOptions.splice(gIdx + 1, 0, moved);
      } else if (action === 'move-item-up' && iIdx > 0) {
        const [moved] = group.items.splice(iIdx, 1);
        group.items.splice(iIdx - 1, 0, moved);
      } else if (action === 'move-item-down' && iIdx < group.items.length - 1) {
        const [moved] = group.items.splice(iIdx, 1);
        group.items.splice(iIdx + 1, 0, moved);
      } else if (action === 'remove-group') {
        state.editingOptions.splice(gIdx, 1);
      } else if (action === 'toggle-required') {
        group.obligatorio = !group.obligatorio;
      } else if (action === 'toggle-multiple') {
        group.multiple = !group.multiple;
      } else if (action === 'toggle-con-precio') {
        group.con_precio = !optionGroupHasPrice(state.editingOptions, group);
      } else if (action === 'add-item') {
        group.items.push({ nombre: '', extra: 0, disponible: true });
      } else if (action === 'remove-item') {
        group.items.splice(iIdx, 1);
      } else if (action === 'toggle-item-avail' && group.items[iIdx]) {
        group.items[iIdx].disponible = group.items[iIdx].disponible === false;
      }
      renderAdminOptionsEditor();
      if (isDrinkCategory(els.prodCategory.value)) {
        renderQuickFlavorsList();
        renderQuickSizesList();
      }
    });

    els.productForm.addEventListener('submit', handleSaveProduct);

    // Modal eliminar
    els.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    els.confirmDeleteBtn.addEventListener('click', confirmDeleteProduct);
    els.deleteModal.addEventListener('click', (e) => {
      if (e.target === els.deleteModal) closeDeleteModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.deleteModal.classList.contains('hidden-sheet')) closeDeleteModal();
        else if (!els.productModal.classList.contains('hidden-sheet')) closeProductModal();
      }
    });
  }

  // =========================================================================
  // Inicialización
  // =========================================================================

  bindEvents();
  initAuth();
  refreshLucideIcons();
})();
