# muzikodasi-selfhost (Node.js + Socket.IO + SQLite)

Supabase YOK. Kendi login/kayıt sistemi ve gerçek zamanlı senkron var.

## Kurulum (lokalde)
```bash
# 1) Klasöre gir
npm install

# 2) Veritabanını oluştur
npm run initdb

# 3) Geliştirme / çalışma
npm run dev
# veya
npm start
```
Tarayıcıda: http://localhost:5174

## Özellikler
- E-posta + şifre ile **kayıt & giriş**
- Odalar: oluşturma, listeleme
- YouTube linki ekleme
- Play / Pause / ±10s
- Socket.IO ile anlık senkron

## Dağıtım
- Herhangi bir Node host (Railway/Render/VPS). `PORT` değişkenini sağlayın.
- **Netlify tek başına olmaz** (server gerektirir).
