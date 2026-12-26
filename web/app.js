import {
  MODES,
  PERSONA_MAP,
  QUIZ,
  QUOTES,
  SAGES as SAGE_PROFILES,
  SCENARIOS,
  VOICES,
  WUDE,
  WUDE_DESC,
} from "./data.js";

const ASK_KEY = "lunyu.ask";
const FAV_KEY = "lunyu.favs";
const SAGE_KEY = "lunyu.sages";
const MODE_API = { study: "治学", heart: "修心", body: "修身" };
const MODE_UI = { 治学: "study", 修心: "heart", 修身: "body" };
const CAT_META = {
  原文: { cat: "论语", label: "論語", en: "Analects", cv: "cv-classic" },
  注疏: { cat: "注疏", label: "注疏", en: "Commentaries", cv: "cv-indigo" },
  礼: { cat: "礼记", label: "禮記", en: "Book of Rites", cv: "cv-jade" },
  史传: { cat: "史传", label: "史傳", en: "Historical Records", cv: "cv-cinnabar" },
};
const SHELF_ORDER = ["论语", "注疏", "礼记", "史传", "家语"];
const SHELF_LABEL = {
  论语: { label: "論語", en: "Analects" },
  注疏: { label: "注疏", en: "Commentaries" },
  礼记: { label: "禮記", en: "Book of Rites" },
  史传: { label: "史傳", en: "Historical Records" },
  家语: { label: "家語", en: "Sayings" },
};
const PATHS = { home: "/", library: "/library", read: "/book", ask: "/ask", sages: "/sages", create: "/presence", me: "/me" };
const IM_JOIN = {
  group: ["我有不同看法", "这话何解？", "愿闻其详", "我也遇过此事"],
  kongzi: ["请夫子指点", "我该如何自处", "心里过不去"],
  _: ["你怎么看？", "愿闻其详", "后来呢？"],
};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = (id, style = "") => `<svg class="i"${style ? ` style="${style}"` : ""}><use href="#${id}"/></svg>`;

