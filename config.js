/**
 * Configuración de Supabase y datos del negocio — La Parrillita JAPI
 *
 * SOLO PEGA TU SUPABASE_URL y SUPABASE_ANON_KEY aquí abajo.
 * Los encuentras en tu proyecto de Supabase -> Settings -> API.
 */
const SUPABASE_URL = 'https://mkrxbgrzeaphnuuqfzde.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rcnhiZ3J6ZWFwaG51dXFmemRlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2MDM1NDcsImV4cCI6MjExMjE3OTU0N30.6rVfb-EXcFBLeO73gVm7Oniii5QnRkvm6VwmPwu6CMA';

// Configuración general del negocio
const APP_CONFIG = {
  businessName: 'La Parrillita JAPI',
  address: 'Priv. 5 de Mayo s/n, Tecámac Centro, Tecamac, 55740 Tecámac de Felipe Villanueva, Méx.',
  schedule: 'Lunes a Viernes · 9:00 a.m. a 6:00 p.m.',
  businessHours: {
    timeZone: 'America/Mexico_City',
    openDays: [1, 2, 3, 4, 5], // Lunes (1) a Viernes (5)
    openHour: 9,               // 9:00 a.m.
    closeHour: 18              // 6:00 p.m.
  },
  paymentNote: 'Efectivo y transferencia',
  whatsappPhone: '525517761141',
  storageBucket: 'menu-images',
  categories: [
    'Especialidades',
    'Tacos y Antojitos',
    'Bebidas'
  ],
  defaultCategories: [
    { nombre: 'Especialidades', icono: 'flame' },
    { nombre: 'Tacos y Antojitos', icono: 'utensils' },
    { nombre: 'Bebidas', icono: 'cup-soda' }
  ],
  lucideCategoryIcons: [
    'flame',
    'utensils',
    'cup-soda',
    'coffee',
    'ice-cream-cone',
    'cake-slice',
    'pizza',
    'sandwich',
    'beef',
    'salad',
    'soup',
    'cookie',
    'croissant',
    'sparkles',
    'star',
    'tag'
  ]
};

// Renderiza un ícono de Lucide (versión 0.475.0)
function lucideIcon(name, cls = 'w-4 h-4 shrink-0') {
  const safeName = String(name || 'tag').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'tag';
  return `<i data-lucide="${safeName}" class="${cls}" aria-hidden="true"></i>`;
}

function refreshLucideIcons() {
  if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

// Normaliza categorías dinámicas desde configuracion.categorias + productos existentes
function normalizeCategories(raw, products = []) {
  let list = raw;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }

  const base =
    Array.isArray(list) && list.length > 0 ? list : APP_CONFIG.defaultCategories;

  const seen = new Set();
  const result = [];

  for (const item of base) {
    const nombre =
      typeof item === 'string'
        ? item.trim()
        : item && typeof item === 'object'
          ? String(item.nombre || '').trim()
          : '';
    if (!nombre) continue;
    const key = nombre.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const fallbackDefault = APP_CONFIG.defaultCategories.find(
      (d) => d.nombre.toLowerCase() === key
    );
    const icono =
      item && typeof item === 'object' && item.icono
        ? String(item.icono).trim()
        : fallbackDefault?.icono || 'tag';
    result.push({ nombre, icono });
  }

  // Asegura que cualquier categoría ya usada por un platillo siga visible
  for (const p of products || []) {
    const nombre = String(p?.categoria || '').trim();
    if (!nombre) continue;
    const key = nombre.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push({ nombre, icono: 'tag' });
    }
  }

  return result.length > 0 ? result : [...APP_CONFIG.defaultCategories];
}

// Detecta si ya pegaste tus credenciales reales de Supabase
function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_URL.includes('TU-PROYECTO') &&
    !SUPABASE_ANON_KEY.includes('TU-SUPABASE-ANON-KEY') &&
    SUPABASE_URL.startsWith('https://')
  );
}

