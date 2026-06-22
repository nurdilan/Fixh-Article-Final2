// js/app.js
import {
  registerUser, loginUser, logoutUser, watchAuthState, getUserProfile,
  changeUsername, changePassword, deleteAccount,
  isAdmin, getAllUsers, adminDeleteUserAccount
} from "./modules/auth.js";
import {
  createArticle, updateArticle, deleteArticle, getArticle, getAllArticles,
  getArticlesByAuthor, registerView, toggleLike, adminDeleteArticle
} from "./modules/articles.js";
import {
  CATEGORIES, findCategoryName, LEVELS, calculatePoints, getLevelInfo,
  COVER_COLORS, colorForSeed, PAGE_SIZE
} from "./modules/constants.js";
import {
  showToast, escapeHtml, initials, applyAvatar, timeAgo, formatDate, formatNumber, excerpt, debounce,
  skeletonCards, skeletonRows
} from "./modules/utils.js";

// ============================================================
// STATE
// ============================================================
const state = {
  user: null,            // firebase auth user
  profile: null,         // firestore /users/{uid} doc
  allArticles: [],        // cache of all articles (home feed source)
  currentPage: 1,
  activeCategory: null,    // category id filter, or null
  searchTerm: "",
  currentView: "home",
  viewingArticleId: null,
  viewingProfileUid: null, // null = own profile
  editingArticleId: null,
  openRowMenuId: null,
  isLoadingFeed: false,
  isLoadingProfile: false,
  pendingRedirect: null,   // view to navigate to after login succeeds
  adminTab: "overview",
  adminUsers: [],
  adminArticles: []
};

const els = {}; // cached DOM refs, filled in init()

// ============================================================
// INIT
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  cacheEls();
  buildCategorySidebar();
  buildCategorySelect();
  buildCoverSwatches();
  wireGlobalEvents();
  wireAuthForms();
  wireLoginPageForms();
  wireEditorForm();
  wireAccountForms();
  wireAdminDashboard();
  wireLogout();

  els.heroDate.textContent = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

  watchAuthState(async (user) => {
    state.user = user;
    if (user) {
      state.profile = await getUserProfile(user.uid);
    } else {
      state.profile = null;
    }
    updateSidebarUser();

    // Route guard: jika user baru saja login dan ada halaman tujuan yang
    // tertunda (mis. dari percobaan akses Profile/Admin sebelum login), arahkan ke sana.
    if (user && state.pendingRedirect) {
      const target = state.pendingRedirect;
      state.pendingRedirect = null;
      navigateTo(target.view, target.opts || {});
    } else if (!user && requiresAuth(state.currentView)) {
      // Jika logout terjadi saat sedang berada di halaman yang butuh login, tendang ke login.
      navigateTo("login");
    }

    refreshArticlesAndRender();
  });

  // initial render even before auth resolves
  refreshArticlesAndRender();
  navigateTo("home");
});

// Halaman yang mewajibkan login. Dipakai oleh route guard saat navigasi & saat logout.
function requiresAuth(view) {
  return view === "admin"; // profile sendiri ditangani terpisah karena profil ORANG LAIN tetap publik
}

function cacheEls() {
  const ids = [
    "hamburgerBtn", "mobileAvatarBtn", "sidebar", "sidebarBackdrop",
    "categoriesToggle", "categoryTree", "sidebarUserBtn", "sidebarUserAvatar",
    "sidebarUserName", "sidebarUserLevel", "sidebarLogoutBtn", "sidebarAdminBtn",
    "heroDate", "statArticles", "statAuthors", "statViews",
    "feedTitle", "searchInput", "articleGrid", "homeEmptyState", "pagination",
    "articleFull", "articleCategoryTag", "articleTitle", "articleAuthorChip",
    "articleAuthorAvatar", "articleAuthorName", "articleAuthorLevel", "articleDate",
    "articleViews", "articleBody", "likeBtn", "likeCount", "sourceLink",
    "profilePhoto", "photoEditBtn", "profileName", "nameEditBtn", "profileLevelBadge",
    "profileLevelFill", "profileLevelLabel", "profileOwnActions", "accountSettingsBtn",
    "createArticleBtn", "profileArticleCount", "profileLikeCount", "profileViewCount",
    "profileTabs", "accountTabBtn", "myArticleList", "profileEmptyState",
    "accountUsernameInput", "saveUsernameBtn", "usernameHint",
    "accountCurrentPassword", "accountNewPassword", "savePasswordBtn", "passwordHint",
    "deleteAccountBtn", "accountLogoutBtn",
    "authModal", "loginForm", "registerForm", "loginUsername", "loginPassword", "loginError",
    "registerUsername", "registerPassword", "registerError",
    "editorModal", "editorModalTitle", "articleForm", "articleId", "articleTitleInput",
    "articleCategorySelect", "articleContentInput", "coverSwatches", "articleFormError", "postArticleBtn",
    "articleThumbnailInput", "thumbnailPreview", "thumbnailPreviewImg", "thumbnailRemoveBtn",
    "confirmModal", "confirmTitle", "confirmMessage", "confirmCancelBtn", "confirmOkBtn",
    "toast",
    "loginPageTitle", "loginPageSub", "loginPageForm", "loginPageUsername", "loginPagePassword", "loginPageError",
    "registerPageForm", "registerPageUsername", "registerPagePassword", "registerPageError",
    "adminTabTitle", "adminTopbarName", "adminStatUsers", "adminStatArticles", "adminStatCategories",
    "adminRecentArticles", "adminArticleSearch", "adminArticlesTable", "adminUsersTable"
  ];
  ids.forEach(id => { els[id] = document.getElementById(id); });
}

// ============================================================
// SIDEBAR / NAV
// ============================================================
function buildCategorySidebar() {
  els.categoryTree.innerHTML = CATEGORIES.map(cat => `
    <div class="cat-group">
      <button class="cat-parent" data-cat-parent="${cat.id}">
        <span>${escapeHtml(cat.name)}</span>
        <svg class="nav-caret" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <div class="cat-children" data-cat-children="${cat.id}">
        ${cat.children.map(child => `<button class="cat-child" data-cat-filter="${cat.id}">${escapeHtml(child)}</button>`).join("")}
      </div>
    </div>
  `).join("");

  els.categoryTree.querySelectorAll("[data-cat-parent]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.catParent;
      const children = els.categoryTree.querySelector(`[data-cat-children="${id}"]`);
      const isOpen = children.classList.contains("open");
      els.categoryTree.querySelectorAll(".cat-children.open").forEach(c => c.classList.remove("open"));
      if (!isOpen) children.classList.add("open");
    });
  });

  els.categoryTree.querySelectorAll("[data-cat-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.activeCategory = btn.dataset.catFilter;
      state.currentPage = 1;
      closeSidebarMobile();
      navigateTo("home");
      renderHomeFeed();
      highlightActiveCategory();
    });
  });
}

