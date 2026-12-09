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

  // Estado global de la vista cliente
  const state = {
    config: { local_abierto: true, aviso_dia: '', categorias: [] },
    categories: [...APP_CONFIG.defaultCategories],
    products: [],
    selectedCategory: 'Todos',
    searchQuery: '',
    cart: [], // [{ cartKey, id, nombre, precio, basePrecio, imagen_url, quantity, selectedOptions, itemNote }]
    customerName: '',
    notes: '',
    pickupMode: '20', // '15', '20', '30', '45', '60', 'custom'
    customPickupTime: '',
    paymentMethod: 'Efectivo', // 'Efectivo' | 'Transferencia'
    isDemoMode: false,
    optionsModal: {
      product: null,
      selections: {}, // { [groupIdx]: Set<itemIdx> } para grupos múltiples (checkboxes)
      singlePicks: {}, // { [groupIdx]: number[] } para grupos de 1 opción normales (hasta `quantity`)
      directPicks: [], // [{ groupIdx, itemIdx }] pool compartido para grupos de precio directo (hasta `quantity`)
      removedIngredients: new Set(),
      quantity: 1,
      note: ''
    }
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

    // Panel lateral de carrito (Solo escritorio >= 1024px)
    desktopCartCountLabel: document.getElementById('desktop-cart-count-label'),
    desktopClearCartBtn: document.getElementById('desktop-clear-cart-btn'),
    desktopCartItems: document.getElementById('desktop-cart-items'),
    desktopCartTotal: document.getElementById('desktop-cart-total'),
    desktopOpenCheckoutBtn: document.getElementById('desktop-open-checkout-btn'),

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
    paymentMethodOptions: document.getElementById('payment-method-options'),
    cartPaymentSummary: document.getElementById('cart-payment-summary'),
    cartModalTotal: document.getElementById('cart-modal-total'),
    cartClosedWarning: document.getElementById('cart-closed-warning'),
    confirmWhatsappBtn: document.getElementById('confirm-whatsapp-btn'),

    // Modal de opciones / submenú por platillo
    optionsModal: document.getElementById('product-options-modal'),
    closeOptionsModalBtn: document.getElementById('close-options-modal-btn'),
    optionsModalImg: document.getElementById('options-modal-img'),
    optionsModalTitle: document.getElementById('options-modal-title'),
    optionsModalDesc: document.getElementById('options-modal-desc'),
    optionsModalBasePrice: document.getElementById('options-modal-base-price'),
    optionsGroupsContainer: document.getElementById('options-groups-container'),
    optionsIngredientsSection: document.getElementById('options-ingredients-section'),
    optionsIngredientsList: document.getElementById('options-ingredients-list'),
    optionsItemNote: document.getElementById('options-item-note'),
    optionsQtyDec: document.getElementById('options-qty-dec'),
    optionsQtyVal: document.getElementById('options-qty-val'),
    optionsQtyInc: document.getElementById('options-qty-inc'),
    optionsAddBtn: document.getElementById('options-add-btn'),
    optionsAddTotal: document.getElementById('options-add-total')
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
        state.cart = savedCart
          .filter((item) => item && item.id != null && Number(item.quantity) > 0)
          .map((item) => {
            const selectedOptions = Array.isArray(item.selectedOptions) ? item.selectedOptions : [];
            const removedIngredients = Array.isArray(item.removedIngredients)
              ? item.removedIngredients
              : [];
            const itemNote = String(item.itemNote || '').trim();
            return {
              ...item,
              selectedOptions,
              removedIngredients,
              itemNote,
              cartKey:
                item.cartKey ||
                buildCartKey(item.id, selectedOptions, removedIngredients, itemNote)
            };
          });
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
        state.paymentMethod =
          savedCustomer.paymentMethod === 'Transferencia' ? 'Transferencia' : 'Efectivo';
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
          customPickupTime: state.customPickupTime,
          paymentMethod: state.paymentMethod
        })
      );
    } catch {
      // Ignorar
    }
  }

  function buildCartKey(
    productId,
    selectedOptions = [],
    removedIngredients = [],
    itemNote = ''
  ) {
    const optsKey = selectedOptions
      .map((o) => `${o.group || ''}:${o.nombre}:${Number(o.extra) || 0}`)
      .sort()
      .join('|');
    const remKey = removedIngredients
      .map((r) => String(r).trim().toLowerCase())
      .sort()
      .join('|');
    const noteKey = String(itemNote || '').trim().toLowerCase();
    return `${String(productId)}::${optsKey}::${remKey}::${noteKey}`;
  }

  function getProductOptions(product) {
    if (!product) return [];
    return typeof normalizeProductOptions === 'function'
      ? normalizeProductOptions(product.opciones)
      : [];
  }

  function getProductIngredients(product) {
    if (!product) return [];
    return typeof normalizeProductIngredients === 'function'
      ? normalizeProductIngredients(product.ingredientes)
      : [];
  }

  // Detecta productos en la categoría Bebidas y grupos de tamaño/porción (aplica a bebidas y todos los platillos)
  function isDrinkProduct(product) {
    return normalizeText(product?.categoria || '').includes('bebida');
  }

  const SIZE_GROUP_REGEX = /tama[nñ]|medida|presentaci|porci|vaso|litro|onza|\boz\b/i;

  function isSizeGroup(group) {
    return Boolean(group && !group.multiple && SIZE_GROUP_REGEX.test(String(group.titulo || '')));
  }

  // Cualquier grupo de sabores en Bebidas (tenga o no "con_precio" activado)
  function isAnyDrinkFlavorGroup(product, group) {
    return Boolean(isDrinkProduct(product) && group && !group.multiple && !isSizeGroup(group));
  }

  function hasSizeGroup(product) {
    return getProductOptions(product).some((g) => isSizeGroup(g));
  }

  // Determina si un grupo de "Solo 1 opción" (que no es Tamaño) tiene precios activos (configurados desde el admin):
  // Aplica a TODOS los platillos y bebidas.
  // - con_precio === true  -> muestra y cobra los precios asignados en el panel admin
  // - con_precio === false -> solo selección (sin precio)
  // - sin bandera (legacy) -> si NO hay grupo Tamaño y ya tiene precios > 0, respeta esos precios
  function optionGroupHasPrice(product, group) {
    if (!group || group.multiple || isSizeGroup(group)) return false;
    if (group.con_precio === true) return true;
    if (group.con_precio === false) return false;
    const hasAnyPositivePrice =
      Array.isArray(group.items) && group.items.some((it) => Number(it.extra) > 0);
    return !hasSizeGroup(product) && hasAnyPositivePrice;
  }

  // En todos los platillos y bebidas, un grupo de "Solo 1 opción" sin precio y que no es Tamaño
  // sirve únicamente para elegir sabor/variante (sin mostrar ni cobrar precio)
  function isSelectionOnlyGroup(product, group) {
    return Boolean(group && !group.multiple && !isSizeGroup(group) && !optionGroupHasPrice(product, group));
  }

  // Precio real de cada tamaño/porción (soporta tanto precios directos $25/$35 como base + extra)
  function getSizeItemPrice(product, group, item) {
    const val = Number(item?.extra) || 0;
    if (isDirectPriceGroup(group)) return val;
    return (Number(product?.precio) || 0) + val;
  }

  function getSizeMinPrice(product, group) {
    if (!group || !Array.isArray(group.items)) return 0;
    const vals = group.items
      .filter((it) => it.disponible !== false)
      .map((it) => getSizeItemPrice(product, group, it))
      .filter((v) => v > 0);
    return vals.length > 0 ? Math.min(...vals) : 0;
  }

  // Grupos que representan una dimensión independiente (tamaño, salsa, proteína, leche, etc.)
  // Nunca deben bloquearse al elegir un sabor/variante de otro grupo
  const INDEPENDENT_GROUP_REGEX =
    /tama[nñ]|medida|presentaci|vaso|litro|onza|\boz\b|porci|salsa|prote[ií]na|acompa[nñ]|preparaci|pan|tortilla|leche|hielo|endulz|topping/i;

  // Determina si un grupo de "Solo 1 opción" define precios directos por variante (ej. $45, $55)
  // en lugar de extras sobre el precio base (cuando TODAS sus opciones tienen precio > 0)
  function isDirectPriceGroup(group) {
    if (!group || group.multiple || !Array.isArray(group.items) || group.items.length === 0) {
      return false;
    }
    return group.items.every((it) => Number(it.extra) > 0);
  }

  // En Bebidas, todos los grupos de sabores (con o sin precio) comparten el pool de sabores (Tamaño queda independiente).
  // En otros platillos, los grupos con precio directo que no sean dimensiones independientes comparten pool.
  function isSharedDirectPoolGroup(group, product = null) {
    if (!group || group.multiple) return false;
    if (product && isDrinkProduct(product)) {
      return isAnyDrinkFlavorGroup(product, group);
    }
    if (product && isSelectionOnlyGroup(product, group)) return false;
    if (!isDirectPriceGroup(group)) return false;
    return !INDEPENDENT_GROUP_REGEX.test(String(group.titulo || ''));
  }

  function getGroupMinPrice(group) {
    if (!group || !Array.isArray(group.items)) return 0;
    const vals = group.items
      .filter((it) => it.disponible !== false)
      .map((it) => Number(it.extra) || 0)
      .filter((v) => v > 0);
    return vals.length > 0 ? Math.min(...vals) : 0;
  }

  function hasAnyDirectPriceGroup(product) {
    const groups = getProductOptions(product);
    return groups.some(
      (g) => isSizeGroup(g) || (optionGroupHasPrice(product, g) && isDirectPriceGroup(g))
    );
  }

  function getProductDisplayPrice(product) {
    const groups = getProductOptions(product);
    const pricedDirectGroups = groups.filter(
      (g) => optionGroupHasPrice(product, g) && isDirectPriceGroup(g)
    );
    if (pricedDirectGroups.length > 0) {
      const prices = pricedDirectGroups
        .flatMap((g) =>
          g.items.filter((it) => it.disponible !== false).map((it) => Number(it.extra) || 0)
        )
        .filter((p) => p > 0);
      if (prices.length > 0) return Math.min(...prices);
    }

    const sizeGroups = groups.filter((g) => isSizeGroup(g));
    if (sizeGroups.length > 0) {
      const prices = sizeGroups
        .flatMap((g) =>
          g.items
            .filter((it) => it.disponible !== false)
            .map((it) => getSizeItemPrice(product, g, it))
        )
        .filter((p) => p > 0);
      if (prices.length > 0) return Math.min(...prices);
    }

    return Number(product.precio) || 0;
  }

  // Genera un resumen compacto de los precios asignados en el admin para mostrar en la tarjeta del menú cliente
  function getProductPricesPreviewText(product, options) {
    if (!options || !options.length) return '';

    const parts = [];
    const pricedGroups = options.filter(
      (g) => optionGroupHasPrice(product, g) && isDirectPriceGroup(g)
    );
    const sizeGroups = options.filter((g) => isSizeGroup(g));

    if (pricedGroups.length > 0) {
      pricedGroups.forEach((g) => {
        const vals = g.items
          .filter((it) => it.disponible !== false)
          .map((it) => Number(it.extra) || 0)
          .filter((v) => v > 0);
        if (!vals.length) return;
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        parts.push(
          min === max ? `${g.titulo} ${formatMXN(min)}` : `${g.titulo} ${formatMXN(min)}–${formatMXN(max)}`
        );
      });
    }

    if (sizeGroups.length > 0) {
      sizeGroups.forEach((g) => {
        g.items
          .filter((it) => it.disponible !== false)
          .forEach((it) => {
            const p = getSizeItemPrice(product, g, it);
            if (p > 0) parts.push(`${it.nombre} ${formatMXN(p)}`);
          });
      });
    }

    return parts.join(' · ');
  }

  function calculateUnitPrice(basePrice, selectedOptions = []) {
    let primaryDirectPrice = 0;
    let hasPrimaryDirect = false;
    let independentDirectSum = 0;
    let independentDirectDeltaSum = 0;
    let hasIndependentDirect = false;
    let extrasSum = 0;

    for (const opt of selectedOptions || []) {
      const val = Number(opt.extra) || 0;
      if (opt.isDirectPrice && !opt.isIndependentDirect) {
        hasPrimaryDirect = true;
        primaryDirectPrice += val;
      } else if (opt.isDirectPrice && opt.isIndependentDirect) {
        hasIndependentDirect = true;
        independentDirectSum += val;
        const minRef = Number(opt.groupMinPrice) || 0;
        independentDirectDeltaSum += Math.max(0, val - minRef);
      } else {
        extrasSum += val;
      }
    }

    if (hasPrimaryDirect) {
      // Ej. Horchata ($25) + Litro ($35, min Vaso $25 -> +$10) = $35 (sin duplicar $25 + $35)
      return primaryDirectPrice + independentDirectDeltaSum + extrasSum;
    }
    if (hasIndependentDirect) {
      // Ej. Sabor incluido ($0) + Litro ($35) = $35
      return independentDirectSum + extrasSum;
    }
    return (Number(basePrice) || 0) + extrasSum;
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
        const selectedOptions = Array.isArray(item.selectedOptions) ? item.selectedOptions : [];
        const removedIngredients = Array.isArray(item.removedIngredients)
          ? item.removedIngredients
          : [];
        const unitPrice = calculateUnitPrice(fresh.precio, selectedOptions);
        return {
          ...item,
          nombre: fresh.nombre,
          basePrecio: Number(fresh.precio),
          precio: unitPrice,
          imagen_url: fresh.imagen_url,
          removedIngredients,
          cartKey:
            item.cartKey ||
            buildCartKey(fresh.id, selectedOptions, removedIngredients, item.itemNote)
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
      state.categories = normalizeCategories(state.config.categorias, state.products);
      els.demoBadge.classList.remove('hidden');
      renderAll();
      return;
    }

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
          .order('destacado', { ascending: false })
          .order('nombre', { ascending: true })
      ]);

      // Compatibilidad progresiva si aún no se sincronizan columnas nuevas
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
          .order('destacado', { ascending: false })
          .order('nombre', { ascending: true });
      }
      if (productsRes.error && /opciones/i.test(productsRes.error.message || '')) {
        productsRes = await supabaseClient
          .from('productos')
          .select('id, nombre, descripcion, precio, categoria, imagen_url, disponible, destacado')
          .order('destacado', { ascending: false })
          .order('nombre', { ascending: true });
      }

      if (configRes.error) throw configRes.error;
      if (productsRes.error) throw productsRes.error;

      state.config = configRes.data || { local_abierto: true, aviso_dia: '' };
      state.products = (productsRes.data || []).map((p) => ({
        ...p,
        opciones: getProductOptions(p),
        ingredientes: getProductIngredients(p)
      }));
      state.categories = normalizeCategories(state.config.categorias, state.products);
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
    updatePaymentMethodUI();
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
    const tabs = [
      { nombre: 'Todos', icono: 'utensils-crossed' },
      ...state.categories
    ];
    els.categoryTabs.innerHTML = tabs
      .map((cat) => {
        const active = state.selectedCategory === cat.nombre;
        return `
          <button
            type="button"
            data-category="${escapeHtml(cat.nombre)}"
            class="shrink-0 h-10 px-3.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 border transition active:scale-95 ${
              active
                ? 'bg-japi-yellow text-charcoal-950 border-japi-yellow shadow-md shadow-japi-yellow/25'
                : 'bg-charcoal-900/95 text-stone-200 border-japi-yellow/15 hover:border-japi-yellow/40 hover:text-white'
            }"
          >
            ${lucideIcon(cat.icono, 'w-4 h-4 shrink-0')}
            <span>${escapeHtml(cat.nombre)}</span>
          </button>
        `;
      })
      .join('');
    refreshLucideIcons();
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
          normalizeText(p.categoria).includes(q) ||
          getProductIngredients(p).some((ing) => normalizeText(ing).includes(q)) ||
          getProductOptions(p).some((g) =>
            g.items.some((it) => normalizeText(it.nombre).includes(q))
          );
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
    return state.cart
      .filter((item) => String(item.id) === String(productId))
      .reduce((sum, item) => sum + item.quantity, 0);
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
        const options = getProductOptions(product);
        const ingredients = getProductIngredients(product);
        const hasOptions = options.length > 0;
        const hasIngredients = ingredients.length > 0;
        const isCustomizable = hasOptions || hasIngredients;
        const isDrink = isDrinkProduct(product);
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
        } else if (isCustomizable) {
          actionHtml = `
            <div class="inline-flex items-center gap-1.5">
              ${
                qty > 0
                  ? `<span class="h-8 min-w-[2rem] px-2 rounded-lg bg-japi-yellow/20 border border-japi-yellow/45 text-japi-yellow text-xs font-extrabold flex items-center justify-center">×${qty}</span>`
                  : ''
              }
              <button
                type="button"
                data-action="customize"
                data-id="${escapeHtml(product.id)}"
                class="h-9 px-3.5 rounded-xl bg-ember-500 hover:bg-ember-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1 shadow-md shadow-ember-600/20 active:scale-95 transition"
              >
                <span>${qty > 0 ? '+ Otro' : hasOptions ? 'Elegir' : 'Pedir'}</span>
                ${lucideIcon('chevron-right', 'w-3.5 h-3.5 shrink-0')}
              </button>
            </div>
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

        // Vista previa de sabores, precios e ingredientes en la tarjeta
        let metaPreviewHtml = '';
        const pricesPreviewText = hasOptions && available ? getProductPricesPreviewText(product, options) : '';
        if (isDrink && hasOptions && available) {
          const flavorGroups = options.filter((g) => isAnyDrinkFlavorGroup(product, g));
          const sourceGroups = flavorGroups.length > 0 ? flavorGroups : [options[0]];
          const flavorNames = sourceGroups
            .flatMap((g) => g.items.filter((it) => it.disponible !== false).map((it) => it.nombre));
          const previewText =
            flavorNames.length > 4
              ? `${flavorNames.slice(0, 4).join(', ')} +${flavorNames.length - 4}`
              : flavorNames.join(', ');
          if (previewText || pricesPreviewText) {
            metaPreviewHtml = `
              ${
                previewText
                  ? `<p class="mt-1.5 text-[11px] text-japi-yellow/95 font-medium flex items-center gap-1 min-w-0">
                       ${lucideIcon('cup-soda', 'w-3.5 h-3.5 shrink-0')}
                       <span class="truncate"><span class="font-bold">Sabores:</span> ${escapeHtml(previewText)}</span>
                     </p>`
                  : ''
              }
              ${
                pricesPreviewText
                  ? `<p class="mt-1 text-[11px] text-stone-300/95 font-medium flex items-center gap-1 min-w-0">
                       ${lucideIcon('tag', 'w-3 h-3 text-japi-yellow shrink-0')}
                       <span class="truncate">${escapeHtml(pricesPreviewText)}</span>
                     </p>`
                  : ''
              }
            `;
          }
        } else if (hasIngredients && available) {
          metaPreviewHtml = `
            <p class="mt-1.5 text-[11px] text-stone-300/90 flex items-center gap-1 min-w-0">
              ${lucideIcon('salad', 'w-3.5 h-3.5 text-japi-yellow shrink-0')}
              <span class="truncate"><span class="text-japi-yellow/90 font-semibold">Ingredientes:</span> ${escapeHtml(ingredients.join(', '))}</span>
            </p>
            ${
              pricesPreviewText
                ? `<p class="mt-1 text-[11px] text-stone-300/95 font-medium flex items-center gap-1 min-w-0">
                     ${lucideIcon('tag', 'w-3 h-3 text-japi-yellow shrink-0')}
                     <span class="truncate">${escapeHtml(pricesPreviewText)}</span>
                   </p>`
                : ''
            }
          `;
        } else if (hasOptions && available) {
          metaPreviewHtml = `
            <span class="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md bg-japi-yellow/12 border border-japi-yellow/25 text-[10px] font-semibold text-japi-yellow">
              ${lucideIcon('sparkles', 'w-3 h-3 shrink-0')}
              <span>${escapeHtml(options[0].titulo)}</span>
            </span>
            ${
              pricesPreviewText
                ? `<p class="mt-1 text-[11px] text-stone-300/95 font-medium flex items-center gap-1 min-w-0">
                     ${lucideIcon('tag', 'w-3 h-3 text-japi-yellow shrink-0')}
                     <span class="truncate">${escapeHtml(pricesPreviewText)}</span>
                   </p>`
                : ''
            }
          `;
        }

        return `
          <article ${isCustomizable && available && isOpen ? `data-card-customize="${escapeHtml(product.id)}"` : ''} class="dish-card card-surface rounded-2xl p-3 relative overflow-hidden transition ${
            available
              ? isCustomizable && isOpen
                ? 'hover:border-japi-yellow/45 cursor-pointer'
                : 'hover:border-white/20'
              : 'opacity-60'
          }">
            <div class="dish-card-inner flex gap-3.5 h-full">
              <!-- Foto del platillo -->
              <div class="dish-card-thumb relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-stone-900 shrink-0 ring-1 ring-white/10">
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
                      ? `<span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-charcoal-950/85 backdrop-blur-sm border border-japi-yellow/60 text-[10px] font-extrabold text-japi-yellow inline-flex items-center gap-1">
                           ${lucideIcon('star', 'w-3 h-3 fill-current shrink-0')}
                           <span>Top</span>
                         </span>`
                      : ''
                }
              </div>

              <!-- Información -->
              <div class="flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <div class="flex items-start justify-between gap-2">
                    <h3 class="font-display font-bold text-base text-white leading-snug break-words">
                      ${escapeHtml(product.nombre)}
                    </h3>
                  </div>
                  <p class="text-xs text-stone-400 mt-1 line-clamp-2 leading-relaxed">
                    ${escapeHtml(product.descripcion || product.categoria)}
                  </p>
                  ${metaPreviewHtml}
                </div>

                <div class="flex items-center justify-between flex-wrap gap-2 mt-2.5 pt-1">
                  <div class="flex items-baseline gap-1">
                    ${hasOptions ? `<span class="text-[10px] text-stone-400 font-medium">Desde</span>` : ''}
                    <span class="font-display text-lg font-extrabold text-japi-yellow">
                      ${formatMXN(getProductDisplayPrice(product))}
                    </span>
                  </div>
                  ${actionHtml}
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  // =========================================================================
  // Modal de Opciones / Sabores por Platillo
  // =========================================================================

  function openOptionsModal(productId) {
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

    const groups = getProductOptions(product);
    const ingredients = getProductIngredients(product);
    if (groups.length === 0 && ingredients.length === 0) {
      addToCart(product.id);
      return;
    }

    const selections = {};
    const singlePicks = {};
    const directPicks = [];
    groups.forEach((group, gIdx) => {
      if (isSharedDirectPoolGroup(group, product)) return;
      if (group.multiple) {
        selections[gIdx] = new Set();
      } else {
        singlePicks[gIdx] = [];
        const availableIndices = group.items
          .map((it, idx) => (it.disponible ? idx : -1))
          .filter((idx) => idx !== -1);
        if (group.obligatorio && availableIndices.length === 1 && !isSizeGroup(group)) {
          singlePicks[gIdx].push(availableIndices[0]);
        }
      }
    });

    state.optionsModal = {
      product,
      selections,
      singlePicks,
      directPicks,
      removedIngredients: new Set(),
      quantity: 1,
      note: ''
    };

    const fallbackImg = getFallbackImageUrl();
    els.optionsModalImg.src = product.imagen_url || fallbackImg;
    els.optionsModalImg.onerror = () => {
      els.optionsModalImg.onerror = null;
      els.optionsModalImg.src = fallbackImg;
    };
    els.optionsModalTitle.textContent = product.nombre;
    els.optionsModalDesc.textContent = product.descripcion || product.categoria;
    if (hasAnyDirectPriceGroup(product)) {
      els.optionsModalBasePrice.textContent = `Desde ${formatMXN(getProductDisplayPrice(product))}`;
    } else {
      els.optionsModalBasePrice.textContent = `Precio base: ${formatMXN(product.precio)}`;
    }
    els.optionsItemNote.value = '';
    const isDrink = isDrinkProduct(product);
    els.optionsItemNote.placeholder = isDrink
      ? 'Ej. Poco hielo, sin galleta, sin palito de chocolate...'
      : 'Ej. Sin cebolla, bien doradito, salsa aparte...';
    const noteLabel = document.querySelector('label[for="options-item-note"]');
    if (noteLabel) {
      noteLabel.innerHTML = `${isDrink ? 'Nota especial para esta bebida' : 'Nota especial para este platillo'} <span class="text-stone-500 font-normal normal-case">(opcional)</span>`;
    }
    els.optionsQtyVal.textContent = '1';

    renderOptionsModalGroups();
    renderOptionsModalIngredients();
    updateOptionsModalTotal();

    els.optionsModal.classList.remove('hidden-sheet');
    document.body.style.overflow = 'hidden';
  }

  function closeOptionsModal() {
    els.optionsModal.classList.add('hidden-sheet');
    document.body.style.overflow = '';
    state.optionsModal.product = null;
  }

  function getDirectPickCount(groupIdx, itemIdx) {
    return (state.optionsModal.directPicks || []).filter(
      (p) => p.groupIdx === groupIdx && p.itemIdx === itemIdx
    ).length;
  }

  function getSinglePickCount(groupIdx, itemIdx) {
    return (state.optionsModal.singlePicks?.[groupIdx] || []).filter((i) => i === itemIdx).length;
  }

  function getMultiSelectedOptions() {
    const product = state.optionsModal.product;
    if (!product) return [];
    const groups = getProductOptions(product);
    const chosen = [];

    groups.forEach((group, gIdx) => {
      if (isSharedDirectPoolGroup(group, product) || !group.multiple) return;
      const selectedSet = state.optionsModal.selections[gIdx] || new Set();
      group.items.forEach((item, iIdx) => {
        if (selectedSet.has(iIdx) && item.disponible) {
          chosen.push({
            group: group.titulo,
            nombre: item.nombre,
            extra: Number(item.extra) || 0,
            isDirectPrice: false,
            isIndependentDirect: false
          });
        }
      });
    });

    return chosen;
  }

  function getSingleGroupPickedOptions(groupIdx) {
    const product = state.optionsModal.product;
    if (!product) return [];
    const groups = getProductOptions(product);
    const group = groups[groupIdx];
    if (!group || group.multiple || isSharedDirectPoolGroup(group, product)) return [];

    const selectionOnly = isSelectionOnlyGroup(product, group);
    const sizeMode = isSizeGroup(group);
    const directFlag = sizeMode || (!selectionOnly && isDirectPriceGroup(group));
    const minPrice = sizeMode
      ? getSizeMinPrice(product, group)
      : directFlag
        ? getGroupMinPrice(group)
        : 0;

    return (state.optionsModal.singlePicks?.[groupIdx] || [])
      .map((itemIdx) => {
        const item = group.items?.[itemIdx];
        if (!item || item.disponible === false) return null;
        const optionExtra = selectionOnly
          ? 0
          : sizeMode
            ? getSizeItemPrice(product, group, item)
            : Number(item.extra) || 0;
        return {
          groupIdx,
          itemIdx,
          group: group.titulo,
          nombre: item.nombre,
          extra: optionExtra,
          isDirectPrice: directFlag,
          isIndependentDirect: directFlag,
          groupMinPrice: minPrice
        };
      })
      .filter(Boolean);
  }

  function getDirectPickedOptions() {
    const product = state.optionsModal.product;
    if (!product) return [];
    const groups = getProductOptions(product);
    return (state.optionsModal.directPicks || [])
      .map((pick) => {
        const group = groups[pick.groupIdx];
        const item = group?.items?.[pick.itemIdx];
        if (!group || !item || item.disponible === false) return null;
        const selectionOnly = isSelectionOnlyGroup(product, group);
        const groupIsDirect = !selectionOnly && isDirectPriceGroup(group);
        return {
          groupIdx: pick.groupIdx,
          itemIdx: pick.itemIdx,
          group: group.titulo,
          nombre: item.nombre,
          extra: selectionOnly ? 0 : Number(item.extra) || 0,
          isDirectPrice: groupIsDirect,
          isIndependentDirect: false
        };
      })
      .filter(Boolean);
  }

  function buildCurrentModalUnitOptionsList() {
    const product = state.optionsModal.product;
    if (!product) return [];
    const groups = getProductOptions(product);
    const qty = state.optionsModal.quantity;
    const directPicked = getDirectPickedOptions();
    const multiOptions = getMultiSelectedOptions();
    const units = [];

    for (let k = 0; k < qty; k += 1) {
      const unitOpts = [];
      if (directPicked[k]) {
        unitOpts.push({
          group: directPicked[k].group,
          nombre: directPicked[k].nombre,
          extra: directPicked[k].extra,
          isDirectPrice: directPicked[k].isDirectPrice,
          isIndependentDirect: false
        });
      }
      groups.forEach((group, gIdx) => {
        if (isSharedDirectPoolGroup(group, product) || group.multiple) return;
        const picks = getSingleGroupPickedOptions(gIdx);
        const pick = picks[k] || (picks.length === 1 && k === 0 ? picks[0] : null);
        if (pick) {
          unitOpts.push({
            group: pick.group,
            nombre: pick.nombre,
            extra: pick.extra,
            isDirectPrice: pick.isDirectPrice,
            isIndependentDirect: pick.isIndependentDirect,
            groupMinPrice: pick.groupMinPrice || 0
          });
        }
      });
      unitOpts.push(...multiOptions);
      units.push(unitOpts);
    }
    return units;
  }

  function updateOptionsModalTotal() {
    const product = state.optionsModal.product;
    if (!product) return;
    const groups = getProductOptions(product);
    const hasSharedDirect = groups.some((g) => isSharedDirectPoolGroup(g, product));
    const productWithSize = hasSizeGroup(product);
    const directChosen = getDirectPickedOptions();
    const multiChosen = getMultiSelectedOptions();
    const qty = state.optionsModal.quantity;
    els.optionsQtyVal.textContent = String(qty);

    let totalSinglePicks = 0;
    let maxIndependentSinglePicks = 0;
    let sizePicksCount = 0;
    groups.forEach((group, gIdx) => {
      if (isSharedDirectPoolGroup(group, product) || group.multiple) return;
      const count = getSingleGroupPickedOptions(gIdx).length;
      totalSinglePicks += count;
      if (count > maxIndependentSinglePicks) maxIndependentSinglePicks = count;
      if (isSizeGroup(group) && count > sizePicksCount) {
        sizePicksCount = count;
      }
    });

    const hasPrimarySingleGroup = groups.some((g) => !g.multiple);
    const primaryPicked = directChosen.length > 0 || totalSinglePicks > 0;
    const anyOptionSelected = primaryPicked || multiChosen.length > 0;
    const hasPricedDirectOption = directChosen.some((d) => d.isDirectPrice);
    // En cualquier platillo o bebida con grupo Tamaño (y opciones sin precio directo),
    // el precio aparece hasta que elijan el tamaño.
    // Además, elegir solo complementos/extras (múltiples) nunca muestra costo antes de la opción principal.
    const waitForSize = productWithSize && !hasPricedDirectOption;
    const hidePriceUntilSelected = waitForSize
      ? sizePicksCount === 0
      : hasPrimarySingleGroup
        ? !primaryPicked
        : groups.length > 0 && !anyOptionSelected;

    let total = 0;
    if (!hidePriceUntilSelected) {
      const units = buildCurrentModalUnitOptionsList();
      if (waitForSize) {
        const activeCount = Math.min(qty, sizePicksCount);
        for (let k = 0; k < activeCount; k += 1) {
          total += calculateUnitPrice(product.precio, units[k] || []);
        }
      } else if (hasSharedDirect) {
        // Solo cuenta unidades que ya tienen elección
        const activeCount = Math.max(
          directChosen.length,
          maxIndependentSinglePicks,
          anyOptionSelected ? 1 : 0
        );
        for (let k = 0; k < activeCount; k += 1) {
          total += calculateUnitPrice(product.precio, units[k] || []);
        }
      } else {
        for (let k = 0; k < qty; k += 1) {
          total += calculateUnitPrice(product.precio, units[k] || []);
        }
      }
    }

    if (hidePriceUntilSelected) {
      els.optionsAddTotal.textContent = '';
      els.optionsAddTotal.classList.add('hidden');
      els.optionsAddBtn.classList.remove('justify-between');
      els.optionsAddBtn.classList.add('justify-center');
    } else {
      els.optionsAddTotal.textContent = formatMXN(total);
      els.optionsAddTotal.classList.remove('hidden');
      els.optionsAddBtn.classList.remove('justify-center');
      els.optionsAddBtn.classList.add('justify-between');
    }
  }

  function renderOptionsModalGroups() {
    const product = state.optionsModal.product;
    if (!product) return;
    const groups = getProductOptions(product);
    const qty = state.optionsModal.quantity;
    const totalDirectPicked = (state.optionsModal.directPicks || []).length;
    const firstSharedDirectIdx = groups.findIndex((g) => isSharedDirectPoolGroup(g, product));

    els.optionsGroupsContainer.innerHTML = groups
      .map((group, gIdx) => {
        const selectionOnly = isSelectionOnlyGroup(product, group);
        const sizeMode = isSizeGroup(group);
        const directDisplay = sizeMode || (!selectionOnly && isDirectPriceGroup(group));
        const sharedPoolMode = isSharedDirectPoolGroup(group, product);
        const isSinglePool = !group.multiple;
        const requiredMark = group.obligatorio
          ? `<span class="text-ember-400 font-extrabold ml-1" title="Obligatorio">*</span>`
          : '';

        const groupPickedCount = sharedPoolMode
          ? totalDirectPicked
          : isSinglePool
            ? (state.optionsModal.singlePicks?.[gIdx] || []).length
            : 0;
        const quotaReached = isSinglePool && groupPickedCount >= qty;

        const thisGroupHasSelection = sharedPoolMode
          ? (state.optionsModal.directPicks || []).some((p) => p.groupIdx === gIdx)
          : isSinglePool
            ? groupPickedCount > 0
            : false;

        let ruleHint = 'Puedes elegir varios';
        if (isSinglePool) {
          ruleHint =
            qty > 1
              ? quotaReached
                ? `Selección completa (${groupPickedCount} de ${qty})`
                : `Elige ${qty} en total (${groupPickedCount} de ${qty})`
              : quotaReached
                ? 'Selección completa'
                : 'Elige 1 opción';
        }

        const showCounterBadge =
          isSinglePool && qty > 1 && (!sharedPoolMode || gIdx === firstSharedDirectIdx);
        const counterBadge = showCounterBadge
          ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              quotaReached
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                : 'bg-japi-yellow/15 border-japi-yellow/40 text-japi-yellow'
            }">${groupPickedCount} / ${qty} elegidos</span>`
          : '';

        const itemsHtml = group.items
          .map((item, iIdx) => {
            const isAvailable = item.disponible !== false;
            const extra = selectionOnly
              ? 0
              : sizeMode
                ? getSizeItemPrice(product, group, item)
                : Number(item.extra) || 0;
            const priceLabel = !isAvailable
              ? 'Agotado'
              : selectionOnly
                ? ''
                : directDisplay
                  ? formatMXN(extra)
                  : extra > 0
                    ? `+${formatMXN(extra)}`
                    : 'Incluido';

            if (isSinglePool) {
              const count = sharedPoolMode
                ? getDirectPickCount(gIdx, iIdx)
                : getSinglePickCount(gIdx, iIdx);
              const isSelected = count > 0;
              const isDimmedByQuota = isAvailable && !isSelected && quotaReached;
              const isDisabled = !isAvailable || isDimmedByQuota;
              const actionAttr = sharedPoolMode ? 'data-direct-action' : 'data-single-action';

              // Con 2+ artículos y opción ya elegida: stepper inline - count +
              if (qty > 1 && isSelected && isAvailable) {
                return `
                  <div class="w-full min-h-[2.85rem] px-3.5 py-2 rounded-xl border bg-japi-yellow/15 border-japi-yellow text-white shadow-sm shadow-japi-yellow/15 flex items-center justify-between gap-2 transition">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="h-5 w-5 rounded-full border-2 border-japi-yellow bg-japi-yellow text-charcoal-950 flex items-center justify-center shrink-0">
                        ${lucideIcon('check', 'w-3 h-3 stroke-[3]')}
                      </span>
                      <div class="min-w-0">
                        <p class="text-sm font-semibold truncate">${escapeHtml(item.nombre)}</p>
                        ${
                          priceLabel
                            ? `<p class="text-[11px] font-bold ${extra > 0 || directDisplay ? 'text-japi-yellow' : 'text-stone-400'}">${priceLabel}${extra > 0 || directDisplay ? ' c/u' : ''}</p>`
                            : ''
                        }
                      </div>
                    </div>
                    <div class="inline-flex items-center gap-1 bg-charcoal-950/90 border border-japi-yellow/45 rounded-xl p-0.5 shrink-0">
                      <button
                        type="button"
                        ${actionAttr}="dec"
                        data-opt-group="${gIdx}"
                        data-opt-item="${iIdx}"
                        aria-label="Quitar uno de ${escapeHtml(item.nombre)}"
                        class="h-7 w-7 rounded-lg bg-charcoal-800 hover:bg-stone-700 text-white font-bold flex items-center justify-center active:scale-90 transition"
                      >−</button>
                      <span class="w-6 text-center text-xs font-extrabold text-japi-yellow">${count}</span>
                      <button
                        type="button"
                        ${actionAttr}="inc"
                        data-opt-group="${gIdx}"
                        data-opt-item="${iIdx}"
                        ${quotaReached ? 'disabled' : ''}
                        aria-label="Agregar otro ${escapeHtml(item.nombre)}"
                        class="h-7 w-7 rounded-lg bg-japi-orange hover:bg-ember-600 disabled:opacity-35 disabled:cursor-not-allowed text-white font-bold flex items-center justify-center active:scale-90 transition"
                      >+</button>
                    </div>
                  </div>
                `;
              }

              return `
                <button
                  type="button"
                  data-opt-group="${gIdx}"
                  data-opt-item="${iIdx}"
                  ${isDisabled ? 'disabled' : ''}
                  class="w-full min-h-[2.85rem] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition active:scale-[0.99] ${
                    !isAvailable
                      ? 'bg-charcoal-900/50 border-white/5 opacity-45 cursor-not-allowed'
                      : isSelected
                        ? 'bg-japi-yellow/15 border-japi-yellow text-white shadow-sm shadow-japi-yellow/15'
                        : isDimmedByQuota
                          ? 'bg-charcoal-900/40 border-white/5 opacity-35 cursor-not-allowed'
                          : 'bg-charcoal-900/90 border-white/10 text-stone-200 hover:border-japi-yellow/35'
                  }"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                      isSelected
                        ? 'border-japi-yellow bg-japi-yellow text-charcoal-950'
                        : 'border-stone-500 bg-transparent'
                    }">
                      ${isSelected ? lucideIcon('check', 'w-3 h-3 stroke-[3]') : ''}
                    </span>
                    <span class="text-sm font-semibold truncate ${!isAvailable ? 'line-through text-stone-500' : ''}">
                      ${escapeHtml(item.nombre)}
                    </span>
                  </div>
                  ${
                    priceLabel
                      ? `<span class="text-xs font-bold shrink-0 ${
                          !isAvailable
                            ? 'text-red-400 uppercase text-[10px]'
                            : extra > 0 || directDisplay
                              ? 'text-japi-yellow'
                              : 'text-stone-400 font-medium'
                        }">
                          ${priceLabel}
                        </span>`
                      : ''
                  }
                </button>
              `;
            }

            // Grupos múltiples (extras opcionales)
            const selectedSet = state.optionsModal.selections[gIdx] || new Set();
            const isSelected = selectedSet.has(iIdx);

            return `
              <button
                type="button"
                data-opt-group="${gIdx}"
                data-opt-item="${iIdx}"
                ${!isAvailable ? 'disabled' : ''}
                class="w-full min-h-[2.85rem] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition active:scale-[0.99] ${
                  !isAvailable
                    ? 'bg-charcoal-900/50 border-white/5 opacity-50 cursor-not-allowed'
                    : isSelected
                      ? 'bg-japi-yellow/15 border-japi-yellow text-white shadow-sm shadow-japi-yellow/15'
                      : 'bg-charcoal-900/90 border-white/10 text-stone-200 hover:border-japi-yellow/35'
                }"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="h-5 w-5 rounded-md border-2 flex items-center justify-center shrink-0 transition ${
                    isSelected
                      ? 'border-japi-yellow bg-japi-yellow text-charcoal-950'
                      : 'border-stone-500 bg-transparent'
                  }">
                    ${isSelected ? lucideIcon('check', 'w-3 h-3 stroke-[3]') : ''}
                  </span>
                  <span class="text-sm font-semibold truncate ${!isAvailable ? 'line-through text-stone-500' : ''}">
                    ${escapeHtml(item.nombre)}
                  </span>
                </div>
                <span class="text-xs font-bold shrink-0 ${
                  !isAvailable
                    ? 'text-red-400 uppercase text-[10px]'
                    : extra > 0
                      ? 'text-japi-yellow'
                      : 'text-stone-400 font-medium'
                }">
                  ${priceLabel}
                </span>
              </button>
            `;
          })
          .join('');

        // Botón "Cambiar selección" justo debajo del grupo cuando ya se completó la selección
        const showResetBtn = isSinglePool && quotaReached && thisGroupHasSelection;
        const resetBtnHtml = showResetBtn
          ? `
            <button
              type="button"
              data-reset-selection="${sharedPoolMode ? 'direct' : String(gIdx)}"
              class="w-full min-h-[2.4rem] px-3 py-1.5 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 border border-japi-yellow/40 text-xs font-bold text-japi-yellow inline-flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
            >
              ${lucideIcon('rotate-ccw', 'w-3.5 h-3.5 shrink-0')}
              <span>Cambiar selección</span>
            </button>
          `
          : '';

        return `
          <div data-group-section="${gIdx}" class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h3 class="font-display font-bold text-sm sm:text-base text-white">
                  ${escapeHtml(group.titulo)}${requiredMark}
                </h3>
                <p class="text-[11px] text-stone-400">${ruleHint}</p>
              </div>
              ${counterBadge}
            </div>
            <div class="space-y-2">
              ${itemsHtml}
            </div>
            ${resetBtnHtml}
          </div>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function resetGroupSelection(target) {
    if (target === 'direct') {
      state.optionsModal.directPicks = [];
    } else {
      const gIdx = Number(target);
      if (!Number.isNaN(gIdx)) {
        state.optionsModal.singlePicks[gIdx] = [];
      }
    }
    renderOptionsModalGroups();
    updateOptionsModalTotal();
  }

  function adjustDirectOption(groupIdx, itemIdx, delta) {
    const product = state.optionsModal.product;
    if (!product) return;
    const groups = getProductOptions(product);
    const group = groups[groupIdx];
    const item = group?.items?.[itemIdx];
    if (!group || !item || item.disponible === false) return;

    const picks = state.optionsModal.directPicks;
    const qty = state.optionsModal.quantity;

    if (delta > 0) {
      if (picks.length >= qty) return;
      picks.push({ groupIdx, itemIdx });
    } else if (delta < 0) {
      for (let k = picks.length - 1; k >= 0; k -= 1) {
        if (picks[k].groupIdx === groupIdx && picks[k].itemIdx === itemIdx) {
          picks.splice(k, 1);
          break;
        }
      }
    }

    renderOptionsModalGroups();
    updateOptionsModalTotal();
  }

  function adjustSingleOption(groupIdx, itemIdx, delta) {
    const product = state.optionsModal.product;
    if (!product) return;
    const groups = getProductOptions(product);
    const group = groups[groupIdx];
    const item = group?.items?.[itemIdx];
    if (!group || !item || item.disponible === false) return;

    if (!Array.isArray(state.optionsModal.singlePicks[groupIdx])) {
      state.optionsModal.singlePicks[groupIdx] = [];
    }
    const picks = state.optionsModal.singlePicks[groupIdx];
    const qty = state.optionsModal.quantity;

    if (delta > 0) {
      if (picks.length >= qty) return;
      picks.push(itemIdx);
    } else if (delta < 0) {
      const idx = picks.lastIndexOf(itemIdx);
      if (idx !== -1) picks.splice(idx, 1);
    }

    renderOptionsModalGroups();
    updateOptionsModalTotal();
  }

  function toggleOptionItem(groupIdx, itemIdx) {
    const product = state.optionsModal.product;
    if (!product) return;
    const groups = getProductOptions(product);
    const group = groups[groupIdx];
    if (!group) return;
    const item = group.items[itemIdx];
    if (!item || item.disponible === false) return;

    if (isSharedDirectPoolGroup(group, product)) {
      const currentCount = getDirectPickCount(groupIdx, itemIdx);
      if (state.optionsModal.quantity === 1) {
        if (currentCount > 0) {
          adjustDirectOption(groupIdx, itemIdx, -1);
        } else if (state.optionsModal.directPicks.length < 1) {
          adjustDirectOption(groupIdx, itemIdx, 1);
        }
      } else if (state.optionsModal.directPicks.length < state.optionsModal.quantity) {
        adjustDirectOption(groupIdx, itemIdx, 1);
      }
      return;
    }

    if (!group.multiple) {
      const currentCount = getSinglePickCount(groupIdx, itemIdx);
      const groupTotal = (state.optionsModal.singlePicks?.[groupIdx] || []).length;
      if (state.optionsModal.quantity === 1) {
        if (currentCount > 0) {
          adjustSingleOption(groupIdx, itemIdx, -1);
        } else if (groupTotal < 1) {
          adjustSingleOption(groupIdx, itemIdx, 1);
        }
      } else if (groupTotal < state.optionsModal.quantity) {
        adjustSingleOption(groupIdx, itemIdx, 1);
      }
      return;
    }

    const selectedSet = state.optionsModal.selections[groupIdx] || new Set();
    if (selectedSet.has(itemIdx)) selectedSet.delete(itemIdx);
    else selectedSet.add(itemIdx);

    state.optionsModal.selections[groupIdx] = selectedSet;
    renderOptionsModalGroups();
    updateOptionsModalTotal();
  }

  function renderOptionsModalIngredients() {
    const product = state.optionsModal.product;
    const ingredients = getProductIngredients(product);

    if (!ingredients.length) {
      els.optionsIngredientsSection.classList.add('hidden');
      els.optionsIngredientsList.innerHTML = '';
      return;
    }

    els.optionsIngredientsSection.classList.remove('hidden');
    els.optionsIngredientsList.innerHTML = ingredients
      .map((ing) => {
        const isRemoved = state.optionsModal.removedIngredients.has(ing);
        return `
          <button
            type="button"
            data-toggle-ingredient="${escapeHtml(ing)}"
            class="px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 ${
              isRemoved
                ? 'bg-red-950/50 border-red-500/40 text-red-300 line-through'
                : 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200 hover:border-japi-yellow/50'
            }"
          >
            ${lucideIcon(isRemoved ? 'x' : 'check', 'w-3.5 h-3.5 shrink-0')}
            <span>${isRemoved ? `Sin ${escapeHtml(ing)}` : escapeHtml(ing)}</span>
          </button>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function confirmAddCustomizedProduct() {
    const product = state.optionsModal.product;
    if (!product) return;
    const groups = getProductOptions(product);
    const quantity = state.optionsModal.quantity;
    const directGroupIndices = groups
      .map((g, idx) => (isSharedDirectPoolGroup(g, product) ? idx : -1))
      .filter((idx) => idx !== -1);

    // 1. Validar grupos de sabores / variantes en pool compartido (debe completar `quantity`)
    if (directGroupIndices.length > 0) {
      const anyDirectRequired = directGroupIndices.some((idx) => groups[idx].obligatorio);
      const directPicked = getDirectPickedOptions();
      if (anyDirectRequired && directPicked.length < quantity) {
        const missing = quantity - directPicked.length;
        showToast(
          directPicked.length === 0
            ? isDrinkProduct(product)
              ? 'Selecciona un sabor para continuar.'
              : 'Selecciona una opción para continuar.'
            : `Te falta elegir ${missing} ${missing === 1 ? 'opción' : 'opciones'} más para completar tus ${quantity} artículos.`,
          'error'
        );
        const firstSection = els.optionsGroupsContainer.querySelector(
          `[data-group-section="${directGroupIndices[0]}"]`
        );
        if (firstSection) firstSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    // 2. Validar otros grupos obligatorios independientes (como Tamaño *, Salsa *, Proteína *)
    for (let gIdx = 0; gIdx < groups.length; gIdx += 1) {
      const group = groups[gIdx];
      if (isSharedDirectPoolGroup(group, product)) continue;
      const hasAnyAvailable = group.items.some((it) => it.disponible !== false);
      if (!group.obligatorio || !hasAnyAvailable) continue;

      if (group.multiple) {
        const selectedSet = state.optionsModal.selections[gIdx] || new Set();
        if (selectedSet.size === 0) {
          showToast(`Selecciona una opción en "${group.titulo}".`, 'error');
          const sectionEl = els.optionsGroupsContainer.querySelector(`[data-group-section="${gIdx}"]`);
          if (sectionEl) sectionEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
      } else {
        const picks = getSingleGroupPickedOptions(gIdx);
        if (picks.length < quantity) {
          const missing = quantity - picks.length;
          showToast(
            picks.length === 0
              ? `Selecciona una opción en "${group.titulo}".`
              : `En "${group.titulo}" te falta elegir ${missing} más para completar ${quantity}.`,
            'error'
          );
          const sectionEl = els.optionsGroupsContainer.querySelector(`[data-group-section="${gIdx}"]`);
          if (sectionEl) sectionEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
      }
    }

    const removedIngredients = Array.from(state.optionsModal.removedIngredients);
    const itemNote = els.optionsItemNote.value.trim();

    // Construir las `quantity` unidades (combinando sabor + tamaño + extras por unidad)
    const unitOptionsList = buildCurrentModalUnitOptionsList();
    const unitBuckets = new Map();
    for (const unitOpts of unitOptionsList) {
      const key = buildCartKey(product.id, unitOpts, removedIngredients, itemNote);
      if (!unitBuckets.has(key)) {
        unitBuckets.set(key, { selectedOptions: unitOpts, qty: 0 });
      }
      unitBuckets.get(key).qty += 1;
    }

    for (const bucket of unitBuckets.values()) {
      addToCart(product.id, {
        selectedOptions: bucket.selectedOptions,
        removedIngredients,
        itemNote,
        quantity: bucket.qty
      });
    }

    closeOptionsModal();
    showToast(`Agregado: ${product.nombre}`, 'success');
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

  function addToCart(productId, custom = {}) {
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

    const selectedOptions = Array.isArray(custom.selectedOptions) ? custom.selectedOptions : [];
    const removedIngredients = Array.isArray(custom.removedIngredients)
      ? custom.removedIngredients
      : [];
    const itemNote = String(custom.itemNote || '').trim();
    const quantityToAdd = Math.max(1, Number(custom.quantity) || 1);
    const unitPrice = calculateUnitPrice(product.precio, selectedOptions);
    const cartKey = buildCartKey(product.id, selectedOptions, removedIngredients, itemNote);

    const existing = state.cart.find((item) => item.cartKey === cartKey);
    if (existing) {
      existing.quantity += quantityToAdd;
    } else {
      state.cart.push({
        cartKey,
        id: product.id,
        nombre: product.nombre,
        basePrecio: Number(product.precio),
        precio: unitPrice,
        imagen_url: product.imagen_url || '',
        selectedOptions,
        removedIngredients,
        itemNote,
        quantity: quantityToAdd
      });
    }

    saveCart();
    renderMenu();
    renderFloatingCart();
    renderCartModalItems();
  }

  function incrementCartEntry(cartKey) {
    const item = state.cart.find((c) => c.cartKey === cartKey);
    if (!item) return;
    item.quantity += 1;
    saveCart();
    renderMenu();
    renderFloatingCart();
    renderCartModalItems();
  }

  function decrementCartEntry(cartKey) {
    const idx = state.cart.findIndex((item) => item.cartKey === cartKey);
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

  function decrementCartItem(productId) {
    const plainKey = buildCartKey(productId, [], '');
    const exact = state.cart.find((item) => item.cartKey === plainKey);
    if (exact) {
      decrementCartEntry(exact.cartKey);
      return;
    }
    const any = state.cart.find((item) => String(item.id) === String(productId));
    if (any) decrementCartEntry(any.cartKey);
  }

  function removeCartEntry(cartKey) {
    state.cart = state.cart.filter((item) => item.cartKey !== cartKey);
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

  function renderDesktopCartSidebar() {
    if (!els.desktopCartItems) return;
    const { count, total } = getCartTotals();
    const { isOpen } = getStoreOpenStatus();

    els.desktopCartCountLabel.textContent = `${count} ${count === 1 ? 'artículo' : 'artículos'}`;
    els.desktopCartTotal.textContent = formatMXNExact(total);
    els.desktopClearCartBtn.classList.toggle('hidden', count === 0);
    els.desktopOpenCheckoutBtn.disabled = count === 0 || !isOpen;

    if (count === 0) {
      els.desktopCartItems.innerHTML = `
        <div class="text-center py-8 px-3 space-y-2">
          <div class="h-11 w-11 mx-auto rounded-2xl bg-japi-yellow/12 border border-japi-yellow/30 text-japi-yellow flex items-center justify-center">
            ${lucideIcon('utensils-crossed', 'w-5 h-5')}
          </div>
          <p class="text-sm font-bold text-white">Tu pedido está vacío</p>
          <p class="text-xs text-stone-400 leading-relaxed">
            Selecciona tus platillos y bebidas favoritos del menú para armar tu pedido.
          </p>
        </div>
      `;
      refreshLucideIcons();
      return;
    }

    els.desktopCartItems.innerHTML = state.cart
      .map((item) => {
        const subtotal = Number(item.precio) * item.quantity;
        const optsSummary = (item.selectedOptions || [])
          .map((o) =>
            Number(o.extra) > 0
              ? o.isDirectPrice
                ? `${o.nombre} (${formatMXN(o.extra)})`
                : `${o.nombre} (+${formatMXN(o.extra)})`
              : o.nombre
          )
          .join(' · ');
        const removedSummary = (item.removedIngredients || [])
          .map((r) => `Sin ${r.toLowerCase()}`)
          .join(', ');

        return `
          <div class="p-3 rounded-2xl bg-stone-900/90 border border-white/5 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <p class="font-semibold text-xs text-white leading-snug break-words">${escapeHtml(item.nombre)}</p>
                ${
                  optsSummary
                    ? `<p class="text-[11px] text-japi-yellow/90 mt-0.5 leading-snug">${escapeHtml(optsSummary)}</p>`
                    : ''
                }
                ${
                  removedSummary
                    ? `<p class="text-[11px] text-red-300/90 mt-0.5 leading-snug">✕ ${escapeHtml(removedSummary)}</p>`
                    : ''
                }
                ${
                  item.itemNote
                    ? `<p class="text-[11px] text-stone-400 italic mt-0.5 leading-snug">Nota: ${escapeHtml(item.itemNote)}</p>`
                    : ''
                }
              </div>
              <button
                type="button"
                data-cart-action="remove"
                data-cart-key="${escapeHtml(item.cartKey)}"
                aria-label="Eliminar producto"
                class="h-7 w-7 rounded-lg text-stone-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center shrink-0 transition"
              >
                ${lucideIcon('trash-2', 'w-3.5 h-3.5')}
              </button>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-japi-yellow">${formatMXN(subtotal)}</span>
              <div class="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-cart-action="dec"
                  data-cart-key="${escapeHtml(item.cartKey)}"
                  aria-label="Restar"
                  class="h-7 w-7 rounded-lg bg-stone-800 hover:bg-stone-700 text-white font-bold text-xs flex items-center justify-center active:scale-90 transition"
                >−</button>
                <span class="w-5 text-center text-xs font-bold text-white">${item.quantity}</span>
                <button
                  type="button"
                  data-cart-action="inc"
                  data-cart-key="${escapeHtml(item.cartKey)}"
                  aria-label="Sumar"
                  class="h-7 w-7 rounded-lg bg-ember-500 hover:bg-ember-600 text-white font-bold text-xs flex items-center justify-center active:scale-90 transition"
                >+</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function renderFloatingCart() {
    const { count, total } = getCartTotals();
    els.floatingCartCount.textContent = String(count);
    els.floatingCartTotal.textContent = formatMXN(total);

    if (count > 0) {
      const { isOpen } = getStoreOpenStatus();
      els.floatingCart.classList.remove('cart-hidden');
      els.floatingCartSubtitle.textContent = isOpen
        ? 'Para recoger · Efectivo o transferencia'
        : 'Local cerrado por el momento';
    } else {
      els.floatingCart.classList.add('cart-hidden');
    }

    renderDesktopCartSidebar();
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
        const optsSummary = (item.selectedOptions || [])
          .map((o) =>
            Number(o.extra) > 0
              ? o.isDirectPrice
                ? `${o.nombre} (${formatMXN(o.extra)})`
                : `${o.nombre} (+${formatMXN(o.extra)})`
              : o.nombre
          )
          .join(' · ');
        const removedSummary = (item.removedIngredients || [])
          .map((r) => `Sin ${r.toLowerCase()}`)
          .join(', ');

        return `
          <div class="flex items-center justify-between flex-wrap gap-3 p-3 rounded-2xl bg-stone-900/90 border border-white/5">
            <div class="min-w-0 flex-1">
              <p class="font-semibold text-sm text-white break-words">${escapeHtml(item.nombre)}</p>
              ${
                optsSummary
                  ? `<p class="text-[11px] text-japi-yellow/90 mt-0.5 leading-snug">${escapeHtml(optsSummary)}</p>`
                  : ''
              }
              ${
                removedSummary
                  ? `<p class="text-[11px] text-red-300/90 mt-0.5 leading-snug">✕ ${escapeHtml(removedSummary)}</p>`
                  : ''
              }
              ${
                item.itemNote
                  ? `<p class="text-[11px] text-stone-400 italic mt-0.5 leading-snug">Nota: ${escapeHtml(item.itemNote)}</p>`
                  : ''
              }
              <p class="text-xs text-stone-400 mt-0.5">
                ${formatMXN(item.precio)} c/u · <span class="text-japi-yellow font-semibold">${formatMXN(subtotal)}</span>
              </p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-cart-action="dec"
                data-cart-key="${escapeHtml(item.cartKey)}"
                aria-label="Restar"
                class="h-8 w-8 rounded-lg bg-stone-800 hover:bg-stone-700 text-white font-bold flex items-center justify-center active:scale-90 transition"
              >−</button>
              <span class="w-6 text-center text-sm font-bold text-white">${item.quantity}</span>
              <button
                type="button"
                data-cart-action="inc"
                data-cart-key="${escapeHtml(item.cartKey)}"
                aria-label="Sumar"
                class="h-8 w-8 rounded-lg bg-ember-500 hover:bg-ember-600 text-white font-bold flex items-center justify-center active:scale-90 transition"
              >+</button>
              <button
                type="button"
                data-cart-action="remove"
                data-cart-key="${escapeHtml(item.cartKey)}"
                aria-label="Eliminar producto"
                class="h-8 w-8 rounded-lg text-stone-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center transition ml-0.5"
              >
                ${lucideIcon('trash-2', 'w-4 h-4')}
              </button>
            </div>
          </div>
        `;
      })
      .join('');
    refreshLucideIcons();
  }

  function openCartModal() {
    renderCartModalItems();
    updatePickupUI();
    updatePaymentMethodUI();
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
    els.pickupPreview.innerHTML = preview
      ? `<span class="inline-flex items-center gap-1.5">${lucideIcon('clock', 'w-3.5 h-3.5 shrink-0')}<span>Hora estimada: ${escapeHtml(preview)}</span></span>`
      : 'Selecciona la hora exacta en la que pasarás a recoger.';
    refreshLucideIcons();
  }

  function updatePaymentMethodUI() {
    if (!els.paymentMethodOptions) return;
    const buttons = els.paymentMethodOptions.querySelectorAll('.payment-btn');
    buttons.forEach((btn) => {
      const active = btn.dataset.payment === state.paymentMethod;
      btn.className = active
        ? 'payment-btn min-h-[2.75rem] px-3 py-2 rounded-xl border border-japi-yellow bg-japi-yellow/20 text-xs font-bold text-japi-yellow inline-flex items-center justify-center gap-2 transition'
        : 'payment-btn min-h-[2.75rem] px-3 py-2 rounded-xl border border-white/10 bg-stone-900 text-xs font-semibold text-stone-300 hover:border-japi-yellow/40 inline-flex items-center justify-center gap-2 transition';
    });

    if (els.cartPaymentSummary) {
      const isTransfer = state.paymentMethod === 'Transferencia';
      const iconName = isTransfer ? 'smartphone' : 'banknote';
      const text = isTransfer ? 'Pago por transferencia' : 'Pago en efectivo al recoger';
      els.cartPaymentSummary.innerHTML = `
        ${lucideIcon(iconName, 'w-4 h-4 shrink-0')}
        <span>${text}</span>
      `;
      refreshLucideIcons();
    }
  }

  function buildWhatsAppMessage() {
    const { total } = getCartTotals();
    const customer = state.customerName.trim();
    const notes = state.notes.trim();
    const pickupText = getPickupLabel();

    const itemLines = state.cart
      .map((item) => {
        const lineTotal = formatMXNExact(Number(item.precio) * item.quantity);
        const detailParts = [];
        const optsList = (item.selectedOptions || []).map((o) => o.nombre).join(', ');
        if (optsList) detailParts.push(optsList);
        const removedList = (item.removedIngredients || [])
          .map((r) => `Sin ${r.toLowerCase()}`)
          .join(', ');
        if (removedList) detailParts.push(removedList);
        const detailsPart = detailParts.length ? ` (${detailParts.join(' · ')})` : '';
        const notePart = item.itemNote ? ` [Nota: ${item.itemNote}]` : '';
        return `• ${item.quantity}x ${item.nombre}${detailsPart}${notePart} — ${lineTotal}`;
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

    const isTransfer = state.paymentMethod === 'Transferencia';
    lines.push(
      `${isTransfer ? '📲' : '💵'} *Método de pago:* ${state.paymentMethod}`,
      `💰 *Total a pagar:* ${formatMXNExact(total)} MXN`,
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

    // Botones de platillos (agregar / incrementar / decrementar / elegir opciones)
    els.menuGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (btn) {
        const { action, id } = btn.dataset;
        if (action === 'customize') {
          openOptionsModal(id);
        } else if (action === 'add' || action === 'inc') {
          addToCart(id);
        } else if (action === 'dec') {
          decrementCartItem(id);
        }
        return;
      }

      const card = e.target.closest('[data-card-customize]');
      if (card) {
        openOptionsModal(card.dataset.cardCustomize);
      }
    });

    // Modal de opciones / sabores por platillo
    els.closeOptionsModalBtn.addEventListener('click', closeOptionsModal);
    els.optionsModal.addEventListener('click', (e) => {
      if (e.target === els.optionsModal) closeOptionsModal();
    });
    els.optionsGroupsContainer.addEventListener('click', (e) => {
      const resetBtn = e.target.closest('button[data-reset-selection]');
      if (resetBtn) {
        resetGroupSelection(resetBtn.dataset.resetSelection);
        return;
      }
      const directBtn = e.target.closest('button[data-direct-action]');
      if (directBtn && !directBtn.disabled) {
        const delta = directBtn.dataset.directAction === 'inc' ? 1 : -1;
        adjustDirectOption(Number(directBtn.dataset.optGroup), Number(directBtn.dataset.optItem), delta);
        return;
      }
      const singleBtn = e.target.closest('button[data-single-action]');
      if (singleBtn && !singleBtn.disabled) {
        const delta = singleBtn.dataset.singleAction === 'inc' ? 1 : -1;
        adjustSingleOption(Number(singleBtn.dataset.optGroup), Number(singleBtn.dataset.optItem), delta);
        return;
      }
      const btn = e.target.closest('button[data-opt-group]');
      if (!btn || btn.disabled) return;
      toggleOptionItem(Number(btn.dataset.optGroup), Number(btn.dataset.optItem));
    });
    els.optionsIngredientsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-toggle-ingredient]');
      if (!btn) return;
      const ing = btn.dataset.toggleIngredient;
      if (state.optionsModal.removedIngredients.has(ing)) {
        state.optionsModal.removedIngredients.delete(ing);
      } else {
        state.optionsModal.removedIngredients.add(ing);
      }
      renderOptionsModalIngredients();
    });
    els.optionsQtyDec.addEventListener('click', () => {
      if (state.optionsModal.quantity > 1) {
        state.optionsModal.quantity -= 1;
        const maxQty = state.optionsModal.quantity;
        if (state.optionsModal.directPicks.length > maxQty) {
          state.optionsModal.directPicks.length = maxQty;
        }
        Object.keys(state.optionsModal.singlePicks).forEach((gIdx) => {
          if (state.optionsModal.singlePicks[gIdx].length > maxQty) {
            state.optionsModal.singlePicks[gIdx].length = maxQty;
          }
        });
        renderOptionsModalGroups();
        updateOptionsModalTotal();
      }
    });
    els.optionsQtyInc.addEventListener('click', () => {
      state.optionsModal.quantity += 1;
      renderOptionsModalGroups();
      updateOptionsModalTotal();
    });
    els.optionsAddBtn.addEventListener('click', confirmAddCustomizedProduct);

    // Modal carrito + Panel lateral de escritorio
    els.openCartBtn.addEventListener('click', openCartModal);
    els.closeCartBtn.addEventListener('click', closeCartModal);
    els.clearCartBtn.addEventListener('click', clearCart);

    if (els.desktopOpenCheckoutBtn) {
      els.desktopOpenCheckoutBtn.addEventListener('click', openCartModal);
    }
    if (els.desktopClearCartBtn) {
      els.desktopClearCartBtn.addEventListener('click', clearCart);
    }
    if (els.desktopCartItems) {
      els.desktopCartItems.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-cart-action]');
        if (!btn) return;
        const { cartAction, cartKey } = btn.dataset;
        if (cartAction === 'inc') incrementCartEntry(cartKey);
        else if (cartAction === 'dec') decrementCartEntry(cartKey);
        else if (cartAction === 'remove') removeCartEntry(cartKey);
      });
    }

    els.cartModal.addEventListener('click', (e) => {
      if (e.target === els.cartModal) closeCartModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.optionsModal.classList.contains('hidden-sheet')) closeOptionsModal();
        else if (!els.cartModal.classList.contains('hidden-sheet')) closeCartModal();
      }
    });

    // Acciones dentro del modal del carrito
    els.cartItemsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cart-action]');
      if (!btn) return;
      const { cartAction, cartKey } = btn.dataset;
      if (cartAction === 'inc') incrementCartEntry(cartKey);
      else if (cartAction === 'dec') decrementCartEntry(cartKey);
      else if (cartAction === 'remove') removeCartEntry(cartKey);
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

    // Método de pago (Efectivo / Transferencia)
    if (els.paymentMethodOptions) {
      els.paymentMethodOptions.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-payment]');
        if (!btn) return;
        state.paymentMethod = btn.dataset.payment;
        saveCustomerPrefs();
        updatePaymentMethodUI();
      });
    }

    // Confirmar por WhatsApp
    els.confirmWhatsappBtn.addEventListener('click', handleConfirmOrder);
  }

  // =========================================================================
  // Inicialización
  // =========================================================================

  loadPersistedData();
  bindEvents();
  refreshLucideIcons();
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
