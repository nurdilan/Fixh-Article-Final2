// js/modules/auth.js
import { auth, db } from "../firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  doc, setDoc, getDoc, updateDoc, deleteDoc,
  collection, query, where, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

// Firebase Auth mewajibkan format email, padahal Fixh-Article ingin login
// berbasis username saja. Solusinya: ubah username jadi email "palsu"
// dengan domain internal yang tidak pernah dikirimi e-mail sungguhan.
const FAKE_DOMAIN = "fixh-article.local";
function usernameToEmail(username) {
  return `${username.toLowerCase().trim()}@${FAKE_DOMAIN}`;
}

export async function isUsernameTaken(username) {
  const ref = doc(db, "usernames", username.toLowerCase().trim());
  const snap = await getDoc(ref);
  return snap.exists();
}

export async function registerUser(username, password) {
  const cleanUsername = username.trim();
  if (cleanUsername.length < 3) throw new Error("Nama pengguna minimal 3 karakter.");
  if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) throw new Error("Nama pengguna hanya boleh huruf, angka, dan underscore.");

  const taken = await isUsernameTaken(cleanUsername);
  if (taken) throw new Error("Name already taken, try another one");

  const email = usernameToEmail(cleanUsername);
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const uid = cred.user.uid;

  await setDoc(doc(db, "users", uid), {
    uid,
    username: cleanUsername,
    usernameLower: cleanUsername.toLowerCase(),
    role: "user",
    createdAt: serverTimestamp(),
    articleCount: 0,
    likeCount: 0,
    viewCount: 0
  });

  // dokumen terpisah untuk reservasi keunikan username (read murah, aturan keamanan sederhana)
  await setDoc(doc(db, "usernames", cleanUsername.toLowerCase()), { uid });

  return uid;
}

export async function loginUser(username, password) {
  const email = usernameToEmail(username.trim());
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return cred.user.uid;
  } catch (err) {
    if (err.code === "auth/invalid-credential" || err.code === "auth/user-not-found" || err.code === "auth/wrong-password") {
      throw new Error("Nama pengguna atau kata sandi salah.");
    }
    throw err;
  }
}

export function logoutUser() {
  return signOut(auth);
}

export function watchAuthState(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

export async function changeUsername(uid, currentUsername, newUsername) {
  const clean = newUsername.trim();
  if (clean.length < 3) throw new Error("Nama pengguna minimal 3 karakter.");
  if (!/^[a-zA-Z0-9_]+$/.test(clean)) throw new Error("Nama pengguna hanya boleh huruf, angka, dan underscore.");
  if (clean.toLowerCase() === currentUsername.toLowerCase()) throw new Error("Nama pengguna baru sama dengan yang lama.");

  const taken = await isUsernameTaken(clean);
  if (taken) throw new Error("Name already taken, try another one");

  await setDoc(doc(db, "usernames", clean.toLowerCase()), { uid });
  await deleteDoc(doc(db, "usernames", currentUsername.toLowerCase()));
  await updateDoc(doc(db, "users", uid), { username: clean, usernameLower: clean.toLowerCase() });

  return clean;
}

export async function changePassword(currentUsername, currentPassword, newPassword) {
  if (newPassword.length < 6) throw new Error("Kata sandi baru minimal 6 karakter.");
  const user = auth.currentUser;
  const email = usernameToEmail(currentUsername);
  const credential = EmailAuthProvider.credential(email, currentPassword);
  try {
    await reauthenticateWithCredential(user, credential);
  } catch {
    throw new Error("Kata sandi saat ini salah.");
  }
  await updatePassword(user, newPassword);
}

export async function deleteAccount(uid, username, password) {
  const user = auth.currentUser;
  const email = usernameToEmail(username);
  const credential = EmailAuthProvider.credential(email, password);
  try {
    await reauthenticateWithCredential(user, credential);
  } catch {
    throw new Error("Kata sandi salah, akun tidak dapat dihapus.");
  }

  // hapus semua artikel milik user
  const articlesQuery = query(collection(db, "articles"), where("authorId", "==", uid));
  const articleSnaps = await getDocs(articlesQuery);
  await Promise.all(articleSnaps.docs.map(d => deleteDoc(doc(db, "articles", d.id))));

  await deleteDoc(doc(db, "usernames", username.toLowerCase()));
  await deleteDoc(doc(db, "users", uid));
  await deleteUser(user);
}

// ============================================================
// ADMIN HELPERS
// ============================================================

export function isAdmin(profile) {
  return !!profile && profile.role === "admin";
}

export async function getAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map(d => ({ uid: d.id, ...d.data() }));
}

// Admin menghapus akun pengguna lain. Ini TIDAK menghapus entri Firebase Auth
// pengguna tersebut (Admin SDK diperlukan untuk itu, dan hanya bisa berjalan
// di server/Cloud Functions, bukan di client). Yang dihapus di sisi client:
// profil Firestore-nya, reservasi username-nya, dan seluruh artikelnya —
// sehingga akun tersebut langsung kehilangan akses dan jejak datanya hilang
// dari aplikasi. Untuk penghapusan akun Auth yang sepenuhnya permanen,
// hubungkan tombol ini ke Cloud Function beradmin di lingkungan produksi.
export async function adminDeleteUserAccount(targetUid) {
  const targetSnap = await getDoc(doc(db, "users", targetUid));
  if (!targetSnap.exists()) throw new Error("Pengguna tidak ditemukan.");
  const targetData = targetSnap.data();

  const articlesQuery = query(collection(db, "articles"), where("authorId", "==", targetUid));
  const articleSnaps = await getDocs(articlesQuery);
  await Promise.all(articleSnaps.docs.map(d => deleteDoc(doc(db, "articles", d.id))));

  if (targetData.usernameLower) {
    await deleteDoc(doc(db, "usernames", targetData.usernameLower));
  }
  await deleteDoc(doc(db, "users", targetUid));
}