function richText(text) {
  let raw = String(text || "").replace(/\r\n/g, "\n").trim();
  raw = raw.replace(/^#{1,6}\s*/gm, "");
  raw = raw.replace(/#{1,6}/g, "");
  raw = raw.replace(/^\s*[-*•]\s+/gm, "");
  raw = raw.replace(/^\s*\d+\.\s+/gm, "");
  raw = raw.replace(/\*\*([^*]+)\*\*/g, "$1");
  raw = raw.replace(/__([^_]+)__/g, "$1");
  raw = raw.replace(/`{1,3}([^`]+)`{1,3}/g, "$1");
  raw = raw.replace(/[ \t]{2,}/g, " ");
  if (!/\n{2,}/.test(raw) && raw.length > 160) {
    raw = raw.replace(/([。！？])(?=(原文|译文|简单来说|第一步|第二步|第三步|第四步|从现代|如果转换))/g, "$1\n\n");
  }
  const blocks = raw
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (!blocks.length) return "";
  return blocks.map((block) => `<p>${esc(block).replace(/\n/g, "<br>")}</p>`).join("");
}

function toast(msg) {
  const root = $("#toastRoot");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 400);
  }, 2400);
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function request(path, init = {}, ms = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
        const response = await fetch(path, { credentials: "same-origin", ...init, signal: ctrl.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof data.detail === "string" ? data.detail : "请求没有完成");
    }
    return data;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("等得太久了，可以再试一次");
    }
    if (error instanceof Error) throw error;
    throw new Error("请求没有完成");
  } finally {
    clearTimeout(timer);
  }
}

function post(path, body, ms) {
  return request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, ms);
}

function go(view, param) {
  let url = PATHS[view] || "/";
  const query = new URLSearchParams();
  if (view === "read" && param) query.set("name", param);
  if (view === "sages" && param) query.set("who", param);
  if (view === "me" && param) query.set("tab", param);
  const qs = query.toString();
  if (qs) url += `?${qs}`;
  if (`${location.pathname}${location.search}` !== url) history.pushState({ view, param }, "", url);
  route();
}
window.go = go;

function parseRoute() {
  const path = location.pathname.replace(/\/$/, "") || "/";
  const params = new URLSearchParams(location.search);
  if (path === "/ask") return { view: "ask" };
  if (path === "/library") return { view: "library" };
  if (path === "/book") return { view: "read", param: params.get("name") || "" };
  if (path === "/sages") return { view: "sages", param: params.get("who") || "" };
  if (path === "/presence") return { view: "create" };
  if (path === "/me") return { view: "me", param: params.get("tab") || "" };
  if (path === "/login") return { view: "me", param: "login" };
  if (path === "/register") return { view: "me", param: "reg" };
  const hash = (location.hash || "").replace(/^#\/?/, "");
  if (hash) {
    const [name, extra] = hash.split("/");
    if (name && PATHS[name]) return { view: name, param: extra || "" };
  }
  return { view: "home" };
}

function openModal(html) {
  const root = $("#modalRoot");
  root.innerHTML = `<div class="modal" data-modal><div class="modal-card">${html}
    <button class="modal-close" data-close aria-label="关闭">${icon("ic-plus", "transform:rotate(45deg)")}</button></div></div>`;
  const modal = $("[data-modal]", root);
  modal.addEventListener("click", (event) => {
    if (event.target === modal || event.target.closest("[data-close]")) closeModal();
  });
  document.body.classList.add("locked");
}

function closeModal() {
  $("#modalRoot").innerHTML = "";
  document.body.classList.remove("locked");
}

let io;
function observeReveal() {
  if (!("IntersectionObserver" in window)) {
    $$(".rv").forEach((el) => el.classList.add("in"));
    return;
  }
  if (!io) {
    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );
  }
  $$(".rv:not(.in)").forEach((el) => io.observe(el));
}

function loadAskStore() {
  const raw = loadJson(ASK_KEY, null);
  if (Array.isArray(raw)) {
    const first = raw.find((turn) => turn.role === "user");
    const conv = {
      id: "legacy",
      mode: MODE_UI[first?.mode] || "study",
      title: (first?.text || "早先的问答").slice(0, 18),
      msgs: raw.map((turn) =>
        turn.role === "user"
          ? { role: "me", text: turn.text }
          : { role: "agent", text: turn.text, sources: turn.sources || [] },
      ),
    };
    return { convs: [conv], activeConv: conv.id };
  }
  if (raw?.sessions) {
    const convs = raw.sessions.map((session) => ({
      id: session.id,
      mode: MODE_UI[session.mode] || session.mode || "study",
      title: session.title,
      msgs: (session.turns || session.msgs || []).map((turn) => {
        if (turn.role === "me" || turn.role === "agent") return turn;
        if (turn.role === "user") return { role: "me", text: turn.text };
        return { role: "agent", text: turn.text, sources: turn.sources || [] };
      }),
    }));
    return { convs, activeConv: raw.currentId || convs[0]?.id || null };
  }
  if (raw?.convs) return { convs: raw.convs, activeConv: raw.activeConv };
  return { convs: [], activeConv: null };
}

const askStore = loadAskStore();
const state = {
  favs: new Set(loadJson(FAV_KEY, [])),
  quoteOffset: 0,
  readBook: "",
  readPage: 0,
  readOutline: null,
  libQuery: "",
  books: [],
  askMode: "study",
  convs: askStore.convs,
  activeConv: askStore.activeConv,
  people: SAGE_PROFILES.slice(),
  im: { active: "group", msgs: [], priv: loadJson(SAGE_KEY, {}).priv || {}, last: {}, scenario: "geyan" },
  quizAnswers: {},
  persona: null,
  voice: "longxiang",
  voices: VOICES.slice(),
  logged: false,
  user: { name: "未登录", char: "学" },
  authTab: "login",
  askBusy: false,
  imBusy: false,
  presence: {
    photoId: "",
    photoPreview: "",
    figureId: "",
    figureUrl: "",
    gender: "",
    audioId: "",
    clonedVoiceId: "",
    voicePreviewUrl: "",
    voicePreviews: {},
    videoUrl: "",
  },
};

function persistAsk() {
  saveJson(ASK_KEY, {
    convs: state.convs.slice(0, 30),
    activeConv: state.activeConv,
    sessions: state.convs.slice(0, 30).map((conv) => ({
      id: conv.id,
      title: conv.title,
      mode: MODE_API[conv.mode] || conv.mode,
      turns: conv.msgs
        .filter((msg) => !msg.typing)
        .map((msg) =>
          msg.role === "me"
            ? { role: "user", text: msg.text, mode: MODE_API[conv.mode] }
            : { role: "assistant", text: msg.text, sources: msg.sources || [] },
        ),
    })),
    currentId: state.activeConv,
  });
}

function persistFavs() {
  saveJson(FAV_KEY, [...state.favs]);
}

function persistIm() {
  saveJson(SAGE_KEY, { priv: state.im.priv });
}

function bookMeta(groupId, name) {
  if (name.includes("家语") || name.includes("集语")) {
    return { cat: "家语", cv: "cv-ink", author: "典籍书库" };
  }
  const meta = CAT_META[groupId] || CAT_META.注疏;
  return { cat: meta.cat, cv: meta.cv, author: CAT_META[groupId]?.en ? "典籍书库" : "典籍书库" };
}

function ingestBooks(categories) {
  const books = [];
  for (const group of categories) {
    for (const name of group.books || []) {
      const meta = bookMeta(group.id, name);
      books.push({
        id: name,
        title: name,
        author: group.desc || meta.author,
        cat: meta.cat,
        cv: meta.cv,
        kw: `${name} ${group.name} ${group.desc || ""}`,
      });
    }
  }
  state.books = books;
}

function route() {
  const { view, param } = parseRoute();
  $$(".view").forEach((el) => el.classList.toggle("on", el.id === `v-${view}`));
  $$("#menu a").forEach((link) =>
    link.classList.toggle("on", link.dataset.nav === view || (view === "read" && link.dataset.nav === "library")),
  );
  $("#menu").classList.remove("open");
  if (view === "home") renderHome();
  if (view === "library") renderLibrary();
  if (view === "read") renderRead(param);
  if (view === "ask") {
    renderAsk();
    focusSoon("#askInput");
  }
  if (view === "sages") renderSages(param);
  if (view === "create") renderCreate();
  if (view === "me") {
    if (param === "login" || param === "reg") state.authTab = param;
    renderMe();
  }
  window.scrollTo(0, 0);
  requestAnimationFrame(observeReveal);
}

function focusSoon(sel) {
  setTimeout(() => $(sel)?.focus(), 260);
}

function ganzhi(year) {
  const stem = "甲乙丙丁戊己庚辛壬癸";
  const branch = "子丑寅卯辰巳午未申酉戌亥";
  return `${stem[(year - 4) % 10]}${branch[(year - 4) % 12]}年`;
}

function todayIndex() {
  const day = new Date();
  const doy = Math.floor((day - new Date(day.getFullYear(), 0, 0)) / 86400000);
  return (doy + state.quoteOffset) % QUOTES.length;
}

function renderToday() {
  const day = new Date();
  const quote = QUOTES[todayIndex()];
  $("#todayGanzhi").textContent = ganzhi(day.getFullYear());
  $("#todayDate").textContent = `${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日 · 星期${"日一二三四五六"[day.getDay()]} · 今日一句`;
  $("#todayQuote").innerHTML = `<b>「</b>${esc(quote.t)}<b>」</b>`;
  $("#todaySrc").textContent = quote.s;
  $("#todayPlain").textContent = quote.p;
}

function renderPicks() {
  const fallback = [
    { id: "论语", t: "论语", a: "春秋 · 孔子及弟子", cv: "cv-classic", p: "二十篇。可逐篇精读，亦可随手向问答发问。" },
    { id: "礼记", t: "礼记", a: "汉 · 戴圣 编", cv: "cv-jade", p: "读《论语》不可不参《礼记》，方知礼之所由。" },
    { id: "史记孔子世家", t: "史记孔子世家", a: "汉 · 司马迁", cv: "cv-cinnabar", p: "太史公为孔子立世家，记其一生行迹。" },
  ];
  const picks = state.books.length
    ? SHELF_ORDER.flatMap((cat) => state.books.filter((book) => book.cat === cat).slice(0, 1)).slice(0, 3)
    : fallback;
  $("#pickGrid").innerHTML = picks
    .map((book) => {
      const title = book.title || book.t;
      const author = book.author || book.a;
      const cover = book.cv;
      const intro = book.p || book.author || "点此进入书库阅读。";
      return `<article class="pick card rv" data-book="${esc(book.id)}">
        <span class="pc ${cover}"><span>${esc(title).replace(/\s|·/g, "")}</span></span>
        <div><b>${esc(title)}</b><em>${esc(author)}</em><p>${esc(intro)}</p></div>
      </article>`;
    })
    .join("");
  $$("#pickGrid .pick").forEach((el) => el.addEventListener("click", () => go("read", el.dataset.book)));
}

function renderHome() {
  renderToday();
  renderPicks();
}

function renderTags() {
  const tags = [...new Set(state.books.flatMap((book) => book.title.match(/[\u4e00-\u9fff]{2,4}/g) || []))].slice(0, 12);
  const row = $("#libTags");
  row.innerHTML =
    `<span class="lead-tag">书目</span>` +
    (tags.length ? tags : ["论语", "礼记", "注疏"]).map((tag) => `<button class="tag" data-tag="${esc(tag)}">${esc(tag)}</button>`).join("");
  $$("#libTags .tag").forEach((button) =>
    button.addEventListener("click", () => {
      $("#libSearch").value = button.dataset.tag;
      state.libQuery = button.dataset.tag;
      $$("#libTags .tag").forEach((item) => item.classList.toggle("on", item === button));
      renderShelf();
    }),
  );
}

function matchBook(book, query) {
  if (!query) return true;
  const hay = `${book.title} ${book.author} ${book.cat} ${book.kw || ""}`;
  return query.split(/\s+/).every((key) => hay.includes(key));
}

function bookCard(book) {
  const on = state.favs.has(book.id);
  const title = (book.title || "").replace(/\s/g, "");
  const coverTitle = title.replace(/[-—–_]/g, "");
  const size = coverTitle.length > 10 ? "long" : coverTitle.length > 6 ? "mid" : "";
  return `<article class="book" data-book="${esc(book.id)}">
    <div class="cover ${book.cv}">
      <button class="star${on ? " on" : ""}" data-fav="${esc(book.id)}" aria-label="收藏 ${esc(book.title)}" title="收藏"><span class="star-mark">★</span></button>
      <span class="cover-frame"></span>
      <span class="cover-title${size ? ` ${size}` : ""}">${esc(coverTitle)}</span>
      <span class="cover-author">${esc((book.author || "").slice(0, 8))}</span>
    </div>
    <div class="book-meta"><b>${esc(book.title)}</b><span>${esc(book.author)}</span></div>
  </article>`;
}

function renderShelf() {
  const query = state.libQuery.trim();
  const root = $("#shelfRoot");
  let html = "";
  let total = 0;
  for (const cat of SHELF_ORDER) {
    const list = state.books.filter((book) => book.cat === cat && matchBook(book, query));
    if (!list.length) continue;
    total += list.length;
    const label = SHELF_LABEL[cat];
    html += `<section class="shelf">
      <div class="shelf-label">${label.label}<small>${label.en}</small></div>
      <div class="shelf-grid">${list.map(bookCard).join("")}</div>
    </section>`;
  }
  if (!total) {
    html = `<div class="shelf-empty">书库中暂未收录与「${esc(query || "当前筛选")}」直接相关的书册<br><span class="note">可换个书名，或到智能问答中检索该主题</span></div>`;
  }
  root.innerHTML = html;
  $$("#shelfRoot [data-fav]").forEach((button) =>
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const id = button.dataset.fav;
      if (state.favs.has(id)) {
        state.favs.delete(id);
        toast("已移出我的书箧");
      } else {
        state.favs.add(id);
        toast("已收进我的书箧");
      }
      persistFavs();
      button.classList.toggle("on");
    }),
  );
  $$("#shelfRoot .book").forEach((el) => el.addEventListener("click", () => go("read", el.dataset.book)));
}

function renderLibrary() {
  renderTags();
  $("#libSearch").value = state.libQuery;
  renderShelf();
}

async function renderRead(name) {
  const bookName = name || state.readBook || state.books[0]?.id || "";
  state.readBook = bookName;
  const book = state.books.find((item) => item.id === bookName);
  $("#readCrumb").textContent = bookName || "阅读";
  $("#readFav").classList.toggle("on", state.favs.has(bookName));
  if (!bookName) {
    $("#readCols").innerHTML = `<div class="rd-title">没有指定书名</div><p class="rd-body">请从书库选择一部典籍。</p>`;
    $("#readPage").textContent = "00 / 00";
    return;
  }
  $("#readCols").innerHTML = `<div class="rd-title">${esc(bookName)}</div><p class="rd-body">正在打开书卷。</p>`;
  try {
    const outline = await request(`/api/book?${new URLSearchParams({ name: bookName })}`);
    state.readOutline = outline;
    if (name !== undefined && name !== "") state.readPage = 0;
    const index = Math.max(0, Math.min(state.readPage, outline.sections.length - 1));
    state.readPage = index;
    await paintReadSection(book, outline, index);
  } catch (error) {
    $("#readCols").innerHTML = `<div class="rd-title">${esc(bookName)}</div><p class="rd-body">${esc(error.message)}</p>`;
    $("#readPage").textContent = "00 / 00";
  }
}

function formatReadingBody(text) {
  let raw = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!raw) return "";
  const numbered = /(?:^|\n)\s*\d+\.\d+\s*/.test(raw);
  let parts;
  if (numbered) {
    parts = raw
      .split(/(?:^|\n)\s*\d+\.\d+\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
  } else {
    parts = raw
      .split(/\n{2,}/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 1) {
      const lines = raw
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length > 1 && lines.every((line) => line.length <= 48)) parts = lines;
    }
  }
  return parts
    .map((part) => {
      const clean = part
        .replace(/^\d+\.\d+\s*/, "")
        .replace(/\n+/g, "")
        .trim();
      return clean ? `<p class="rd-verse">${esc(clean)}</p>` : "";
    })
    .join("");
}

async function paintReadSection(book, outline, index) {
  const section = outline.sections[index];
  $("#readPage").textContent = `${String(index + 1).padStart(2, "0")} / ${String(outline.sections.length).padStart(2, "0")}`;
  try {
    const data = await request(`/api/book/text?${new URLSearchParams({ name: outline.name, index: String(index) })}`);
    const note = data.truncated ? `<p class="rd-note">这一节很长，这里只显示开头。</p>` : "";
    const verses = formatReadingBody(data.text) || `<p class="rd-verse">（本节暂无正文）</p>`;
    $("#readCols").innerHTML = `
      <div class="rd-title">${esc(outline.name)}</div>
      <div class="rd-seal seal-mark">論語</div>
      <div class="rd-meta">${esc(book?.author || outline.layer || "")} · ${esc(data.title)}</div>
      ${verses}${note}`;
  } catch (error) {
    $("#readCols").innerHTML = `
      <div class="rd-title">${esc(outline.name)}</div>
      <div class="rd-meta">${esc(section?.title || "")}</div>
      <p class="rd-verse">${esc(error.message)}</p>`;
  }
  const paper = $("#readPaper");
  requestAnimationFrame(() => {
    paper.scrollLeft = paper.scrollWidth;
  });
}

function readStep(delta) {
  const outline = state.readOutline;
  if (!outline?.sections?.length) return;
  const next = state.readPage + delta;
  if (next < 0) {
    toast("已是全卷之首");
    return;
  }
  if (next > outline.sections.length - 1) {
    toast("已到本卷之末");
    return;
  }
  state.readPage = next;
  const book = state.books.find((item) => item.id === state.readBook);
  paintReadSection(book, outline, next);
}

function askFromReading() {
  const outline = state.readOutline;
  const section = outline?.sections?.[state.readPage];
  state.askMode = "study";
  const conv = newConv("study", `《${state.readBook}》${section?.title || ""} · 求解`);
  state.activeConv = conv.id;
  addMsg("agent", { text: `已翻到《${state.readBook}》${section?.title || ""}。你可以直接问这一篇里的字词、篇章或背景。` }, conv.id);
  persistAsk();
  go("ask");
}
window.askFromReading = askFromReading;

function newConv(mode, title) {
  const conv = { id: `c${Date.now()}${Math.random().toString(16).slice(2, 6)}`, mode, title: title || MODES[mode].defaultConv, msgs: [] };
  state.convs.unshift(conv);
  state.activeConv = conv.id;
  persistAsk();
  return conv;
}

function activeConv() {
  return state.convs.find((conv) => conv.id === state.activeConv) || state.convs[0];
}

function addMsg(role, payload, convId) {
  const conv = state.convs.find((item) => item.id === (convId || state.activeConv));
  if (!conv) return;
  conv.msgs.push(Object.assign({ role }, payload));
  if (state.activeConv === conv.id && $("#v-ask").classList.contains("on")) paintMsgs();
}

function sourcesBlock(items) {
  if (!items?.length) return "";
  return items
    .map(
      (item) =>
        `<details class="cite-block"><summary class="cite">${esc(item.label)}</summary><span>${esc(item.excerpt || "")}</span></details>`,
    )
    .join("");
}

function paintMsgs() {
  const conv = activeConv();
  const body = $("#askBody");
  if (!conv || !conv.msgs.length) {
    body.innerHTML = `<div class="msg"><span class="av">語</span><div class="bub">有什么想问的，尽管说——章句、心事、难处都可以。左侧可切换治学、修心、修身三种模式。答案依典籍检索生成。</div></div>`;
    return;
  }
  body.innerHTML = conv.msgs
    .map((msg) => {
      if (msg.role === "me") return `<div class="msg me"><span class="av">我</span><div class="bub">${richText(msg.text)}</div></div>`;
      if (msg.typing) return `<div class="msg typing"><span class="av">語</span><div class="bub"><i></i><i></i><i></i></div></div>`;
      const bodyHtml = msg.text
        ? msg.streaming
          ? `<div class="stream-text">${esc(msg.text).replace(/\n/g, "<br>")}</div>`
          : richText(msg.text)
        : msg.streaming
          ? `<p class="waiting">正在查阅典籍…</p>`
          : "";
      return `<div class="msg${msg.streaming ? " streaming" : ""}"><span class="av">語</span><div class="bub" data-stream-bub>
        ${bodyHtml}
        ${msg.streaming ? "" : sourcesBlock(msg.sources)}
      </div></div>`;
    })
    .join("");
  body.scrollTop = body.scrollHeight;
}

function updateStreamingBubble(text) {
  const body = $("#askBody");
  const bub = body?.querySelector(".msg.streaming [data-stream-bub]");
  if (!bub) {
    paintMsgs();
    return;
  }
  let stream = bub.querySelector(".stream-text");
  if (!stream) {
    bub.innerHTML = `<div class="stream-text"></div>`;
    stream = bub.querySelector(".stream-text");
  }
  stream.innerHTML = esc(text).replace(/\n/g, "<br>");
  body.scrollTop = body.scrollHeight;
}

function paintConvs() {
  $("#convList").innerHTML = state.convs
    .map((conv) => {
      const last = [...conv.msgs].reverse().find((msg) => msg.text);
      const preview = last ? last.text.slice(0, 16) : "尚无对话";
      return `<div class="conv${conv.id === state.activeConv ? " on" : ""}" data-conv="${esc(conv.id)}">
        <span class="ci">${MODES[conv.mode]?.who[0] || "问"}</span>
        <span class="ct"><b>${esc(conv.title)}</b><em>${esc(preview)}</em></span>
        <span class="cx">${icon("ic-next")}</span>
      </div>`;
    })
    .join("");
  $$("#convList .conv").forEach((el) =>
    el.addEventListener("click", () => {
      const conv = state.convs.find((item) => item.id === el.dataset.conv);
      if (!conv) return;
      state.activeConv = conv.id;
      state.askMode = conv.mode;
      persistAsk();
      paintMode();
      paintConvs();
      paintMsgs();
    }),
  );
}

function paintMode() {
  const mode = MODES[state.askMode];
  $$("#modeSwitch button").forEach((button) => button.classList.toggle("on", button.dataset.mode === state.askMode));
  $("#askWho").textContent = mode.who;
  $("#askDesc").textContent = mode.desc;
  $("#wsFoot").textContent = `当前模式 · ${mode.label}`;
  $("#askChips").innerHTML = mode.chips.map((chip) => `<button data-chip="${esc(chip)}">${esc(chip)}</button>`).join("");
  $$("#askChips button").forEach((button) =>
    button.addEventListener("click", () => {
      $("#askInput").value = button.dataset.chip;
      sendAsk();
    }),
  );
}

async function sendAsk() {
  const input = $("#askInput");
  const text = input.value.trim();
  if (!text || state.askBusy) return;
  let conv = activeConv();
  if (!conv || conv.mode !== state.askMode) conv = newConv(state.askMode);
  if (!conv.msgs.length) conv.title = text.slice(0, 14);
  addMsg("me", { text });
  input.value = "";
  persistAsk();
  paintConvs();
  const holder = { role: "agent", text: "", sources: [], streaming: true };
  conv.msgs.push(holder);
  paintMsgs();
  state.askBusy = true;
  try {
    const response = await fetch("/api/ask/stream", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: text, mode: MODE_API[state.askMode] }),
    });
    if (!response.ok || !response.body) {
      const data = await response.json().catch(() => ({}));
      throw new Error(typeof data.detail === "string" ? data.detail : "请求没有完成");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() || "";
      for (const chunk of chunks) {
        const line = chunk
          .split("\n")
          .map((part) => part.trim())
          .find((part) => part.startsWith("data:"));
        if (!line) continue;
        let data;
        try {
          data = JSON.parse(line.replace(/^data:\s*/, ""));
        } catch {
          continue;
        }
        if (data.type === "meta") {
          holder.sources = data.sources || [];
        } else if (data.type === "delta") {
          holder.text = `${holder.text || ""}${data.text || ""}`;
          updateStreamingBubble(holder.text);
        } else if (data.type === "error") {
          throw new Error(data.detail || "请求没有完成");
        }
      }
    }
    holder.streaming = false;
    if (!holder.text) holder.text = "这一次没有收到回答。";
    persistAsk();
    paintMsgs();
    paintConvs();
  } catch (error) {
    holder.streaming = false;
    holder.text = error instanceof Error ? error.message : "请求没有完成";
    holder.sources = [];
    paintMsgs();
  } finally {
    state.askBusy = false;
  }
}

function renderAsk() {
  if (!state.convs.length) {
    newConv("study");
    state.activeConv = state.convs[0].id;
  }
  paintMode();
  paintConvs();
  paintMsgs();
}

function sageById(id) {
  return state.people.find((sage) => sage.id === id);
}

function enrichSage(card) {
  const extra = SAGE_PROFILES.find((sage) => sage.id === card.id) || {};
  return {
    time: "今日",
    unread: 0,
    ...extra,
    id: card.id,
    name: extra.name || card.name,
    line: card.line,
    bio: extra.bio || card.line || "",
    ping: extra.ping || { q: card.line || "", src: "" },
    greet: extra.greet || card.line || "你先说。",
    last: extra.last || card.line || "",
    av: extra.av || card.name.slice(0, 1),
    short: extra.short || card.name,
    zi: extra.zi || "",
    ke: extra.ke || "德行",
  };
}

function renderContacts() {
  const query = ($("#imSearch").value || "").trim();
  const list = state.people.filter((sage) => !query || sage.name.includes(query) || sage.short?.includes(query));
  let html = `
    <div class="contact${state.im.active === "group" ? " on" : ""}" data-im="group">
      <span class="av grp">門</span>
      <span class="ct"><b>孔门三千</b><em>${esc(state.im.lastGroup || "围坐 · 孔子在座，其余每次不同")}</em></span>
      <span class="cm"><span>刚刚</span><i class="dim">0</i></span>
    </div>
    <div class="im-group-title">同 门 · 共 ${list.length} 人</div>`;
  html += list
    .map(
      (sage) => `
    <div class="contact${state.im.active === sage.id ? " on" : ""}" data-im="${sage.id}">
      <span class="av${sage.id === "kongzi" ? " zi" : ""}">${sage.av}</span>
      <span class="ct"><b>${esc(sage.name)}</b><em>${esc(state.im.last[sage.id] || sage.last)}</em></span>
      <span class="cm"><span>${esc(sage.time || "")}</span><i class="dim">0</i></span>
    </div>`,
    )
    .join("");
  $("#contacts").innerHTML = html;
  $$("#contacts .contact").forEach((el) => el.addEventListener("click", () => openIm(el.dataset.im)));
}

function renderScenarios() {
  $("#scenarios").innerHTML = SCENARIOS.map(
    (item) => `<button data-sc="${item.id}" class="${item.id === state.im.scenario ? "on" : ""}">${item.name}</button>`,
  ).join("");
  $$("#scenarios button").forEach((button) => button.addEventListener("click", () => pushScenario(button.dataset.sc, false)));
}

function openIm(id) {
  state.im.active = id;
  const head = $("#scenarios");
  if (id === "group") {
    $("#imTitle").textContent = "孔门三千";
    $("#imSub").textContent = `${state.people.length} 位成员 · 围坐`;
    renderScenarios();
    if (state.im.msgsOwner !== "group") {
      state.im.msgsOwner = "group";
      state.im.msgs = [];
      paintIm();
      $("#imBody").innerHTML = `<div class="im-note">说一件事，孔子会先开口，其余同门每次不同。也可点上方名场面，回看原文对白。</div>`;
    } else paintIm();
  } else {
    const sage = sageById(id);
    if (!sage) return;
    $("#imTitle").textContent = sage.name;
    $("#imSub").textContent = `${sage.zi || sage.name} · ${sage.id === "kongzi" ? "夫子" : (sage.ke || "孔门弟子")}`;
    head.innerHTML =
      id === "kongzi"
        ? `<button data-say="要不要裸辞">要不要裸辞</button><button data-say="爸妈催婚">爸妈催婚</button><button data-say="总觉得不如别人">总觉得不如别人</button><button data-say="很焦虑，静不下来">很焦虑</button>`
        : "";
    $$("#scenarios button").forEach((button) =>
      button.addEventListener("click", () => {
        $("#imInput").value = button.dataset.say;
        sendIm();
      }),
    );
    if (!state.im.priv[id]) state.im.priv[id] = [{ role: "sage", id, text: sage.greet, src: "" }];
    state.im.msgs = state.im.priv[id];
    state.im.msgsOwner = id;
    paintIm();
  }
  renderJoin(id);
  imComposerState();
  renderContacts();
}

function pushScenario(id, silent) {
  const scene = SCENARIOS.find((item) => item.id === id) || SCENARIOS[0];
  state.im.scenario = id;
  state.im.msgsOwner = "group";
  state.im.msgs = [];
  state.im.lastGroup = scene.name;
  if (!silent) renderScenarios();
  paintIm();
  const body = $("#imBody");
  const note = document.createElement("div");
  note.className = "im-note";
  note.textContent = `${scene.name} · 出自 ${scene.src} · 原文对白回放`;
  body.appendChild(note);
  let index = 0;
  const step = () => {
    if (state.im.msgsOwner !== "group" || index >= scene.lines.length) {
      renderContacts();
      return;
    }
    const line = scene.lines[index++];
    state.im.msgs.push({ role: "sage", id: line.who, text: line.text, src: line.src });
    paintIm();
    body.scrollTop = body.scrollHeight;
    setTimeout(step, 700);
  };
  setTimeout(step, 350);
}

function renderJoin(id) {
  const row = $("#imJoin");
  if (!row) return;
  const list = IM_JOIN[id] || IM_JOIN._;
  row.innerHTML =
    `<span class="im-join-lead">我也说一句</span>` +
    list.map((text) => `<button type="button" data-join="${esc(text)}">${esc(text)}</button>`).join("");
  $$("#imJoin button").forEach((button) =>
    button.addEventListener("click", () => {
      const input = $("#imInput");
      input.value = button.dataset.join;
      imComposerState();
      input.focus();
    }),
  );
}

function imComposerState() {
  const input = $("#imInput");
  if (!input) return;
  const count = input.value.length;
  const counter = $("#imCount");
  if (counter) {
    counter.textContent = `${count} / 300`;
    counter.classList.toggle("warn", count > 255);
  }
  $("#imSend")?.classList.toggle("dim", !input.value.trim());
  input.style.height = "auto";
  input.style.height = `${Math.min(150, Math.max(56, input.scrollHeight))}px`;
}

function paintIm() {
  const body = $("#imBody");
  body.innerHTML = (state.im.msgs || [])
    .map((msg) => {
      if (msg.role === "me") {
        return `<div class="im-msg me"><span class="av">我</span><div class="wrap2"><div class="nm">我</div><div class="bub">${richText(msg.text)}</div></div></div>`;
      }
      if (msg.role === "typing") {
        const sage = sageById(msg.id) || state.people[0];
        return `<div class="im-msg typing"><span class="av${sage.id === "kongzi" ? " zi" : ""}">${sage.av}</span><div class="wrap2"><div class="nm">${esc(sage.name)} 正在输入…</div><div class="bub"><i></i><i></i><i></i></div></div></div>`;
      }
      const sage = sageById(msg.id) || { id: msg.id, name: msg.name || msg.id, av: (msg.name || msg.id).slice(0, 1) };
      return `<div class="im-msg">
        <span class="av${msg.id === "kongzi" || sage.id === "kongzi" ? " zi" : ""}" data-profile="${sage.id}" title="查看资料卡">${sage.av}</span>
        <div class="wrap2">
          <div class="nm">${esc(sage.name)}${msg.src ? ` · <span style="opacity:.75">${esc(msg.src)}</span>` : ""}</div>
          <div class="bub">${richText(msg.text)}${sourcesBlock(msg.sources)}</div>
        </div></div>`;
    })
    .join("");
  $$("#imBody .av[data-profile]").forEach((el) => el.addEventListener("click", () => showProfile(el.dataset.profile)));
  body.scrollTop = body.scrollHeight;
}

function keMark(sage, key) {
  if (!sage) return "—";
  if (sage.id === "kongzi" || sage.ke === "总持") return "师表";
  if (sage.ke === key) return "所属";
  return "—";
}

function showProfile(id) {
  const sage = sageById(id);
  if (!sage) return;
  const fourKe = ["德行", "言语", "政事", "文学"];
  const keTitle =
    sage.id === "kongzi" || sage.ke === "总持"
      ? "四科总持 · 至圣先师"
      : `四科归属 · ${sage.ke || "孔门弟子"}`;
  openModal(`
    <div class="pcard">
      <div class="pcard-top">
        <span class="pav${id === "kongzi" ? " zi" : ""}">${sage.av}</span>
        <div><h3>${esc(sage.name)}</h3>
        <div class="sub">${esc(sage.zi || "")} · ${id === "kongzi" ? "至圣先师" : "孔门弟子"}</div></div>
      </div>
      <p class="bio">${esc(sage.bio || sage.line || "")}</p>
      <div class="ke-caption">${esc(keTitle)}</div>
      <div class="ke-row">
        ${fourKe
          .map((key) => {
            const mark = keMark(sage, key);
            const on = mark === "所属" || mark === "师表";
            return `<div class="ke${on ? " on" : ""}"><b>${key}</b><span>${mark}</span></div>`;
          })
          .join("")}
      </div>
      <div class="quote-block">
        <div class="qh">夫 子 锐 评</div>
        <p>「${esc(sage.ping?.q || sage.line || "")}」</p>
        <span class="src">${esc(sage.ping?.src || "")}</span>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost btn-sm" data-chat="${sage.id}">找他说话</button>
      </div>
    </div>`);
  $("[data-chat]").addEventListener("click", () => {
    closeModal();
    openIm(sage.id);
  });
}

async function sendIm() {
  const input = $("#imInput");
  const text = input.value.trim().slice(0, 300);
  if (!text || state.imBusy) return;
  input.value = "";
  imComposerState();
  const id = state.im.active;
  state.imBusy = true;
  if (id === "group") {
    state.im.msgs.push({ role: "me", text });
    state.im.msgs.push({ role: "typing", id: "kongzi" });
    paintIm();
    try {
      const seated = await post("/api/seat", { query: text }, 20000);
      const speakers = seated.speakers || [];
      const earlier = [];
      for (let i = 0; i < speakers.length; i += 1) {
        if (state.im.msgsOwner !== "group") break;
        const person = speakers[i];
        state.im.msgs = state.im.msgs.filter((msg) => msg.role !== "typing");
        state.im.msgs.push({ role: "typing", id: person.id });
        paintIm();
        const result = await post(
          "/api/talk",
          {
            who: person.id,
            query: text,
            earlier,
          },
          120000,
        );
        if (state.im.msgsOwner !== "group") break;
        state.im.msgs = state.im.msgs.filter((msg) => msg.role !== "typing");
        const spoken = result.turns?.[0];
        const line = {
          role: "sage",
          id: spoken?.id || person.id,
          name: spoken?.name || person.name,
          text: spoken?.text || "",
          sources: [],
        };
        state.im.msgs.push(line);
        earlier.push({ name: line.name, text: line.text });
        state.im.lastGroup = `${line.name}：${(line.text || "").slice(0, 10)}`;
        paintIm();
      }
      renderContacts();
    } catch (error) {
      state.im.msgs = state.im.msgs.filter((msg) => msg.role !== "typing");
      state.im.msgs.push({ role: "sage", id: "kongzi", text: error.message });
      paintIm();
    } finally {
      state.imBusy = false;
    }
    return;
  }
  const sage = sageById(id);
  state.im.msgs.push({ role: "me", text });
  state.im.priv[id] = state.im.msgs;
  persistIm();
  const holder = { role: "typing", id };
  state.im.msgs.push(holder);
  paintIm();
  try {
    const result = await post("/api/talk", { who: id, query: text }, 120000);
    const index = state.im.msgs.indexOf(holder);
    if (index >= 0) state.im.msgs.splice(index, 1);
    const spoken = result.turns?.[0];
    state.im.msgs.push({
      role: "sage",
      id: spoken?.id || id,
      name: spoken?.name || sage?.name,
      text: spoken?.text || "",
      sources: result.sources || [],
    });
    state.im.priv[id] = state.im.msgs;
    persistIm();
    state.im.last[id] = (spoken?.text || "").slice(0, 16);
    paintIm();
    renderContacts();
  } catch (error) {
    const index = state.im.msgs.indexOf(holder);
    if (index >= 0) state.im.msgs.splice(index, 1);
    state.im.msgs.push({ role: "sage", id, text: error.message });
    paintIm();
  } finally {
    state.imBusy = false;
  }
}

function renderSages(param) {
  $("#imSearch").value = "";
  openIm(param && sageById(param) ? param : state.im.active || "group");
}

let curStep = 1;
function renderQuiz() {
  $("#quiz").innerHTML = QUIZ.map(
    (question, qi) => `
    <div class="q">
      <h4><span class="dim">${esc(question.dim)}</span>${esc(question.q)}</h4>
      <div class="opts">
        ${question.opts
          .map(
            (option, oi) =>
              `<button class="opt${state.quizAnswers[qi] === oi ? " on" : ""}" data-q="${qi}" data-o="${oi}">${esc(option.t)}</button>`,
          )
          .join("")}
      </div>
    </div>`,
  ).join("");
  $$("#quiz .opt").forEach((button) =>
    button.addEventListener("click", () => {
      state.quizAnswers[button.dataset.q] = Number(button.dataset.o);
      $$(`#quiz .opt[data-q="${button.dataset.q}"]`).forEach((item) => item.classList.remove("on"));
      button.classList.add("on");
      $("#quizProgress").textContent = `已答 ${Object.keys(state.quizAnswers).length} / ${QUIZ.length}`;
    }),
  );
  $("#quizProgress").textContent = `已答 ${Object.keys(state.quizAnswers).length} / ${QUIZ.length}`;
}

