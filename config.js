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
  paymentNote: 'Solo pagos en efectivo',
  whatsappPhone: '525517761141',
  storageBucket: 'menu-images',
  categories: [
    'Especialidades',
    'Tacos y Antojitos',
    'Desayunos',
    'Bebidas'
  ]
};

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

// Crea y expone el cliente de Supabase si está configurado
let supabaseClient = null;
if (typeof window !== 'undefined' && window.supabase && isSupabaseConfigured()) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Datos de vista previa local (solo se muestran si aún no configuras Supabase)
const DEMO_CONFIG = {
  id: 1,
  local_abierto: true,
  aviso_dia: '🔥 ¡Hoy tenemos Chilaquiles recién salidos y Agua de Taro bien fría! Haz tu pedido y pasa a recoger sin fila.'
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
    destacado: true
  },
  {
    id: 2,
    nombre: 'Jocho Especial',
    descripcion: 'Hot dog gigante envuelto en tocino dorado a la plancha, servido en pan suave con jitomate, cebolla asada, jalapeño y aderezos de la casa.',
    precio: 65,
    categoria: 'Especialidades',
    imagen_url: 'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true
  },
  {
    id: 3,
    nombre: 'Tacos al Pastor',
    descripcion: 'Orden de 4 tacos de pastor bien doraditos con piña asada, cilantro, cebolla, limones y salsas hechas en casa.',
    precio: 75,
    categoria: 'Tacos y Antojitos',
    imagen_url: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true
  },
  {
    id: 4,
    nombre: 'Huarache de Bistec',
    descripcion: 'Huarache de masa fresca hecho al momento con frijoles refritos, bistec asado a la parrilla, queso rallado, crema, lechuga y salsa al gusto.',
    precio: 90,
    categoria: 'Tacos y Antojitos',
    imagen_url: 'https://images.unsplash.com/photo-1613514785940-daed07799d9b?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: false
  },
  {
    id: 5,
    nombre: 'Chilaquiles',
    descripcion: 'Totopos crujientes bañados en salsa verde o roja de la casa, acompañados de pollo o huevo estrellado, crema, queso fresco y cebolla.',
    precio: 85,
    categoria: 'Desayunos',
    imagen_url: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true
  },
  {
    id: 6,
    nombre: 'Agua de Taro',
    descripcion: 'Refrescante y cremosa agua de taro preparada al día (500 ml). Suave, dulce y perfecta para acompañar tu comida.',
    precio: 40,
    categoria: 'Bebidas',
    imagen_url: 'https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=800&q=80',
    disponible: true,
    destacado: true
  },
  {
    id: 7,
    nombre: 'Frappé',
    descripcion: 'Bebida helada y cremosa batida al momento (moka, oreo o mazapán) coronada con crema batida.',
    precio: 55,
    categoria: 'Bebidas',
    imagen_url: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&q=80',
    disponible: false,
    destacado: false
  }
];
