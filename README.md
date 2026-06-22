# Fixh-Article

Platform artikel multi-kategori. Vanilla HTML/CSS/JS (ES modules) + Firebase (Authentication + Firestore). Tanpa framework, tanpa build step — bisa langsung dibuka atau di-deploy sebagai static files.

## Struktur File

```
fixh-article/
├── index.html
├── firestore.rules
├── css/
│   └── style.css
└── js/
    ├── firebase-config.js     ← isi kredensial Firebase Anda di sini
    ├── app.js                  ← state, rendering, event wiring
    └── modules/
        ├── auth.js              register/login/logout, ganti username/password, hapus akun
        ├── articles.js          CRUD artikel, like, view counter
        ├── constants.js         15 kategori, 6 level penulis, palet warna sampul
        └── utils.js             toast, avatar inisial, format tanggal/angka
```

## Setup Firebase (wajib sebelum dijalankan)

1. Buat project di [Firebase Console](https://console.firebase.google.com).
2. **Authentication** → Sign-in method → aktifkan **Email/Password**.
   (Username diubah jadi email palsu `username@fixh-article.local` secara internal — lihat komentar di `auth.js`. Tidak ada email sungguhan yang dikirimi apa pun.)
3. **Firestore Database** → Create database → mode production.
4. Buka **Rules**, tempel isi `firestore.rules` dari project ini, lalu **Publish**.
5. Project Settings → General → "Your apps" → tambahkan Web App → salin objek `firebaseConfig`.
6. Tempel ke `js/firebase-config.js`, gantikan semua nilai `"GANTI_DENGAN_..."`.

Tidak perlu mengaktifkan Firebase Storage — thumbnail artikel memakai swatch warna yang dipilih penulis, dan foto profil memakai inisial nama otomatis, supaya project tetap gratis di tier Spark.

## Menjalankan secara lokal

Karena pakai ES modules (`type="module"`), file harus dibuka lewat server HTTP, bukan `file://`. Contoh:

```bash
npx serve .
# atau
python3 -m http.server 8080
```

Lalu buka `http://localhost:8080` (atau port yang ditampilkan).

## Deploy

Static hosting apa pun bisa dipakai: Firebase Hosting, Netlify, Vercel, GitHub Pages. Tidak ada build step — upload folder ini apa adanya.

Untuk Firebase Hosting:
```bash
npm install -g firebase-tools
firebase login
firebase init hosting   # pilih folder ini sebagai public directory
firebase deploy
```

## Fitur yang Diimplementasikan

- **Akun**: daftar/masuk berbasis username unik, notifikasi "Name already taken, try another one", edit nama & kata sandi, hapus akun (semua tersimpan inline di tab "Akun Saya" pada profil).
- **Logout**: tombol Logout di sidebar dan di tab Akun Saya. Menghapus sesi Firebase Auth dan mengarahkan ke halaman Login khusus (`view-login`). Halaman yang butuh login (mis. Dashboard Admin) langsung terkunci begitu sesi berakhir.
- **Dashboard Admin**: hanya bisa diakses akun dengan `role: "admin"` di Firestore. Punya sidebar sendiri (Ringkasan / Semua Artikel / Pengguna), menampilkan total pengguna, total artikel, total kategori, tabel seluruh artikel beserta nama pembuatnya (bisa dihapus dari sana), dan tabel seluruh pengguna (bisa dihapus akunnya, kecuali akun admin yang sedang login). Percobaan akses oleh user biasa menampilkan halaman **"Access Denied — Admin Only"**.
- **Sidebar**: Home, Profile, Categories (15 kategori dengan sub-kategori, accordion), serta Logout/Dashboard Admin yang muncul kondisional sesuai status login & role.
- **Level penulis**: 6 tingkat berdasarkan poin (artikel ×10 + like ×2 + view ×0.1), progress bar di profil & sidebar.
- **Home**: hero card, grid artikel, pencarian, pagination `<< < [1] > >>`.
- **Artikel**: judul, isi, sumber (klik nama penulis → buka profilnya), like, view counter otomatis bertambah saat dibuka, thumbnail (URL gambar) dengan fallback ke warna sampul.
- **Profil**: foto (avatar inisial otomatis), nama + tombol edit, statistik (artikel/like/view/level), tab **"Artikel Saya"** menampilkan judul, kategori, thumbnail, tanggal dibuat, dan jumlah view — dengan menu ⋮ berisi Edit Artikel & Hapus Artikel.
- **Buat/Edit artikel**: judul, kategori, isi, thumbnail (URL gambar opsional) dengan pratinjau langsung, warna sampul (fallback jika tanpa thumbnail). Validasi: judul & isi wajib diisi, kategori wajib dipilih — pesan error spesifik ditampilkan jika kosong. Notifikasi sukses muncul saat artikel dibuat/diedit/dihapus.
- **Sinkronisasi data**: artikel baru/edit/hapus langsung tercermin di cache lokal sehingga muncul instan di Home, halaman kategori, profil, dan Artikel Saya tanpa perlu refresh — selain itu data tetap konsisten setelah refresh karena sumber kebenarannya tetap Firestore.
- **Loading state**: skeleton shimmer ditampilkan saat memuat daftar artikel (Home, Artikel Saya, Dashboard Admin) sebelum data datang dari Firestore.
- **Responsive**: sidebar fixed di desktop, berubah jadi hamburger + drawer di mobile. Dashboard Admin juga responsif (sidebar admin jadi horizontal-scroll di layar kecil).

## Cara Menjadikan Akun sebagai Admin

Demi keamanan, role `"admin"` **tidak bisa diberikan dari sisi client** (lihat `firestore.rules` — field `role` tidak bisa diubah sendiri oleh pemiliknya). Untuk menjadikan akun pertama sebagai admin:

1. Daftar akun seperti biasa lewat aplikasi.
2. Buka **Firebase Console → Firestore Database → koleksi `users`**.
3. Cari dokumen dengan `uid` akun yang dituju (cocokkan lewat field `username`).
4. Ubah field `role` dari `"user"` menjadi `"admin"`, simpan.
5. Logout & login ulang di aplikasi (atau refresh) — tombol "Dashboard Admin" akan muncul di sidebar.

Setelah ada admin pertama, akun admin tersebut sudah bisa menjadikan user lain admin lewat aturan Firestore yang sama (manual dari Console; UI untuk promote-to-admin belum tersedia di dashboard demi mencegah eskalasi privilese yang tidak disengaja dari sisi client).

## Catatan Teknis: Perbaikan Bug "Artikel Saya Tidak Muncul"

Akar masalahnya ada di `getArticlesByAuthor()` pada versi sebelumnya: query menggabungkan `where("authorId","==",uid)` dan `orderBy("createdAt","desc")` dalam satu query Firestore. Kombinasi `where` + `orderBy` pada field berbeda **mewajibkan composite index** yang harus dibuat manual di Firebase Console. Tanpa index itu, query **reject dengan error** (bukan mengembalikan array kosong) — dan karena pemanggilnya tidak menangkap error tersebut, artikel yang sebenarnya sudah tersimpan tampak "hilang".

Perbaikan: query sekarang hanya pakai `where()` (tidak butuh composite index), pengurutan dilakukan di sisi client. Selain itu `renderProfile()` sekarang dibungkus try-catch dengan fallback ke cache lokal `state.allArticles`, dan cache tersebut langsung di-update begitu artikel dibuat/diedit/dihapus — sehingga data selalu konsisten di semua halaman, baik sebelum maupun sesudah refresh.

## Catatan Teknis: Thumbnail Tanpa Firebase Storage

Sesuai keputusan desain sebelumnya untuk tetap di tier gratis Firebase (Spark), thumbnail artikel **bukan file upload** melainkan **URL gambar** yang ditempel pengguna (mis. dari layanan hosting gambar eksternal). Jika URL kosong atau gagal dimuat, sistem otomatis fallback ke swatch warna yang dipilih penulis. Jika di kemudian hari ingin pakai upload file asli, aktifkan Firebase Storage dan ganti input `articleThumbnailInput` dari `type="url"` menjadi `type="file"`, lalu upload ke Storage sebelum menyimpan URL hasil upload ke field `thumbnail`.

## Catatan Desain

Palet: ungu `#6f42c1` sebagai warna brand, biru tua `#343f76` sebagai kanvas, aksen apricot `#f0b88e` untuk highlight/CTA. Tipografi: Fraunces (serif display) untuk judul agar terasa editorial—bukan dashboard SaaS generik—dipadu Inter untuk UI dan JetBrains Mono untuk angka/meta data. Dashboard Admin sengaja dibuat dengan sidebar gelap terpisah (bukan ungu) supaya secara visual jelas berbeda konteks dari halaman publik.