function quizScore() {
  const score = { 温: 0, 良: 0, 恭: 0, 俭: 0, 让: 0 };
  Object.keys(state.quizAnswers).forEach((qi) => {
    const weights = QUIZ[qi].opts[state.quizAnswers[qi]].w;
    Object.keys(weights).forEach((key) => {
      score[key] += weights[key];
    });
  });
  return score;
}

function quizAnswersPayload() {
  return Object.keys(state.quizAnswers).map((qi) => {
    const question = QUIZ[qi];
    const option = question.opts[state.quizAnswers[qi]];
    return { dim: question.dim, q: question.q, a: option.t, w: option.w };
  });
}

function calcPersonaLocal() {
  const score = quizScore();
  const max = Math.max(...WUDE.map((item) => score[item]), 1);
  const top = WUDE.slice().sort((a, b) => score[b] - score[a]);
  const map = PERSONA_MAP[top[0]];
  const second = PERSONA_MAP[top[1]];
  return {
    name: map.name,
    motto: map.motto,
    mottoSrc: map.mottoSrc,
    line: map.line,
    tags: [...new Set([...map.tags, second ? second.tags[0] : ""])].filter(Boolean),
    analysis: `主德「${top[0]}」，次德「${top[1]}」。${map.line}`,
    score,
    top,
    max,
  };
}