// Evalúa si la hora actual en Tecámac (America/Mexico_City) está dentro de Lun–Vie 9:00 a 18:00
function getBusinessScheduleStatus(now = new Date()) {
  const { timeZone, openDays, openHour, closeHour } = APP_CONFIG.businessHours;
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  let day = now.getDay();
  let hour = now.getHours();
  let minute = now.getMinutes();

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(now);

    const weekdayPart = parts.find((p) => p.type === 'weekday')?.value;
    const hourPart = parts.find((p) => p.type === 'hour')?.value;
    const minutePart = parts.find((p) => p.type === 'minute')?.value;

    if (weekdayPart && weekdayPart in weekdayMap) day = weekdayMap[weekdayPart];
    if (hourPart != null) hour = Number(hourPart) % 24;
    if (minutePart != null) minute = Number(minutePart);
  } catch {
    // Fallback a la hora local del dispositivo si Intl timeZone no está disponible
  }

  const totalMinutes = hour * 60 + minute;
  const openMinutes = openHour * 60;
  const closeMinutes = closeHour * 60;
  const isOpenDay = openDays.includes(day);
  const isWithinHours = isOpenDay && totalMinutes >= openMinutes && totalMinutes < closeMinutes;

  let nextOpenText = 'Abre Lunes a Viernes 9:00 a.m.';
  if (!isWithinHours) {
    if (isOpenDay && totalMinutes < openMinutes) {
      nextOpenText = 'Abre hoy a las 9:00 a.m.';
    } else if (day >= 1 && day <= 4 && totalMinutes >= closeMinutes) {
      nextOpenText = 'Abre mañana a las 9:00 a.m.';
    } else {
      nextOpenText = 'Abre el lunes a las 9:00 a.m.';
    }
  }

  return { isWithinHours, nextOpenText, day, hour, minute };
}

// Normaliza de forma segura el campo JSONB `ingredientes` (lista de strings)
function normalizeProductIngredients(raw) {
  let list = raw;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      return list
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  if (!Array.isArray(list)) return [];

  const seen = new Set();
  const result = [];
  for (const entry of list) {
    const name =
      typeof entry === 'string'
        ? entry.trim()
        : entry && typeof entry === 'object'
          ? String(entry.nombre || '').trim()
          : '';
    if (!name) continue;
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(name);
    }
  }
  return result;
}

// Ingredientes frecuentes para agregar en 1 toque desde el panel de dueños
const COMMON_INGREDIENTS = [
  'Cebolla',
  'Cilantro',
  'Aguacate',
  'Quesillo',
  'Queso fresco',
  'Crema',
  'Jitomate',
  'Lechuga',
  'Frijoles refritos',
  'Tocino',
  'Jalapeño',
  'Piña',
  'Mayonesa',
  'Catsup',
  'Mostaza',
  'Aderezo JAPI'
];

// Normaliza de forma segura el campo JSONB `opciones` de un platillo
function normalizeProductOptions(raw) {
  let list = raw;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  return list
    .filter((g) => g && typeof g === 'object' && Array.isArray(g.items) && g.items.length > 0)
    .map((g) => ({
      titulo: String(g.titulo || 'Opciones').trim(),
      obligatorio: Boolean(g.obligatorio),
      multiple: Boolean(g.multiple),
      ...(typeof g.con_precio === 'boolean' ? { con_precio: g.con_precio } : {}),
      items: g.items
        .filter((it) => it && typeof it === 'object' && String(it.nombre || '').trim())
        .map((it) => ({
          nombre: String(it.nombre).trim(),
          extra: Math.max(0, Number(it.extra) || 0),
          disponible: it.disponible !== false
        }))
    }))
    .filter((g) => g.items.length > 0);
}