function highlightActiveCategory() {
  els.categoryTree.querySelectorAll(".cat-child").forEach(b => b.classList.remove("active-filter"));
  if (state.activeCategory) {
    const btn = els.categoryTree.querySelector(`[data-cat-filter="${state.activeCategory}"]`);
    if (btn) btn.classList.add("active-filter");
  }
}

function buildCategorySelect() {
  els.articleCategorySelect.innerHTML = CATEGORIES.map(cat => `
    <optgroup label="${escapeHtml(cat.name)}">
      ${cat.children.map(child => `<option value="${cat.id}">${escapeHtml(cat.name)} — ${escapeHtml(child)}</option>`).join("")}
      <option value="${cat.id}">${escapeHtml(cat.name)} — Umum</option>
    </optgroup>
  `).join("");
}

function buildCoverSwatches() {
  els.coverSwatches.innerHTML = COVER_COLORS.map((c, i) => `
    <button type="button" class="swatch${i === 0 ? " selected" : ""}" style="background:${c}" data-color="${c}"></button>
  `).join("");
  els.coverSwatches.querySelectorAll(".swatch").forEach(sw => {
    sw.addEventListener("click", () => {
      els.coverSwatches.querySelectorAll(".swatch").forEach(s => s.classList.remove("selected"));
      sw.classList.add("selected");
    });
  });
}

function getSelectedCoverColor() {
  const sel = els.coverSwatches.querySelector(".swatch.selected");
  return sel ? sel.dataset.color : COVER_COLORS[0];
}

function setSelectedCoverColor(color) {
  els.coverSwatches.querySelectorAll(".swatch").forEach(s => s.classList.toggle("selected", s.dataset.color === color));
}

function closeSidebarMobile() {
  els.sidebar.classList.remove("open");
  els.sidebarBackdrop.classList.remove("show");
}

function updateSidebarUser() {
  if (state.user && state.profile) {
    els.sidebarUserName.textContent = state.profile.username;
    applyAvatar(els.sidebarUserAvatar, state.profile.username);
    const points = calculatePoints(state.profile);
    const { current } = getLevelInfo(points);
    els.sidebarUserLevel.textContent = `Level ${current.level} · ${current.name}`;
    els.sidebarLogoutBtn.hidden = false;
    els.sidebarAdminBtn.hidden = !isAdmin(state.profile);
  } else {
    els.sidebarUserName.textContent = "Tamu";
    els.sidebarUserLevel.textContent = "Masuk untuk menulis";
    els.sidebarUserAvatar.textContent = "?";
    els.sidebarUserAvatar.style.background = "var(--navy-deep)";
    els.sidebarLogoutBtn.hidden = true;
    els.sidebarAdminBtn.hidden = true;
  }
}

// ============================================================
// NAVIGATION
// ============================================================
function navigateTo(view, opts = {}) {
  // ---- ROUTE GUARD: admin dashboard ----
  if (view === "admin") {
    if (!state.user) {
      // belum login sama sekali -> simpan tujuan, arahkan ke login dulu
      state.pendingRedirect = { view: "admin", opts };
      navigateTo("login");
      return;
    }
    if (!isAdmin(state.profile)) {
      navigateTo("denied");
      showToast("Access Denied - Admin Only", "error");
      return;
    }
  }

  state.currentView = view;
  document.querySelectorAll(".view").forEach(v => v.hidden = true);

  if (view === "home") {
    document.getElementById("view-home").hidden = false;
    setActiveNav("home");
    renderHomeFeed();
  } else if (view === "article") {
    document.getElementById("view-article").hidden = false;
    setActiveNav(null);
    state.viewingArticleId = opts.articleId;
    renderArticleDetail(opts.articleId);
  } else if (view === "profile") {
    document.getElementById("view-profile").hidden = false;
    setActiveNav("profile");
    state.viewingProfileUid = opts.uid || null;
    renderProfile(opts.uid || null);
  } else if (view === "login") {
    document.getElementById("view-login").hidden = false;
    setActiveNav(null);
    switchLoginPageTab("login");
  } else if (view === "denied") {
    document.getElementById("view-denied").hidden = false;
    setActiveNav(null);
  } else if (view === "admin") {
    document.getElementById("view-admin").hidden = false;
    setActiveNav(null);
    renderAdminDashboard();
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setActiveNav(key) {
  document.querySelectorAll(".nav-item[data-view]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === key);
  });
}

// ============================================================
// HOME FEED
// ============================================================
async function refreshArticlesAndRender() {
  state.isLoadingFeed = true;
  if (state.currentView === "home" && state.allArticles.length === 0) renderHomeFeed();

  try {
    state.allArticles = await getAllArticles();
  } catch (err) {
    console.error("Gagal memuat artikel:", err);
    showToast("Gagal memuat artikel. Periksa koneksi Anda.", "error");
    state.allArticles = state.allArticles || [];
  } finally {
    state.isLoadingFeed = false;
  }

  updateHeroStats();
  if (state.currentView === "home") renderHomeFeed();
}

function updateHeroStats() {
  const articles = state.allArticles;
  const totalViews = articles.reduce((sum, a) => sum + (a.viewCount || 0), 0);
  const authorSet = new Set(articles.map(a => a.authorId));
  els.statArticles.textContent = formatNumber(articles.length);
  els.statAuthors.textContent = formatNumber(authorSet.size);
  els.statViews.textContent = formatNumber(totalViews);
}

function getFilteredArticles() {
  let list = state.allArticles;
  if (state.activeCategory) {
    list = list.filter(a => a.category === state.activeCategory);
  }
  if (state.searchTerm.trim()) {
    const term = state.searchTerm.trim().toLowerCase();
    list = list.filter(a =>
      a.title.toLowerCase().includes(term) ||
      a.content.toLowerCase().includes(term) ||
      a.authorName.toLowerCase().includes(term)
    );
  }
  return list;
}

function renderHomeFeed() {
  if (state.isLoadingFeed && state.allArticles.length === 0) {
    els.homeEmptyState.hidden = true;
    els.articleGrid.hidden = false;
    els.articleGrid.innerHTML = skeletonCards(6);
    els.pagination.innerHTML = "";
    return;
  }

  const filtered = getFilteredArticles();

  els.feedTitle.textContent = state.activeCategory
    ? findCategoryName(state.activeCategory)
    : (state.searchTerm ? `Hasil untuk "${state.searchTerm}"` : "Terbaru");

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.currentPage > totalPages) state.currentPage = totalPages;
  const start = (state.currentPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  els.homeEmptyState.hidden = filtered.length !== 0;
  els.articleGrid.hidden = filtered.length === 0;

  els.articleGrid.innerHTML = pageItems.map(renderArticleCard).join("");

  els.articleGrid.querySelectorAll("[data-open-article]").forEach(card => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("[data-open-author]")) return;
      navigateTo("article", { articleId: card.dataset.openArticle });
    });
  });
  els.articleGrid.querySelectorAll("[data-open-author]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      navigateTo("profile", { uid: btn.dataset.openAuthor });
    });
  });

  renderPagination(totalPages);
}