function paintPersona() {
  const persona = state.persona;
  if (!persona) return;
  const max = persona.max || Math.max(...WUDE.map((item) => persona.score?.[item] || 0), 1);
  $("#personaCard").innerHTML = `
    <h3>${esc(persona.name)}</h3>
    <div class="ptag">
      <span class="tag">五德画像 · 以「${persona.top[0]}${WUDE_DESC[persona.top[0]] || ""}」为主</span>
      <span class="tag">${esc(persona.line)}</span>
    </div>
    <div class="wude">
      ${WUDE.map(
        (item) =>
          `<div class="w"><div class="bar"><i data-h="${Math.round(((persona.score?.[item] || 0) / max) * 100)}"></i></div><b>${item}</b><span>${WUDE_DESC[item]}</span></div>`,
      ).join("")}
    </div>
    <div class="motto">座右铭 · ${esc(persona.motto)}<span class="note" style="display:block;margin-top:8px">${esc(persona.mottoSrc || "")}</span></div>
    ${persona.analysis ? `<p class="note" style="margin-top:16px;line-height:1.9;letter-spacing:.06em">${esc(persona.analysis)}</p>` : ""}
    <div class="ptag" style="margin-top:18px">
      <span class="note" style="align-self:center">行为标签</span>
      ${(persona.tags || []).map((tag) => `<span class="tag on">${esc(tag)}</span>`).join("")}
    </div>`;
  requestAnimationFrame(() => $$("#personaCard .bar i").forEach((bar) => (bar.style.height = `${bar.dataset.h}%`)));
}

