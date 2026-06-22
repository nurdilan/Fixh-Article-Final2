// js/modules/articles.js
import { db } from "../firebase-config.js";
import {
  collection, doc, addDoc, updateDoc, deleteDoc, getDoc, getDocs,
  query, where, orderBy, serverTimestamp, increment,
  arrayUnion, arrayRemove
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const articlesCol = collection(db, "articles");

// Catatan perbaikan bug "Artikel Saya tidak muncul":
// Query lama menggabungkan where("authorId","==",uid) + orderBy("createdAt","desc")
// dalam satu query. Firestore MEWAJIBKAN composite index untuk kombinasi ini,
// dan jika index belum dibuat manual di Firebase Console, query akan REJECT
// dengan error (bukan return array kosong). Karena pemanggilnya tidak selalu
// menangkap error itu, artikel yang sebenarnya sudah tersimpan jadi tampak
// "hilang" di halaman Artikel Saya.
// Solusi: query hanya pakai where() (tidak butuh composite index), lalu
// pengurutan createdAt dilakukan di sisi client (JavaScript).

function sortByCreatedAtDesc(list) {
  return list.slice().sort((a, b) => {
    const av = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds || 0) * 1000;
    const bv = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds || 0) * 1000;
    return bv - av;
  });
}

export async function createArticle({ authorId, authorName, title, category, content, coverColor, thumbnail }) {
  const cleanTitle = (title || "").trim();
  const cleanContent = (content || "").trim();
  if (!cleanTitle) throw new Error("Judul artikel wajib diisi.");
  if (!cleanContent) throw new Error("Isi artikel wajib diisi.");
  if (!category) throw new Error("Kategori wajib dipilih.");

  const docRef = await addDoc(articlesCol, {
    authorId,
    authorName,
    title: cleanTitle,
    category,
    content: cleanContent,
    coverColor: coverColor || null,
    thumbnail: thumbnail || null,
    likeCount: 0,
    likedBy: [],
    viewCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  await updateDoc(doc(db, "users", authorId), { articleCount: increment(1) });

  // Kembalikan dokumen lengkap (termasuk id) supaya pemanggil bisa langsung
  // memasukkannya ke cache lokal tanpa perlu re-fetch dari server — ini yang
  // membuat artikel baru LANGSUNG muncul di semua halaman tanpa refresh.
  return {
    id: docRef.id,
    authorId, authorName, title: cleanTitle, category, content: cleanContent,
    coverColor: coverColor || null, thumbnail: thumbnail || null,
    likeCount: 0, likedBy: [], viewCount: 0,
    createdAt: { toMillis: () => Date.now(), seconds: Math.floor(Date.now() / 1000) },
    updatedAt: { toMillis: () => Date.now(), seconds: Math.floor(Date.now() / 1000) }
  };
}

export async function updateArticle(articleId, { title, category, content, coverColor, thumbnail }) {
  const cleanTitle = (title || "").trim();
  const cleanContent = (content || "").trim();
  if (!cleanTitle) throw new Error("Judul artikel wajib diisi.");
  if (!cleanContent) throw new Error("Isi artikel wajib diisi.");
  if (!category) throw new Error("Kategori wajib dipilih.");

  const patch = {
    title: cleanTitle,
    category,
    content: cleanContent,
    coverColor: coverColor || null,
    updatedAt: serverTimestamp()
  };
  // thumbnail hanya ditimpa jika ada nilai baru dikirim (biarkan apa adanya jika tidak diubah)
  if (thumbnail !== undefined) patch.thumbnail = thumbnail || null;

  await updateDoc(doc(db, "articles", articleId), patch);
  return patch;
}

export async function deleteArticle(articleId, authorId) {
  await deleteDoc(doc(db, "articles", articleId));
  if (authorId) {
    await updateDoc(doc(db, "users", authorId), { articleCount: increment(-1) });
  }
}

export async function getArticle(articleId) {
  const snap = await getDoc(doc(db, "articles", articleId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getAllArticles() {
  // Tidak pakai orderBy di query (hindari kebutuhan index untuk koleksi besar
  // dengan banyak filter berbeda di masa depan); urutkan di client saja.
  const snap = await getDocs(articlesCol);
  const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return sortByCreatedAtDesc(list);
}

export async function getArticlesByAuthor(authorId) {
  const q = query(articlesCol, where("authorId", "==", authorId));
  const snap = await getDocs(q);
  const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return sortByCreatedAtDesc(list);
}

export async function registerView(articleId, authorId) {
  await updateDoc(doc(db, "articles", articleId), { viewCount: increment(1) });
  if (authorId) {
    await updateDoc(doc(db, "users", authorId), { viewCount: increment(1) });
  }
}

export async function toggleLike(articleId, authorId, userId, alreadyLiked) {
  const articleRef = doc(db, "articles", articleId);
  const authorRef = doc(db, "users", authorId);

  if (alreadyLiked) {
    await updateDoc(articleRef, { likeCount: increment(-1), likedBy: arrayRemove(userId) });
    await updateDoc(authorRef, { likeCount: increment(-1) });
  } else {
    await updateDoc(articleRef, { likeCount: increment(1), likedBy: arrayUnion(userId) });
    await updateDoc(authorRef, { likeCount: increment(1) });
  }
}

// ============================================================
// ADMIN HELPERS
// ============================================================

// Admin menghapus artikel siapa pun (tidak mensyaratkan authorId === current user).
export async function adminDeleteArticle(articleId, authorId) {
  await deleteDoc(doc(db, "articles", articleId));
  if (authorId) {
    await updateDoc(doc(db, "users", authorId), { articleCount: increment(-1) });
  }
}
