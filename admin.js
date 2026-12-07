/**
 * Panel de Dueños — La Parrillita JAPI
 * Supabase Auth (solo login), control de horario/aviso, CRUD de platillos y Storage (menu-images)
 */

(function () {
  'use strict';

  const state = {
    session: null,
    config: { id: 1, local_abierto: true, aviso_dia: '' },
    products: [],
    selectedCategory: 'Todos',
    searchQuery: '',
    pendingDeleteId: null,
    isUploadingImage: false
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
    dailyNoticeInput: document.getElementById('daily-notice-input'),
    clearNoticeBtn: document.getElementById('clear-notice-btn'),
    saveNoticeBtn: document.getElementById('save-notice-btn'),

    // Products list
    adminStats: document.getElementById('admin-stats'),
    addProductBtn: document.getElementById('add-product-btn'),
    fabAddProduct: document.getElementById('fab-add-product'),
    adminSearchInput: document.getElementById('admin-search-input'),
    adminCategoryFilters: document.getElementById('admin-category-filters'),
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
    prodDescription: document.getElementById('prod-description'),
    prodAvailableToggle: document.getElementById('prod-available-toggle'),
    prodFeaturedToggle: document.getElementById('prod-featured-toggle'),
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
      const [configRes, productsRes] = await Promise.all([
        supabaseClient
          .from('configuracion')
          .select('id, local_abierto, aviso_dia')
          .eq('id', 1)
          .maybeSingle(),
        supabaseClient
          .from('productos')
          .select('id, nombre, descripcion, precio, categoria, imagen_url, disponible, destacado')
          .order('categoria', { ascending: true })
          .order('nombre', { ascending: true })
      ]);

      if (configRes.error) throw configRes.error;
      if (productsRes.error) throw productsRes.error;

      state.config = configRes.data || { id: 1, local_abierto: true, aviso_dia: '' };
      state.products = productsRes.data || [];

      renderConfigCard();
      renderCategoryFilters();
      renderProductsList();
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

    els.dailyNoticeInput.value = state.config.aviso_dia || '';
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
    showToast(aviso ? 'Aviso del día actualizado.' : 'Aviso del día eliminado.', 'success');
  }

  // =========================================================================
  // Lista de Platillos + Toggle rápido de disponibilidad
  // =========================================================================

  function renderCategoryFilters() {
    const tabs = ['Todos', ...APP_CONFIG.categories];
    els.adminCategoryFilters.innerHTML = tabs
      .map((cat) => {
        const active = state.selectedCategory === cat;
        return `
          <button
            type="button"
            data-admin-cat="${escapeHtml(cat)}"
            class="shrink-0 h-9 px-3.5 rounded-xl text-xs font-bold border transition active:scale-95 ${
              active
                ? 'bg-japi-yellow text-charcoal-950 border-japi-yellow'
                : 'bg-charcoal-900 text-stone-200 border-japi-yellow/15 hover:text-white'
            }"
          >
            ${escapeHtml(cat)}
          </button>
        `;
      })
      .join('');
  }

  function getFilteredAdminProducts() {
    const q = normalizeText(state.searchQuery.trim());
    return state.products.filter((p) => {
      const catOk = state.selectedCategory === 'Todos' || p.categoria === state.selectedCategory;
      const queryOk =
        !q ||
        normalizeText(p.nombre).includes(q) ||
        normalizeText(p.descripcion).includes(q) ||
        normalizeText(p.categoria).includes(q);
      return catOk && queryOk;
    });
  }

  function renderProductsList() {
    const total = state.products.length;
    const availableCount = state.products.filter((p) => p.disponible).length;
    const soldOutCount = total - availableCount;
    els.adminStats.textContent = `${total} platillos · ${availableCount} disponibles · ${soldOutCount} agotados`;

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
        return `
          <article class="card-surface rounded-2xl p-3.5 flex flex-col gap-3 ${
            isAvailable ? '' : 'opacity-75 border-red-500/20'
          }">
            <div class="flex items-center gap-3">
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
                  ${p.destacado ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">⭐</span>` : ''}
                </div>
                <p class="text-[11px] text-stone-400 truncate">${escapeHtml(p.categoria)}</p>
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

            <!-- Acciones rápidas (Editar / Eliminar) -->
            <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-white/5">
              <p class="text-xs text-stone-400 truncate flex-1">
                ${escapeHtml(p.descripcion || 'Sin descripción')}
              </p>
              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-action="edit"
                  data-id="${escapeHtml(p.id)}"
                  class="h-9 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 border border-white/10 text-xs font-semibold text-stone-200 active:scale-95 transition"
                >
                  ✏️ Editar
                </button>
                <button
                  type="button"
                  data-action="delete"
                  data-id="${escapeHtml(p.id)}"
                  aria-label="Eliminar ${escapeHtml(p.nombre)}"
                  class="h-9 w-9 rounded-xl bg-stone-900 hover:bg-red-950/60 border border-white/10 hover:border-red-500/30 text-stone-400 hover:text-red-300 flex items-center justify-center active:scale-95 transition"
                >
                  🗑️
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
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
      next ? `${product.nombre}: Disponible ✅` : `${product.nombre}: Marcado como Agotado`,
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

  function openProductModal(product = null) {
    els.productForm.reset();
    els.prodImageFile.value = '';
    els.uploadStatusText.textContent = 'Se sube al bucket menu-images (optimizada automáticamente).';
    els.uploadBtnLabel.textContent = 'Subir foto desde celular';

    if (product) {
      els.productModalTitle.textContent = 'Editar platillo';
      els.prodId.value = product.id;
      els.prodName.value = product.nombre || '';
      els.prodPrice.value = product.precio ?? '';
      els.prodCategory.value = product.categoria || APP_CONFIG.categories[0];
      els.prodDescription.value = product.descripcion || '';
      els.prodImageUrl.value = product.imagen_url || '';
      setSwitchState(els.prodAvailableToggle, Boolean(product.disponible));
      setSwitchState(els.prodFeaturedToggle, Boolean(product.destacado));
      updateImagePreview(product.imagen_url || '');
    } else {
      els.productModalTitle.textContent = 'Nuevo platillo';
      els.prodId.value = '';
      els.prodCategory.value =
        state.selectedCategory !== 'Todos' ? state.selectedCategory : APP_CONFIG.categories[0];
      setSwitchState(els.prodAvailableToggle, true);
      setSwitchState(els.prodFeaturedToggle, false);
      updateImagePreview('');
    }

    els.productModal.classList.remove('hidden-sheet');
    document.body.style.overflow = 'hidden';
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

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (!supabaseClient || state.isUploadingImage) return;

    const id = els.prodId.value.trim();
    const payload = {
      nombre: els.prodName.value.trim(),
      precio: Number(els.prodPrice.value),
      categoria: els.prodCategory.value,
      descripcion: els.prodDescription.value.trim(),
      imagen_url: els.prodImageUrl.value.trim(),
      disponible: getSwitchState(els.prodAvailableToggle),
      destacado: getSwitchState(els.prodFeaturedToggle)
    };

    if (!payload.nombre || Number.isNaN(payload.precio) || payload.precio < 0) {
      showToast('Completa el nombre y un precio válido.', 'error');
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
      showToast('No se pudo guardar el platillo.', 'error');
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
})();