function activeVoice() {
  if (state.voice === "mine") {
    if (!state.presence.clonedVoiceId) {
      throw new Error("请先上传音频并完成声音克隆");
    }
    return state.presence.clonedVoiceId;
  }
  return state.voice || "longxiang";
}

function voiceCatalog() {
  return Array.isArray(state.voices) && state.voices.length ? state.voices : VOICES;
}

function voiceLabel() {
  if (state.voice === "mine" || (state.presence.clonedVoiceId && state.voice === state.presence.clonedVoiceId)) {
    return "我的克隆声线";
  }
  return voiceCatalog().find((voice) => voice.id === state.voice)?.name || "系统音色";
}

const VOICE_SAMPLE = "君子和而不同，小人同而不和。";
let voicePreviewSeq = 0;

function isCloneVoice() {
  return state.voice === "mine" || (state.presence.clonedVoiceId && state.voice === state.presence.clonedVoiceId);
}

function paintVoicePlayBtn() {
  const btn = $("#voicePlay");
  if (!btn) return;
  btn.classList.toggle("hide", !isCloneVoice());
}

async function previewVoice() {
  const seq = ++voicePreviewSeq;
  const audio = $("#voiceAudio");
  const stage = $("#audioName");
  let voice;
  try {
    voice = activeVoice();
  } catch (error) {
    toast(error.message);
    return;
  }
  const cacheKey = isCloneVoice() ? `mine:${state.presence.clonedVoiceId}` : voice;
  const cache = state.presence.voicePreviews || {};
  if (stage) stage.textContent = "正在合成试听…";
  try {
    let url = cache[cacheKey];
    if (!url) {
      const data = await post("/api/presence/voice/preview", { text: VOICE_SAMPLE, voice }, 90000);
      url = data.url;
      state.presence.voicePreviews = { ...cache, [cacheKey]: url };
    }
    if (seq !== voicePreviewSeq) return;
    state.presence.voicePreviewUrl = url;
    if (audio) {
      audio.src = url;
      audio.style.display = "block";
      await audio.play().catch(() => {});
    }
    if (stage) stage.textContent = `试听 · ${VOICE_SAMPLE}`;
  } catch (error) {
    if (seq !== voicePreviewSeq) return;
    toast(error.message || "试听失败");
    if (stage) stage.textContent = error.message || "试听失败";
  }
}

