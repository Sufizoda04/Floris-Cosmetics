# Floris Cosmetics

Koreya kosmetikasi do'koni uchun uch qismli tizim:

1. **Telegram bot** (grammY, faqat webhook): til va bozor tanlash, Mini App tugmasi, mijozga 3 tilda xabarlar.
2. **Telegram Mini App** (Next.js): katalog → savat → checkout → to'lov cheki → buyurtmalarim. Tillar: o'zbekcha, ruscha, inglizcha.
3. **Admin panel** (`/admin`, faqat o'zbekcha, brauzerda ochiladi): dashboard, buyurtmalar, to'lov tasdig'i, mahsulotlar (avto-tarjima bilan), kargo reyslari va Excel, sozlamalar.

Ikki bozor:

| Bozor | Valyuta | Yetkazish | Narx |
|---|---|---|---|
| 🇰🇷 Koreya ichida (`KR`) | KRW (₩) | 택배, 송장번호 bilan | `price_krw` |
| 🇺🇿 O'zbekistonga (`UZ`) | UZS (so'm) | kargo reyslari | avtomatik formula yoki qo'lda narx |

---

## Mundarija

- [Texnologiyalar va tuzilma](#texnologiyalar-va-tuzilma)
- [Lokal ishga tushirish](#lokal-ishga-tushirish)
- [Env o'zgaruvchilar](#env-ozgaruvchilar)
- [Backend'ni Render'ga joylash](#backendni-renderga-joylash)
- [Frontend'ni Vercel'ga joylash](#frontendni-vercelga-joylash)
- [BotFather: Mini App va webhook](#botfather-mini-app-va-webhook)
- [Admin akkauntlari](#admin-akkauntlari)
- [Testlar](#testlar)
- [Biznes qoidalari](#biznes-qoidalari)
- [Xavfsizlik](#xavfsizlik)

---

## Texnologiyalar va tuzilma

| Qism | Texnologiyalar | Deploy |
|---|---|---|
| `backend/` | Node.js 20.12+, Express 5, grammY (webhook), PostgreSQL, Sequelize, Zod, JWT, Cloudinary, ExcelJS, pino, Claude API (avto-tarjima) | Render |
| `frontend/` | Next.js 16 (App Router), TypeScript strict, Tailwind CSS 4, Zustand | Vercel |

```text
backend/
├── src/
│   ├── config/default.js        # barcha env (Zod bilan tekshiriladi) va domen konstantalari
│   ├── core/bot.js              # grammY bot, buyruqlar, webhook o'rnatish
│   ├── database/                # ulanish, migratsiyalar, seed'lar
│   ├── locales/{uz,ru,en}.json  # bot matnlari va Excel sarlavhalari
│   ├── models/                  # User, Order, OrderItem, Product, ProductImage, Category, Payment, Batch, Setting, Admin
│   ├── controllers/             # yupqa: Zod validatsiya + service chaqiruvi
│   ├── services/                # biznes logika (pricing.service.js — narxning yagona manbasi)
│   ├── routes/                  # bot.routes, app.routes (/api/app), admin.routes (/api/admin)
│   ├── middlewares/             # initData, JWT, foydalanuvchi, xatoliklar
│   └── utils/                   # i18n, pul hisobi, tugmalar, logger
├── scripts/create-admin.js      # admin/xodim akkauntlari
└── tests/                       # unit + integratsiya testlari

frontend/src/
├── app/                         # Mini App sahifalari va app/admin/*
├── components/{ui,features,admin,layout}/
├── hooks/  lib/  providers/  store/
├── locales/{uz,ru,en}.json      # Mini App matnlari
└── locales/admin.uz.json        # admin panel matnlari (faqat o'zbekcha)
```

**Spec'dan tashqari qo'shilgan fayllar va sababi:**

| Fayl | Sabab |
|---|---|
| `backend/.sequelizerc`, `src/database/cli-config.js`, `migrations/`, `seeders/` | sequelize-cli migratsiya va seed'lari uchun |
| `services/catalog.service.js`, `order.service.js`, `batch.service.js`, `dashboard.service.js`, `settings.service.js`, `translate.service.js` | biznes logika controller'dan ajratilgan |
| `controllers/userController.js` | Mini App profili (`/me`); `startController` faqat bot uchun |
| `scripts/create-admin.js` | xodim (`staff`) akkauntlarini yaratish |
| `frontend/postcss.config.mjs` | Tailwind 4 uchun |
| `frontend/src/locales/admin.uz.json` | admin panel faqat o'zbekcha (Mini App lug'atlarini og'irlashtirmaslik uchun) |
| `providers/AdminProvider.tsx`, `app/admin/layout.tsx` | admin sessiyasi va karkasi |
| `components/layout/MainButton.tsx`, `ui/QuantityStepper.tsx`, `features/PaymentDetails.tsx` | qayta ishlatiladigan komponentlar |

---

## Lokal ishga tushirish

### 1. PostgreSQL bazasi (faqat UTF8)

Koreyscha matnlar (`송장번호`, manzillar) saqlanishi uchun baza UTF8 bo'lishi shart. Windows'da PostgreSQL ba'zan `WIN1251` bilan yaratadi, unda migratsiya o'zi to'xtaydi va qanday tuzatishni aytadi.

```sql
CREATE DATABASE floris ENCODING 'UTF8' TEMPLATE template0;
```

Lokal PostgreSQL o'rniga [Neon](https://neon.tech) kabi bulut bazasidan ham foydalanish mumkin (`DATABASE_SSL=true`).

### 2. Backend

```powershell
cd backend
copy .env.example .env    # keyin .env ni to'ldiring (pastdagi jadval)
npm install
npm run db:migrate        # jadvallar
npm run db:seed           # standart sozlamalar + birinchi owner (ADMIN_LOGIN / ADMIN_PASSWORD)
npm run db:seed:demo      # ixtiyoriy: 3 kategoriya va 5 demo mahsulot
npm run dev               # http://localhost:4000/health
```

### 3. Frontend

```powershell
cd frontend
copy .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:4000
npm install
npm run dev                    # http://localhost:3000
```

- **Admin panel** oddiy brauzerda ishlaydi: `http://localhost:3000/admin`.
- **Mini App** faqat Telegram ichida ishlaydi (oddiy brauzerda "Do'konni Telegram'da oching" chiqadi). Telegram faqat `https` manzilni qabul qiladi, shuning uchun lokal sinov uchun tunnel kerak:

```powershell
cloudflared tunnel --url http://localhost:3000   # frontend uchun https manzil
cloudflared tunnel --url http://localhost:4000   # backend (webhook) uchun https manzil
```

Tunnel manzillarini `FRONTEND_URL`, `BACKEND_URL` va `NEXT_PUBLIC_API_URL` ga yozing. **Lokal sinov uchun alohida test bot oching:** bitta token bilan ikkita server ishlasa, oxirgi ishga tushgani webhook'ni o'ziga oladi.

---

## Env o'zgaruvchilar

### Backend (`backend/.env`, Render → Environment)

Production'da (`NODE_ENV=production`) ⭐ belgilanganlar majburiy: ular bo'lmasa server ishga tushmaydi va nima yetishmasligini yozadi.

| O'zgaruvchi | Tavsif | Misol |
|---|---|---|
| `NODE_ENV` | `development` / `production` / `test` | `production` |
| `PORT` | Render o'zi beradi | `4000` |
| `LOG_LEVEL` | `info`, `debug` (SQL ham ko'rinadi) | `info` |
| `DATABASE_URL` | PostgreSQL manzili (majburiy) | `postgresql://user:pass@host/db?sslmode=verify-full` |
| `DATABASE_SSL` | bulut bazalari uchun `true` | `true` |
| `BACKEND_URL` ⭐ | backend'ning ommaviy https manzili (webhook) | `https://floris-api.onrender.com` |
| `FRONTEND_URL` | Mini App/admin manzili: CORS va Mini App tugmasi (https bo'lishi kerak) | `https://floris.vercel.app` |
| `APP_TIMEZONE` | dashboard "bugun"/"bu oy" va sana filtrlari | `Asia/Seoul` yoki `Asia/Tashkent` |
| `BOT_TOKEN` ⭐ | BotFather tokeni | `123456:ABC...` |
| `WEBHOOK_SECRET` ⭐ | webhook `secret_token`, 16-256 belgi `A-Z a-z 0-9 _ -` | tasodifiy satr |
| `INITDATA_MAX_AGE_SEC` | Mini App sessiyasi amal qilish muddati | `86400` |
| `JWT_SECRET` ⭐ | admin tokenlari uchun, kamida 32 belgi | tasodifiy satr |
| `JWT_EXPIRES_IN` | admin sessiyasi davomiyligi | `8h` |
| `CLOUDINARY_CLOUD_NAME` ⭐ | mahsulot rasmlari va yopiq cheklar | |
| `CLOUDINARY_API_KEY` ⭐ | | |
| `CLOUDINARY_API_SECRET` ⭐ | | |
| `AI_API_KEY` | ixtiyoriy: "Avto-tarjima" uchun Claude API kaliti ([console.anthropic.com](https://console.anthropic.com) → API Keys). Bo'lmasa tugma o'chadi | `sk-ant-...` |
| `AI_MODEL` | tarjima modeli | `claude-haiku-5-5` |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD` | faqat `npm run db:seed` uchun: birinchi owner | `owner` |
| `ADMIN_TELEGRAM_IDS` | faqat seed uchun; keyin admin panel → Sozlamalar'dan o'zgartiriladi | `123456789` |

Tasodifiy sir yaratish:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Frontend (`frontend/.env.local`, Vercel → Environment Variables)

| O'zgaruvchi | Tavsif |
|---|---|
| `NEXT_PUBLIC_API_URL` | backend manzili, masalan `https://floris-api.onrender.com`. Frontendda boshqa hech qanday kalit yo'q. |

---

## Backend'ni Render'ga joylash

1. Render → **New → Web Service** → GitHub repo'ni ulang.
2. Sozlamalar:
   - **Root Directory:** `backend`
   - **Runtime:** Node
   - **Build Command:** `npm ci`
   - **Start Command:** `npm run db:migrate && npm start` (migratsiyalar har deploy'da xavfsiz qayta tekshiriladi)
   - **Health Check Path:** `/health`
   - **Region:** Neon bazasiga yaqin hudud (masalan, Singapore)
3. **Environment** bo'limiga yuqoridagi backend o'zgaruvchilarini kiriting. `BACKEND_URL` ni servis yaratilgandan keyin Render bergan manzil bilan to'ldiring va qayta deploy qiling.
4. Birinchi marta `npm run db:seed` ni bir marta ishga tushiring: Render Shell'da yoki lokal kompyuterdan `DATABASE_URL` ni production bazaga qaratib.
5. Tekshirish: `https://<backend>/health` → `{"status":"ok","db":"up"}`.

> **Eslatma:** Render'ning bepul tarifida servis 15 daqiqa so'rov bo'lmasa "uxlaydi" va birinchi so'rov ~1 daqiqa kechikadi. Telegram webhook'ni qayta yuboradi, xabar yo'qolmaydi, lekin mijoz kechikishni sezadi. Doimiy ishlashi uchun pullik (Starter) tarif tavsiya etiladi.

---

## Frontend'ni Vercel'ga joylash

1. Vercel → **Add New → Project** → GitHub repo'ni tanlang.
2. **Root Directory:** `frontend`, Framework: **Next.js** (avtomatik aniqlanadi).
3. **Environment Variables:** `NEXT_PUBLIC_API_URL=https://<backend>.onrender.com`.
4. Deploy'dan keyin Vercel manzilini (`https://<loyiha>.vercel.app`) Render'dagi `FRONTEND_URL` ga yozing va backend'ni qayta deploy qiling. Bu CORS ruxsati va bot'dagi "🛍 Do'konni ochish" tugmasi uchun kerak.

---

## BotFather: Mini App va webhook

**Webhook va buyruqlarni qo'lda sozlash shart emas.** Backend ishga tushganda (production'da `BACKEND_URL` va `WEBHOOK_SECRET` bo'lsa) o'zi:

- webhook'ni `https://<backend>/webhook/telegram` ga `secret_token` bilan o'rnatadi;
- `/start`, `/language`, `/market` buyruqlarini 3 tilda ro'yxatdan o'tkazadi;
- chat menyusidagi "Do'kon" tugmasini Mini App'ga ulaydi (`FRONTEND_URL` https bo'lsa).

BotFather'da qilinadigan ishlar:

1. `/mybots` → botni tanlang → **Bot Settings → Configure Mini App → Enable Mini App** → manzil: `https://<loyiha>.vercel.app`.
2. (Ixtiyoriy) **Edit Bot → Edit Description / About / Botpic**: Floris logotipi va tavsif.

Webhook'ni tekshirish (brauzerda, `<TOKEN>` o'rniga bot tokeni):

```text
https://api.telegram.org/bot<TOKEN>/getWebhookInfo
```

`url` backend manzilini ko'rsatishi va `last_error_message` bo'sh bo'lishi kerak.

**Admin xabarlari:** yangi buyurtma va yangi chek haqida xabar olish uchun admin panel → **Sozlamalar → Bildirishnoma oladigan adminlar** ga Telegram ID (raqam) yozing. ID'ni bilish uchun @userinfobot'ga istalgan xabar yuboring. Admin avval botga `/start` bosgan bo'lishi kerak, aks holda Telegram xabar yuborishga ruxsat bermaydi.

---

## Admin akkauntlari

- **owner:** hammasi, jumladan shu oydagi tushum va sozlamalar. Birinchi owner `npm run db:seed` bilan yaratiladi.
- **staff:** buyurtmalar, to'lov tasdig'i, reyslar, mahsulotlar. Tushum va sozlamalar ko'rinmaydi.

Xodim qo'shish, parolni almashtirish yoki o'chirish (`backend/` papkasida, `DATABASE_URL` kerakli bazaga qaratilgan holda):

```powershell
$env:NEW_ADMIN_PASSWORD='kamida-10-belgili-parol'; npm run admin:create -- ali staff
```

```powershell
npm run admin:create -- ali disable
```

Parol env orqali beriladi, shuning uchun buyruqlar tarixida qolmaydi. Login 15 daqiqada 10 ta noto'g'ri urinishdan keyin vaqtincha bloklanadi.

---

## Testlar

```powershell
cd backend
npm test
```

- **Unit testlar** bazasiz ishlaydi: narx formulasi, pul hisobi, initData imzosi, bot oqimi, bildirishnomalar, tarjima. Telegram va Claude API'ga so'rov yuborilmaydi.
- **Locale testlari:** `uz.json` dagi har bir kalit `ru.json` va `en.json` da borligini va koddagi barcha tarjima kalitlari lug'atda borligini tekshiradi.
- **Integratsiya testlari** (Mini App API, Admin API, reyslar, Excel, dashboard, sozlamalar) faqat `TEST_DATABASE_URL` berilganda ishlaydi. ⚠️ Ular jadvallarni **tozalaydi**, shuning uchun baza nomida `test` so'zi bo'lishi shart:

```powershell
$env:DATABASE_URL='postgres://postgres:postgres@localhost:5432/floris_test'; npm run db:migrate
$env:TEST_DATABASE_URL='postgres://postgres:postgres@localhost:5432/floris_test'; npm test
```

Frontend:

```powershell
cd frontend
npm run typecheck
npm run build
```

---

## Biznes qoidalari

**Narx (`services/pricing.service.js`, yagona manba):**

```text
UZ (auto):   UZS = round_up_1000((price_krw × kurs + (og'irlik_g / 1000) × 1kg_kargo) × (1 + ustama% / 100))
UZ (manual): admin kiritgan manual_price_uzs
KR:          price_krw
```

- Barcha summalar butun son. Kasr sozlamalar butun son sifatida saqlanadi: kurs ×10000 (`9.35` → `93500`), ustama ×100. Hisob BigInt'da yuritiladi, float xatosi bo'lmaydi.
- 택배: savat summasi chegaraga **yetsa** (≥) bepul.
- Server narx, yetkazish va og'irlikni har doim o'zi qayta hisoblaydi, frontend narxiga ishonmaydi.
- Buyurtma yaratilganda kurs, kargo, ustama, 택배 sharti va mahsulot ma'lumotlari buyurtmaga **snapshot** qilinadi. Keyin sozlama o'zgarsa ham eski buyurtma o'zgarmaydi.
- Qoldiq faqat to'lov **tasdiqlanganda** kamayadi. Yetmasa, admin ogohlantiriladi; "Baribir tasdiqlash" bosilsa, qoldiq 0 dan pastga tushmaydi.

**Holatlar:**

| | Qiymatlar |
|---|---|
| To'lov | `pending → review → paid` yoki `rejected` (mijoz chekni qayta yuklaydi) |
| Yetkazish (KR) | `new → packed → shipped (송장번호 majburiy) → delivered` |
| Yetkazish (UZ) | `new → in_batch → shipped → arrived → handed_over` (reys orqali) |
| Reys | `collecting → shipped → arrived → distributed` (faqat oldinga, har o'tishda mijozlarga xabar) |

---

## Xavfsizlik

- Mini App so'rovlari Telegram `initData` (HMAC-SHA256 + `auth_date`) bilan tekshiriladi.
- Admin: bcrypt, 8 soatlik JWT, rol tekshiruvi, login urinishlari cheklovi. O'chirilgan admin tokeni darhol ishlamay qoladi.
- Webhook `secret_token` bilan himoyalangan (noto'g'ri bo'lsa 401).
- To'lov cheklari Cloudinary'da yopiq (`authenticated`) saqlanadi, admin uchun 5 daqiqalik imzolangan havola yaratiladi.
- `helmet` yoqilgan, CORS faqat `FRONTEND_URL` uchun, kiruvchi ma'lumotlar Zod bilan tekshiriladi. Fayllar server diskiga yozilmaydi.
- **Sirlar faqat env'da.** `backend/.env` va `frontend/.env.local` gitga kirmaydi. Agar bot tokeni yoki baza paroli biror joyda oshkor bo'lgan bo'lsa, ularni yangilang: BotFather → `/revoke`, Neon → Reset password.