function renderArticleCard(a) {
  const color = a.coverColor || colorForSeed(a.title);
  const coverStyle = a.thumbnail ? "" : `style="background:${color}"`;
  const coverContent = a.thumbnail
    ? `<img src="${escapeHtml(a.thumbnail)}" alt="" class="card-cover-img" loading="lazy" onerror="this.style.display='none';this.parentElement.style.background='${color}'">`
    : "";
  return `
    <article class="article-card" data-open-article="${a.id}">
      <div class="card-cover" ${coverStyle}>
        ${coverContent}
        <span class="card-cat-tag">${escapeHtml(findCategoryName(a.category))}</span>
      </div>
      <div class="card-body">
        <h3 class="card-title">${escapeHtml(a.title)}</h3>
        <p class="card-excerpt">${escapeHtml(excerpt(a.content))}</p>
        <div class="card-footer">
          <button class="card-author" data-open-author="${a.authorId}">
            <span class="card-author-avatar" style="background:${colorForSeed(a.authorName)}">${escapeHtml(initials(a.authorName))}</span>
            <span class="card-author-name">${escapeHtml(a.authorName)}</span>
          </button>
          <span class="read-more-btn">
            Baca
            <svg viewBox="0 0 24 24" fill="none"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </span>
        </div>
      </div>
    </article>
  `;
}

