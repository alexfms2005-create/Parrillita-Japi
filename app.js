/**
 * Vista Cliente — La Parrillita JAPI
 * Vanilla JS + Supabase + Carrito persistente en localStorage + Pedido por WhatsApp
 */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    CART: 'parrillita_japi_cart_v1',
    CUSTOMER: 'parrillita_japi_customer_v1'
  };

  const CATEGORY_ICONS = {
    Todos: '🍽️',
    Especialidades: '🔥',
    'Tacos y Antojitos': '🌮',
    Desayunos: '🍳',
    Bebidas: '🧋'
  };

  // Estado global de la vista cliente
  const state = {
    config: { local_abierto: true, aviso_dia: '' },
    products: [],
    selectedCategory: 'Todos',
    searchQuery: '',
    cart: [], // [{ id, nombre, precio, imagen_url, quantity }]
    customerName: '',
    notes: '',
    pickupMode: '20', // '15', '20', '30', '45', '60', 'custom'
    customPickupTime: '',
    isDemoMode: false
  };

  // Referencias al DOM
  const els = {
    toastContainer: document.getElementById('toast-container'),
    statusBanner: document.getElementById('status-banner'),
    statusDot: document.getElementById('status-dot'),
    statusLabel: document.getElementById('status-label'),
    demoBadge: document.getElementById('demo-badge'),
    dailyNotice: document.getElementById('daily-notice'),
    closedAlert: document.getElementById('closed-alert'),

    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    categoryTabs: document.getElementById('category-tabs'),

    sectionTitle: document.getElementById('section-title'),
    resultsCount: document.getElementById('results-count'),
    loadingSkeleton: document.getElementById('loading-skeleton'),
    menuGrid: document.getElementById('menu-grid'),
    emptyState: document.getElementById('empty-state'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),

    floatingCart: document.getElementById('floating-cart'),
    openCartBtn: document.getElementById('open-cart-btn'),
    floatingCartCount: document.getElementById('floating-cart-count'),
    floatingCartTotal: document.getElementById('floating-cart-total'),
    floatingCartSubtitle: document.getElementById('floating-cart-subtitle'),

    cartModal: document.getElementById('cart-modal'),
    closeCartBtn: document.getElementById('close-cart-btn'),
    clearCartBtn: document.getElementById('clear-cart-btn'),
    cartItemsList: document.getElementById('cart-items-list'),
    orderNotes: document.getElementById('order-notes'),
    customerName: document.getElementById('customer-name'),
    pickupPresets: document.getElementById('pickup-presets'),
    customTimeWrapper: document.getElementById('custom-time-wrapper'),
    customPickupTime: document.getElementById('custom-pickup-time'),
    pickupPreview: document.getElementById('pickup-preview'),
    cartModalTotal: document.getElementById('cart-modal-total'),
    cartClosedWarning: document.getElementById('cart-closed-warning'),
    confirmWhatsappBtn: document.getElementById('confirm-whatsapp-btn')
  };

  // =========================================================================
  // Utilidades
  // =========================================================================

  function formatMXN(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: num % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2
    }).format(num);
  }

  function formatMXNExact(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  }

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

  function getFallbackImageUrl() {
    return 'Imagenes/Logo.jpeg';
  }

  let toastTimeout = null;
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

    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      els.toastContainer.innerHTML = '';
    }, 3000);
  }

  // =========================================================================
  // Persistencia localStorage
  // =========================================================================

  function loadPersistedData() {
    try {
      const savedCart = JSON.parse(localStorage.getItem(STORAGE_KEYS.CART) || '[]');
      if (Array.isArray(savedCart)) {
        state.cart = savedCart.filter(
          (item) => item && item.id != null && Number(item.quantity) > 0
        );
      }
    } catch {
      state.cart = [];
    }

    try {
      const savedCustomer = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMER) || '{}');
      if (savedCustomer && typeof savedCustomer === 'object') {
        state.customerName = savedCustomer.customerName || '';
        state.notes = savedCustomer.notes || '';
        state.pickupMode = savedCustomer.pickupMode || '20';
        state.customPickupTime = savedCustomer.customPickupTime || '';
      }
    } catch {
      // Ignorar datos corruptos
    }

    els.customerName.value = state.customerName;
    els.orderNotes.value = state.notes;
    els.customPickupTime.value = state.customPickupTime;
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(state.cart));
    } catch {
      // Ignorar si almacenamiento está lleno o bloqueado
    }
  }

  function saveCustomerPrefs() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CUSTOMER,
        JSON.stringify({
          customerName: state.customerName,
          notes: state.notes,
          pickupMode: state.pickupMode,
          customPickupTime: state.customPickupTime
        })
      );
    } catch {
      // Ignorar
    }
  }

  // Sincronizar carrito contra los productos reales cargados (precios y disponibilidad actual)
  function reconcileCartWithMenu() {
    if (!state.products.length || !state.cart.length) return;

    const productMap = new Map(state.products.map((p) => [String(p.id), p]));
    let removedCount = 0;

    state.cart = state.cart
      .map((item) => {
        const fresh = productMap.get(String(item.id));
        if (!fresh || !fresh.disponible) {
          removedCount += 1;
          return null;
        }
        return {
          ...item,
          nombre: fresh.nombre,
          precio: Number(fresh.precio),
          imagen_url: fresh.imagen_url
        };
      })
      .filter(Boolean);

    saveCart();
    if (removedCount > 0) {
      showToast('Quitamos platillos agotados de tu carrito.', 'info');
    }
  }

  // =========================================================================
  // Carga de datos desde Supabase (o fallback demo si aún no se configura)
  // =========================================================================

  async function fetchData() {
    if (!supabaseClient) {
      state.isDemoMode = true;
      state.config = { ...DEMO_CONFIG };
      state.products = [...DEMO_PRODUCTS];
      els.demoBadge.classList.remove('hidden');
      renderAll();
      return;
    }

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
          .order('destacado', { ascending: false })
          .order('nombre', { ascending: true })
      ]);

      if (configRes.error) throw configRes.error;
      if (productsRes.error) throw productsRes.error;

      state.config = configRes.data || { local_abierto: true, aviso_dia: '' };
      state.products = productsRes.data || [];
      reconcileCartWithMenu();
      renderAll();
    } catch (err) {
      console.error('Error al cargar datos de Supabase:', err?.code, err?.message, err?.details, err);
      els.statusLabel.textContent = 'Error de conexión';
      els.statusDot.className = 'relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-400 shrink-0';
      els.dailyNotice.textContent = err?.message
        ? `Detalle: ${err.message}`
        : 'Revisa las credenciales y permisos RLS en Supabase.';
      showToast('No pudimos conectar con Supabase (401/permisos). Revisa la consola.', 'error');
      els.loadingSkeleton.classList.add('hidden');
      els.emptyState.classList.remove('hidden');
    }
  }

  // =========================================================================
  // Renderizado de UI
  // =========================================================================

  function renderAll() {
    renderStatusBanner();
    renderCategoryTabs();
    renderMenu();
    renderFloatingCart();
    updatePickupUI();
    els.loadingSkeleton.classList.add('hidden');
  }

  function getStoreOpenStatus() {
    const manualOpen = Boolean(state.config.local_abierto);
    const schedule =
      typeof getBusinessScheduleStatus === 'function'
        ? getBusinessScheduleStatus()
        : { isWithinHours: true, nextOpenText: 'Abre Lunes a Viernes 9:00 a.m.' };

    const isOpen = manualOpen && schedule.isWithinHours;
    return {
      isOpen,
      closedByManual: !manualOpen,
      closedBySchedule: manualOpen && !schedule.isWithinHours,
      nextOpenText: schedule.nextOpenText
    };
  }

  function renderStatusBanner() {
    const { isOpen, closedByManual, nextOpenText } = getStoreOpenStatus();
    const notice = (state.config.aviso_dia || '').trim();

    if (isOpen) {
      els.statusBanner.className =
        'mt-3.5 rounded-2xl border border-emerald-500/30 bg-emerald-950/40 px-3.5 py-2.5 transition-colors';
      els.statusDot.className =
        'relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 status-dot-open shrink-0';
      els.statusLabel.textContent = 'Abierto ahora';
      els.statusLabel.className =
        'text-xs font-extrabold uppercase tracking-wider text-emerald-300';
      els.closedAlert.classList.add('hidden');
    } else {
      els.statusBanner.className =
        'mt-3.5 rounded-2xl border border-red-500/35 bg-red-950/45 px-3.5 py-2.5 transition-colors';
      els.statusDot.className =
        'relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500 shrink-0';
      els.statusLabel.textContent = closedByManual
        ? 'Cerrado por el momento'
        : `Cerrado · ${nextOpenText}`;
      els.statusLabel.className =
        'text-xs font-extrabold uppercase tracking-wider text-red-300';
      els.closedAlert.classList.remove('hidden');
    }

    if (notice) {
      els.dailyNotice.textContent = notice;
      els.dailyNotice.classList.remove('hidden');
    } else {
      els.dailyNotice.textContent = '';
      els.dailyNotice.classList.add('hidden');
    }

    // Actualizar botón del carrito si el local está cerrado
    els.cartClosedWarning.classList.toggle('hidden', isOpen);
    els.confirmWhatsappBtn.disabled = !isOpen || state.cart.length === 0;
  }

  function renderCategoryTabs() {
    const tabs = ['Todos', ...APP_CONFIG.categories];
    els.categoryTabs.innerHTML = tabs
      .map((cat) => {
        const active = state.selectedCategory === cat;
        const icon = CATEGORY_ICONS[cat] || '🍴';
        return `
          <button
            type="button"
            data-category="${escapeHtml(cat)}"
            class="shrink-0 h-10 px-3.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition active:scale-95 ${
              active
                ? 'bg-japi-yellow text-charcoal-950 border-japi-yellow shadow-md shadow-japi-yellow/25'
                : 'bg-charcoal-900/95 text-stone-200 border-japi-yellow/15 hover:border-japi-yellow/40 hover:text-white'
            }"
          >
            <span>${icon}</span>
            <span>${escapeHtml(cat)}</span>
          </button>
        `;
      })
      .join('');
  }

  function getFilteredProducts() {
    const q = normalizeText(state.searchQuery.trim());
    return state.products
      .filter((p) => {
        const matchesCategory =
          state.selectedCategory === 'Todos' || p.categoria === state.selectedCategory;
        const matchesQuery =
          !q ||
          normalizeText(p.nombre).includes(q) ||
          normalizeText(p.descripcion).includes(q) ||
          normalizeText(p.categoria).includes(q);
        return matchesCategory && matchesQuery;
      })
      .sort((a, b) => {
        // Disponibles primero, luego destacados, luego orden alfabético
        if (a.disponible !== b.disponible) return a.disponible ? -1 : 1;
        if (a.destacado !== b.destacado) return a.destacado ? -1 : 1;
        return a.nombre.localeCompare(b.nombre, 'es');
      });
  }

  function getCartItemQuantity(productId) {
    const found = state.cart.find((item) => String(item.id) === String(productId));
    return found ? found.quantity : 0;
  }

  function renderMenu() {
    const list = getFilteredProducts();
    const { isOpen } = getStoreOpenStatus();

    els.sectionTitle.textContent =
      state.selectedCategory === 'Todos' ? 'Menú completo' : state.selectedCategory;
    els.resultsCount.textContent = `${list.length} ${list.length === 1 ? 'platillo' : 'platillos'}`;

    if (list.length === 0) {
      els.menuGrid.classList.add('hidden');
      els.emptyState.classList.remove('hidden');
      return;
    }

    els.emptyState.classList.add('hidden');
    els.menuGrid.classList.remove('hidden');

    els.menuGrid.innerHTML = list
      .map((product) => {
        const qty = getCartItemQuantity(product.id);
        const available = Boolean(product.disponible);
        const fallbackImg = getFallbackImageUrl();
        const imgSrc = product.imagen_url ? product.imagen_url : fallbackImg;

        let actionHtml = '';
        if (!available) {
          actionHtml = `
            <span class="inline-flex items-center px-3 py-1.5 rounded-xl bg-stone-800/90 border border-white/5 text-xs font-bold text-stone-400">
              Agotado
            </span>
          `;
        } else if (!isOpen) {
          actionHtml = `
            <button
              type="button"
              disabled
              class="h-9 px-3 rounded-xl bg-stone-800 text-stone-500 text-xs font-semibold cursor-not-allowed"
            >
              Local cerrado
            </button>
          `;
        } else if (qty > 0) {
          actionHtml = `
            <div class="inline-flex items-center gap-1 bg-charcoal-950/90 border border-japi-yellow/45 rounded-xl p-0.5">
              <button
                type="button"
                data-action="dec"
                data-id="${escapeHtml(product.id)}"
                aria-label="Quitar uno de ${escapeHtml(product.nombre)}"
                class="h-8 w-8 rounded-lg bg-charcoal-800 hover:bg-stone-700 text-white font-bold flex items-center justify-center active:scale-90 transition"
              >−</button>
              <span class="w-6 text-center text-sm font-extrabold text-japi-yellow">${qty}</span>
              <button
                type="button"
                data-action="inc"
                data-id="${escapeHtml(product.id)}"
                aria-label="Agregar otro ${escapeHtml(product.nombre)}"
                class="h-8 w-8 rounded-lg bg-japi-orange hover:bg-ember-600 text-white font-bold flex items-center justify-center active:scale-90 transition"
              >+</button>
            </div>
          `;
        } else {
          actionHtml = `
            <button
              type="button"
              data-action="add"
              data-id="${escapeHtml(product.id)}"
              class="h-9 px-3.5 rounded-xl bg-ember-500 hover:bg-ember-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1 shadow-md shadow-ember-600/20 active:scale-95 transition"
            >
              <span class="text-base leading-none">+</span>
              <span>Agregar</span>
            </button>
          `;
        }

        return `
          <article class="card-surface rounded-2xl p-3 flex gap-3.5 relative overflow-hidden transition ${
            available ? 'hover:border-white/20' : 'opacity-60'
          }">
            <!-- Foto del platillo -->
            <div class="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-stone-900 shrink-0 ring-1 ring-white/10">
              <img
                src="${escapeHtml(imgSrc)}"
                alt="${escapeHtml(product.nombre)}"
                loading="lazy"
                onerror="this.onerror=null;this.src='${fallbackImg}';"
                class="w-full h-full object-cover ${available ? '' : 'grayscale'}"
              />
              ${
                !available
                  ? `<div class="absolute inset-0 bg-black/55 flex items-center justify-center">
                       <span class="px-2 py-0.5 rounded-md bg-red-600/95 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
                         Agotado
                       </span>
                     </div>`
                  : product.destacado
                    ? `<span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-charcoal-950/85 backdrop-blur-sm border border-japi-yellow/60 text-[10px] font-extrabold text-japi-yellow">
                         ⭐ Top
                       </span>`
                    : ''
              }
            </div>

            <!-- Información -->
            <div class="flex-1 min-w-0 flex flex-col justify-between">
              <div>
                <div class="flex items-start justify-between gap-2">
                  <h3 class="font-display font-bold text-base text-white leading-snug">
                    ${escapeHtml(product.nombre)}
                  </h3>
                </div>
                <p class="text-xs text-stone-400 mt-1 line-clamp-2 leading-relaxed">
                  ${escapeHtml(product.descripcion || product.categoria)}
                </p>
              </div>

              <div class="flex items-center justify-between gap-2 mt-2.5 pt-1">
                <span class="font-display text-lg font-extrabold text-japi-yellow">
                  ${formatMXN(product.precio)}
                </span>
                ${actionHtml}
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // =========================================================================
  // Carrito de compras
  // =========================================================================

  function getCartTotals() {
    let count = 0;
    let total = 0;
    for (const item of state.cart) {
      count += item.quantity;
      total += Number(item.precio) * item.quantity;
    }
    return { count, total };
  }

  function addToCart(productId) {
    const { isOpen, closedByManual, nextOpenText } = getStoreOpenStatus();
    if (!isOpen) {
      showToast(
        closedByManual
          ? 'El local está cerrado en este momento.'
          : `Estamos fuera de horario (${nextOpenText}).`,
        'error'
      );
      return;
    }

    const product = state.products.find((p) => String(p.id) === String(productId));
    if (!product || !product.disponible) {
      showToast('Este platillo se encuentra agotado.', 'error');
      return;
    }

    const existing = state.cart.find((item) => String(item.id) === String(productId));
    if (existing) {
      existing.quantity += 1;
    } else {
      state.cart.push({
        id: product.id,
        nombre: product.nombre,
        precio: Number(product.precio),
        imagen_url: product.imagen_url || '',
        quantity: 1
      });
    }

    saveCart();
    renderMenu();
    renderFloatingCart();
    renderCartModalItems();
  }

  function decrementCartItem(productId) {
    const idx = state.cart.findIndex((item) => String(item.id) === String(productId));
    if (idx === -1) return;

    if (state.cart[idx].quantity > 1) {
      state.cart[idx].quantity -= 1;
    } else {
      state.cart.splice(idx, 1);
    }

    saveCart();
    renderMenu();
    renderFloatingCart();
    renderCartModalItems();

    if (state.cart.length === 0) {
      closeCartModal();
    }
  }

  function removeCartItem(productId) {
    state.cart = state.cart.filter((item) => String(item.id) !== String(productId));
    saveCart();
    renderMenu();
    renderFloatingCart();
    renderCartModalItems();

    if (state.cart.length === 0) {
      closeCartModal();
    }
  }

  function clearCart() {
    state.cart = [];
    saveCart();
    renderMenu();
    renderFloatingCart();
    renderCartModalItems();
    closeCartModal();
    showToast('Carrito vaciado.', 'info');
  }

  function renderFloatingCart() {
    const { count, total } = getCartTotals();
    els.floatingCartCount.textContent = String(count);
    els.floatingCartTotal.textContent = formatMXN(total);

    if (count > 0) {
      const { isOpen } = getStoreOpenStatus();
      els.floatingCart.classList.remove('cart-hidden');
      els.floatingCartSubtitle.textContent = isOpen
        ? 'Para recoger · Pago en efectivo'
        : 'Local cerrado por el momento';
    } else {
      els.floatingCart.classList.add('cart-hidden');
    }
  }

  function renderCartModalItems() {
    const { total } = getCartTotals();
    const { isOpen } = getStoreOpenStatus();
    els.cartModalTotal.textContent = formatMXNExact(total);
    els.confirmWhatsappBtn.disabled = !isOpen || state.cart.length === 0;

    if (state.cart.length === 0) {
      els.cartItemsList.innerHTML = `
        <div class="text-center py-8 text-stone-400 text-sm">
          Tu carrito está vacío.
        </div>
      `;
      return;
    }

    els.cartItemsList.innerHTML = state.cart
      .map((item) => {
        const subtotal = Number(item.precio) * item.quantity;
        return `
          <div class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-stone-900/90 border border-white/5">
            <div class="min-w-0 flex-1">
              <p class="font-semibold text-sm text-white truncate">${escapeHtml(item.nombre)}</p>
              <p class="text-xs text-stone-400 mt-0.5">
                ${formatMXN(item.precio)} c/u · <span class="text-japi-yellow font-semibold">${formatMXN(subtotal)}</span>
              </p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-cart-action="dec"
                data-id="${escapeHtml(item.id)}"
                aria-label="Restar"
                class="h-8 w-8 rounded-lg bg-stone-800 hover:bg-stone-700 text-white font-bold flex items-center justify-center active:scale-90 transition"
              >−</button>
              <span class="w-6 text-center text-sm font-bold text-white">${item.quantity}</span>
              <button
                type="button"
                data-cart-action="inc"
                data-id="${escapeHtml(item.id)}"
                aria-label="Sumar"
                class="h-8 w-8 rounded-lg bg-ember-500 hover:bg-ember-600 text-white font-bold flex items-center justify-center active:scale-90 transition"
              >+</button>
              <button
                type="button"
                data-cart-action="remove"
                data-id="${escapeHtml(item.id)}"
                aria-label="Eliminar producto"
                class="h-8 w-8 rounded-lg text-stone-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center transition ml-0.5"
              >
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function openCartModal() {
    renderCartModalItems();
    updatePickupUI();
    els.cartModal.classList.remove('hidden-sheet');
    document.body.style.overflow = 'hidden';
  }

  function closeCartModal() {
    els.cartModal.classList.add('hidden-sheet');
    document.body.style.overflow = '';
  }

  // =========================================================================
  // Hora estimada de recolección y Generador de WhatsApp
  // =========================================================================

  function formatTime12h(date) {
    return date.toLocaleTimeString('es-MX', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }

  function formatHHMMTo12h(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return '';
    const [hStr, mStr] = hhmm.split(':');
    const d = new Date();
    d.setHours(Number(hStr), Number(mStr), 0, 0);
    return formatTime12h(d);
  }

  function getPickupLabel() {
    if (state.pickupMode === 'custom') {
      if (!state.customPickupTime) return '';
      return formatHHMMTo12h(state.customPickupTime);
    }
    const mins = Number(state.pickupMode) || 20;
    const target = new Date(Date.now() + mins * 60 * 1000);
    const labelMins = mins === 60 ? 'en 1 hora' : `en ${mins} min`;
    return `${formatTime12h(target)} (${labelMins})`;
  }

  function updatePickupUI() {
    const buttons = els.pickupPresets.querySelectorAll('.pickup-btn');
    buttons.forEach((btn) => {
      const active = btn.dataset.pickup === state.pickupMode;
      btn.className = active
        ? 'pickup-btn h-10 rounded-xl border border-japi-yellow bg-japi-yellow/20 text-xs font-bold text-japi-yellow transition'
        : 'pickup-btn h-10 rounded-xl border border-white/10 bg-stone-900 text-xs font-semibold text-stone-300 hover:border-japi-yellow/40 transition';
    });

    const isCustom = state.pickupMode === 'custom';
    els.customTimeWrapper.classList.toggle('hidden', !isCustom);

    const preview = getPickupLabel();
    els.pickupPreview.textContent = preview
      ? `⏰ Hora estimada: ${preview}`
      : 'Selecciona la hora exacta en la que pasarás a recoger.';
  }

  function buildWhatsAppMessage() {
    const { total } = getCartTotals();
    const customer = state.customerName.trim();
    const notes = state.notes.trim();
    const pickupText = getPickupLabel();

    const itemLines = state.cart
      .map((item) => {
        const lineTotal = formatMXNExact(Number(item.precio) * item.quantity);
        return `• ${item.quantity}x ${item.nombre} — ${lineTotal}`;
      })
      .join('\n');

    const lines = [
      `🔥 *NUEVO PEDIDO — ${APP_CONFIG.businessName}* 🔥`,
      '',
      `👤 *Cliente:* ${customer}`,
      `⏰ *Hora para recoger:* ${pickupText}`,
      '',
      '🍽️ *Resumen del pedido:*',
      itemLines,
      ''
    ];

    if (notes) {
      lines.push(`📝 *Notas:* ${notes}`, '');
    }

    lines.push(
      `💵 *Total a pagar en efectivo:* ${formatMXNExact(total)} MXN`,
      `📍 *Recoger en:* ${APP_CONFIG.address}`,
      '',
      '¡Gracias! Quedo al pendiente de confirmación 🙌'
    );

    return lines.join('\n');
  }

  function handleConfirmOrder() {
    const { isOpen, closedByManual, nextOpenText } = getStoreOpenStatus();
    if (!isOpen) {
      showToast(
        closedByManual
          ? 'El local está cerrado en este momento.'
          : `Estamos fuera de horario (${nextOpenText}).`,
        'error'
      );
      return;
    }
    if (state.cart.length === 0) {
      showToast('Agrega al menos un platillo a tu pedido.', 'error');
      return;
    }

    const name = els.customerName.value.trim();
    if (!name) {
      showToast('Por favor escribe tu nombre para identificar tu pedido.', 'error');
      els.customerName.focus();
      return;
    }

    if (state.pickupMode === 'custom' && !els.customPickupTime.value) {
      showToast('Por favor elige la hora exacta para recoger.', 'error');
      els.customPickupTime.focus();
      return;
    }

    state.customerName = name;
    state.notes = els.orderNotes.value.trim();
    state.customPickupTime = els.customPickupTime.value;
    saveCustomerPrefs();

    const text = buildWhatsAppMessage();
    const whatsappUrl = `https://wa.me/${APP_CONFIG.whatsappPhone}?text=${encodeURIComponent(text)}`;

    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    showToast('Abriendo WhatsApp con tu pedido...', 'success');
  }

  // =========================================================================
  // Eventos
  // =========================================================================

  function bindEvents() {
    // Búsqueda
    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
      renderMenu();
    });

    els.clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      els.searchInput.value = '';
      els.clearSearchBtn.classList.add('hidden');
      els.searchInput.focus();
      renderMenu();
    });

    els.resetFiltersBtn.addEventListener('click', () => {
      state.searchQuery = '';
      state.selectedCategory = 'Todos';
      els.searchInput.value = '';
      els.clearSearchBtn.classList.add('hidden');
      renderCategoryTabs();
      renderMenu();
    });

    // Pestañas de categorías
    els.categoryTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-category]');
      if (!btn) return;
      state.selectedCategory = btn.dataset.category;
      renderCategoryTabs();
      renderMenu();
    });

    // Botones de platillos (agregar / incrementar / decrementar)
    els.menuGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      if (action === 'add' || action === 'inc') {
        addToCart(id);
      } else if (action === 'dec') {
        decrementCartItem(id);
      }
    });

    // Modal carrito
    els.openCartBtn.addEventListener('click', openCartModal);
    els.closeCartBtn.addEventListener('click', closeCartModal);
    els.clearCartBtn.addEventListener('click', clearCart);

    els.cartModal.addEventListener('click', (e) => {
      if (e.target === els.cartModal) closeCartModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !els.cartModal.classList.contains('hidden-sheet')) {
        closeCartModal();
      }
    });

    // Acciones dentro del modal del carrito
    els.cartItemsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cart-action]');
      if (!btn) return;
      const { cartAction, id } = btn.dataset;
      if (cartAction === 'inc') addToCart(id);
      else if (cartAction === 'dec') decrementCartItem(id);
      else if (cartAction === 'remove') removeCartItem(id);
    });

    // Chips rápidos de notas
    document.querySelectorAll('.note-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const phrase = chip.dataset.noteChip;
        const current = els.orderNotes.value.trim();
        if (!current) {
          els.orderNotes.value = phrase;
        } else if (!current.toLowerCase().includes(phrase.toLowerCase())) {
          els.orderNotes.value = `${current}, ${phrase.toLowerCase()}`;
        }
        state.notes = els.orderNotes.value;
        saveCustomerPrefs();
      });
    });

    els.orderNotes.addEventListener('input', (e) => {
      state.notes = e.target.value;
      saveCustomerPrefs();
    });

    els.customerName.addEventListener('input', (e) => {
      state.customerName = e.target.value;
      saveCustomerPrefs();
    });

    // Presets de hora de recolección
    els.pickupPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-pickup]');
      if (!btn) return;
      state.pickupMode = btn.dataset.pickup;
      if (state.pickupMode === 'custom' && !els.customPickupTime.value) {
        const soon = new Date(Date.now() + 25 * 60 * 1000);
        const hh = String(soon.getHours()).padStart(2, '0');
        const mm = String(soon.getMinutes()).padStart(2, '0');
        els.customPickupTime.value = `${hh}:${mm}`;
        state.customPickupTime = els.customPickupTime.value;
      }
      saveCustomerPrefs();
      updatePickupUI();
    });

    els.customPickupTime.addEventListener('input', (e) => {
      state.customPickupTime = e.target.value;
      saveCustomerPrefs();
      updatePickupUI();
    });

    // Confirmar por WhatsApp
    els.confirmWhatsappBtn.addEventListener('click', handleConfirmOrder);
  }

  // =========================================================================
  // Inicialización
  // =========================================================================

  loadPersistedData();
  bindEvents();
  fetchData();

  // Revisa el horario cada 30 segundos para abrir/cerrar automáticamente a las 9:00 a.m. y 6:00 p.m.
  let lastAutoOpenState = null;
  setInterval(() => {
    const currentOpen = getStoreOpenStatus().isOpen;
    if (lastAutoOpenState !== null && lastAutoOpenState !== currentOpen) {
      renderStatusBanner();
      renderMenu();
      renderFloatingCart();
      renderCartModalItems();
    }
    lastAutoOpenState = currentOpen;
  }, 30000);
})();