function setProgress(id, pct) {
  const bar = $(id);
  if (bar) bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
}

function paintFigurePreview() {
  const img = $("#figImage");
  const ph = $("#figPlaceholder");
  const url = state.presence.figureUrl || state.presence.photoPreview;
  if (img && ph) {
    if (url) {
      img.src = url;
      img.hidden = false;
      img.style.display = "block";
      ph.hidden = true;
      ph.style.display = "none";
    } else {
      img.removeAttribute("src");
      img.hidden = true;
      img.style.display = "none";
      ph.hidden = false;
      ph.style.display = "";
    }
  }
}

function paintGender() {
  $$("#genderPick .opt").forEach((btn) => {
    btn.classList.toggle("on", btn.dataset.gender === state.presence.gender);
  });
}

function paintVideoPreview() {
  const video = $("#videoPlayer");
  const placeholder = $("#videoPlaceholder");
  const download = $("#downloadBtn");
  if (!video || !placeholder) return;
  if (state.presence.videoUrl) {
    video.src = state.presence.videoUrl;
    video.style.display = "block";
    placeholder.style.display = "none";
    if (download) download.disabled = false;
    $("#videoTitle").textContent = state.persona?.name ? `${state.persona.name} · 诵读短片` : "诵读短视频预览";
    $("#videoSub").textContent = "可预览与下载";
  } else {
    video.removeAttribute("src");
    video.style.display = "none";
    placeholder.style.display = "";
    if (download) download.disabled = true;
  }
}

async function uploadPresence(kind, file) {
  const fd = new FormData();
  fd.append("file", file);
  const path = kind === "photo" ? "/api/presence/upload/photo" : "/api/presence/upload/audio";
  return request(path, { method: "POST", body: fd }, 60000);
}

function setStep(n) {
  const target = Math.max(1, Math.min(5, n));
  if (target >= 3 && !state.persona) {
    toast("请先完成性格测试并生成人设卡");
    return;
  }
  if (target >= 4 && !state.presence.figureUrl) {
    toast("请先生成古风形象");
    return;
  }
  curStep = target;
  for (let i = 1; i <= 5; i++) $("#cp" + i).classList.toggle("hide", i !== curStep);
  $$("#steps .step").forEach((el) => {
    const step = Number(el.dataset.step);
    el.classList.toggle("on", step === curStep);
    el.classList.toggle("done", step < curStep);
  });
  $("#stepHint").textContent = `第 ${["壹", "貳", "參", "肆", "伍"][curStep - 1]} 步 / 共 伍 步`;
  const back = $("#stepBack");
  const next = $("#stepNext");
  if (back) back.disabled = curStep === 1;
  if (next) {
    next.textContent = ["生成人设卡", "下一步 · 形象", "下一步 · 音色", "下一步 · 诵读", "生成短视频"][curStep - 1];
  }
}

function renderVoices() {
  const root = $("#voiceGrid");
  if (!root) return;
  const selected =
    state.voice === state.presence.clonedVoiceId && state.presence.clonedVoiceId ? "mine" : state.voice;
  const groups = [
    { key: "male", title: "男声" },
    { key: "female", title: "女声" },
    { key: "clone", title: "我的声线" },
  ];
  const catalog = voiceCatalog();
  root.innerHTML = groups
    .map((group) => {
      const items = catalog.filter((voice) => (voice.gender || "male") === group.key);
      if (!items.length) return "";
      return `<div class="voice-group"><h3>${group.title}</h3><div class="voice-grid">${items
        .map(
          (voice) => `
        <div class="voice${selected === voice.id ? " on" : ""}" data-voice="${voice.id}">
          <div class="wave${selected === voice.id ? " play" : ""}">${Array.from({ length: 6 }, (_, i) => `<i style="height:${8 + ((i * 7) % 20)}px"></i>`).join("")}</div>
          <div><b>${esc(voice.name)}</b><span>${esc(voice.desc)}${voice.id === "mine" && state.presence.clonedVoiceId ? " · 已克隆" : ""}</span></div>
        </div>`,
        )
        .join("")}</div></div>`;
    })
    .join("");
  $$("#voiceGrid .voice").forEach((el) =>
    el.addEventListener("click", () => {
      const id = el.dataset.voice;
      if (id === "mine" && !state.presence.clonedVoiceId) {
        toast("请先上传音频完成克隆");
        return;
      }
      state.voice = id === "mine" ? "mine" : id;
      $("#voiceName").textContent = voiceLabel();
      renderVoices();
      if (id === "mine") {
        paintVoicePlayBtn();
        toast("克隆声线请点击「生成试听」");
        return;
      }
      previewVoice();
    }),
  );
  $("#voiceName").textContent = voiceLabel();
  paintVoicePlayBtn();
}

function renderCreate() {
  renderQuiz();
  renderVoices();
  paintFigurePreview();
  paintGender();
  paintVideoPreview();
  $("#scriptCount").textContent = `${($("#scriptText").value || "").length} 字`;
  setStep(curStep);
}

function renderMe() {
  const root = $("#meRoot");
  if (!state.logged) {
    root.innerHTML = `
      <div class="card auth rv">
        <div class="tabs" id="authTabs">
          <button class="${state.authTab !== "reg" ? "on" : ""}" data-tab="login">登 录</button>
          <button class="${state.authTab === "reg" ? "on" : ""}" data-tab="reg">注 册</button>
        </div>
        <div id="authBody"></div>
      </div>`;
    paintAuth(state.authTab === "reg" ? "reg" : "login");
    $$("#authTabs button").forEach((button) =>
      button.addEventListener("click", () => {
        state.authTab = button.dataset.tab;
        $$("#authTabs button").forEach((item) => item.classList.toggle("on", item === button));
        paintAuth(button.dataset.tab);
      }),
    );
    requestAnimationFrame(observeReveal);
    return;
  }
  const favBooks = state.books.filter((book) => state.favs.has(book.id));
  const askTurns = state.convs.flatMap((conv) => conv.msgs.filter((msg) => msg.role === "me"));
  root.innerHTML = `
    <div class="card me-head rv">
      <span class="me-av">${esc(state.user.char)}</span>
      <div>
        <h2>${esc(state.user.name)}</h2>
        <div class="note">登录后可继续问答、围坐与读书。收藏仍记在这台浏览器里。</div>
        <div class="mtag">
          <span class="tag on">${esc(state.persona?.name || "尚未生成人设卡")}</span>
          <span class="tag">收藏 ${favBooks.length} 部</span>
        </div>
      </div>
      <div style="margin-left:auto;display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" id="toCreate">生成人设卡</button>
        <button class="btn btn-ghost btn-sm" id="logoutBtn">退出登录</button>
      </div>
    </div>
    <section class="sec-sm">
      <div class="sec-head"><h2>本机记录</h2><span class="en">Local</span><p>问答与收藏</p></div>
      <div class="stat-grid">
        <div class="card stat rv"><b>${askTurns.length}</b><span>问答条数</span><em>治学 / 修心 / 修身</em></div>
        <div class="card stat rv"><b>${favBooks.length}</b><span>书箧收藏</span><em>点星收入</em></div>
        <div class="card stat rv"><b>${state.convs.length}</b><span>问答会话</span><em>留在本机</em></div>
      </div>
    </section>
    <section class="sec-sm">
      <div class="sec-head"><h2>我的收藏</h2><span class="en">Favorites</span></div>
      <div class="fav-grid">
        ${
          favBooks.length
            ? favBooks
                .map(
                  (book) => `
          <article class="fav card rv" data-book="${esc(book.id)}">
            <span class="fc ${book.cv}"><span>${esc(book.title)}</span></span>
            <div><b>${esc(book.title)}</b><p>${esc(book.author)}<br>已收藏 · 点此续读</p></div>
          </article>`,
                )
                .join("")
            : '<p class="note">还没有收藏的典籍。在书库点书册右上角的星标，即可收入书箧。</p>'
        }
      </div>
    </section>
    <section class="sec-sm">
      <div class="sec-head"><h2>最近问答</h2><span class="en">Ask</span></div>
      <div class="card rv" style="padding:30px 34px">
        <div class="timeline">
          ${
            askTurns.length
              ? askTurns
                  .slice(-6)
                  .reverse()
                  .map((msg) => `<div class="tl"><b>${esc(msg.text)}</b><span>智能问答</span></div>`)
                  .join("")
              : `<div class="tl"><b>还没有问过。</b><span>智能问答</span></div>`
          }
        </div>
      </div>
    </section>`;
  $("#toCreate").addEventListener("click", () => go("create"));
  $("#logoutBtn").addEventListener("click", async () => {
    await post("/api/logout", {});
    state.logged = false;
    state.user = { name: "未登录", char: "学" };
    syncUser();
    renderMe();
    toast("已退出登录");
  });
  $$("#meRoot [data-book]").forEach((el) => el.addEventListener("click", () => go("read", el.dataset.book)));
  requestAnimationFrame(observeReveal);
}