function renderPagination(totalPages) {
  if (totalPages <= 1) { els.pagination.innerHTML = ""; return; }
  const cur = state.currentPage;
  let html = `<button data-page="first" ${cur === 1 ? "disabled" : ""}>&laquo;&laquo;</button>`;
  html += `<button data-page="prev" ${cur === 1 ? "disabled" : ""}>&laquo;</button>`;
  for (let p = 1; p <= totalPages; p++) {
    html += `<button data-page="${p}" class="${p === cur ? "active" : ""}">${p}</button>`;
  }
  html += `<button data-page="next" ${cur === totalPages ? "disabled" : ""}>&raquo;</button>`;
  html += `<button data-page="last" ${cur === totalPages ? "disabled" : ""}>&raquo;&raquo;</button>`;
  els.pagination.innerHTML = html;

  els.pagination.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.page;
      if (p === "first") state.currentPage = 1;
      else if (p === "prev") state.currentPage = Math.max(1, cur - 1);
      else if (p === "next") state.currentPage = Math.min(totalPages, cur + 1);
      else if (p === "last") state.currentPage = totalPages;
      else state.currentPage = parseInt(p, 10);
      renderHomeFeed();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

// ============================================================
// ARTICLE DETAIL
// ============================================================
let viewRegisteredFor = null; // prevent double view-count per session navigation

async function renderArticleDetail(articleId) {
  els.articleFull.style.opacity = "0.5";
  const article = await getArticle(articleId);
  els.articleFull.style.opacity = "1";

  if (!article) {
    showToast("Artikel tidak ditemukan.", "error");
    navigateTo("home");
    return;
  }

  if (viewRegisteredFor !== articleId) {
    viewRegisteredFor = articleId;
    registerView(articleId, article.authorId).then(() => {
      const cached = state.allArticles.find(a => a.id === articleId);
      if (cached) cached.viewCount = (cached.viewCount || 0) + 1;
    });
    article.viewCount = (article.viewCount || 0) + 1;
  }

  els.articleCategoryTag.textContent = findCategoryName(article.category);
  els.articleTitle.textContent = article.title;
  els.articleDate.textContent = timeAgo(article.createdAt);
  els.articleViews.textContent = `${formatNumber(article.viewCount || 0)} dibaca`;
  els.articleBody.textContent = article.content;

  applyAvatar(els.articleAuthorAvatar, article.authorName);
  els.articleAuthorName.textContent = article.authorName;
  els.sourceLink.textContent = article.authorName;

  // resolve author level for byline
  let authorProfile = null;
  try { authorProfile = await getUserProfile(article.authorId); } catch {}
  if (authorProfile) {
    const { current } = getLevelInfo(calculatePoints(authorProfile));
    els.articleAuthorLevel.textContent = `Level ${current.level} · ${current.name}`;
  } else {
    els.articleAuthorLevel.textContent = "";
  }

  els.likeCount.textContent = formatNumber(article.likeCount || 0);
  const liked = state.user && (article.likedBy || []).includes(state.user.uid);
  els.likeBtn.classList.toggle("liked", !!liked);

  els.likeBtn.onclick = async () => {
    if (!state.user) { openAuthModal("login"); return; }
    const isLiked = els.likeBtn.classList.contains("liked");
    els.likeBtn.classList.toggle("liked", !isLiked);
    els.likeCount.textContent = formatNumber((article.likeCount || 0) + (isLiked ? -1 : 1));
    try {
      await toggleLike(articleId, article.authorId, state.user.uid, isLiked);
      article.likeCount = (article.likeCount || 0) + (isLiked ? -1 : 1);
      article.likedBy = isLiked
        ? (article.likedBy || []).filter(id => id !== state.user.uid)
        : [...(article.likedBy || []), state.user.uid];
    } catch (err) {
      console.error(err);
      els.likeBtn.classList.toggle("liked", isLiked);
      showToast("Gagal menyimpan like.", "error");
    }
  };

  const openAuthorProfile = () => navigateTo("profile", { uid: article.authorId });
  els.articleAuthorChip.onclick = openAuthorProfile;
  els.sourceLink.onclick = openAuthorProfile;
}

// ============================================================
// PROFILE
// ============================================================
async function renderProfile(uid) {
  const targetUid = uid || (state.user ? state.user.uid : null);

  if (!targetUid) {
    state.pendingRedirect = { view: "profile", opts: {} };
    navigateTo("login");
    return;
  }

  const isOwn = state.user && targetUid === state.user.uid;
  let profile = isOwn ? state.profile : await getUserProfile(targetUid);
  if (!profile) {
    showToast("Profil tidak ditemukan.", "error");
    navigateTo("home");
    return;
  }

  applyAvatar(els.profilePhoto, profile.username);
  els.profileName.textContent = profile.username;

  const points = calculatePoints(profile);
  const { current, next, progress } = getLevelInfo(points);
  els.profileLevelBadge.textContent = `Level ${current.level} · ${current.name}`;
  els.profileLevelFill.style.width = `${Math.round(progress * 100)}%`;
  els.profileLevelLabel.textContent = next
    ? `${points} / ${next.minPoints} poin menuju Level ${next.level} · ${next.name}`
    : `${points} poin · Level tertinggi tercapai`;

  els.profileArticleCount.textContent = formatNumber(profile.articleCount || 0);
  els.profileLikeCount.textContent = formatNumber(profile.likeCount || 0);
  els.profileViewCount.textContent = formatNumber(profile.viewCount || 0);

  els.profileOwnActions.hidden = !isOwn;
  els.photoEditBtn.hidden = !isOwn;
  els.nameEditBtn.hidden = !isOwn;
  els.accountTabBtn.hidden = !isOwn;

  // reset to articles tab whenever switching profile
  setProfileTab("articles");

  // ---- Artikel Saya: skeleton dulu, lalu fetch real, dengan fallback ke cache ----
  state.isLoadingProfile = true;
  els.myArticleList.hidden = false;
  els.profileEmptyState.hidden = true;
  els.myArticleList.innerHTML = skeletonRows(3);

  let articles = [];
  try {
    // Query Firestore langsung — ini sumber kebenaran (selalu up to date, termasuk setelah refresh halaman).
    articles = await getArticlesByAuthor(targetUid);
  } catch (err) {
    console.error("Gagal memuat Artikel Saya dari server, pakai cache lokal:", err);
    // Fallback: filter dari cache allArticles yang sudah ter-load di home,
    // supaya artikel tetap tampil walau query author gagal (mis. masalah jaringan sesaat).
    articles = state.allArticles.filter(a => a.authorId === targetUid);
  }
  state.isLoadingProfile = false;

  renderMyArticles(articles, isOwn);
}

function renderMyArticles(articles, isOwn) {
  els.profileEmptyState.hidden = articles.length !== 0;
  els.myArticleList.hidden = articles.length === 0;

  els.myArticleList.innerHTML = articles.map(a => {
    const thumbHtml = a.thumbnail
      ? `<img src="${escapeHtml(a.thumbnail)}" alt="" class="my-article-thumb" loading="lazy" onerror="this.outerHTML='<div class=&quot;my-article-swatch&quot; style=&quot;background:${a.coverColor || colorForSeed(a.title)}&quot;></div>'">`
      : `<div class="my-article-swatch" style="background:${a.coverColor || colorForSeed(a.title)}"></div>`;

    return `
    <div class="my-article-row" data-article-row="${a.id}">
      ${thumbHtml}
      <div class="my-article-info" data-open-row="${a.id}">
        <div class="my-article-title">${escapeHtml(a.title)}</div>
        <div class="my-article-meta">${escapeHtml(findCategoryName(a.category))} · ${formatDate(a.createdAt)} · ${formatNumber(a.viewCount || 0)} dibaca · ${formatNumber(a.likeCount || 0)} like</div>
      </div>
      ${isOwn ? `
        <div class="row-menu-wrap">
          <button class="row-menu-btn" data-menu-toggle="${a.id}" title="Opsi artikel">&#8942;</button>
          <div class="row-menu-dropdown" id="rowMenu-${a.id}" hidden>
            <button data-edit-article="${a.id}">
              <svg viewBox="0 0 24 24" fill="none" width="14" height="14"><path d="M4 20h4l10.5-10.5a2 2 0 000-2.8l-1.2-1.2a2 2 0 00-2.8 0L4 16v4z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
              Edit Artikel
            </button>
            <button class="danger" data-delete-article="${a.id}">
              <svg viewBox="0 0 24 24" fill="none" width="14" height="14"><path d="M4 7h16M9 7V4.5a1 1 0 011-1h4a1 1 0 011 1V7m2 0v12.5a1.5 1.5 0 01-1.5 1.5h-7A1.5 1.5 0 016 19.5V7h12z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              Hapus Artikel
            </button>
          </div>
        </div>
      ` : ""}
    </div>
  `;
  }).join("");

  els.myArticleList.querySelectorAll("[data-open-row]").forEach(el => {
    el.addEventListener("click", () => navigateTo("article", { articleId: el.dataset.openRow }));
  });

  if (!isOwn) return;

  els.myArticleList.querySelectorAll("[data-menu-toggle]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.dataset.menuToggle;
      const dropdown = document.getElementById(`rowMenu-${id}`);
      const willOpen = dropdown.hidden;
      document.querySelectorAll(".row-menu-dropdown").forEach(d => d.hidden = true);
      dropdown.hidden = !willOpen;
    });
  });

  els.myArticleList.querySelectorAll("[data-edit-article]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openEditorModal(btn.dataset.editArticle);
    });
  });

  els.myArticleList.querySelectorAll("[data-delete-article]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const articleId = btn.dataset.deleteArticle;
      const article = articles.find(a => a.id === articleId);
      openConfirmModal({
        title: "Hapus artikel ini?",
        message: `"${article ? article.title : ""}" akan dihapus permanen dan tidak bisa dikembalikan.`,
        onConfirm: async () => {
          try {
            await deleteArticle(articleId, state.user.uid);
            // Sinkronisasi: hapus dari cache lokal supaya langsung hilang dari
            // Home, halaman kategori, dan profil tanpa perlu reload.
            state.allArticles = state.allArticles.filter(a => a.id !== articleId);
            state.profile.articleCount = Math.max(0, (state.profile.articleCount || 0) - 1);
            updateSidebarUser();
            updateHeroStats();
            showToast("Artikel berhasil dihapus.");
            renderProfile(state.user.uid);
          } catch (err) {
            console.error(err);
            showToast("Gagal menghapus artikel. Coba lagi.", "error");
          }
        }
      });
    });
  });
}

