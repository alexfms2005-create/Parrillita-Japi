# 🔥 La Parrillita JAPI — Menú Digital y Panel de Dueños

Web App estática (mobile-first) para **La Parrillita JAPI** en Tecámac Centro (*Priv. 5 de Mayo s/n · Lunes a Viernes de 9:00 a.m. a 6:00 p.m. · Solo pagos en efectivo*).

Lista para desplegar gratis en **GitHub Pages** o **Cloudflare Pages**, conectada a **Supabase** (Base de datos, Auth y Storage).

---

## 📁 Estructura del proyecto

- `index.html` + `app.js` — Vista pública de clientes (estado abierto/cerrado, buscador, categorías, carrito persistente en `localStorage` y pedido formateado a WhatsApp).
- `admin.html` + `admin.js` — Panel privado para dueños (login con Supabase Auth sin registro público, switch maestro de abierto/cerrado, aviso del día, prender/apagar platillos al instante, CRUD completo y subida de fotos a `menu-images`).
- `config.js` — Archivo único de configuración donde pegas tu `SUPABASE_URL` y `SUPABASE_ANON_KEY`.
- `schema.sql` — Script SQL completo para crear tablas, políticas RLS, bucket `menu-images` y platillos iniciales de prueba.
- `styles.css` — Estilos compartidos del tema oscuro cálido tipo parrilla.

---

## 🚀 Configuración rápida con Supabase (3 pasos)

### 1. Crea las tablas, políticas RLS y el bucket de fotos
1. Entra a tu proyecto en [Supabase](https://supabase.com/).
2. Ve a **SQL Editor → New Query**.
3. Copia y pega todo el contenido de `schema.sql` y haz clic en **Run**.
   - Esto crea las tablas `productos` y `configuracion`, activa **Row Level Security (RLS)** (lectura pública, escritura solo autenticados), crea el bucket público `menu-images` y carga los platillos iniciales (*La Tortuga Ninja, Jocho Especial, Tacos al Pastor, Huarache de Bistec, Chilaquiles, Agua de Taro y Frappé*).

### 2. Crea la cuenta del dueño (sin registro público)
1. En Supabase ve a **Authentication → Users → Add user → Create new user**.
2. Escribe el correo y contraseña del dueño y marca **Auto Confirm User**.
3. *(Recomendado)* Ve a **Authentication → Providers → Email** o **Sign In / Providers** y desactiva **Allow new users to sign up** para impedir registros externos incluso por API.

### 3. Conecta tus llaves en `config.js`
1. En Supabase ve a **Project Settings → API**.
2. Copia tu **Project URL** y tu **anon public key**.
3. Pégalas al inicio de `config.js`:

```js
const SUPABASE_URL = 'https://tu-proyecto.supabase.co';
const SUPABASE_ANON_KEY = 'tu-anon-key-aqui';
```

> **Nota:** Mientras `config.js` tenga los valores de ejemplo, `index.html` mostrará una vista previa local con los platillos demo para que puedas probar el diseño de inmediato.

---

## 🌐 Despliegue en GitHub Pages o Cloudflare Pages

- **GitHub Pages:** Sube estos archivos a tu repositorio → **Settings → Pages → Deploy from a branch** (`main` / root).
- **Cloudflare Pages:** Conecta tu repositorio (o arrastra la carpeta en Direct Upload) sin comando de build y directorio de salida `/`.

---

## ⚙️ Sincronización automática de `schema.sql` con cada `git push`

El flujo [.github/workflows/sync-supabase-schema.yml](.github/workflows/sync-supabase-schema.yml) ejecuta `schema.sql` automáticamente en Supabase cada vez que haces `git push` con cambios en `schema.sql` (y también permite ejecutarlo manualmente desde la pestaña **Actions**).

Solo necesitas agregar 2 **Repository Secrets** en GitHub (**Settings → Secrets and variables → Actions → New repository secret**):

1. `SUPABASE_ACCESS_TOKEN`: créalo en [Supabase Account → Access Tokens](https://supabase.com/dashboard/account/tokens).
2. `SUPABASE_PROJECT_REF`: el ID de tu proyecto (la parte antes de `.supabase.co` en tu URL).

