# nuvi platforma

CRM, Academy va boshqaruv bitta serverda. Node 22, PostgreSQL. Frontend build talab qilmaydi.

## Lokal ishga tushirish

```bash
npm ci
createdb nuvi_dev
export DATABASE_URL=postgres://localhost/nuvi_dev APP_SECRET=$(openssl rand -hex 32) DEV_LOGIN=1
npm run seed   # namuna maʼlumot, ixtiyoriy
npm start      # http://localhost:3000
```

`DEV_LOGIN=1` boʻlsa, kirish kodi ekranda chiqadi. Productionda bu rejim ishlamaydi.

## Birinchi kirish (production)

`FOUNDER_PHONE` bilan asoschi yaratiladi. Telegram yoki SMS hali ulanmagan, shuning uchun birinchi kodni serverda oling:

```bash
npm run code -- 901234567
```

Kirgach, Sozlamalar → Ulanishlar boʻlimidan Telegram botni ulang. Keyingi kodlar oʻsha orqali boradi.

## Tuzilma

- `server/core.js`: biznes qoidalari. HTTP ham, MCP ham shu yerdan oʻtadi.
- `server/access.js`: darslar qachon ochilishi.
- `server/hooks.js`: Telegram, Instagram, sayt formasi, OnlinePBX, Payme, Click.
- `server/events.js`: avtomatik xabarlar va webhooklar.
- `server/mcp.js`: Claude va ChatGPT uchun MCP (OAuth). Manzil: `PUBLIC_URL/mcp`.
- `public/`: interfeys.

## Oynalar va xatolar

- Bildirishnoma: bazaga yoziladi, ochiq sahifaga darhol (`/api/events`), Telegram ulangan boʻlsa botga ham boradi.
- `test/complete.test.js` har bir tugma, forma, havola va belgining ishlovchisi borligini tekshiradi. Yangi oyna qoʻshsangiz, u oʻzi qamrab oladi.
- `test/windows.test.js` har bir muhim oyna va xato holatini brauzerda ochadi.
- Sertifikat: `/sertifikat/KOD` (ommaviy). Maxfiylik siyosati: `/maxfiylik`. Uni yurist koʻrib chiqishi kerak.

## Testlar

```bash
npm test
```

`TEST_DATABASE_URL` baza yarata oladigan foydalanuvchi bilan boʻlsin. Brauzer testlari uchun `CHROME` yoʻlini bering, boʻlmasa oʻtkazib yuboriladi.

Videolar `UPLOAD_DIR`da turadi, u doimiy diskka ulangan boʻlishi shart.