// Plantillas rápidas de submenús para el panel de dueños
const OPTION_TEMPLATES = {
  aguas: {
    titulo: 'Elige tu sabor de agua',
    obligatorio: true,
    multiple: false,
    items: [
      { nombre: 'Taro cremosa', extra: 0, disponible: true },
      { nombre: 'Horchata', extra: 0, disponible: true },
      { nombre: 'Jamaica', extra: 0, disponible: true },
      { nombre: 'Limón con chía', extra: 0, disponible: true },
      { nombre: 'Fresa con crema', extra: 0, disponible: true }
    ]
  },
  frappes: {
    titulo: 'Elige tu sabor de frappé',
    obligatorio: true,
    multiple: false,
    items: [
      { nombre: 'Oreo', extra: 0, disponible: true },
      { nombre: 'Mazapán', extra: 0, disponible: true },
      { nombre: 'Moka', extra: 0, disponible: true },
      { nombre: 'Cajeta', extra: 0, disponible: true },
      { nombre: 'Fresa', extra: 0, disponible: true },
      { nombre: 'Taro', extra: 0, disponible: true }
    ]
  },
  jugos: {
    titulo: 'Elige tu jugo',
    obligatorio: true,
    multiple: false,
    items: [
      { nombre: 'Naranja', extra: 0, disponible: true },
      { nombre: 'Verde (nopal, piña y apio)', extra: 0, disponible: true },
      { nombre: 'Zanahoria', extra: 0, disponible: true },
      { nombre: 'Toronja', extra: 0, disponible: true },
      { nombre: 'Betabel con naranja', extra: 0, disponible: true }
    ]
  },
  tamanos: {
    titulo: 'Tamaño',
    obligatorio: true,
    multiple: false,
    items: [
      { nombre: 'Vaso (500 ml)', extra: 25, disponible: true },
      { nombre: 'Litro (1 L)', extra: 35, disponible: true }
    ]
  },
  salsas: {
    titulo: 'Elige tu salsa',
    obligatorio: true,
    multiple: false,
    items: [
      { nombre: 'Salsa verde', extra: 0, disponible: true },
      { nombre: 'Salsa roja', extra: 0, disponible: true },
      { nombre: 'Divorciados (ambas)', extra: 5, disponible: true }
    ]
  },
  proteina: {
    titulo: 'Acompañamiento / Proteína',
    obligatorio: true,
    multiple: false,
    items: [
      { nombre: 'Sencillos', extra: 0, disponible: true },
      { nombre: 'Con huevo estrellado', extra: 10, disponible: true },
      { nombre: 'Con pollo deshebrado', extra: 15, disponible: true },
      { nombre: 'Con bistec', extra: 25, disponible: true }
    ]
  }
};

// Manejo compartido de Tema Claro / Oscuro (persistido en localStorage)
const THEME_STORAGE_KEY = 'parrillita_japi_theme_v1';

function getStoredTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyTheme(theme) {
  const mode = theme === 'light' ? 'light' : 'dark';
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', mode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', mode === 'light' ? '#fffdf7' : '#12100e');
    }
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      const iconEl = btn.querySelector('[data-theme-icon]');
      const labelEl = btn.querySelector('[data-theme-label]');
      if (mode === 'light') {
        if (iconEl) iconEl.innerHTML = lucideIcon('moon', 'w-3.5 h-3.5 shrink-0');
        if (labelEl) labelEl.textContent = 'Oscuro';
        btn.setAttribute('aria-label', 'Cambiar a tema oscuro');
        btn.setAttribute('title', 'Cambiar a tema oscuro');
      } else {
        if (iconEl) iconEl.innerHTML = lucideIcon('sun', 'w-3.5 h-3.5 shrink-0');
        if (labelEl) labelEl.textContent = 'Claro';
        btn.setAttribute('aria-label', 'Cambiar a tema claro');
        btn.setAttribute('title', 'Cambiar a tema claro');
      }
    });
    refreshLucideIcons();
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignorar si almacenamiento está bloqueado
  }
}

function initThemeSystem() {
  if (typeof document === 'undefined') return;
  applyTheme(getStoredTheme());
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      applyTheme(current === 'light' ? 'dark' : 'light');
    });
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initThemeSystem);
  } else {
    initThemeSystem();
  }
}

// Crea y expone el cliente de Supabase si está configurado
let supabaseClient = null;
if (typeof window !== 'undefined' && window.supabase && isSupabaseConfigured()) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Datos de vista previa local (solo se muestran si aún no configuras Supabase)
const DEMO_CONFIG = {
  id: 1,
  local_abierto: true,
  aviso_dia: '¡Hoy tenemos Chilaquiles recién salidos y Agua de Taro bien fría! Haz tu pedido y pasa a recoger sin fila.',
  categorias: APP_CONFIG.defaultCategories
};