function paintAuth(tab) {
  const isLogin = tab !== "reg";
  $("#authBody").innerHTML = `
    <div class="field"><label>名 号</label><input id="auName" autocomplete="username" placeholder="${isLogin ? "请输入用户名" : "取一个研习用的名号"}"></div>
    <div class="field"><label>密 码</label><input id="auPwd" type="password" autocomplete="${isLogin ? "current-password" : "new-password"}" placeholder="请输入密码"></div>
    <p class="auth-error" id="authError"></p>
    <div class="form-actions" style="margin-top:24px">
      <button class="btn btn-seal" id="authGo">${isLogin ? "登 录" : "注 册 并 进 入"}</button>
      <span class="note">接入本站账号，不是演示填写。</span>
    </div>`;
  $("#authGo").addEventListener("click", async () => {
    const name = ($("#auName").value || "").trim();
    const password = $("#auPwd").value;
    const error = $("#authError");
    error.textContent = "";
    if (!name || !password) {
      error.textContent = "请填写名号和密码";
      return;
    }
    $("#authGo").disabled = true;
    try {
      const data = await post(isLogin ? "/api/login" : "/api/register", { username: name, password });
      state.logged = true;
      state.user = { name: data.username.slice(0, 12), char: data.username.slice(0, 1) };
      syncUser();
      renderMe();
      toast(isLogin ? `欢迎回来，${state.user.name}` : "注册成功");
    } catch (err) {
      error.textContent = err.message;
    } finally {
      $("#authGo").disabled = false;
    }
  });
}

function syncUser() {
  $("#navUserName").textContent = state.logged ? state.user.name : "未登录";
  $("#navUserChar").textContent = state.logged ? state.user.char : "学";
}

window.addEventListener("popstate", route);
$("#burger").addEventListener("click", () => $("#menu").classList.toggle("open"));
document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link || link.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const url = new URL(link.href, location.origin);
  if (url.origin !== location.origin) return;
  const known = ["/", "/ask", "/library", "/book", "/sages", "/presence", "/me", "/login", "/register"];
  const path = url.pathname.replace(/\/$/, "") || "/";
  if (!known.includes(path) && !path.startsWith("/static")) return;
  if (path.startsWith("/static") || path.startsWith("/api")) return;
  event.preventDefault();
  history.pushState({}, "", path + url.search);
  route();
});

$("#quoteRefresh").addEventListener("click", () => {
  state.quoteOffset++;
  renderToday();
  toast("已另取一句");
});
$("#quoteCopy").addEventListener("click", () => {
  const quote = QUOTES[todayIndex()];
  const text = `${quote.t}　—— ${quote.s}`;
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => toast("已抄录到剪贴板")).catch(() => toast(text));
  else toast(text);
});

$("#libSearchBtn").addEventListener("click", () => {
  state.libQuery = $("#libSearch").value.trim();
  $$("#libTags .tag").forEach((item) => item.classList.remove("on"));
  renderShelf();
});
$("#libSearch").addEventListener("input", (event) => {
  state.libQuery = event.target.value.trim();
  renderShelf();
});
$("#libSearch").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    state.libQuery = event.target.value.trim();
    renderShelf();
  }
});

$("#readPrev").addEventListener("click", () => readStep(-1));
$("#readNext").addEventListener("click", () => readStep(1));
$("#readFav").addEventListener("click", () => {
  const id = state.readBook;
  if (!id) return;
  const on = !state.favs.has(id);
  if (on) state.favs.add(id);
  else state.favs.delete(id);
  persistFavs();
  $("#readFav").classList.toggle("on", on);
  toast(on ? "已收藏本篇" : "已取消收藏");
});
document.querySelector("[onclick=\"go('home')\"]")?.addEventListener("click", (event) => {
  event.preventDefault();
  go("home");
});

$("#modeSwitch").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-mode]");
  if (!button) return;
  state.askMode = button.dataset.mode;
  const exist = state.convs.find((conv) => conv.mode === state.askMode);
  state.activeConv = exist ? exist.id : newConv(state.askMode).id;
  persistAsk();
  paintMode();
  paintConvs();
  paintMsgs();
});
$("#newConv").addEventListener("click", () => {
  newConv(state.askMode);
  paintConvs();
  paintMsgs();
  $("#askInput").focus();
});
$("#newConv2").addEventListener("click", () => {
  newConv(state.askMode);
  paintConvs();
  paintMsgs();
  $("#askInput").focus();
});
$("#clearChat").addEventListener("click", () => {
  const conv = activeConv();
  if (!conv) return;
  conv.msgs = [];
  conv.title = MODES[conv.mode].defaultConv;
  persistAsk();
  paintConvs();
  paintMsgs();
  toast("已清空当前会话");
});
$("#askSend").addEventListener("click", sendAsk);
$("#askInput").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendAsk();
  }
});

$("#imSearch").addEventListener("input", renderContacts);
$("#imSend").addEventListener("click", sendIm);
$("#imInput").addEventListener("input", imComposerState);
$("#imInput").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendIm();
  }
});
imComposerState();
renderJoin("group");

$("#steps").addEventListener("click", (event) => {
  const el = event.target.closest(".step");
  if (el) setStep(Number(el.dataset.step));
});
$$(".create-panel").forEach((panel) =>
  panel.addEventListener("click", (event) => {
    const button = event.target.closest("[data-goto]");
    if (button) setStep(Number(button.dataset.goto));
  }),
);
$("#quizSubmit").addEventListener("click", async () => {
  const miss = QUIZ.length - Object.keys(state.quizAnswers).length;
  if (miss > 0) {
    toast(`还有 ${miss} 题未作答`);
    return;
  }
  const btn = $("#quizSubmit");
  btn.disabled = true;
  const local = calcPersonaLocal();
  state.persona = local;
  paintPersona();
  setStep(2);
  toast("正在由 AI 细化人设分析…");
  try {
    const data = await post(
      "/api/presence/persona",
      { answers: quizAnswersPayload(), score: quizScore() },
      60000,
    );
    if (data.persona) {
      state.persona = {
        ...local,
        ...data.persona,
        score: data.persona.score || local.score,
        top: data.persona.top || local.top,
        max: data.persona.max || local.max,
      };
      paintPersona();
      toast(`已生成人设卡：${state.persona.name}`);
    }
  } catch (error) {
    toast(error.message || "AI 分析暂不可用，已使用本地画像");
  } finally {
    btn.disabled = false;
  }
});
$("#quizReset").addEventListener("click", () => {
  state.quizAnswers = {};
  renderQuiz();
});
$("#retakeQuiz").addEventListener("click", () => setStep(1));

