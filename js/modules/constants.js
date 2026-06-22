// js/modules/constants.js

// ---- 15 kategori induk, masing-masing dengan sub-kategori ----
// (mengikuti progress existing project: hierarki 15 kategori induk)
export const CATEGORIES = [
  { id: "teknologi", name: "Teknologi", children: ["AI & Machine Learning", "Gadget", "Software", "Internet"] },
  { id: "game", name: "Game", children: ["Roblox", "Mobile Legends", "PC Gaming", "Esports"] },
  { id: "pendidikan", name: "Pendidikan", children: ["Tips Belajar", "Beasiswa", "Kampus", "Skill Baru"] },
  { id: "sains", name: "Sains", children: ["Luar Angkasa", "Biologi", "Fisika", "Penemuan"] },
  { id: "sejarah", name: "Sejarah", children: ["Kerajaan Nusantara", "Perang Dunia", "Tokoh Sejarah"] },
  { id: "olahraga", name: "Olahraga", children: ["Sepak Bola", "Bulu Tangkis", "Basket", "MMA"] },
  { id: "hiburan", name: "Hiburan", children: ["Film", "Musik", "Selebriti", "Anime"] },
  { id: "otomotif", name: "Otomotif", children: ["Mobil Listrik", "Motor", "Modifikasi"] },
  { id: "kesehatan", name: "Kesehatan", children: ["Gizi", "Mental Health", "Kebugaran"] },
  { id: "bisnis", name: "Bisnis", children: ["Startup", "Investasi", "UMKM"] },
  { id: "kuliner", name: "Kuliner", children: ["Resep", "Review Tempat Makan", "Tren Makanan"] },
  { id: "travel", name: "Travel", children: ["Destinasi Lokal", "Destinasi Luar Negeri", "Tips Liburan"] },
  { id: "fashion", name: "Fashion", children: ["Tren Outfit", "Lokal Brand"] },
  { id: "lingkungan", name: "Lingkungan", children: ["Perubahan Iklim", "Energi Terbarukan"] },
  { id: "lainnya", name: "Lainnya", children: ["Opini", "Cerita Pendek"] }
];

export function findCategoryName(id) {
  const found = CATEGORIES.find(c => c.id === id);
  return found ? found.name : id;
}

// ---- 6 tingkatan level penulis, berdasarkan total poin ----
// poin = (jumlah artikel * 10) + (jumlah like * 2) + (jumlah view * 0.1)
export const LEVELS = [
  { level: 1, name: "Penulis Baru", minPoints: 0 },
  { level: 2, name: "Penulis Aktif", minPoints: 50 },
  { level: 3, name: "Kontributor", minPoints: 150 },
  { level: 4, name: "Penulis Terpercaya", minPoints: 400 },
  { level: 5, name: "Penulis Senior", minPoints: 900 },
  { level: 6, name: "Maestro Fixh-Article", minPoints: 2000 }
];

export function calculatePoints({ articleCount = 0, likeCount = 0, viewCount = 0 }) {
  return Math.round(articleCount * 10 + likeCount * 2 + viewCount * 0.1);
}

export function getLevelInfo(points) {
  let current = LEVELS[0];
  let next = LEVELS[1] || null;
  for (let i = 0; i < LEVELS.length; i++) {
    if (points >= LEVELS[i].minPoints) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
    }
  }
  const span = next ? next.minPoints - current.minPoints : 1;
  const progress = next ? Math.min(1, (points - current.minPoints) / span) : 1;
  return { current, next, progress, points };
}

// ---- palet warna sampul artikel (pengganti upload thumbnail / Storage) ----
export const COVER_COLORS = [
  "#6f42c1", "#5a35a0", "#9166d8", "#3b4684",
  "#e07a5f", "#3fae6a", "#cb6ce6", "#4f8fdb",
  "#d9a441", "#e36464"
];

export function colorForSeed(seed) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  return COVER_COLORS[Math.abs(hash) % COVER_COLORS.length];
}

export const PAGE_SIZE = 6;

// ---- role pengguna ----
// "user" diberikan otomatis saat registrasi (lihat auth.js -> registerUser).
// "admin" TIDAK BISA diberikan dari sisi client demi keamanan (lihat firestore.rules:
// field role tidak bisa diubah sendiri oleh user, hanya oleh admin yang sudah ada,
// atau manual). Untuk menjadikan akun pertama sebagai admin: buka Firebase Console
// -> Firestore -> koleksi "users" -> dokumen uid yang dituju -> ubah field role
// menjadi "admin" secara manual.
export const ROLES = { USER: "user", ADMIN: "admin" };