const DEMO_PRODUCTS = [
  {
    id: 1,
    nombre: 'La Tortuga Ninja',
    descripcion: 'Nuestra especialidad estrella: baguette artesanal doradita a la parrilla, carne jugosa, quesillo fundido, aguacate, tocino crujiente y aderezo secreto JAPI.',
    precio: 115,
    categoria: 'Especialidades',
    imagen_url: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true,
    ingredientes: ['Baguette artesanal', 'Carne asada', 'Quesillo fundido', 'Aguacate', 'Tocino crujiente', 'Aderezo JAPI'],
    opciones: [
      {
        titulo: 'Extras opcionales',
        obligatorio: false,
        multiple: true,
        items: [
          { nombre: 'Extra quesillo', extra: 15, disponible: true },
          { nombre: 'Extra tocino', extra: 15, disponible: true },
          { nombre: 'Con papas a la francesa', extra: 25, disponible: true }
        ]
      }
    ]
  },
  {
    id: 2,
    nombre: 'Jocho Especial',
    descripcion: 'Hot dog gigante envuelto en tocino dorado a la plancha, servido en pan suave con jitomate, cebolla asada, jalapeño y aderezos de la casa.',
    precio: 65,
    categoria: 'Especialidades',
    imagen_url: 'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true,
    ingredientes: ['Salchicha gigante', 'Tocino', 'Jitomate', 'Cebolla asada', 'Jalapeño', 'Mayonesa', 'Catsup', 'Mostaza'],
    opciones: []
  },
  {
    id: 3,
    nombre: 'Tacos al Pastor',
    descripcion: 'Orden de 4 tacos de pastor bien doraditos con piña asada, cilantro, cebolla, limones y salsas hechas en casa.',
    precio: 75,
    categoria: 'Tacos y Antojitos',
    imagen_url: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true,
    ingredientes: ['Carne al pastor', 'Piña asada', 'Cilantro', 'Cebolla', 'Limones'],
    opciones: [
      {
        titulo: 'Preparación',
        obligatorio: true,
        multiple: false,
        items: [
          { nombre: 'Con todo (piña, cilantro y cebolla)', extra: 0, disponible: true },
          { nombre: 'Sin cebolla', extra: 0, disponible: true },
          { nombre: 'Sin piña', extra: 0, disponible: true }
        ]
      }
    ]
  },
  {
    id: 4,
    nombre: 'Huarache de Bistec',
    descripcion: 'Huarache de masa fresca hecho al momento con frijoles refritos, bistec asado a la parrilla, queso rallado, crema, lechuga y salsa al gusto.',
    precio: 90,
    categoria: 'Tacos y Antojitos',
    imagen_url: 'https://images.unsplash.com/photo-1613514785940-daed07799d9b?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: false,
    ingredientes: ['Masa de maíz', 'Frijoles refritos', 'Bistec a la parrilla', 'Queso rallado', 'Crema', 'Lechuga', 'Cebolla'],
    opciones: [OPTION_TEMPLATES.salsas]
  },
  {
    id: 5,
    nombre: 'Chilaquiles',
    descripcion: 'Totopos crujientes bañados en salsa verde o roja de la casa, acompañados de pollo o huevo estrellado, crema, queso fresco y cebolla.',
    precio: 85,
    categoria: 'Tacos y Antojitos',
    imagen_url: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true,
    ingredientes: ['Totopos crujientes', 'Crema', 'Queso fresco', 'Cebolla', 'Cilantro'],
    opciones: [OPTION_TEMPLATES.salsas, OPTION_TEMPLATES.proteina]
  },
  {
    id: 6,
    nombre: 'Agua de Taro',
    descripcion: 'Refrescante y cremosa agua preparada al día. Elige tu sabor favorito y el tamaño.',
    precio: 25,
    categoria: 'Bebidas',
    imagen_url: 'https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true,
    opciones: [OPTION_TEMPLATES.aguas, OPTION_TEMPLATES.tamanos]
  },
  {
    id: 7,
    nombre: 'Frappé',
    descripcion: 'Bebida helada y cremosa batida al momento, coronada con crema batida. Elige tu sabor favorito y tamaño.',
    precio: 45,
    categoria: 'Bebidas',
    imagen_url: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: false,
    opciones: [
      OPTION_TEMPLATES.frappes,
      {
        titulo: 'Tamaño',
        obligatorio: true,
        multiple: false,
        items: [
          { nombre: 'Mediano (16 oz)', extra: 45, disponible: true },
          { nombre: 'Grande (20 oz)', extra: 55, disponible: true }
        ]
      }
    ]
  },
  {
    id: 8,
    nombre: 'Jugos Naturales',
    descripcion: 'Jugo recién exprimido al momento. Elige tu combinación favorita y el tamaño.',
    precio: 30,
    categoria: 'Bebidas',
    imagen_url: 'https://images.unsplash.com/photo-1600271886742-f049cd451bba?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: false,
    opciones: [
      OPTION_TEMPLATES.jugos,
      {
        titulo: 'Tamaño',
        obligatorio: true,
        multiple: false,
        items: [
          { nombre: 'Vaso (500 ml)', extra: 30, disponible: true },
          { nombre: 'Litro (1 L)', extra: 50, disponible: true }
        ]
      }
    ]
  }
];