$("#photoUpload").addEventListener("click", () => $("#photoFile").click());
$("#photoUpload").addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    $("#photoFile").click();
  }
});
$("#photoFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  $("#photoName").textContent = `上传中 · ${file.name}`;
  $("#figStage").textContent = "正在上传照片…";
  setProgress("#figProgress", 18);
  try {
    if (state.presence.photoPreview) URL.revokeObjectURL(state.presence.photoPreview);
    state.presence.photoPreview = URL.createObjectURL(file);
    state.presence.figureId = "";
    state.presence.figureUrl = "";
    paintFigurePreview();
    const data = await uploadPresence("photo", file);
    state.presence.photoId = data.id;
    $("#photoName").textContent = `已上传 · ${data.name || file.name}`;
    $("#figStage").textContent = "请选择形象性别后生成古风形象";
    setProgress("#figProgress", 40);
    toast("照片上传成功");
  } catch (error) {
    $("#photoName").textContent = "上传失败，请重试";
    $("#figStage").textContent = error.message || "上传失败";
    setProgress("#figProgress", 0);
    toast(error.message || "照片上传失败");
  }
});

$("#genderPick")?.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-gender]");
  if (!btn) return;
  state.presence.gender = btn.dataset.gender;
  paintGender();
});

$("#genFigure").addEventListener("click", async () => {
  if (!state.presence.photoId) {
    toast("请先上传个人照片");
    return;
  }
  if (!state.persona) {
    toast("请先完成性格测试生成人设卡");
    return;
  }
  if (!state.presence.gender) {
    toast("请先选择男性或女性形象");
    return;
  }
  const btn = $("#genFigure");
  btn.disabled = true;
  $("#figStage").textContent = "正在按五官与性别提示词生成古风形象…";
  setProgress("#figProgress", 55);
  try {
    const virtue = state.persona.top?.[0] || "温";
    const data = await post(
      "/api/presence/figure",
      { photo_id: state.presence.photoId, virtue, gender: state.presence.gender },
      180000,
    );
    state.presence.figureId = data.id;
    state.presence.figureUrl = data.url;
    paintFigurePreview();
    setProgress("#figProgress", 100);
    $("#figStage").textContent = `古风形象已生成 · 可进入下一步`;
    toast("古风形象已生成");
  } catch (error) {
    setProgress("#figProgress", 40);
    $("#figStage").textContent = error.message || "生成失败";
    toast(error.message || "古风形象生成失败");
  } finally {
    btn.disabled = false;
  }
});

$("#audioUpload").addEventListener("click", () => $("#audioFile").click());
$("#audioUpload").addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    $("#audioFile").click();
  }
});
$("#audioFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  $("#audioName").textContent = `上传中 · ${file.name}`;
  try {
    const uploaded = await uploadPresence("audio", file);
    state.presence.audioId = uploaded.id;
    $("#audioName").textContent = `已上传 · ${uploaded.name || file.name}，正在克隆…`;
    toast("音频已上传，开始克隆音色…");
    const cloned = await post("/api/presence/voice/clone", { audio_id: uploaded.id }, 120000);
    state.presence.clonedVoiceId = cloned.voice_id;
    state.voice = "mine";
    $("#audioName").textContent = "克隆完成 · 已选中「我的克隆声线」";
    $("#voiceName").textContent = voiceLabel();
    renderVoices();
    toast("音色克隆成功，可点击「生成试听」");
  } catch (error) {
    $("#audioName").textContent = error.message || "克隆失败";
    toast(error.message || "音色克隆失败");
  }
});

$("#voicePlay").addEventListener("click", async () => {
  if (!isCloneVoice()) return;
  const btn = $("#voicePlay");
  btn.disabled = true;
  try {
    await previewVoice();
  } finally {
    btn.disabled = false;
  }
});

$("#scriptText").addEventListener("input", (event) => {
  $("#scriptCount").textContent = `${event.target.value.length} 字`;
});
$("#scriptDemo").addEventListener("click", () => {
  $("#scriptText").value =
    "读《论语·里仁》至「君子欲讷于言而敏于行」，忽然明白少说一句的好处。近来事多心烦，总想先把打算讲给别人听，讲完力气就散了。此后不如把话按下来，把手上的事做完一件，再说一件。";
  $("#scriptCount").textContent = `${$("#scriptText").value.length} 字`;
});
$("#scriptAi").addEventListener("click", async () => {
  if (!state.persona) {
    toast("请先完成性格测试");
    return;
  }
  const btn = $("#scriptAi");
  btn.disabled = true;
  try {
    const data = await post("/api/presence/script", { persona: state.persona }, 60000);
    $("#scriptText").value = data.text || "";
    $("#scriptCount").textContent = `${($("#scriptText").value || "").length} 字`;
    toast("已按人设生成文案");
  } catch (error) {
    toast(error.message || "文案生成失败");
  } finally {
    btn.disabled = false;
  }
});

$("#genVideo").addEventListener("click", async () => {
  const text = ($("#scriptText").value || "").trim();
  if (!text) {
    toast("请先填写诵读文字");
    return;
  }
  if (!state.presence.figureId && !state.presence.photoId) {
    toast("请先上传照片或生成古风形象");
    return;
  }
  let voice;
  try {
    voice = activeVoice();
  } catch (error) {
    toast(error.message);
    return;
  }
  const btn = $("#genVideo");
  btn.disabled = true;
  $("#videoStage").textContent = "任务已提交，正在合成语音…";
  setProgress("#videoProgress", 8);
  const tick = setInterval(() => {
    const bar = $("#videoProgress");
    const cur = Number.parseFloat(bar?.style.width || "8");
    if (cur < 90) setProgress("#videoProgress", cur + 1.2);
  }, 2500);
  try {
    const started = await post(
      "/api/presence/video",
      {
        text,
        voice,
        image_id: state.presence.figureId || "",
        photo_id: state.presence.figureId ? "" : state.presence.photoId || "",
      },
      20000,
    );
    const jobId = started.job_id;
    if (!jobId) throw new Error("没有拿到视频任务编号");
    let job = started;
    const deadline = Date.now() + 12 * 60 * 1000;
    while (job.status === "running" || job.status === "pending") {
      if (Date.now() > deadline) throw new Error("生成时间较长，可稍后再试一次");
      $("#videoStage").textContent = job.message || "正在生成诵读短视频…";
      await new Promise((resolve) => setTimeout(resolve, 2500));
      job = await request(`/api/presence/video/${jobId}`, {}, 15000);
    }
    if (job.status !== "succeeded" || !job.video_url) {
      throw new Error(job.detail || job.message || "短视频生成失败");
    }
    state.presence.videoUrl = job.video_url;
    paintVideoPreview();
    setProgress("#videoProgress", 100);
    $("#videoStage").textContent = "成片已生成，可预览或下载";
    toast("诵读短视频已生成");
  } catch (error) {
    setProgress("#videoProgress", 0);
    $("#videoStage").textContent = error.message || "生成失败";
    toast(error.message || "短视频生成失败");
  } finally {
    clearInterval(tick);
    btn.disabled = false;
  }
});

$("#downloadBtn").addEventListener("click", () => {
  if (!state.presence.videoUrl) {
    toast("还没有可下载的成片");
    return;
  }
  const a = document.createElement("a");
  a.href = state.presence.videoUrl;
  a.download = `风骨诵读_${Date.now()}.mp4`;
  a.target = "_blank";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
});
$("#stepBack").addEventListener("click", () => setStep(curStep - 1));
$("#stepNext").addEventListener("click", () => {
  if (curStep === 1) {
    $("#quizSubmit").click();
    return;
  }
  if (curStep === 5) {
    $("#genVideo").click();
    return;
  }
  if (curStep === 2 && !state.persona) {
    toast("请先完成性格测试并生成人设卡");
    return;
  }
  if (curStep === 3 && !state.presence.figureUrl) {
    toast("请先生成古风形象");
    return;
  }
  setStep(curStep + 1);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
  if (!$("#v-read").classList.contains("on")) return;
  const tag = (event.target.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (event.key === "ArrowLeft") readStep(1);
  if (event.key === "ArrowRight") readStep(-1);
});

const askFromBtn = document.querySelector("#readAsk, [onclick*='askFromReading']");
if (typeof window.askFromReading !== "function") window.askFromReading = askFromReading;
if (askFromBtn) askFromBtn.addEventListener("click", askFromReading);

$("#footNote").textContent = "读典籍 · 问疑惑 · 听群言 · 立风骨";

async function boot() {
  try {
    const me = await request("/api/me", {}, 8000);
    if (me?.username) {
      state.logged = true;
      state.user = { name: me.username.slice(0, 12), char: me.username.slice(0, 1) };
    }
  } catch {
    state.logged = false;
  }
  syncUser();
  try {
    const data = await request("/api/books");
    ingestBooks(data.categories || []);
  } catch {
    ingestBooks([]);
  }
  try {
    const data = await request("/api/sages");
    if (data.sages?.length) state.people = data.sages.map(enrichSage);
  } catch {
    state.people = SAGE_PROFILES.slice();
  }
  try {
    const data = await request("/api/presence/voices");
    if (data.voices?.length) state.voices = data.voices;
  } catch {
    state.voices = VOICES.slice();
  }
  route();
}

boot();
