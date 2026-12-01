/* ==========================================================================
   國立臺北科技大學 雀兒輕音社 (@ntut_ciao)
   115學年度 社團評鑑展示網頁 - Editorial Scrapbook UI + 逐張簡報切換邏輯
   ========================================================================== */

(function () {
  const D = window.EVAL_DATA;
  let currentTab = "overview";
  let currentSlideIdx = 0;
  let activitiesDrawerOpen = false;
  let activityFilter = "all";
  let evalDrawerOpen = false;
  let currentGalleryKey = "midterm";
  let overviewFilter = "all";
  let ledgerFilter = "all";
  let ledgerKeyword = "";
  let equipFilter = "all";
  let equipKeyword = "";

  /* ---------- Helpers ---------- */
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function statusBadge(status, customText) {
    if (status === "ready") {
      return `<span class="status-badge status-ready">✓ ${esc(customText || "已備齊")}</span>`;
    }
    if (status === "partial") {
      return `<span class="status-badge status-partial">◐ ${esc(customText || "部分齊全／含待補")}</span>`;
    }
    if (status === "waived") {
      return `<span class="status-badge status-waived">— ${esc(customText || "無此活動類型（已放棄）")}</span>`;
    }
    return `<span class="status-badge status-missing">! ${esc(customText || "待補件 (Placeholder)")}</span>`;
  }

  function fileButtons(file) {
    const encodedPath = encodeURI(file.path);
    const isPdf = file.type === "pdf";
    const isImage = file.type === "image";
    const isVideo = file.type === "video";
    const isTxt = file.type === "txt";
    const isMissing = file.status === "missing";

    const btns = [];
    if (isPdf) {
      btns.push(
        `<button class="btn ${isMissing ? "btn-placeholder" : "btn-primary"}" data-action="preview-pdf" data-path="${esc(encodedPath)}" data-title="${esc(file.name)}" data-missing="${isMissing ? "1" : "0"}">${isMissing ? "預覽佔位檔" : "預覽 PDF"}</button>`
      );
      btns.push(
        `<a class="btn btn-outline" href="${esc(encodedPath)}" target="_blank" rel="noopener">新分頁開啟</a>`
      );
    } else if (isImage) {
      btns.push(
        `<button class="btn btn-primary" data-action="preview-image" data-path="${esc(encodedPath)}" data-title="${esc(file.name)}">放大檢視</button>`
      );
    } else if (isVideo) {
      btns.push(
        `<button class="btn btn-warm" data-action="jump-gallery" data-gallery="freshmanCamp">前往影片播放</button>`
      );
    } else if (isTxt) {
      btns.push(
        `<a class="btn btn-outline" href="${esc(encodedPath)}" target="_blank" rel="noopener">檢視文字清單</a>`
      );
    } else {
      btns.push(
        `<a class="btn btn-warm" href="${esc(encodedPath)}" download>下載原檔 (${esc(file.type.toUpperCase())})</a>`
      );
    }
    return btns.join("");
  }

  /* ---------- Sticky Menu & Fullscreen Overlay ---------- */
  const stickyMenuBtn = document.getElementById("stickyMenuBtn");
  const menuOverlay = document.getElementById("fullscreenMenuOverlay");
  const closeMenuBtn = document.getElementById("closeMenuOverlayBtn");
  const editorialHero = document.getElementById("editorialHero");

  function syncStickyMenuVisibility() {
    if (!stickyMenuBtn) return;
    const pastHero = window.scrollY > 220 || currentTab !== "overview";
    stickyMenuBtn.classList.toggle("is-visible", pastHero);
  }

  function setMenuOverlayOpen(isOpen) {
    if (!menuOverlay) return;
    menuOverlay.classList.toggle("open", isOpen);
    menuOverlay.setAttribute("aria-hidden", String(!isOpen));
    if (stickyMenuBtn) stickyMenuBtn.setAttribute("aria-expanded", String(isOpen));
  }

  if (stickyMenuBtn) stickyMenuBtn.addEventListener("click", () => setMenuOverlayOpen(true));
  if (closeMenuBtn) closeMenuBtn.addEventListener("click", () => setMenuOverlayOpen(false));
  window.addEventListener("scroll", syncStickyMenuVisibility, { passive: true });

  /* ---------- Modal Previewer ---------- */
  const modalBackdrop = document.getElementById("previewModal");
  const modalBox = document.getElementById("modalBox");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalActions = document.getElementById("modalActions");

  function openPdfModal(path, title, isMissing) {
    modalBox.classList.remove("image-mode");
    modalTitle.textContent = title;
    modalActions.innerHTML = `<a class="btn btn-outline" href="${path}" target="_blank" rel="noopener">新分頁開啟</a>
      <a class="btn btn-primary" href="${path}" download>下載 PDF</a>
      <button class="btn btn-warm" id="modalCloseBtn">關閉</button>`;

    const banner = isMissing
      ? `<div class="modal-placeholder-banner">
           <strong>📌 此為「待補件」佔位檔案：</strong>待您備妥正式 PDF 後，請直接以相同檔名覆蓋 <code>${decodeURI(path)}</code>，本頁面即可自動顯示正式文件。
         </div>`
      : "";

    modalBody.innerHTML = `${banner}<iframe src="${path}" title="${esc(title)}"></iframe>`;
    modalBackdrop.classList.add("open");
    document.getElementById("modalCloseBtn").onclick = closeModal;
  }

  function openImageModal(path, title) {
    modalBox.classList.add("image-mode");
    modalTitle.textContent = title;
    modalActions.innerHTML = `<a class="btn btn-outline" href="${path}" target="_blank" rel="noopener">開啟原圖</a>
      <button class="btn btn-warm" id="modalCloseBtn">關閉</button>`;
    modalBody.innerHTML = `<img class="lightbox-img" src="${path}" alt="${esc(title)}" />`;
    modalBackdrop.classList.add("open");
    document.getElementById("modalCloseBtn").onclick = closeModal;
  }

  function closeModal() {
    modalBackdrop.classList.remove("open");
    modalBody.innerHTML = "";
  }

  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  /* ---------- Slide-by-Slide Switcher ---------- */
  function goToSlide(nextIdx) {
    const slides = D.presentationSlides || [];
    if (!slides.length) return;
    const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
    currentSlideIdx = clamped;
    const item = slides[clamped];

    const imgEl = document.getElementById("activeSlideImg");
    const counterEl = document.getElementById("slideCounterBadge");
    const titleEl = document.getElementById("activeSlideTitle");
    const prevBtns = document.querySelectorAll('[data-action="prev-slide"]');
    const nextBtns = document.querySelectorAll('[data-action="next-slide"]');
    const dotBtns = document.querySelectorAll("[data-slide-idx]");

    if (imgEl) {
      imgEl.classList.add("is-switching");
      imgEl.src = encodeURI(item.src);
      imgEl.alt = `第 ${item.page} 頁：${item.title}`;
      imgEl.onload = () => imgEl.classList.remove("is-switching");
      setTimeout(() => imgEl.classList.remove("is-switching"), 220);
    }
    if (counterEl) {
      const pStr = String(item.page).padStart(2, "0");
      const tStr = String(slides.length).padStart(2, "0");
      counterEl.textContent = `SLIDE ${pStr} / ${tStr}`;
    }
    if (titleEl) titleEl.textContent = item.title;

    prevBtns.forEach((b) => { b.disabled = clamped === 0; });
    nextBtns.forEach((b) => { b.disabled = clamped === slides.length - 1; });
    dotBtns.forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.slideIdx) === clamped);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (modalBackdrop.classList.contains("open")) closeModal();
      if (menuOverlay && menuOverlay.classList.contains("open")) setMenuOverlayOpen(false);
      return;
    }
    if (currentTab === "overview" && !modalBackdrop.classList.contains("open")) {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowRight") goToSlide(currentSlideIdx + 1);
      if (e.key === "ArrowLeft") goToSlide(currentSlideIdx - 1);
    }
  });

  /* ---------- Homepage Activities Drawer & Eval Drawer Toggles ---------- */
  function syncActivitiesDrawerUI() {
    const wrap = document.getElementById("homepageActivitiesDrawer");
    const btn = document.getElementById("toggleActivitiesBtn");
    if (wrap) wrap.classList.toggle("is-collapsed", !activitiesDrawerOpen);
    if (btn) {
      btn.setAttribute("aria-expanded", String(activitiesDrawerOpen));
      btn.textContent = activitiesDrawerOpen
        ? "📁 收合各活動資料與結案佐證"
        : `📂 顯示各活動資料與結案佐證（${D.activities.length} 項）`;
    }
  }

  function syncEvalDrawerUI() {
    const detailsEl = document.getElementById("overviewExtraDetails");
    const overviewBtn = document.getElementById("toggleOverviewDetailsBtn");
    if (detailsEl) detailsEl.classList.toggle("is-collapsed", !evalDrawerOpen);
    if (overviewBtn) {
      overviewBtn.setAttribute("aria-expanded", String(evalDrawerOpen));
      overviewBtn.textContent = evalDrawerOpen
        ? "📁 收合完整評鑑項目總覽"
        : "🏛️ 展開完整評鑑項目與 27 指標總覽";
    }
  }

  function setActivitiesDrawerOpen(nextOpen, scrollToDrawer) {
    activitiesDrawerOpen = Boolean(nextOpen);
    syncActivitiesDrawerUI();
    if (activitiesDrawerOpen && scrollToDrawer) {
      const el = document.getElementById("homepageActivitiesDrawer");
      if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  }

  function setEvalDrawerOpen(nextOpen, scrollToDetails) {
    evalDrawerOpen = Boolean(nextOpen);
    syncEvalDrawerUI();
    if (evalDrawerOpen && scrollToDetails) {
      const el = document.getElementById("overviewExtraDetails");
      if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  }

  function switchTab(tabId, indicatorCode) {
    if (!tabId) return;
    currentTab = tabId;
    setMenuOverlayOpen(false);
    if (editorialHero) {
      editorialHero.classList.toggle("is-compact", tabId !== "overview");
    }
    document.querySelectorAll(".nav-tab[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `panel-${tabId}`);
    });
    syncStickyMenuVisibility();
    if (indicatorCode) {
      setTimeout(() => {
        const el = document.getElementById(`ind-${indicatorCode}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ---------- Extra Embedded Widgets ---------- */
  function renderWidget(key) {
    if (!key) return "";

    if (key === "officersTable") {
      const rows = D.officers
        .map(
          (o) => `<tr>
            <td><strong>${esc(o.role)}</strong></td>
            <td>${esc(o.name)}</td>
            <td>${esc(o.dept)}</td>
            <td>${esc(o.studentId)}</td>
            <td>${esc(o.phone)}</td>
            <td>${esc(o.email)}</td>
          </tr>`
        )
        .join("");
      return `
        <div class="sub-panel">
          <h4>115 學年度核心幹部名冊（源自《115幹部資料.pdf》）</h4>
          <div class="table-wrap">
            <table class="sketch-table">
              <thead><tr><th>職稱</th><th>姓名</th><th>系級</th><th>學號</th><th>聯絡電話</th><th>電子郵件</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>`;
    }

    if (key === "activitySummaryMini") {
      const rows = D.activities
        .map(
          (a) => `<tr>
            <td>${a.order}</td>
            <td><strong>${esc(a.listName)}</strong></td>
            <td>${esc(a.fullTitle)}</td>
            <td>${esc(a.date)}</td>
            <td>${statusBadge(a.status, a.statusLabel)}</td>
          </tr>`
        )
        .join("");
      return `
        <div class="sub-panel">
          <h4>
            <span>《活動名單.txt》11 項社團活動執行彙總</span>
            <button class="btn btn-primary" data-action="switch-tab" data-tab="planning">查看完整活動卡片 ➔</button>
          </h4>
          <div class="table-wrap">
            <table class="sketch-table">
              <thead><tr><th>#</th><th>名單名稱</th><th>活動全稱</th><th>時間</th><th>佐證狀態</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>`;
    }

    if (key === "financeScreenshots") {
      const cards = D.financeScreenshots
        .map(
          (s) => `
          <div class="equip-card">
            <img src="${encodeURI(s.img)}" alt="${esc(s.label)}" data-action="preview-image" data-path="${encodeURI(s.img)}" data-title="${esc(s.label)}" />
            <div class="equip-name">${esc(s.label)}</div>
          </div>`
        )
        .join("");
      return `
        <div class="sub-panel">
          <h4>本屆電子化社團財務系統導覽截圖（點擊圖片可放大檢視）</h4>
          <div class="equip-grid">${cards}</div>
        </div>`;
    }

    if (key === "financeRules") {
      return `
        <div class="sub-panel">
          <h4>《財務管理辦法》與電子化作業流程精華</h4>
          <div class="evidence-grid">
            <div class="evidence-item">
              <div class="evidence-name">📜 財務管理辦法（共七章 23 條）</div>
              <p class="evidence-desc">
                • 經費核銷：活動結束後一週內核銷，添購後一週內填單申請，提出後一週請領。<br>
                • 公告機制：每月月底整合支出明細公告，學期末與學年末公告完整收支報表。<br>
                • 退費標準：上學期期中考前退社退 1/2 社費；期末考前退社退 1/3 社費。
              </p>
            </div>
            <div class="evidence-item">
              <div class="evidence-name">💻 電子化請款與入帳流程</div>
              <p class="evidence-desc">
                • 請款流程：於財務系統填寫請款表單 → 審核通過後由財務撥款（未通過則通知補件）。<br>
                • 入帳流程：於財務系統填寫入帳表單 → 財務約定款項點交時間 → 完成點交後入帳。
              </p>
            </div>
          </div>
        </div>`;
    }

    if (key === "passbookPhoto") {
      const passbookUrl = encodeURI("assets/02_資源管理/財務系統與存摺圖片/image6.jpg");
      return `
        <div class="sub-panel">
          <h4>社團郵局存摺與社團印鑑實拍佐證</h4>
          <div style="display:flex; flex-wrap:wrap; gap:18px; align-items:center;">
            <img src="${passbookUrl}"
                 alt="社團存摺與印鑑"
                 style="width:280px; max-width:100%; border:1px solid var(--border-hairline); cursor:zoom-in;"
                 data-action="preview-image"
                 data-path="${passbookUrl}"
                 data-title="社團郵局存摺與大小章印鑑實拍" />
            <div style="flex:1; min-width:240px;">
              <p style="margin:0 0 8px;"><strong>專戶與保管制度：</strong></p>
              <p style="margin:0; font-size:0.9rem; color:var(--ink-muted);">
                依組織章程第二十四條、第二十一條與財務管理辦法規定，社團設有獨立郵局非私人專戶，帳本與社團大章由專責幹部保管，並於每月月底及學期／學年末定期整合公告收支明細。
              </p>
            </div>
          </div>
        </div>`;
    }

    if (key === "ledgerTable") {
      const f = D.financeSummary;
      return `
        <div class="sub-panel" id="ledgerPanel">
          <h4>
            <span>115-1 財務收支報表總表（${esc(f.period)}｜共 ${f.txCount} 筆交易）</span>
          </h4>
          <div class="kpi-grid" style="margin-bottom:14px;">
            <div class="kpi-card amber"><div class="kpi-label">期初現金 / 戶頭</div><div class="kpi-value" style="font-size:1.35rem;">$${f.openCash.toLocaleString()} / $${f.openBank.toLocaleString()}</div></div>
            <div class="kpi-card sage"><div class="kpi-label">期間總收入</div><div class="kpi-value" style="font-size:1.35rem; color:var(--accent-green);">+$${f.totalIn.toLocaleString()}</div></div>
            <div class="kpi-card peach"><div class="kpi-label">期間總支出</div><div class="kpi-value" style="font-size:1.35rem; color:#b8421b;">-$${f.totalOut.toLocaleString()}</div></div>
            <div class="kpi-card sky"><div class="kpi-label">期末現金 / 戶頭</div><div class="kpi-value" style="font-size:1.35rem;">$${f.closeCash.toLocaleString()} / $${f.closeBank.toLocaleString()}</div></div>
          </div>
          <div class="filter-row">
            <button class="filter-pill active" data-ledger-filter="all">全部 (${D.financeEntries.length})</button>
            <button class="filter-pill" data-ledger-filter="收入">僅看收入</button>
            <button class="filter-pill" data-ledger-filter="支出">僅看支出</button>
            <input type="text" id="ledgerSearchInput" placeholder="搜尋款項名稱或分類..." style="padding:6px 12px; border:1px solid var(--border-hairline); font-size:0.82rem;" />
          </div>
          <div class="table-wrap" style="max-height:420px; overflow-y:auto;">
            <table class="sketch-table">
              <thead><tr><th>記帳日期</th><th>類型</th><th>款項名稱</th><th>分類</th><th>金額</th><th>現金餘額</th><th>戶頭餘額</th></tr></thead>
              <tbody id="ledgerTbody"></tbody>
            </table>
          </div>
        </div>`;
    }

    if (key === "equipmentCatalog") {
      return `
        <div class="sub-panel" id="equipPanel">
          <h4>
            <span>器材管理辦法與 51 項含圖財產清冊（更新日期：2026/11/18）</span>
          </h4>
          <p style="margin:0 0 12px; font-size:0.88rem; color:var(--ink-muted);">
            《器材管理辦法》共 10 條：音響與樂器不開放社外租借；校內租借需填契約書及抵押證件，校外租借另收押金 500 元；平時使用除濕機維持樂器乾燥。以下完整載列 51 項（共 55 個細分品項）社產與實拍照片：
          </p>
          <div class="filter-row">
            <button class="filter-pill active" data-equip-filter="all">全部器材 (${D.equipmentList.length})</button>
            <button class="filter-pill" data-equip-filter="rentable">可租借項目</button>
            <button class="filter-pill" data-equip-filter="no-rent">不外借 / 社內專用</button>
            <input type="text" id="equipSearchInput" placeholder="搜尋器材名稱（如：烏克、口琴、PA）..." style="padding:6px 12px; border:1px solid var(--border-hairline); font-size:0.82rem; width:240px;" />
          </div>
          <div class="equip-grid" id="equipGrid"></div>
        </div>`;
    }

    if (key === "surveyCharts") {
      const cards = D.surveyReports
        .map(
          (sr) => `
          <div class="survey-card">
            <strong style="font-size:0.92rem; display:block; margin-bottom:10px;">${esc(sr.title)}</strong>
            ${sr.bars
              .map(
                (b) => `
              <div class="bar-row">
                <div class="bar-label"><span>${esc(b.label)}</span><strong>${esc(b.valueText)}</strong></div>
                <div class="bar-track"><div class="bar-fill" style="width:${b.pct}%"></div></div>
              </div>`
              )
              .join("")}
            ${sr.note ? `<p style="font-size:0.82rem;color:#52504c;margin-top:10px;padding-top:8px;border-top:1px dashed #d8d2c7;line-height:1.5;">${esc(sr.note)}</p>` : ""}
          </div>`
        )
        .join("");
      return `
        <div class="sub-panel">
          <h4>各活動暨社課問卷回饋量化成果一覽</h4>
          <div class="survey-grid">${cards}</div>
        </div>`;
    }

    return "";
  }

  function refreshLedgerRows() {
    const tbody = document.getElementById("ledgerTbody");
    if (!tbody) return;
    const kw = ledgerKeyword.trim().toLowerCase();
    const filtered = D.financeEntries.filter((e) => {
      if (ledgerFilter !== "all" && e.type !== ledgerFilter) return false;
      if (kw && !(e.item.toLowerCase().includes(kw) || e.cat.toLowerCase().includes(kw) || e.date.includes(kw))) return false;
      return true;
    });
    tbody.innerHTML = filtered
      .map(
        (e) => `<tr>
          <td>${esc(e.date)}</td>
          <td><span class="${e.type === "收入" ? "amt-in" : "amt-out"}">${esc(e.type)}</span></td>
          <td>${esc(e.item)}</td>
          <td>${esc(e.cat)}</td>
          <td class="${e.type === "收入" ? "amt-in" : "amt-out"}">${e.type === "收入" ? "+" : "-"}$${e.amt.toLocaleString()}</td>
          <td>$${e.cashBal.toLocaleString()}</td>
          <td>$${e.bankBal.toLocaleString()}</td>
        </tr>`
      )
      .join("");
  }

  function refreshEquipGrid() {
    const grid = document.getElementById("equipGrid");
    if (!grid) return;
    const kw = equipKeyword.trim().toLowerCase();
    const filtered = D.equipmentList.filter((item) => {
      const isRentable = item.rent.includes("/天");
      if (equipFilter === "rentable" && !isRentable) return false;
      if (equipFilter === "no-rent" && isRentable) return false;
      if (kw && !item.name.toLowerCase().includes(kw) && !item.no.toLowerCase().includes(kw)) return false;
      return true;
    });
    grid.innerHTML = filtered
      .map(
        (item) => `
        <div class="equip-card">
          <img src="${encodeURI(item.img)}" alt="${esc(item.name)}" data-action="preview-image" data-path="${encodeURI(item.img)}" data-title="#${esc(item.no)} ${esc(item.name)}" />
          <div class="equip-name">#${esc(item.no)} ${esc(item.name)}</div>
          <div class="equip-meta">
            <span>數量：<strong>${esc(item.qty)}</strong></span>
            <span>租金：<strong>${esc(item.rent)}</strong></span>
          </div>
        </div>`
      )
      .join("");
  }

  /* ---------- Render Homepage Activity Journal Cards ---------- */
  function buildJournalCardsHtml() {
    const filtered = D.activities.filter((a) => activityFilter === "all" || a.status === activityFilter);
    return filtered
      .map((a) => {
        const mediaHtml = a.thumb
          ? `<div class="journal-photo-wrap" data-action="preview-image" data-path="${encodeURI(a.thumb)}" data-title="${esc(a.fullTitle)}">
               <img src="${encodeURI(a.thumb)}" alt="${esc(a.listName)}" loading="lazy" />
             </div>`
          : `<div class="journal-photo-placeholder">
               <strong>${a.status === "missing" ? "待補件佔位檔案" : "請查閱書面／帳冊佐證"}</strong>
               <span style="margin-top:4px;">#${a.order} ${esc(a.listName)}</span>
             </div>`;
        const isMissing = a.status === "missing";
        const galleryBtn = a.galleryKey
          ? `<button class="btn btn-warm" data-action="jump-gallery" data-gallery="${esc(a.galleryKey)}">現場照片／影片</button>`
          : "";
        const secBtn = a.secondaryReportPath
          ? `<button class="btn btn-outline" data-action="preview-pdf" data-path="${encodeURI(a.secondaryReportPath)}" data-title="${esc(a.listName)} 美宣報告" data-missing="0">美宣報告</button>`
          : "";
        const extraDlBtns = (a.extraDownloads || [])
          .map((d) => `<a class="btn btn-outline" href="${encodeURI(d.path)}" download>${esc(d.label)}</a>`)
          .join("");

        const reportBtn = a.reportPath
          ? `<button class="btn ${a.status === "ready" ? "btn-primary" : "btn-placeholder"}"
                      data-action="preview-pdf"
                      data-path="${encodeURI(a.reportPath)}"
                      data-title="${esc(a.fullTitle)}"
                      data-missing="${a.status === "ready" ? "0" : "1"}">
                ${a.status === "ready" ? "預覽結案書 PDF" : "預覽待補佔位檔"}
              </button>`
          : "";

        return `
          <article class="journal-card ${isMissing ? "is-missing" : ""}">
            <div>
              ${mediaHtml}
              <div class="journal-meta-line" style="margin-top:12px;">
                <span>#${String(a.order).padStart(2, "0")} · ${esc(a.listName)}</span>
                ${statusBadge(a.status, a.statusLabel)}
              </div>
              <h4>${esc(a.fullTitle)}</h4>
              <p class="journal-meta-line" style="margin:0 0 8px;">📅 ${esc(a.date)} ｜ 📍 ${esc(a.location)}</p>
              <p class="journal-excerpt">${esc(a.summary)}</p>
            </div>
            <div class="journal-card-foot">
              ${reportBtn}
              ${secBtn}
              ${extraDlBtns}
              ${galleryBtn}
            </div>
          </article>`;
      })
      .join("");
  }

  function refreshHomepageJournal() {
    const grid = document.getElementById("homepageJournalGrid");
    if (grid) grid.innerHTML = buildJournalCardsHtml();
  }

  /* ---------- Render Overview (Slide-by-Slide Binder + Activity Drawer + Rubric Drawer) ---------- */
  function renderOverview() {
    const container = document.getElementById("panel-overview");
    const slides = D.presentationSlides || [];
    const curSlide = slides[currentSlideIdx] || { page: 1, title: "115 年度社團成果簡報", src: "" };
    const introDoc = D.planRequiredDocs.find((d) => d.id === "plan-01") || D.planRequiredDocs[1];
    const slidesDoc = D.planRequiredDocs.find((d) => d.id === "plan-02") || D.planRequiredDocs[2];
    const detailedDoc = D.planRequiredDocs.find((d) => d.id === "plan-03") || slidesDoc;
    const slidesUrl = encodeURI(slidesDoc.path);
    const detailedUrl = encodeURI(detailedDoc.path);
    const introUrl = introDoc ? encodeURI(introDoc.path) : "";

    const allIndicators = D.sections.flatMap((s) => s.indicators.map((ind) => ({ ...ind, secId: s.id, secLabel: s.tabLabel, weight: s.weight })));
    const readyCount = allIndicators.filter((i) => i.status === "ready").length;
    const partialCount = allIndicators.filter((i) => i.status === "partial").length;
    const missingCount = allIndicators.filter((i) => i.status === "missing").length;
    const waivedCount = allIndicators.filter((i) => i.status === "waived").length;
    const galleryVals = Object.values(D.galleries || {});
    const totalPhotos = galleryVals.reduce((sum, g) => sum + (g.photos ? g.photos.length : 0), 0);
    const totalVideos = galleryVals.reduce((sum, g) => sum + (g.videos ? g.videos.length : 0), 0);
    const readyActCount = D.activities.filter((a) => a.status === "ready").length;
    const readyReportCount = D.activities.filter((a) => a.status === "ready" && a.reportPath).length;

    const slideDotsHtml = slides
      .map(
        (sl, idx) => `<button class="slide-dot-btn ${idx === currentSlideIdx ? "active" : ""}" type="button" data-action="go-slide" data-slide-idx="${idx}" title="${esc(sl.title)}">${String(sl.page).padStart(2, "0")}</button>`
      )
      .join("");

    const planDocsHtml = D.planRequiredDocs
      .map(
        (f) => `
        <div class="evidence-item ${f.status === "missing" ? "placeholder-box" : ""}">
          <div>
            <div class="evidence-name">${statusBadge(f.status)} ${esc(f.title)}</div>
            <p class="evidence-desc">${esc(f.desc)}</p>
          </div>
          <div class="evidence-actions">${fileButtons({ ...f, name: f.title })}</div>
        </div>`
      )
      .join("");

    const filteredInds = allIndicators.filter((i) => overviewFilter === "all" || i.status === overviewFilter);
    const matrixRows = filteredInds
      .map(
        (ind) => `
        <tr>
          <td><strong>${esc(ind.secLabel)}</strong><br><small style="color:var(--ink-light);">${esc(ind.weight)}</small></td>
          <td><span class="indicator-code">${esc(ind.code)}</span></td>
          <td>${esc(ind.title)}</td>
          <td>${statusBadge(ind.status, ind.statusLabel)}</td>
          <td><button class="btn btn-outline" data-action="jump-indicator" data-tab="${esc(ind.secId)}" data-code="${esc(ind.code)}">前往指標 ➔</button></td>
        </tr>`
      )
      .join("");

    const quickCategoryCards = [
      { id: "org", icon: "🏛️", title: "一、組織運作", sub: "配分 20%｜章程、社大會、年度計畫、幹訓" },
      { id: "resource", icon: "💼", title: "二、資源管理", sub: "配分 20%｜電子財務帳冊、51 項器材清冊" },
      { id: "planning", icon: "🎵", title: "三、規劃與執行", sub: "配分 25%｜11 項活動、社課與美宣報告" },
      { id: "performance", icon: "✨", title: "四、績效與特色", sub: "配分 35%｜12/4 五社聖誕、問卷成效" },
      { id: "gallery", icon: "📸", title: "影像與花絮藝廊", sub: `${totalPhotos} 張精選現場照片 ＋ ${totalVideos} 支宣傳影片` }
    ]
      .map(
        (c) => `
        <button class="quick-cat-btn" type="button" data-action="switch-tab" data-tab="${c.id}">
          <strong>${c.icon} ${esc(c.title)}</strong>
          <span>${esc(c.sub)}</span>
        </button>`
      )
      .join("");

    container.innerHTML = `
      <!-- Band 1 (#F7F5EE Cream): 手繪鳥兒塗鴉 + 森林綠箭頭 + 四孔銀環活頁簡報切換台 -->
      <section class="band band-cream" id="slidesBand">
        <div class="band-inner">
          <div class="editorial-sec-head">
            <!-- 手繪麻雀與音符黑色墨線插畫 SVG -->
            <svg class="doodle-icon" width="76" height="58" viewBox="0 0 80 60" fill="none" aria-hidden="true">
              <path d="M18 40C18 28 28 20 40 20C48 20 55 25 56 33C57 42 50 50 37 51C24 52 18 46 18 40Z" stroke="#262523" stroke-width="2.4" stroke-linecap="round"/>
              <path d="M25 35C29 30 37 31 41 37" stroke="#262523" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M18 37L9 31L13 41Z" stroke="#262523" stroke-width="2.2" stroke-linejoin="round"/>
              <circle cx="47" cy="28" r="2.2" fill="#262523"/>
              <path d="M56 30L63 32.5L56 35" stroke="#262523" stroke-width="2.2" stroke-linejoin="round"/>
              <path d="M33 51V57M42 50V57" stroke="#262523" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M62 11V21M62 11L71 8.5V18" stroke="#262523" stroke-width="2.2" stroke-linecap="round"/>
              <circle cx="59.5" cy="21" r="2.6" fill="#262523"/>
            </svg>
            <h2>115 年度社團成果介紹簡報（15 頁規定版）</h2>
            <p class="mono-lead">首頁展示符合評鑑規範之 ${slides.length} 頁精選簡報；另備完整 25 頁詳細版置於最上方供隨時開啟或下載</p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:10px 0 4px;">
              <a class="btn btn-primary" href="presentation_templates.html" target="_blank">📑 線上瀏覽 25 頁完整版簡報</a>
              <button class="btn btn-outline" type="button" data-action="preview-pdf" data-path="${detailedUrl}" data-title="${esc(detailedDoc.title)}" data-missing="0">🔍 預覽 25 頁完整版 PDF</button>
              <a class="btn btn-warm" href="${encodeURI('assets/00_評鑑計畫與另備資料/04_115年度社團完整成果簡報_詳細版.pptx')}" download>⬇ 下載 25 頁完整版 PPTX</a>
            </div>
            <!-- 森林綠手繪下指彎曲箭頭 -->
            <svg class="green-arrow-svg" width="38" height="44" viewBox="0 0 40 46" fill="none" aria-hidden="true">
              <path d="M20 4C18 16 22 28 20 39M20 39L12 31M20 39L28 31" stroke="#245940" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>

          <div class="binder-wrapper">
            <div class="binder-rings" aria-hidden="true">
              <span class="binder-ring"></span><span class="binder-ring"></span><span class="binder-ring"></span><span class="binder-ring"></span>
            </div>
            <div class="binder-card" id="slideDeckFullscreenWrap">
              <div class="slide-Deck-bar">
                <div class="slide-meta-left">
                  <span class="mono-counter" id="slideCounterBadge">SLIDE ${String(curSlide.page).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}</span>
                  <h3 class="slide-current-title" id="activeSlideTitle">${esc(curSlide.title)}</h3>
                </div>
                <div class="slide-toolbar-actions">
                  <button class="btn btn-outline" type="button" data-action="prev-slide" ${currentSlideIdx === 0 ? "disabled" : ""}>◀ 上一張</button>
                  <button class="btn btn-primary" type="button" data-action="next-slide" ${currentSlideIdx === slides.length - 1 ? "disabled" : ""}>下一張 ▶</button>
                  <button class="btn btn-outline" type="button" data-action="fullscreen-presentation">⛶ 全螢幕簡報</button>
                  <button class="btn btn-outline" type="button" data-action="preview-pdf" data-path="${slidesUrl}" data-title="${esc(slidesDoc.title)}" data-missing="0">📄 15頁規定版 PDF</button>
                  <a class="btn btn-warm" href="${slidesUrl}" download>⬇ 下載 15 頁版</a>
                </div>
              </div>

              <div class="slide-stage">
                <button class="slide-nav-overlay slide-nav-prev" type="button" data-action="prev-slide" aria-label="上一張簡報" ${currentSlideIdx === 0 ? "disabled" : ""}>‹</button>
                <img class="slide-stage-img" id="activeSlideImg" src="${encodeURI(curSlide.src)}" alt="第 ${curSlide.page} 頁：${esc(curSlide.title)}" />
                <button class="slide-nav-overlay slide-nav-next" type="button" data-action="next-slide" aria-label="下一張簡報" ${currentSlideIdx === slides.length - 1 ? "disabled" : ""}>›</button>
              </div>

              <div class="slide-controls-foot">
                <div class="slide-page-dots" role="tablist" aria-label="簡報頁碼選擇">
                  ${slideDotsHtml}
                </div>
                <span class="slide-hint-mono">快捷鍵：鍵盤 ← / → 切換頁面</span>
              </div>
            </div>
          </div>

          <div class="editorial-sec-head" style="margin:42px auto 18px;">
            <h2>115 年度社團簡介（2,000 字內正式公文版・共 2 頁）</h2>
            <p class="mono-lead">依《實施計畫》第八條第(八)-1 項規定製作，點擊頁面可放大檢視，或直接預覽／下載可選取文字 PDF</p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:10px 0 4px;">
              <button class="btn btn-primary" type="button" data-action="preview-pdf" data-path="${introUrl}" data-title="${esc(introDoc ? introDoc.title : '115年度社團簡介（2,000字內 PDF）')}" data-missing="0">📄 預覽社團簡介 PDF</button>
              <a class="btn btn-warm" href="${introUrl}" download>⬇ 下載社團簡介 PDF</a>
            </div>
          </div>

          <div class="binder-wrapper">
            <div class="slide-stage-card" style="padding:18px;">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px;align-items:start;">
                <figure style="margin:0;border:1px solid #d9d4c7;background:#fff;padding:8px;text-align:center;">
                  <img src="${encodeURI('assets/00_評鑑計畫與另備資料/slides/intro_01.jpg')}" alt="115年度社團簡介 第1頁" style="width:100%;height:auto;display:block;cursor:zoom-in;" data-action="preview-image" data-path="${encodeURI('assets/00_評鑑計畫與另備資料/slides/intro_01.jpg')}" data-title="115 年度社團簡介（第 1 頁／共 2 頁）" />
                  <figcaption style="margin-top:6px;font-family:var(--font-mono);font-size:0.8rem;color:var(--ink-muted);">第 1 頁 / 共 2 頁（點擊放大）</figcaption>
                </figure>
                <figure style="margin:0;border:1px solid #d9d4c7;background:#fff;padding:8px;text-align:center;">
                  <img src="${encodeURI('assets/00_評鑑計畫與另備資料/slides/intro_02.jpg')}" alt="115年度社團簡介 第2頁" style="width:100%;height:auto;display:block;cursor:zoom-in;" data-action="preview-image" data-path="${encodeURI('assets/00_評鑑計畫與另備資料/slides/intro_02.jpg')}" data-title="115 年度社團簡介（第 2 頁／共 2 頁）" />
                  <figcaption style="margin-top:6px;font-family:var(--font-mono);font-size:0.8rem;color:var(--ink-muted);">第 2 頁 / 共 2 頁（點擊放大）</figcaption>
                </figure>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Band 2 (#EBE8DE Warm Stone): 簡報下方 珊瑚橘四孔活頁資料按鈕卡 -->
      <section class="band band-stone" id="activitiesBarBand">
        <div class="band-inner">
          <div class="editorial-sec-head" style="margin-bottom:26px;">
            <!-- 手繪烏克麗麗墨線小插畫 -->
            <svg class="doodle-icon" width="66" height="58" viewBox="0 0 68 60" fill="none" aria-hidden="true">
              <path d="M48 10L56 18L44 30C47 36 45 45 38 50C31 55 21 53 16 46C11 39 14 29 22 26C27 24 32 25 36 27L48 10Z" stroke="#262523" stroke-width="2.4" stroke-linejoin="round"/>
              <circle cx="29" cy="39" r="5" stroke="#262523" stroke-width="2"/>
              <path d="M46 13L53 20" stroke="#262523" stroke-width="2"/>
            </svg>
            <h2>各項活動資料與評鑑佐證</h2>
            <p class="mono-lead">點擊下方按鈕即可於主頁展開《活動名單.txt》11 項活動結案書與照片，或檢視全部 27 項評鑑指標</p>
          </div>

          <div class="binder-wrapper">
            <div class="binder-rings" aria-hidden="true">
              <span class="binder-ring"></span><span class="binder-ring"></span><span class="binder-ring"></span><span class="binder-ring"></span>
            </div>
            <div class="binder-card coral-binder">
              <div class="coral-action-grid">
                <div class="coral-action-copy">
                  <h3>📂 需要查閱活動資料與詳細佐證文件嗎？</h3>
                  <p>完整收錄 11 項年度活動結案書、實拍照片影片、115 年度社團簡介（2,000 字內），以及四大面向 27 項評鑑細項檔案。</p>
                </div>
                <div class="coral-action-btns">
                  <button class="ed-btn ed-btn-green" id="toggleActivitiesBtn" type="button" data-action="toggle-activities" aria-expanded="${activitiesDrawerOpen}">
                    ${activitiesDrawerOpen ? "📁 收合各活動資料與結案佐證" : `📂 顯示各活動資料與結案佐證（${D.activities.length} 項）`}
                  </button>
                  <button class="ed-btn ed-btn-cream" id="toggleOverviewDetailsBtn" type="button" data-action="toggle-eval-mode" aria-expanded="${evalDrawerOpen}">
                    ${evalDrawerOpen ? "📁 收合完整評鑑項目總覽" : "🏛️ 展開完整評鑑項目與 27 指標總覽"}
                  </button>
                  ${introDoc ? `<button class="ed-btn ed-btn-white" type="button" data-action="preview-pdf" data-path="${introUrl}" data-title="${esc(introDoc.title)}" data-missing="0">📄 社團簡介 PDF</button>` : ""}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Band 3 (#F7F5EE Cream): 按下按鈕後展開之「各活動資料與結案紀錄」(Fresh from Our Journal 3 欄卡片) -->
      <section class="band band-cream activities-drawer-wrap ${activitiesDrawerOpen ? "" : "is-collapsed"}" id="homepageActivitiesDrawer">
        <!-- 左側手繪珊瑚橘麥克筆塗鴉裝飾 -->
        <svg class="coral-scribble-bg" viewBox="0 0 420 220" fill="none" aria-hidden="true">
          <path d="M-20 80C40 40 90 120 140 60C185 10 225 140 270 85C315 30 350 110 390 65" stroke="#F76E48" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" opacity="0.22"/>
          <path d="M-10 145C60 115 110 175 180 125C240 80 285 180 340 130" stroke="#F76E48" stroke-width="18" stroke-linecap="round" opacity="0.16"/>
        </svg>
        <div class="band-inner">
          <div class="editorial-sec-head" style="margin-bottom:20px;">
            <h2>115 年度社團活動紀錄手札</h2>
            <p class="mono-lead">嚴格依據《活動名單.txt》彙整，每張卡片皆可直接開啟結案書 PDF、美宣報告與活動影像</p>
          </div>
          <div class="journal-grid" id="homepageJournalGrid">
            ${buildJournalCardsHtml()}
          </div>
        </div>
      </section>

      <!-- Band 4 (#EBE8DE Warm Stone): 按下按鈕後展開之「完整評鑑項目與 27 指標總表」 -->
      <section class="band band-stone overview-details-wrap ${evalDrawerOpen ? "" : "is-collapsed"}" id="overviewExtraDetails">
        <div class="band-inner">
          <div class="quick-category-strip">
            ${quickCategoryCards}
          </div>

          <div class="kpi-grid">
            <div class="kpi-card sky">
              <div class="kpi-label">評分標準四大項目總指標</div>
              <div class="kpi-value">${allIndicators.length} 項</div>
              <div class="kpi-sub">共通性 40%（13項）＋ 活動績效 60%（14項）</div>
            </div>
            <div class="kpi-card sage">
              <div class="kpi-label">完全備齊指標</div>
              <div class="kpi-value">${readyCount} 項</div>
              <div class="kpi-sub">部分齊全含待補：${partialCount} 項${waivedCount ? ` ｜ 無此類／放棄：${waivedCount} 項` : ""}</div>
            </div>
            <div class="kpi-card peach">
              <div class="kpi-label">待補件（Placeholder）指標</div>
              <div class="kpi-value">${missingCount} 項</div>
              <div class="kpi-sub">全專案剩餘 ${D.missingChecklist.length} 份待補佔位檔待替換</div>
            </div>
            <div class="kpi-card amber">
              <div class="kpi-label">《活動名單.txt》年度活動</div>
              <div class="kpi-value">${D.activities.length} 項</div>
              <div class="kpi-sub">已收錄 ${readyReportCount} 份企劃/結案書（${readyActCount} 項活動齊全）、${totalPhotos} 張精選照片與 ${totalVideos} 支影片</div>
            </div>
          </div>

          <div class="indicator-card" style="margin-bottom:24px;">
            <div class="indicator-header">
              <div class="indicator-title-wrap">
                <span class="indicator-code">計畫第八條(八)</span>
                <h3 class="indicator-title">實施計畫規定之依據文件與另備 PDF 資料</h3>
              </div>
              ${D.planRequiredDocs.some((d) => d.status === "missing")
                ? `<span class="status-badge status-partial">◐ 含另備 PDF 佔位檔</span>`
                : `<span class="status-badge status-ready">✓ 實施計畫及兩份另備 PDF 已備齊</span>`}
            </div>
            <p class="indicator-summary">
              依計畫第八條規定：現場僅能以筆電或平板（至多 2 臺）數位呈現評鑑資料，並須另備妥「社團簡介（不超過 2,000 字）」及「社團相關概要與成果介紹（10 至 15 頁簡報）」兩份 PDF 檔。
            </p>
            <div class="evidence-grid">${planDocsHtml}</div>
          </div>

          <div class="indicator-card">
            <div class="indicator-header">
              <div class="indicator-title-wrap">
                <span class="indicator-code">全指標總覽</span>
                <h3 class="indicator-title">115 年度學生社團評鑑評分標準表（27 項指標檢核對照）</h3>
              </div>
            </div>
            <div class="filter-row" id="overviewFilterRow">
              <button class="filter-pill ${overviewFilter === "all" ? "active" : ""}" data-ov-filter="all">全部指標 (${allIndicators.length})</button>
              <button class="filter-pill ${overviewFilter === "ready" ? "active" : ""}" data-ov-filter="ready">✓ 已備齊 (${readyCount})</button>
              <button class="filter-pill ${overviewFilter === "partial" ? "active" : ""}" data-ov-filter="partial">◐ 部分齊全 (${partialCount})</button>
              <button class="filter-pill ${overviewFilter === "missing" ? "active" : ""}" data-ov-filter="missing">! 待補件 (${missingCount})</button>
              ${waivedCount ? `<button class="filter-pill ${overviewFilter === "waived" ? "active" : ""}" data-ov-filter="waived">— 已放棄 (${waivedCount})</button>` : ""}
            </div>
            <div class="table-wrap">
              <table class="sketch-table">
                <thead><tr><th>評鑑類別 / 配分</th><th>編號</th><th>評分重點項目</th><th>佐證狀態</th><th>快速檢視</th></tr></thead>
                <tbody>${matrixRows}</tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    `;

    syncActivitiesDrawerUI();
    syncEvalDrawerUI();
  }

  /* ---------- Render Evaluation Sections ---------- */
  function renderSection(sec) {
    const container = document.getElementById(`panel-${sec.id}`);
    let activitiesBanner = "";

    if (sec.id === "planning") {
      const actCards = D.activities
        .map((a) => {
          const mediaHtml = a.thumb
            ? `<img class="activity-thumb" src="${encodeURI(a.thumb)}" alt="${esc(a.listName)}" data-action="preview-image" data-path="${encodeURI(a.thumb)}" data-title="${esc(a.fullTitle)}" />`
            : `<div class="activity-thumb-placeholder">
                 <span>${a.status === "missing" ? "📌 待補件佔位中" : "📄 請參閱文字／結案書"}</span>
                 <small style="font-weight:400; margin-top:4px;">${esc(a.listName)}</small>
               </div>`;
          const isMissing = a.status === "missing";
          const galleryBtn = a.galleryKey
            ? `<button class="btn btn-warm" data-action="jump-gallery" data-gallery="${esc(a.galleryKey)}">現場照片／影片</button>`
            : "";
          const secBtn = a.secondaryReportPath
            ? `<button class="btn btn-outline" data-action="preview-pdf" data-path="${encodeURI(a.secondaryReportPath)}" data-title="${esc(a.listName)} 佐證報告書" data-missing="0">美宣佐證報告</button>`
            : "";
          const extraDlBtns = (a.extraDownloads || [])
            .map((d) => `<a class="btn btn-outline" href="${encodeURI(d.path)}" download>${esc(d.label)}</a>`)
            .join("");

          const reportBtn = a.reportPath
            ? `<button class="btn ${a.status === "ready" ? "btn-primary" : "btn-placeholder"}"
                        data-action="preview-pdf"
                        data-path="${encodeURI(a.reportPath)}"
                        data-title="${esc(a.fullTitle)}"
                        data-missing="${a.status === "ready" ? "0" : "1"}">
                  ${a.status === "ready" ? "預覽結案書 PDF" : "預覽待補佔位檔"}
                </button>`
            : "";

          return `
            <div class="activity-card ${isMissing ? "missing-card" : ""}">
              ${mediaHtml}
              <div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
                  <span class="indicator-code">#${a.order} ${esc(a.listName)}</span>
                  ${statusBadge(a.status, a.statusLabel)}
                </div>
                <h4 style="margin:0 0 6px; font-family:var(--font-display); font-size:1rem;">${esc(a.fullTitle)}</h4>
                <p style="margin:0 0 4px; font-size:0.8rem; color:var(--ink-light);">📅 ${esc(a.date)} ｜ 📍 ${esc(a.location)}</p>
                <p style="margin:0; font-size:0.84rem; color:var(--ink-muted);">${esc(a.summary)}</p>
              </div>
              <div class="evidence-actions">
                ${reportBtn}
                ${secBtn}
                ${extraDlBtns}
                ${galleryBtn}
              </div>
            </div>`;
        })
        .join("");

      const readyActs = D.activities.filter((a) => a.status === "ready").length;
      const partialActs = D.activities.filter((a) => a.status === "partial").length;
      const missingActs = D.activities.filter((a) => a.status === "missing").length;

      activitiesBanner = `
        <div class="indicator-card" style="margin-bottom:24px;">
          <div class="indicator-header">
            <div class="indicator-title-wrap">
              <span class="indicator-code">活動名單唯一性</span>
              <h3 class="indicator-title">115 年度社團活動紀錄總覽（嚴格依據《活動名單.txt》共 ${D.activities.length} 項）</h3>
            </div>
            <span class="status-badge status-partial">${readyActs} 項完整齊全 ＋ ${partialActs} 項部分佐證 ＋ ${missingActs} 項待補</span>
          </div>
          <div class="activity-grid">${actCards}</div>
        </div>`;
    }

    const indicatorsHtml = sec.indicators
      .map((ind) => {
        const cls = ind.status === "ready" ? "is-ready" : ind.status === "partial" ? "is-partial" : ind.status === "waived" ? "is-waived" : "has-missing";
        const filesHtml = ind.files
          .map(
            (f) => `
            <div class="evidence-item ${f.status === "missing" ? "placeholder-box" : ""}">
              <div>
                <div class="evidence-name">${statusBadge(f.status)} ${esc(f.name)}</div>
                <p class="evidence-desc">${esc(f.desc)}</p>
              </div>
              <div class="evidence-actions">${fileButtons(f)}</div>
            </div>`
          )
          .join("");

        return `
          <div class="indicator-card ${cls}" id="ind-${esc(ind.code)}">
            <div class="indicator-header">
              <div class="indicator-title-wrap">
                <span class="indicator-code">${esc(ind.code)}</span>
                <h3 class="indicator-title">${esc(ind.title)}</h3>
              </div>
              ${statusBadge(ind.status, ind.statusLabel)}
            </div>
            <p class="indicator-summary">${esc(ind.summary)}</p>
            ${filesHtml ? `<div class="evidence-grid">${filesHtml}</div>` : ""}
            ${renderWidget(ind.extraWidget)}
          </div>`;
      })
      .join("");

    container.innerHTML = `
      <div class="section-hero">
        <h2>${esc(sec.tabLabel)} <span class="status-badge status-ready">${esc(sec.group)}｜配分 ${esc(sec.weight)}</span></h2>
        <p>${esc(sec.intro)}</p>
      </div>
      ${activitiesBanner}
      <div class="indicator-list">${indicatorsHtml}</div>
    `;

    if (sec.id === "resource") {
      refreshLedgerRows();
      refreshEquipGrid();
    }
  }

  /* ---------- Render Gallery ---------- */
  function renderGallery() {
    const container = document.getElementById("panel-gallery");
    const keys = Object.keys(D.galleries);
    const activeAlbum = D.galleries[currentGalleryKey];

    const albumBtns = keys
      .map(
        (k) => `<button class="filter-pill ${k === currentGalleryKey ? "active" : ""}" data-gallery-key="${esc(k)}">${esc(D.galleries[k].title.split("（")[0])}</button>`
      )
      .join("");

    const videosHtml = activeAlbum.videos.length
      ? `<div class="video-grid">
          ${activeAlbum.videos
            .map(
              (v) => `
            <div class="video-card">
              <strong style="display:block; margin-bottom:8px; font-size:0.9rem;">🎬 ${esc(v.title)}</strong>
              <video controls preload="metadata" src="${encodeURI(v.src)}"></video>
              <div style="margin-top:8px;"><a class="btn btn-outline" href="${encodeURI(v.src)}" download>下載影片檔案</a></div>
            </div>`
            )
            .join("")}
        </div>`
      : "";

    const photosHtml = activeAlbum.photos
      .map(
        (p) => `
        <div class="gallery-photo" data-action="preview-image" data-path="${encodeURI(p.src)}" data-title="${esc(p.caption)}">
          <img loading="lazy" src="${encodeURI(p.src)}" alt="${esc(p.caption)}" />
          <div class="gallery-caption">${esc(p.caption)}</div>
        </div>`
      )
      .join("");

    const extraDl = activeAlbum.extraDownload
      ? `<a class="btn btn-outline" href="${encodeURI(activeAlbum.extraDownload.path)}" download>${esc(activeAlbum.extraDownload.label)}</a>`
      : "";

    const galleryVals = Object.values(D.galleries || {});
    const totalPhotos = galleryVals.reduce((sum, g) => sum + (g.photos ? g.photos.length : 0), 0);
    const totalVideos = galleryVals.reduce((sum, g) => sum + (g.videos ? g.videos.length : 0), 0);

    container.innerHTML = `
      <div class="section-hero">
        <h2>📸 社團活動影像與宣傳影音藝廊</h2>
        <p>完整收錄來自《各活動照片影片/》之真實現場攝影與動態宣傳影片（共 ${totalPhotos} 張照片、${totalVideos} 支影片）。點擊任一照片可放大檢視。</p>
      </div>
      <div class="indicator-card">
        <div class="filter-row">${albumBtns} ${extraDl}</div>
        <h3 style="margin:0 0 14px; font-family:var(--font-display);">${esc(activeAlbum.title)}</h3>
        ${videosHtml}
        <div class="gallery-grid">${photosHtml}</div>
      </div>
    `;
  }

  /* ---------- Render Missing Checklist ---------- */
  function renderMissing() {
    const container = document.getElementById("panel-missing");
    const rows = D.missingChecklist
      .map(
        (m, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${esc(m.group)}</strong></td>
          <td><span class="indicator-code">${esc(m.code)}</span></td>
          <td><strong>${esc(m.item)}</strong></td>
          <td><span class="status-badge status-missing">${esc(m.status)}</span></td>
          <td><code style="font-size:0.78rem; background:#f7f5ee; padding:2px 6px;">${esc(m.path)}</code></td>
          <td>
            <button class="btn btn-placeholder" data-action="preview-pdf" data-path="${encodeURI(m.path)}" data-title="${esc(m.item)} (待補佔位檔)" data-missing="1">預覽佔位檔</button>
          </td>
        </tr>`
      )
      .join("");

    container.innerHTML = `
      <div class="section-hero">
        <h2>📋 待補件檔案對照表（共 ${D.missingChecklist.length} 項佔位檔）</h2>
        <p>
          所有缺漏或僅有部分佐證的項目均已保留完整網頁區塊，並於專案內建置好標準命名之空白佔位 PDF。
          您後續僅需將正式 PDF 以<strong>完全相同檔名</strong>覆蓋下方對應路徑，網頁即自動完成更新。
        </p>
      </div>
      <div class="indicator-card">
        <div class="table-wrap">
          <table class="sketch-table">
            <thead>
              <tr><th>#</th><th>分類</th><th>對應編號</th><th>待補文件名稱</th><th>目前現況</th><th>佔位檔案相對路徑（直接覆蓋替換）</th><th>操作</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ---------- Global Search ---------- */
  function handleGlobalSearch(query) {
    const q = query.trim().toLowerCase();
    if (!q) return;
    for (const sec of D.sections) {
      for (const ind of sec.indicators) {
        const hay = `${ind.code} ${ind.title} ${ind.summary} ${ind.files.map((f) => f.name).join(" ")}`.toLowerCase();
        if (hay.includes(q)) {
          switchTab(sec.id, ind.code);
          return;
        }
      }
    }
    for (const act of D.activities) {
      const hay = `${act.listName} ${act.fullTitle} ${act.summary}`.toLowerCase();
      if (hay.includes(q)) {
        switchTab("overview");
        setActivitiesDrawerOpen(true, true);
        return;
      }
    }
  }

  /* ---------- Event Delegation ---------- */
  document.addEventListener("click", (e) => {
    const tabBtn = e.target.closest(".nav-tab[data-tab]");
    if (tabBtn) {
      switchTab(tabBtn.dataset.tab);
      return;
    }

    const actFilterPill = e.target.closest("[data-act-filter]");
    if (actFilterPill) {
      activityFilter = actFilterPill.dataset.actFilter;
      document.querySelectorAll("[data-act-filter]").forEach((p) => p.classList.toggle("active", p === actFilterPill));
      refreshHomepageJournal();
      return;
    }

    const ovPill = e.target.closest("[data-ov-filter]");
    if (ovPill) {
      overviewFilter = ovPill.dataset.ovFilter;
      renderOverview();
      return;
    }

    const galPill = e.target.closest("[data-gallery-key]");
    if (galPill) {
      currentGalleryKey = galPill.dataset.galleryKey;
      renderGallery();
      return;
    }

    const ledPill = e.target.closest("[data-ledger-filter]");
    if (ledPill) {
      ledgerFilter = ledPill.dataset.ledgerFilter;
      document.querySelectorAll("[data-ledger-filter]").forEach((p) => p.classList.toggle("active", p === ledPill));
      refreshLedgerRows();
      return;
    }

    const eqPill = e.target.closest("[data-equip-filter]");
    if (eqPill) {
      equipFilter = eqPill.dataset.equipFilter;
      document.querySelectorAll("[data-equip-filter]").forEach((p) => p.classList.toggle("active", p === eqPill));
      refreshEquipGrid();
      return;
    }

    const actEl = e.target.closest("[data-action]");
    if (!actEl) return;
    const action = actEl.dataset.action;

    if (action === "prev-slide") {
      goToSlide(currentSlideIdx - 1);
    } else if (action === "next-slide") {
      goToSlide(currentSlideIdx + 1);
    } else if (action === "go-slide") {
      goToSlide(Number(actEl.dataset.slideIdx || 0));
    } else if (action === "scroll-to-slides") {
      if (currentTab !== "overview") switchTab("overview");
      const sb = document.getElementById("slidesBand");
      if (sb) sb.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (action === "toggle-activities") {
      setActivitiesDrawerOpen(!activitiesDrawerOpen, true);
    } else if (action === "toggle-activities-scroll") {
      if (currentTab !== "overview") switchTab("overview");
      setActivitiesDrawerOpen(true, true);
    } else if (action === "toggle-eval-mode") {
      setEvalDrawerOpen(!evalDrawerOpen, true);
    } else if (action === "fullscreen-presentation") {
      const wrap = document.getElementById("slideDeckFullscreenWrap");
      if (wrap && wrap.requestFullscreen) {
        wrap.requestFullscreen().catch(() => {
          const slidesDoc = D.planRequiredDocs.find((d) => d.id === "plan-02") || D.planRequiredDocs[2];
          openPdfModal(encodeURI(slidesDoc.path), slidesDoc.title, false);
        });
      } else {
        const slidesDoc = D.planRequiredDocs.find((d) => d.id === "plan-02") || D.planRequiredDocs[2];
        openPdfModal(encodeURI(slidesDoc.path), slidesDoc.title, false);
      }
    } else if (action === "preview-pdf") {
      openPdfModal(actEl.dataset.path, actEl.dataset.title, actEl.dataset.missing === "1");
    } else if (action === "preview-image") {
      openImageModal(actEl.dataset.path, actEl.dataset.title);
    } else if (action === "jump-indicator") {
      switchTab(actEl.dataset.tab, actEl.dataset.code);
    } else if (action === "switch-tab") {
      switchTab(actEl.dataset.tab);
    } else if (action === "jump-gallery") {
      currentGalleryKey = actEl.dataset.gallery;
      renderGallery();
      switchTab("gallery");
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "ledgerSearchInput") {
      ledgerKeyword = e.target.value;
      refreshLedgerRows();
    } else if (e.target.id === "equipSearchInput") {
      equipKeyword = e.target.value;
      refreshEquipGrid();
    }
  });

  const globalSearchInput = document.getElementById("globalSearch");
  if (globalSearchInput) {
    globalSearchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleGlobalSearch(e.target.value);
    });
  }

  /* ---------- Initial Render ---------- */
  renderOverview();
  D.sections.forEach(renderSection);
  renderGallery();
  syncStickyMenuVisibility();
})();