function setProfileTab(tab) {
  els.profileTabs.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.getElementById("tab-articles").hidden = tab !== "articles";
  document.getElementById("tab-account").hidden = tab !== "account";
}

// ============================================================
// AUTH MODAL
// ============================================================
function openAuthModal(tab = "login") {
  els.authModal.hidden = false;
  switchAuthTab(tab);
  els.loginError.textContent = "";
  els.registerError.textContent = "";
}
function closeModal(id) {
  document.getElementById(id).hidden = true;
}
function switchAuthTab(tab) {
  document.querySelectorAll(".auth-tab").forEach(b => b.classList.toggle("active", b.dataset.auth === tab));
  els.loginForm.hidden = tab !== "login";
  els.registerForm.hidden = tab !== "register";
}

function wireAuthForms() {
  document.querySelectorAll(".auth-tab").forEach(btn => {
    btn.addEventListener("click", () => switchAuthTab(btn.dataset.auth));
  });

  els.loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.loginError.textContent = "";
    const username = els.loginUsername.value.trim();
    const password = els.loginPassword.value;
    const btn = els.loginForm.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await loginUser(username, password);
      closeModal("authModal");
      els.loginForm.reset();
      showToast(`Selamat datang kembali, ${username}!`);
    } catch (err) {
      els.loginError.textContent = err.message || "Gagal masuk.";
    } finally {
      btn.disabled = false;
    }
  });

  els.registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.registerError.textContent = "";
    const username = els.registerUsername.value.trim();
    const password = els.registerPassword.value;
    const btn = els.registerForm.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await registerUser(username, password);
      closeModal("authModal");
      els.registerForm.reset();
      showToast(`Akun dibuat. Selamat datang, ${username}!`);
    } catch (err) {
      els.registerError.textContent = err.message || "Gagal mendaftar.";
    } finally {
      btn.disabled = false;
    }
  });
}

// ============================================================
// ARTICLE EDITOR MODAL
// ============================================================
function openEditorModal(articleId = null) {
  if (!state.user) {
    state.pendingRedirect = { view: "profile", opts: {} };
    navigateTo("login");
    return;
  }

  state.editingArticleId = articleId;
  els.articleFormError.textContent = "";
  els.articleForm.reset();
  setSelectedCoverColor(COVER_COLORS[0]);
  hideThumbnailPreview();

  if (articleId) {
    els.editorModalTitle.textContent = "Edit Artikel";
    els.postArticleBtn.textContent = "Simpan Perubahan";
    const article = state.allArticles.find(a => a.id === articleId)
      || state.adminArticles?.find(a => a.id === articleId);
    if (article) {
      els.articleId.value = article.id;
      els.articleTitleInput.value = article.title;
      els.articleCategorySelect.value = article.category;
      els.articleContentInput.value = article.content;
      setSelectedCoverColor(article.coverColor || COVER_COLORS[0]);
      if (article.thumbnail) {
        els.articleThumbnailInput.value = article.thumbnail;
        showThumbnailPreview(article.thumbnail);
      }
    }
  } else {
    els.editorModalTitle.textContent = "Tulis Artikel";
    els.postArticleBtn.textContent = "Publikasikan";
    els.articleId.value = "";
  }

  els.editorModal.hidden = false;
}

function showThumbnailPreview(url) {
  els.thumbnailPreviewImg.src = url;
  els.thumbnailPreview.hidden = false;
}
function hideThumbnailPreview() {
  els.thumbnailPreview.hidden = true;
  els.thumbnailPreviewImg.src = "";
}

function wireEditorForm() {
  // live thumbnail preview as user types/pastes a URL
  els.articleThumbnailInput.addEventListener("input", () => {
    const url = els.articleThumbnailInput.value.trim();
    if (url) showThumbnailPreview(url); else hideThumbnailPreview();
  });
  els.thumbnailRemoveBtn.addEventListener("click", () => {
    els.articleThumbnailInput.value = "";
    hideThumbnailPreview();
  });

  els.articleForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.articleFormError.textContent = "";

    const title = els.articleTitleInput.value.trim();
    const category = els.articleCategorySelect.value;
    const content = els.articleContentInput.value.trim();
    const thumbnail = els.articleThumbnailInput.value.trim();
    const coverColor = getSelectedCoverColor();

    // ---- Validasi data (requirement #6) ----
    if (!title) {
      els.articleFormError.textContent = "Judul artikel tidak boleh kosong.";
      els.articleTitleInput.focus();
      return;
    }
    if (!content) {
      els.articleFormError.textContent = "Isi artikel tidak boleh kosong.";
      els.articleContentInput.focus();
      return;
    }
    if (!category) {
      els.articleFormError.textContent = "Pilih kategori terlebih dahulu.";
      return;
    }

    els.postArticleBtn.disabled = true;
    els.postArticleBtn.textContent = state.editingArticleId ? "Menyimpan…" : "Mempublikasikan…";

    try {
      if (state.editingArticleId) {
        const patch = await updateArticle(state.editingArticleId, { title, category, content, coverColor, thumbnail });

        // ---- Sinkronisasi cache lokal: perubahan langsung terlihat di semua halaman ----
        const idx = state.allArticles.findIndex(a => a.id === state.editingArticleId);
        if (idx !== -1) {
          state.allArticles[idx] = { ...state.allArticles[idx], ...patch, updatedAt: { toMillis: () => Date.now() } };
        }

        showToast("Artikel berhasil diperbarui.");
      } else {
        const newArticle = await createArticle({
          authorId: state.user.uid,
          authorName: state.profile.username,
          title, category, content, coverColor, thumbnail
        });

        // ---- Sinkronisasi cache lokal: artikel baru LANGSUNG muncul di Home,
        // halaman kategori, profil, dan Artikel Saya tanpa perlu refresh ----
        state.allArticles.unshift(newArticle);
        state.profile.articleCount = (state.profile.articleCount || 0) + 1;
        updateSidebarUser();

        showToast("Artikel berhasil dipublikasikan!");
      }

      closeModal("editorModal");
      updateHeroStats();
      if (state.currentView === "home") renderHomeFeed();
      if (state.currentView === "profile") renderProfile(state.viewingProfileUid || state.user.uid);

      // sinkron ulang dari server di latar belakang untuk memastikan konsistensi jangka panjang
      refreshArticlesAndRender();
    } catch (err) {
      console.error(err);
      els.articleFormError.textContent = err.message || "Gagal menyimpan artikel. Coba lagi.";
    } finally {
      els.postArticleBtn.disabled = false;
      els.postArticleBtn.textContent = state.editingArticleId ? "Simpan Perubahan" : "Publikasikan";
    }
  });
}

