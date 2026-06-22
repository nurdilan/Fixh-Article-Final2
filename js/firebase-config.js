// js/firebase-config.js
// Ganti seluruh objek di bawah ini dengan kredensial project Firebase Anda sendiri.
// Dapatkan dari: Firebase Console -> Project Settings -> General -> Your apps -> SDK setup and configuration

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAbcTdGaPDBAf_zPZG_YY8ReXos8O3WfE8",
  authDomain: "fixh-article-2ba65.firebaseapp.com",
  projectId: "fixh-article-2ba65",
  storageBucket: "fixh-article-2ba65.firebasestorage.app",
  messagingSenderId: "191676768116",
  appId: "1:191676768116:web:938d169358a4467b631621"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Fixh-Article tidak menggunakan Firebase Storage. Foto profil dibuat otomatis
// dari inisial nama (SVG data URI) dan sampul artikel memakai warna solid
// yang dipilih penulis saat membuat artikel — sehingga tidak perlu upload file biner.
