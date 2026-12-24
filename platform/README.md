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

Telegram yoki SMS ulanmaguncha asoschi saytda raqamini yozadi, kod esa server jurnalida chiqadi (Railway: nuvi → Logs). Boshqalar bot yoki SMS ulangandan keyin kiradi.

`FOUNDER_PHONE` bilan asoschi yaratiladi. Telegram yoki SMS hali ulanmagan, shuning uchun birinchi kodni serverda oling:

```bash
npm run code -- 901234567
```

Kirgach, Sozlamalar → Ulanishlar boʻlimidan Telegram botni ulang. Keyingi kodlar oʻsha orqali boradi.

## Tuzilma

- `server/core.js`: biznes qoidalari. HTTP ham, MCP ham shu yerdan oʻtadi.
- `server/access.js`: darslar qachon ochilishi.
- `server/cohort.js`: guruhlar, roʻyxat bilan qoʻshish, jonli darslar, davomat, eʼlonlar.
- `server/exam.js`: imtihon, soʻrovnoma, dars bahosi, kurs tahlili.
- `server/work.js`: sotuvchi ishlari, tayyor javoblar, filtrlar, ommaviy xabar, qayta savdo.
- `server/hooks.js`: Telegram, Instagram, sayt formasi, OnlinePBX, Payme, Click.
- `server/events.js`: avtomatik xabarlar va webhooklar.
- `server/bots.js`: savolli bot (Telegram, Instagram). Suhbat holati `bot_runs` da.
- `server/docs.js`: shartnoma va hisob shablonlari, `/hujjat/:token` sahifasi.
- Rollar: `founder`, `head` (sotuv rahbari: hamma lid, toʻlov, hisobot; sozlama yoʻq), `seller`, `curator`, `student`.
- `server/mcp.js`: Claude va ChatGPT uchun MCP (OAuth). Manzil: `PUBLIC_URL/mcp`.
- `public/`: interfeys. `guruh.js` va `dars.js` Academy, `ru.js` oʻquvchi ekranlarining ruschasi, `ish.js` CRM qoʻshimchalari.

Tashqi dastur (masalan, Telegram bot) uchun: `GET /api/v1/groups` va `/api/v1/groups/:id`, kalit bilan (Sozlamalar → API). Guruh oʻquvchilari, telefonlari, vazifa qarzi va dars jadvali qaytadi.

## Oynalar va xatolar

- Bildirishnoma: bazaga yoziladi, ochiq sahifaga darhol (`/api/events`), Telegram ulangan boʻlsa botga ham boradi.
- `test/complete.test.js` har bir tugma, forma, havola va belgining ishlovchisi borligini tekshiradi. Yangi oyna qoʻshsangiz, u oʻzi qamrab oladi.
- `test/windows.test.js` har bir muhim oyna va xato holatini brauzerda ochadi.
- Sertifikat: `/sertifikat/KOD` (ommaviy). Maxfiylik siyosati: `/maxfiylik`. Uni yurist koʻrib chiqishi kerak.

## Zaxira nusxa

- Har kuni `UPLOAD_DIR/backups` ga oʻzi olinadi, oxirgi 14 tasi turadi. Sozlamalar → Zaxira nusxa: qoʻlda olish va yuklab olish.
- Shu diskning oʻzi yoʻqolishidan faqat tashqi xotira (S3, Cloudflare R2) saqlaydi: Sozlamalar → Ulanishlar. Baza, video va fayllar u yerga boradi.
- Tiklash: `node server/restore.js nuvi-....gz --ustidan`. `APP_SECRET` avvalgisi boʻlsin, aks holda ulanishlar qaytadan kiritiladi. Tashqi xotiradagi `video/*` ni `UPLOAD_DIR` ga, `fayl/*` ni `UPLOAD_DIR/files` ga qaytaring. Hamma qaytadan kiradi.

## Umumiy Telegram bot (@nuvi_ai)

Bot boshqa dasturda (`nuvi-oquvchi`) ishlaydi, tokeni oʻsha yerda qoladi. Bu yerda `TG_RELAY_URL`, `TG_RELAY_KEY`, `TG_RELAY_BOT` beriladi.
- Biz → bot: `POST {TG_RELAY_URL}/nuvi/sendMessage`, sarlavha `x-nuvi-key`, tana Telegramning `sendMessage` parametrlari.
- Bot → biz: `/start kirish` va shundan keyin yuborilgan kontakt `POST /hooks/telegram` ga oʻtadi, sarlavha `x-telegram-bot-api-secret-token` (oʻsha kalit).

## Sendly

Sozlamalar → Ulanishlar → Sendly manzil beradi: `POST /hooks/sendly/<kalit>`. Sendly’da har kanal uchun Integratsiyalar → Google Sheets joyiga qoʻyiladi. Sendly AI telefon raqamini olganda lidni JSON qilib yuboradi, yetmasa 5 martagacha qayta urinadi. Faqat Instagram kanallari va Facebook formasi; Sendly’ning Telegram botlari bu yoʻl bilan yubormaydi. Javob Sendly yoki Instagram’da yoziladi.

## Uzum Bank

Rasmiy hujjat ochilmagan muhitda, ochiq kutubxonalardagi tavsif boʻyicha yozilgan. Haqiqiy pul olishdan oldin Uzumning sinov hisobida beshta soʻrovni (`check, create, confirm, reverse, status`) va toʻlov havolasidagi `account` parametrini tekshiring.

## Testlar

```bash
npm test
```

`TEST_DATABASE_URL` baza yarata oladigan foydalanuvchi bilan boʻlsin. Brauzer testlari uchun `CHROME` yoʻlini bering, boʻlmasa oʻtkazib yuboriladi.

Videolar `UPLOAD_DIR`da turadi, u doimiy diskka ulangan boʻlishi shart. Yuklangan MP4 ni `server/video.js` ffmpeg bilan shifrlangan boʻlaklarga (HLS, AES-128) boʻladi, bitta video diskda ikki barobar joy oladi. Asl fayl hech qaysi manzildan berilmaydi. `APP_SECRET` almashsa, `UPLOAD_DIR/hls` ni oʻchirib, serverni qayta ishga tushiring: kalit undan chiqadi.

Ombor (S3 bucket): `VIDEO_S3_ENDPOINT`, `VIDEO_S3_BUCKET`, `VIDEO_S3_REGION`, `VIDEO_S3_KEY`, `VIDEO_S3_SECRET` berilsa, tayyor boʻlaklar (`hls/`) va asl fayl (`asl/`) omborga koʻchadi, diskda qolmaydi. Oʻquvchi boʻlakni bizdan soʻraydi, server tekshirib 5 daqiqalik imzolangan havolaga yoʻnaltiradi: trafik ombordan ketadi, tezlik cheklovi va kalit nazorati bizda qoladi. Ombordagi videolar tashqi zaxira nusxaga kirmaydi. `APP_SECRET` almashsa, boʻlaklar ochilmaydi: videolarni `asl/` dan qaytadan yuklash kerak.