// ============================================================
// CONFIRM MODAL (generic)
// ============================================================
let confirmCallback = null;
function openConfirmModal({ title, message, onConfirm }) {
  els.confirmTitle.textContent = title;
  els.confirmMessage.textContent = message;
  confirmCallback = onConfirm;
  els.confirmModal.hidden = false;
}
function wireConfirmModal() {
  els.confirmCancelBtn.addEventListener("click", () => closeModal("confirmModal"));
  els.confirmOkBtn.addEventListener("click", async () => {
    const cb = confirmCallback;
    closeModal("confirmModal");
    if (cb) await cb();
  });
}

// ============================================================
// ACCOUNT SETTINGS (inline, replaces old separate login-edit page)
// ============================================================
function wireAccountForms() {
  els.saveUsernameBtn.addEventListener("click", async () => {
    const newUsername = els.accountUsernameInput.value.trim();
    els.usernameHint.textContent = "";
    if (!newUsername) return;
    els.saveUsernameBtn.disabled = true;
    try {
      const updated = await changeUsername(state.user.uid, state.profile.username, newUsername);
      state.profile.username = updated;
      els.usernameHint.textContent = "Nama pengguna berhasil diubah.";
      els.accountUsernameInput.value = "";
      updateSidebarUser();
      renderProfile(state.user.uid);
      showToast("Nama pengguna diperbarui.");
    } catch (err) {
      els.usernameHint.textContent = err.message;
      els.usernameHint.style.color = "var(--red)";
    } finally {
      els.saveUsernameBtn.disabled = false;
    }
  });

  els.savePasswordBtn.addEventListener("click", async () => {
    const current = els.accountCurrentPassword.value;
    const next = els.accountNewPassword.value;
    els.passwordHint.textContent = "";
    els.passwordHint.style.color = "";
    if (!current || !next) {
      els.passwordHint.textContent = "Isi kedua kata sandi.";
      els.passwordHint.style.color = "var(--red)";
      return;
    }
    els.savePasswordBtn.disabled = true;
    try {
      await changePassword(state.profile.username, current, next);
      els.accountCurrentPassword.value = "";
      els.accountNewPassword.value = "";
      els.passwordHint.textContent = "Kata sandi berhasil diubah.";
      showToast("Kata sandi diperbarui.");
    } catch (err) {
      els.passwordHint.textContent = err.message;
      els.passwordHint.style.color = "var(--red)";
    } finally {
      els.savePasswordBtn.disabled = false;
    }
  });

  els.deleteAccountBtn.addEventListener("click", () => {
    openConfirmModal({
      title: "Hapus akun Anda?",
      message: "Semua artikel, like, dan data profil Anda akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.",
      onConfirm: () => {
        // ask for password via a second lightweight prompt step using the existing current-password field
        const password = els.accountCurrentPassword.value || prompt("Masukkan kata sandi untuk konfirmasi penghapusan akun:");
        if (!password) { showToast("Penghapusan dibatalkan.", "error"); return; }
        return deleteAccount(state.user.uid, state.profile.username, password)
          .then(() => {
            showToast("Akun telah dihapus.");
            navigateTo("home");
          })
          .catch(err => showToast(err.message, "error"));
      }
    });
  });
}

// ============================================================
// GLOBAL EVENTS
// ============================================================
function wireGlobalEvents() {
  // sidebar nav
  document.querySelectorAll(".nav-item[data-view]").forEach(btn => {
    btn.addEventListener("click", () => {
      closeSidebarMobile();
      navigateTo(btn.dataset.view, btn.dataset.view === "profile" ? { uid: null } : {});
    });
  });

  // categories collapse toggle
  els.categoriesToggle.addEventListener("click", () => {
    els.categoriesToggle.classList.toggle("open");
    els.categoryTree.classList.toggle("open");
  });

  // mobile hamburger
  els.hamburgerBtn.addEventListener("click", () => {
    els.sidebar.classList.add("open");
    els.sidebarBackdrop.classList.add("show");
  });
  els.sidebarBackdrop.addEventListener("click", closeSidebarMobile);
  els.mobileAvatarBtn.addEventListener("click", () => {
    closeSidebarMobile();
    if (!state.user) { state.pendingRedirect = { view: "profile", opts: {} }; navigateTo("login"); return; }
    navigateTo("profile", { uid: null });
  });

  // sidebar user -> profile or login page
  els.sidebarUserBtn.addEventListener("click", () => {
    if (!state.user) { state.pendingRedirect = { view: "profile", opts: {} }; navigateTo("login"); return; }
    closeSidebarMobile();
    navigateTo("profile", { uid: null });
  });

  // sidebar admin dashboard link
  els.sidebarAdminBtn.addEventListener("click", () => {
    closeSidebarMobile();
    navigateTo("admin");
  });

  // back link
  document.querySelectorAll("[data-back]").forEach(btn => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.back));
  });

  // search
  const onSearch = debounce((val) => {
    state.searchTerm = val;
    state.currentPage = 1;
    renderHomeFeed();
  }, 280);
  els.searchInput.addEventListener("input", (e) => onSearch(e.target.value));

  // home brand click -> reset filters
  document.querySelector(".sidebar-brand").addEventListener("click", () => {
    state.activeCategory = null;
    state.searchTerm = "";
    els.searchInput.value = "";
    highlightActiveCategory();
    closeSidebarMobile();
    navigateTo("home");
  });

  // create article (profile page button)
  els.createArticleBtn.addEventListener("click", () => openEditorModal(null));

  // account settings button -> jump to account tab
  els.accountSettingsBtn.addEventListener("click", () => setProfileTab("account"));

  // profile tabs
  els.profileTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (btn) setProfileTab(btn.dataset.tab);
  });

  // name edit -> jump to account tab
  els.nameEditBtn.addEventListener("click", () => setProfileTab("account"));
  els.photoEditBtn.addEventListener("click", () => {
    showToast("Foto profil dibuat otomatis dari inisial nama Anda. Ubah nama untuk mengubah warnanya.");
  });

  // modal close buttons + overlay click
  document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll(".modal-overlay").forEach(overlay => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.hidden = true;
    });
  });

  // close any open row-menu dropdown when clicking elsewhere
  document.addEventListener("click", () => {
    document.querySelectorAll(".row-menu-dropdown").forEach(d => d.hidden = true);
  });

  wireConfirmModal();
}

// ============================================================
// LOGOUT
// ============================================================
function wireLogout() {
  const doLogout = async () => {
    try {
      await logoutUser();
      // reset local state yang sensitif terhadap sesi
      state.profile = null;
      state.viewingProfileUid = null;
      state.adminUsers = [];
      state.adminArticles = [];
      showToast("Anda telah keluar.");
      // Redirect ke halaman login (requirement #1). Karena ini SPA, "redirect"
      // direalisasikan sebagai navigasi ke view login — secara fungsional setara:
      // URL/route berubah ke tampilan login, dan navigateTo("admin"/"profile")
      // berikutnya akan diblokir oleh route guard sampai user login lagi.
      navigateTo("login");
    } catch (err) {
      console.error(err);
      showToast("Gagal keluar. Coba lagi.", "error");
    }
  };

  els.sidebarLogoutBtn.addEventListener("click", doLogout);
  els.accountLogoutBtn.addEventListener("click", doLogout);
}

// ============================================================
// LOGIN PAGE (dedicated view, target of logout redirect)
// ============================================================
function switchLoginPageTab(tab) {
  document.querySelectorAll('[data-auth-page]').forEach(b => b.classList.toggle("active", b.dataset.authPage === tab));
  els.loginPageForm.hidden = tab !== "login";
  els.registerPageForm.hidden = tab !== "register";
  els.loginPageTitle.textContent = tab === "login" ? "Masuk ke akun Anda" : "Buat akun baru";
  els.loginPageSub.textContent = tab === "login"
    ? "Masuk untuk menulis, menyukai, dan mengelola artikel Anda."
    : "Bergabung dengan komunitas penulis Fixh-Article.";
}

function wireLoginPageForms() {
  document.querySelectorAll('[data-auth-page]').forEach(btn => {
    btn.addEventListener("click", () => switchLoginPageTab(btn.dataset.authPage));
  });

  els.loginPageForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.loginPageError.textContent = "";
    const username = els.loginPageUsername.value.trim();
    const password = els.loginPagePassword.value;
    const btn = els.loginPageForm.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await loginUser(username, password);
      els.loginPageForm.reset();
      showToast(`Selamat datang kembali, ${username}!`);
      // pendingRedirect (jika ada) ditangani otomatis oleh watchAuthState di init()
      if (!state.pendingRedirect) navigateTo("home");
    } catch (err) {
      els.loginPageError.textContent = err.message || "Gagal masuk.";
    } finally {
      btn.disabled = false;
    }
  });

  els.registerPageForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    els.registerPageError.textContent = "";
    const username = els.registerPageUsername.value.trim();
    const password = els.registerPagePassword.value;
    const btn = els.registerPageForm.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await registerUser(username, password);
      els.registerPageForm.reset();
      showToast(`Akun dibuat. Selamat datang, ${username}!`);
      if (!state.pendingRedirect) navigateTo("home");
    } catch (err) {
      els.registerPageError.textContent = err.message || "Gagal mendaftar.";
    } finally {
      btn.disabled = false;
    }
  });
}

// ============================================================
// ADMIN DASHBOARD
// ============================================================
function wireAdminDashboard() {
  document.querySelectorAll("[data-admin-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.adminTab = btn.dataset.adminTab;
      document.querySelectorAll("[data-admin-tab]").forEach(b => b.classList.toggle("active", b === btn));
      document.getElementById("admin-panel-overview").hidden = state.adminTab !== "overview";
      document.getElementById("admin-panel-articles").hidden = state.adminTab !== "articles";
      document.getElementById("admin-panel-users").hidden = state.adminTab !== "users";
      els.adminTabTitle.textContent = btn.textContent.trim();
    });
  });

  const onAdminSearch = debounce(() => renderAdminArticlesTable(), 250);
  els.adminArticleSearch.addEventListener("input", onAdminSearch);
}

async function renderAdminDashboard() {
  // route guard sudah memvalidasi isAdmin() di navigateTo() sebelum sampai sini
  els.adminTopbarName.textContent = state.profile.username;

  // reset ke tab overview setiap kali masuk dashboard
  state.adminTab = "overview";
  document.querySelectorAll("[data-admin-tab]").forEach(b => b.classList.toggle("active", b.dataset.adminTab === "overview"));
  document.getElementById("admin-panel-overview").hidden = false;
  document.getElementById("admin-panel-articles").hidden = true;
  document.getElementById("admin-panel-users").hidden = true;
  els.adminTabTitle.textContent = "Ringkasan";

  // loading state
  els.adminRecentArticles.innerHTML = skeletonRows(3);
  els.adminArticlesTable.innerHTML = skeletonRows(4);
  els.adminUsersTable.innerHTML = skeletonRows(4);

  try {
    const [articles, users] = await Promise.all([getAllArticles(), getAllUsers()]);
    state.adminArticles = articles;
    state.adminUsers = users;
  } catch (err) {
    console.error(err);
    showToast("Gagal memuat data admin.", "error");
    state.adminArticles = state.allArticles;
    state.adminUsers = [];
  }

  // ---- stat cards ----
  els.adminStatUsers.textContent = formatNumber(state.adminUsers.length);
  els.adminStatArticles.textContent = formatNumber(state.adminArticles.length);
  els.adminStatCategories.textContent = formatNumber(CATEGORIES.length);

  // ---- recent articles (overview) ----
  renderAdminTable(els.adminRecentArticles, state.adminArticles.slice(0, 5));

  // ---- full articles table ----
  renderAdminArticlesTable();

  // ---- users table ----
  renderAdminUsersTable();
}

function renderAdminTable(container, articles) {
  if (articles.length === 0) {
    container.innerHTML = `<table class="admin-table"><tbody><tr class="admin-empty-row"><td>Belum ada artikel.</td></tr></tbody></table>`;
    return;
  }
  container.innerHTML = `
    <table class="admin-table">
      <thead><tr><th>Artikel</th><th>Penulis</th><th>Kategori</th><th>Tanggal</th><th>Dibaca</th></tr></thead>
      <tbody>
        ${articles.map(a => `
          <tr>
            <td class="admin-cell-title">${escapeHtml(a.title)}</td>
            <td>${escapeHtml(a.authorName)}</td>
            <td>${escapeHtml(findCategoryName(a.category))}</td>
            <td>${formatDate(a.createdAt)}</td>
            <td>${formatNumber(a.viewCount || 0)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function renderAdminArticlesTable() {
  const term = els.adminArticleSearch.value.trim().toLowerCase();
  let list = state.adminArticles;
  if (term) {
    list = list.filter(a => a.title.toLowerCase().includes(term) || a.authorName.toLowerCase().includes(term));
  }

  if (list.length === 0) {
    els.adminArticlesTable.innerHTML = `<table class="admin-table"><tbody><tr class="admin-empty-row"><td>Tidak ada artikel ditemukan.</td></tr></tbody></table>`;
    return;
  }

  els.adminArticlesTable.innerHTML = `
    <table class="admin-table">
      <thead><tr><th></th><th>Judul</th><th>Pembuat Artikel</th><th>Kategori</th><th>Tanggal</th><th>Dibaca</th><th></th></tr></thead>
      <tbody>
        ${list.map(a => `
          <tr>
            <td>${a.thumbnail ? `<img src="${escapeHtml(a.thumbnail)}" class="admin-cell-thumb" alt="" onerror="this.outerHTML='<div class=&quot;admin-cell-thumb&quot; style=&quot;background:${a.coverColor || colorForSeed(a.title)}&quot;></div>'">` : `<div class="admin-cell-thumb" style="background:${a.coverColor || colorForSeed(a.title)}"></div>`}</td>
            <td class="admin-cell-title">${escapeHtml(a.title)}</td>
            <td>${escapeHtml(a.authorName)}</td>
            <td>${escapeHtml(findCategoryName(a.category))}</td>
            <td>${formatDate(a.createdAt)}</td>
            <td>${formatNumber(a.viewCount || 0)}</td>
            <td>
              <button class="admin-action-btn" data-admin-delete-article="${a.id}" data-author="${a.authorId}" title="Hapus artikel ini">
                <svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4.5a1 1 0 011-1h4a1 1 0 011 1V7m2 0v12.5a1.5 1.5 0 01-1.5 1.5h-7A1.5 1.5 0 016 19.5V7h12z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  els.adminArticlesTable.querySelectorAll("[data-admin-delete-article]").forEach(btn => {
    btn.addEventListener("click", () => {
      const articleId = btn.dataset.adminDeleteArticle;
      const authorId = btn.dataset.author;
      const article = state.adminArticles.find(a => a.id === articleId);
      openConfirmModal({
        title: "Hapus artikel pengguna ini?",
        message: `"${article ? article.title : ""}" oleh ${article ? article.authorName : ""} akan dihapus permanen dari seluruh platform.`,
        onConfirm: async () => {
          try {
            await adminDeleteArticle(articleId, authorId);
            state.adminArticles = state.adminArticles.filter(a => a.id !== articleId);
            state.allArticles = state.allArticles.filter(a => a.id !== articleId);
            showToast("Artikel berhasil dihapus oleh admin.");
            els.adminStatArticles.textContent = formatNumber(state.adminArticles.length);
            renderAdminArticlesTable();
            renderAdminTable(els.adminRecentArticles, state.adminArticles.slice(0, 5));
            updateHeroStats();
          } catch (err) {
            console.error(err);
            showToast("Gagal menghapus artikel.", "error");
          }
        }
      });
    });
  });
}

function renderAdminUsersTable() {
  if (state.adminUsers.length === 0) {
    els.adminUsersTable.innerHTML = `<table class="admin-table"><tbody><tr class="admin-empty-row"><td>Tidak ada pengguna.</td></tr></tbody></table>`;
    return;
  }

  els.adminUsersTable.innerHTML = `
    <table class="admin-table">
      <thead><tr><th>Pengguna</th><th>Peran</th><th>Artikel</th><th>Like</th><th>Dibaca</th><th></th></tr></thead>
      <tbody>
        ${state.adminUsers.map(u => `
          <tr>
            <td class="admin-cell-author">
              <span class="card-author-avatar" style="background:${colorForSeed(u.username || "?")};width:26px;height:26px;font-size:10px;">${escapeHtml(initials(u.username || "?"))}</span>
              ${escapeHtml(u.username || "(tanpa nama)")}
            </td>
            <td><span class="admin-role-tag role-${u.role === "admin" ? "admin" : "user"}">${u.role === "admin" ? "Admin" : "User"}</span></td>
            <td>${formatNumber(u.articleCount || 0)}</td>
            <td>${formatNumber(u.likeCount || 0)}</td>
            <td>${formatNumber(u.viewCount || 0)}</td>
            <td>
              ${u.uid === state.user.uid ? "" : `
                <button class="admin-action-btn" data-admin-delete-user="${u.uid}" title="Hapus akun pengguna ini">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4.5a1 1 0 011-1h4a1 1 0 011 1V7m2 0v12.5a1.5 1.5 0 01-1.5 1.5h-7A1.5 1.5 0 016 19.5V7h12z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
              `}
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  els.adminUsersTable.querySelectorAll("[data-admin-delete-user]").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetUid = btn.dataset.adminDeleteUser;
      const user = state.adminUsers.find(u => u.uid === targetUid);
      openConfirmModal({
        title: "Hapus akun pengguna ini?",
        message: `Akun "${user ? user.username : ""}" beserta seluruh artikelnya akan dihapus permanen dari platform. Tindakan ini tidak bisa dibatalkan.`,
        onConfirm: async () => {
          try {
            await adminDeleteUserAccount(targetUid);
            state.adminUsers = state.adminUsers.filter(u => u.uid !== targetUid);
            state.adminArticles = state.adminArticles.filter(a => a.authorId !== targetUid);
            state.allArticles = state.allArticles.filter(a => a.authorId !== targetUid);
            showToast("Akun pengguna berhasil dihapus.");
            els.adminStatUsers.textContent = formatNumber(state.adminUsers.length);
            els.adminStatArticles.textContent = formatNumber(state.adminArticles.length);
            renderAdminUsersTable();
            renderAdminArticlesTable();
            updateHeroStats();
          } catch (err) {
            console.error(err);
            showToast("Gagal menghapus akun pengguna.", "error");
          }
        }
      });
    });
  });
}
