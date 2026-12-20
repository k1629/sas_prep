// SAS Prep - Quizzer & One-Liner Controller
// Complete Paper-Wise SAS Quizzer (1,118 Questions) & SAS One-Liners (5,328 Facts)

(function() {
  "use strict";

  // ==========================================
  // 1. PAPER METADATA & CONSTANTS
  // ==========================================
  const PAPERS_INFO = {
    "ALL": { name: "All Papers", count: 0, badge: "All" },
    "PC1": { name: "PC-1: Language, Noting & Drafting", count: 0, badge: "PC-1" },
    "PC2": { name: "PC-2: Govt Audit, Constitution & Stats", count: 0, badge: "PC-2" },
    "PC3": { name: "PC-3: Information Technology & AI", count: 0, badge: "PC-3" },
    "PC4": { name: "PC-4: Service Rules, GFR, GAR & CPWA", count: 0, badge: "PC-4" },
    "PC9": { name: "PC-9: Financial Accounting & AS", count: 0, badge: "PC-9" },
    "PC11": { name: "PC-11: Govt Accounts, IFMS, PFMS & IGAS", count: 0, badge: "PC-11" },
    "PC13": { name: "PC-13: Budgeting, FRBM & Finance Comm.", count: 0, badge: "PC-13" },
    "PC15": { name: "PC-15: Entitlements & Treasury Inspection", count: 0, badge: "PC-15" },
    "CPWA": { name: "CPWA, Forest & Book of Forms (Chapter Mocks)", count: 0, badge: "CPWA" }
  };

  const ONELINER_PAPERS = {
    "ALL": "All Papers",
    "PC-1": "PC-1 (Language, Noting)",
    "PC-2": "PC-2 (CAG Act, Const.)",
    "PC-3": "PC-3 (Info Technology)",
    "PC-4": "PC-4 (GFR, R&P, CPWA)",
    "PC-9": "PC-9 (Accountancy, AS)",
    "PC-11": "PC-11 (Civil Accounts)",
    "PC-13": "PC-13 (Parliamentary Control)",
    "PC-15": "PC-15 (Pension, GPF)",
    "CPWA_APK": "CPWA Code (APK)"
  };

  // ==========================================
  // 2. QUIZZER STATE & ENGINE
  // ==========================================
  let allQuizzerQuestions = []; // Flat list of all 1,118 questions
  let quizzerState = {
    initialized: false,
    selectedPaper: "ALL",
    selectedTopic: "ALL",
    mode: "practice", // "practice" | "exam"
    limit: 25,
    activeList: [],
    currentIndex: 0,
    userAnswers: {}, // { [qIndex]: optIndex }
    isSubmitted: false,
    timerSeconds: 0,
    timerTimer: null
  };

  function normalizePaperCode(chId) {
    if (!chId) return "PC1";
    // Strip hyphens, underscores and whitespace: "PC-2" -> "pc2", "pc2_s1_c1" -> "pc2s1c1"
    const cleaned = String(chId).toLowerCase().replace(/[-_\s]/g, "");
    if (cleaned.startsWith("pc11")) return "PC11";
    if (cleaned.startsWith("pc13")) return "PC13";
    if (cleaned.startsWith("pc15")) return "PC15";
    if (cleaned.startsWith("pc1")) return "PC1";
    if (cleaned.startsWith("pc2")) return "PC2";
    if (cleaned.startsWith("pc3")) return "PC3";
    if (cleaned.startsWith("pc4")) return "PC4";
    if (cleaned.startsWith("pc9")) return "PC9";
    if (cleaned.includes("cpwa") || cleaned.includes("pc16")) return "CPWA";
    return "PC1";
  }

  function getChapterTitle(chId) {
    if (chId === "cpwa_pc16_bonus") return "CPWA Code & Public Works Accounts (APK Mock)";
    if (window.SAS_CURRICULUM) {
      for (const p of window.SAS_CURRICULUM) {
        if (p.sections) {
          for (const s of p.sections) {
            if (s.chapters) {
              const f = s.chapters.find(c => c.id === chId);
              if (f) return f.title;
            }
          }
        }
      }
    }
    return chId.toUpperCase().replace(/_/g, " ");
  }

  let subTopicTitleMap = {};
  let expandedTopicGroups = new Set(["pc4_s3_c1"]); // GAR 1990 expanded by default for immediate chapter-wise access

  function isCpwaChapter(chId) {
    return chId === "pc4_s3_c7" || chId === "pc4_s3_c8" || chId === "pc4_s3_c9" || chId.startsWith("pc4_s3_c7__") || chId.startsWith("pc4_s3_c8__");
  }

  function questionMatchesPaper(q, paper) {
    if (paper === "ALL") return true;
    if (paper === "CPWA") return isCpwaChapter(q.chId);
    return q.paper === paper;
  }

  function buildQuizzerDatabase() {
    if (allQuizzerQuestions.length > 0) return;
    if (!window.SAS_QUIZ_BANK) {
      console.warn("[SAS Quizzer] SAS_QUIZ_BANK not yet loaded.");
      return;
    }

    subTopicTitleMap = {};
    if (window.SAS_QUIZ_SUBTOPICS) {
      for (const pairs of Object.values(window.SAS_QUIZ_SUBTOPICS)) {
        pairs.forEach(([sid, stitle]) => {
          subTopicTitleMap[sid] = stitle;
        });
      }
    }

    Object.keys(PAPERS_INFO).forEach(k => { PAPERS_INFO[k].count = 0; });

    let globalId = 1;
    for (const [chId, qArray] of Object.entries(window.SAS_QUIZ_BANK)) {
      const paperCode = normalizePaperCode(chId);
      const chTitle = getChapterTitle(chId);

      qArray.forEach((item) => {
        const qObj = {
          id: "q_" + (globalId++),
          chId: chId,
          subId: item.subId || "",
          subTitle: item.subId ? (subTopicTitleMap[item.subId] || item.subId) : "",
          paper: paperCode,
          paperBadge: PAPERS_INFO[paperCode]?.badge || paperCode,
          chapterTitle: chTitle,
          q: item.q,
          opts: item.opts,
          ans: item.ans,
          hint: item.hint || "Review codal provisions for this topic."
        };
        allQuizzerQuestions.push(qObj);
        PAPERS_INFO.ALL.count++;
        if (PAPERS_INFO[paperCode]) PAPERS_INFO[paperCode].count++;
        if (isCpwaChapter(chId)) PAPERS_INFO.CPWA.count++;
      });
    }
    console.log(`[SAS Quizzer] Built verified database with ${allQuizzerQuestions.length} questions across 8 papers + APK + Drive.`);
    const totalBadge = document.getElementById("quizzerTotalBadge");
    if (totalBadge) totalBadge.textContent = `${allQuizzerQuestions.length.toLocaleString()} Questions`;
  }

  function initQuizzer() {
    buildQuizzerDatabase();
    populateQuizzerTopicSelect();
    renderSyllabusTopicsExplorer();
    updateQuizzerSidebarStats();
    restartQuizzerQuiz();
    quizzerState.initialized = true;
  }

  // Render Right Panel: All Syllabus Topics & Chapter-Wise Mocks with Exact Question Counts
  let allSyllabusTopicsList = [];

  function buildSyllabusTopicsList() {
    if (allSyllabusTopicsList.length > 0) return;
    const countMap = {};
    const subCountMap = {};
    allQuizzerQuestions.forEach(q => {
      countMap[q.chId] = (countMap[q.chId] || 0) + 1;
      if (q.subId) {
        subCountMap[q.subId] = (subCountMap[q.subId] || 0) + 1;
      }
    });

    if (window.SAS_CURRICULUM) {
      window.SAS_CURRICULUM.forEach(paper => {
        const normP = normalizePaperCode(paper.paperCode);
        (paper.sections || []).forEach(sec => {
          (sec.chapters || []).forEach(ch => {
            const count = countMap[ch.id] || 0;
            const rawSubs = (window.SAS_QUIZ_SUBTOPICS && window.SAS_QUIZ_SUBTOPICS[ch.id]) || [];
            const subItems = rawSubs.map(([sid, stitle]) => ({
              id: sid,
              parentId: ch.id,
              paper: normP,
              paperBadge: paper.paperCode,
              sectionTitle: sec.title || "",
              title: stitle,
              count: subCountMap[sid] || 0
            })).filter(sub => sub.count > 0);

            allSyllabusTopicsList.push({
              id: ch.id,
              paper: normP,
              paperBadge: paper.paperCode,
              sectionTitle: sec.title || "",
              title: ch.title,
              count: count,
              subItems: subItems
            });
          });
        });
      });
    }
  }

  window.toggleTopicSubgroup = function(chId, ev) {
    if (ev) ev.stopPropagation();
    if (expandedTopicGroups.has(chId)) {
      expandedTopicGroups.delete(chId);
    } else {
      expandedTopicGroups.add(chId);
    }
    const sInput = document.getElementById("topicSearchInput");
    renderSyllabusTopicsExplorer(sInput ? sInput.value : "");
  };

  window.renderSyllabusTopicsExplorer = function(filterQuery = "") {
    buildSyllabusTopicsList();
    const container = document.getElementById("quizzerTopicsListContainer");
    const countBadge = document.getElementById("topicsTotalCountBadge");
    if (!container) return;

    const paper = quizzerState.selectedPaper;
    const query = (filterQuery || "").trim().toLowerCase();

    const filtered = allSyllabusTopicsList.filter(item => {
      const matchPaper = (paper === "ALL") || (paper === "CPWA" ? isCpwaChapter(item.id) : item.paper === paper);
      if (!matchPaper) return false;
      if (!query) return true;
      const parentMatch = item.title.toLowerCase().includes(query) || (item.sectionTitle && item.sectionTitle.toLowerCase().includes(query)) || item.paperBadge.toLowerCase().includes(query);
      const subMatch = item.subItems && item.subItems.some(s => s.title.toLowerCase().includes(query));
      return parentMatch || subMatch;
    });

    if (countBadge) {
      const subTotal = filtered.reduce((acc, it) => acc + (it.subItems ? it.subItems.length : 0), 0);
      countBadge.textContent = subTotal > 0 ? `${filtered.length} Topics • ${subTotal} Ch Mocks` : `${filtered.length} Topics`;
    }

    if (!filtered.length) {
      container.innerHTML = `<div style="font-size:0.75rem; color:var(--text-muted); padding:16px; text-align:center;">No topics found matching current filter.</div>`;
      return;
    }

    container.innerHTML = filtered.map(item => {
      const isActive = quizzerState.selectedTopic === item.id;
      const hasSubs = item.subItems && item.subItems.length > 0;
      const isChildActive = hasSubs && item.subItems.some(s => s.id === quizzerState.selectedTopic);
      const isExpanded = hasSubs && (expandedTopicGroups.has(item.id) || isChildActive || !!query || paper === "CPWA");

      let html = `
        <div class="topic-list-item ${isActive ? "active" : ""}" onclick="selectQuizzerTopicFromPanel('${item.id}', '${item.paper}')" title="${escapeHtml(item.title)}">
          <div class="titem-info">
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="titem-paper">${escapeHtml(item.paperBadge)}</span>
              ${hasSubs ? `<button type="button" class="titem-expand-btn" onclick="toggleTopicSubgroup('${item.id}', event)" title="Toggle Chapter-Wise Mocks">${isExpanded ? "▾" : "▸"} ${item.subItems.length} Ch Mocks</button>` : ""}
            </div>
            <span class="titem-title">${escapeHtml(item.title)}</span>
          </div>
          <span class="titem-count-badge">${item.count} Qs</span>
        </div>
      `;

      if (hasSubs && isExpanded) {
        const subsToShow = query ? item.subItems.filter(s => s.title.toLowerCase().includes(query) || item.title.toLowerCase().includes(query)) : item.subItems;
        html += subsToShow.map(sub => {
          const subActive = quizzerState.selectedTopic === sub.id;
          return `
            <div class="topic-list-item topic-subitem ${subActive ? "active" : ""}" onclick="selectQuizzerTopicFromPanel('${sub.id}', '${sub.paper}')" title="${escapeHtml(sub.title)}">
              <div class="titem-info">
                <span class="titem-title" style="font-size:0.73rem;">↳ ${escapeHtml(sub.title)}</span>
              </div>
              <span class="titem-count-badge" style="font-size:0.66rem; padding:1px 6px;">${sub.count} Qs</span>
            </div>
          `;
        }).join("");
      }

      return html;
    }).join("");
  };

  window.filterTopicsList = function(q) {
    renderSyllabusTopicsExplorer(q);
  };

  window.selectQuizzerTopicFromPanel = function(topicOrSubId, paper) {
    if (paper && quizzerState.selectedPaper !== paper && quizzerState.selectedPaper !== "ALL" && quizzerState.selectedPaper !== "CPWA") {
      selectQuizzerPaper(paper);
    }
    const parentId = topicOrSubId.includes("__") ? topicOrSubId.split("__")[0] : topicOrSubId;
    if (window.SAS_QUIZ_SUBTOPICS && window.SAS_QUIZ_SUBTOPICS[parentId]) {
      expandedTopicGroups.add(parentId);
    }
    quizzerState.selectedTopic = topicOrSubId;
    const sel = document.getElementById("quizzerTopicSelect");
    if (sel) sel.value = topicOrSubId;
    const sInput = document.getElementById("topicSearchInput");
    renderSyllabusTopicsExplorer(sInput ? sInput.value : "");
    restartQuizzerQuiz();
  };

  // Update Left Sidebar: Profile & Accuracy / Efficiency Matrix
  window.updateQuizzerSidebarStats = function() {
    const profile = window.SasAuth ? window.SasAuth.userProfile : null;
    const nameEl = document.getElementById("qsideCandidateName");
    const emailEl = document.getElementById("qsideCandidateEmail");
    const tierEl = document.getElementById("qsideTierStatus");
    const accValEl = document.getElementById("qsideAccuracyVal");
    const netValEl = document.getElementById("qsideNetMarksVal");
    const speedValEl = document.getElementById("qsideSpeedVal");
    const accBarEl = document.getElementById("qsideAccuracyBar");
    const attEl = document.getElementById("qsideAttemptedCount");
    const corEl = document.getElementById("qsideCorrectCount");
    const wroEl = document.getElementById("qsideWrongCount");
    const bankEl = document.getElementById("qsideBankTotalCount");
    const paperAccListEl = document.getElementById("qsidePaperAccList");

    if (nameEl) nameEl.textContent = (profile && profile.displayName) ? profile.displayName : "Audit Candidate";
    if (emailEl) emailEl.textContent = (profile && profile.email) ? profile.email : "candidate@iaad.gov.in";

    if (tierEl && window.SasAuth) {
      const status = window.SasAuth.calculateSubscriptionStatus(profile);
      tierEl.textContent = status.badgeText || (status.isSubscriptionActive ? "👑 Pro Member" : (status.isTrialActive ? `⏳ ${status.daysLeft}d Trial` : "🔒 Trial Expired"));
    }

    if (bankEl && allQuizzerQuestions.length > 0) {
      bankEl.textContent = `${allQuizzerQuestions.length.toLocaleString()} Qs`;
    }

    // Pull quiz statistics from localStorage
    let totalAttempted = 0;
    let totalCorrect = 0;
    let totalWrong = 0;
    const paperStats = {};

    try {
      const history = JSON.parse(localStorage.getItem("sas_exam_history") || "[]");
      history.forEach(h => {
        totalAttempted += (h.total || 0);
        totalCorrect += (h.correct || 0);
        totalWrong += (h.wrong || 0);
        const p = h.paper || "Mixed";
        if (!paperStats[p]) paperStats[p] = { correct: 0, total: 0 };
        paperStats[p].correct += (h.correct || 0);
        paperStats[p].total += (h.total || 0);
      });
    } catch(e) {}

    // Live session stats if answered
    const curAnswered = Object.keys(quizzerState.userAnswers).length;
    if (totalAttempted === 0 && curAnswered > 0) {
      Object.entries(quizzerState.userAnswers).forEach(([qIdx, ans]) => {
        const q = quizzerState.activeList[+qIdx];
        if (q) {
          totalAttempted++;
          if (ans === q.ans) totalCorrect++;
          else totalWrong++;
        }
      });
    }

    const accuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
    const netMarks = Math.max(0, +(totalCorrect - totalWrong * 0.25).toFixed(1));

    if (accValEl) accValEl.textContent = `${accuracy}%`;
    if (netValEl) netValEl.textContent = netMarks.toString();
    if (speedValEl) speedValEl.textContent = totalAttempted > 0 ? "42s" : "0s";
    if (accBarEl) accBarEl.style.width = `${accuracy}%`;
    if (attEl) attEl.textContent = totalAttempted.toString();
    if (corEl) corEl.textContent = totalCorrect.toString();
    if (wroEl) wroEl.textContent = totalWrong.toString();

    if (paperAccListEl) {
      const papers = ["PC1", "PC2", "PC3", "PC4", "PC9", "PC11", "PC13", "PC15"];
      paperAccListEl.innerHTML = papers.map(p => {
        const s = paperStats[p];
        const pct = (s && s.total > 0) ? Math.round((s.correct / s.total) * 100) : "--";
        const color = pct === "--" ? "var(--text-muted)" : (pct >= 60 ? "#10b981" : (pct >= 50 ? "#f59e0b" : "#ef4444"));
        return `
          <div class="qside-paper-item">
            <span style="font-weight:700;">${p}</span>
            <span style="color:${color}; font-weight:700;">${pct === "--" ? "Not Attempted" : pct + "%"}</span>
          </div>
        `;
      }).join("");
    }
  };

  function populateQuizzerTopicSelect() {
    const sel = document.getElementById("quizzerTopicSelect");
    if (!sel) return;

    const paper = quizzerState.selectedPaper;
    const chaptersMap = new Map();
    const subCountMap = {};

    allQuizzerQuestions.forEach(q => {
      if (questionMatchesPaper(q, paper)) {
        if (!chaptersMap.has(q.chId)) {
          chaptersMap.set(q.chId, {
            id: q.chId,
            title: q.chapterTitle,
            count: 0
          });
        }
        chaptersMap.get(q.chId).count++;
        if (q.subId) subCountMap[q.subId] = (subCountMap[q.subId] || 0) + 1;
      }
    });

    const pLabel = paper === "ALL" ? "All Papers" : (paper === "CPWA" ? "CPWA & Forest Mock" : paper);
    let html = `<option value="ALL">All Topics in ${pLabel} (${chaptersMap.size} Topics)</option>`;
    for (const ch of chaptersMap.values()) {
      html += `<option value="${ch.id}">${escapeHtml(ch.title)} (${ch.count} Qs)</option>`;
      const subs = (window.SAS_QUIZ_SUBTOPICS && window.SAS_QUIZ_SUBTOPICS[ch.id]) || [];
      subs.forEach(([sid, stitle]) => {
        const sc = subCountMap[sid] || 0;
        if (sc > 0) {
          html += `<option value="${sid}">   ↳ ${escapeHtml(stitle)} (${sc} Qs)</option>`;
        }
      });
    }
    sel.innerHTML = html;
    quizzerState.selectedTopic = "ALL";
  }

  function renderQuizzerSubMockStrip() {
    const strip = document.getElementById("quizzerSubMockStrip");
    if (!strip) return;
    const sel = quizzerState.selectedTopic || "ALL";
    const parentId = sel.includes("__") ? sel.split("__")[0] : sel;
    const subs = (parentId !== "ALL" && window.SAS_QUIZ_SUBTOPICS && window.SAS_QUIZ_SUBTOPICS[parentId]) || [];
    if (!subs.length) {
      strip.style.display = "none";
      strip.innerHTML = "";
      return;
    }

    const parentQs = allQuizzerQuestions.filter(q => q.chId === parentId);
    const subCounts = {};
    parentQs.forEach(q => { if (q.subId) subCounts[q.subId] = (subCounts[q.subId] || 0) + 1; });

    let pillsHtml = `<button class="submock-pill ${sel === parentId ? "active" : ""}" onclick="selectQuizzerTopicFromPanel('${parentId}', '${normalizePaperCode(parentId)}')">All Chapters (${parentQs.length})</button>`;
    subs.forEach(([sid, stitle]) => {
      const cnt = subCounts[sid] || 0;
      if (cnt > 0) {
        const shortLabel = stitle.includes(":") ? stitle.split(":")[0].trim() : stitle;
        pillsHtml += `<button class="submock-pill ${sel === sid ? "active" : ""}" onclick="selectQuizzerTopicFromPanel('${sid}', '${normalizePaperCode(parentId)}')" title="${escapeHtml(stitle)}">${escapeHtml(shortLabel)} (${cnt})</button>`;
      }
    });

    strip.innerHTML = `
      <span class="submock-label">📑 Chapter-Wise Mocks:</span>
      <div class="submock-pills-wrap">${pillsHtml}</div>
    `;
    strip.style.display = "flex";
  }

  window.selectQuizzerPaper = function(paperCode) {
    const mapped = paperCode === "APK_CPWA" ? "CPWA" : (paperCode === "ALL" ? "ALL" : normalizePaperCode(paperCode));
    quizzerState.selectedPaper = mapped;
    const selP = document.getElementById("quizzerPaperSelect");
    if (selP) selP.value = paperCode;
    // Update pill buttons if present
    const pills = document.querySelectorAll("#quizzerPaperPills .pill-btn");
    pills.forEach(p => {
      const onclickAttr = p.getAttribute("onclick") || "";
      p.classList.toggle("active", onclickAttr.includes(`'${paperCode}'`));
    });

    populateQuizzerTopicSelect();
    if (typeof renderSyllabusTopicsExplorer === "function") renderSyllabusTopicsExplorer();
    if (typeof updateQuizzerSidebarStats === "function") updateQuizzerSidebarStats();
    restartQuizzerQuiz();
  };

  window.toggleQuizzerPalette = function() {
    const pal = document.getElementById("quizzerPalette");
    const btn = document.getElementById("btnTogglePalette");
    if (!pal) return;
    const isCollapsed = pal.classList.toggle("collapsed");
    if (btn) btn.textContent = isCollapsed ? "🗺️ Palette" : "🗺️ Hide Palette";
  };

  window.onQuizzerTopicChange = function() {
    const sel = document.getElementById("quizzerTopicSelect");
    if (sel) {
      quizzerState.selectedTopic = sel.value;
      const parentId = sel.value.includes("__") ? sel.value.split("__")[0] : sel.value;
      if (window.SAS_QUIZ_SUBTOPICS && window.SAS_QUIZ_SUBTOPICS[parentId]) {
        expandedTopicGroups.add(parentId);
      }
      if (typeof renderSyllabusTopicsExplorer === "function") {
        const sInput = document.getElementById("topicSearchInput");
        renderSyllabusTopicsExplorer(sInput ? sInput.value : "");
      }
      restartQuizzerQuiz();
    }
  };

  window.setQuizzerMode = function(mode) {
    quizzerState.mode = mode;
    const btnP = document.getElementById("btnModePractice");
    const btnE = document.getElementById("btnModeExam");
    if (btnP) btnP.classList.toggle("active", mode === "practice");
    if (btnE) btnE.classList.toggle("active", mode === "exam");
    restartQuizzerQuiz();
  };

  window.onQuizzerCountChange = function() {
    const sel = document.getElementById("quizzerCountSelect");
    if (sel) {
      const val = sel.value;
      quizzerState.limit = val === "ALL" ? 99999 : parseInt(val, 10);
      restartQuizzerQuiz();
    }
  };

  window.restartQuizzerQuiz = function() {
    if (allQuizzerQuestions.length === 0) buildQuizzerDatabase();
    renderQuizzerSubMockStrip();

    const selTopic = quizzerState.selectedTopic || "ALL";
    const isSubTopic = selTopic.includes("__");

    let filtered = allQuizzerQuestions.filter(q => {
      const matchPaper = questionMatchesPaper(q, quizzerState.selectedPaper);
      let matchTopic = true;
      if (selTopic !== "ALL") {
        matchTopic = isSubTopic ? (q.subId === selTopic) : (q.chId === selTopic);
      }
      return matchPaper && matchTopic;
    });

    if (filtered.length === 0) {
      const qText = document.getElementById("quizzerQuestionText");
      const optsC = document.getElementById("quizzerOptionsList");
      if (qText) qText.textContent = "No questions found in this specific filter. Try selecting a parent topic or 'All Topics'.";
      if (optsC) optsC.innerHTML = "";
      quizzerState.activeList = [];
      return;
    }

    // Shuffle copy
    const shuffled = filtered.slice().sort(() => Math.random() - 0.5);
    const limit = Math.min(shuffled.length, quizzerState.limit);
    quizzerState.activeList = shuffled.slice(0, limit);
    quizzerState.currentIndex = 0;
    quizzerState.userAnswers = {};
    quizzerState.isSubmitted = false;

    // Reset results view
    const resultsArea = document.getElementById("quizzerResultsArea");
    const activeArea = document.getElementById("quizzerActiveArea");
    const btnTogglePal = document.getElementById("btnTogglePalette");
    if (resultsArea) resultsArea.style.display = "none";
    if (activeArea) activeArea.style.display = "block";
    if (btnTogglePal) btnTogglePal.style.display = "inline-flex";

    // Setup timer & submit button
    if (quizzerState.timerTimer) clearInterval(quizzerState.timerTimer);
    const timerBadge = document.getElementById("quizzerTimer");
    const btnSubmit = document.getElementById("btnQuizzerSubmit");

    if (quizzerState.mode === "exam") {
      if (btnSubmit) btnSubmit.style.display = "inline-flex";
      quizzerState.timerSeconds = limit * 60; // 1 minute per question
      if (timerBadge) {
        timerBadge.style.display = "inline-flex";
        updateTimerDisplay();
      }
      quizzerState.timerTimer = setInterval(() => {
        quizzerState.timerSeconds--;
        updateTimerDisplay();
        if (quizzerState.timerSeconds <= 0) {
          clearInterval(quizzerState.timerTimer);
          alert("Time's up! Your mock exam is submitting now.");
          submitQuizzerExam(true);
        }
      }, 1000);
    } else {
      if (timerBadge) timerBadge.style.display = "none";
      if (btnSubmit) btnSubmit.style.display = "none"; // In practice mode, each question has instant feedback so exam submission is hidden
    }

    renderQuizzerQuestion();
    renderQuizzerPalette();
    updateQuizzerScoreLive();
  };

  function updateTimerDisplay() {
    const el = document.getElementById("quizzerTimer");
    if (!el) return;
    const mins = Math.floor(quizzerState.timerSeconds / 60);
    const secs = quizzerState.timerSeconds % 60;
    el.textContent = `⏱️ ${mins}:${secs < 10 ? '0' : ''}${secs}`;
    if (quizzerState.timerSeconds < 180) {
      el.style.color = "#ef4444";
      el.style.borderColor = "#ef4444";
    } else {
      el.style.color = "";
      el.style.borderColor = "";
    }
  }

  function updateQuizzerScoreLive() {
    const badge = document.getElementById("quizzerScoreLive");
    if (!badge) return;

    const total = quizzerState.activeList.length;
    const answeredCount = Object.keys(quizzerState.userAnswers).length;

    if (quizzerState.mode === "practice") {
      let correct = 0;
      for (const [idxStr, chosen] of Object.entries(quizzerState.userAnswers)) {
        const q = quizzerState.activeList[parseInt(idxStr, 10)];
        if (q && chosen === q.ans) correct++;
      }
      badge.textContent = `Score: ${correct} / ${answeredCount} (Total: ${total})`;
      badge.style.display = "inline-flex";
    } else {
      badge.textContent = `Answered: ${answeredCount} / ${total}`;
      badge.style.display = "inline-flex";
    }
    if (typeof updateQuizzerSidebarStats === "function") {
      updateQuizzerSidebarStats();
    }
  }

  function renderQuizzerQuestion() {
    const qList = quizzerState.activeList;
    const total = qList.length;
    if (total === 0) return;

    const idx = quizzerState.currentIndex;
    const q = qList[idx];

    // Progress text
    const progText = document.getElementById("quizzerProgressText");
    if (progText) progText.textContent = `Question ${idx + 1} of ${total}`;

    // Meta Badge
    const metaBadge = document.getElementById("quizzerMetaBadge");
    if (metaBadge) {
      metaBadge.textContent = `${q.paperBadge} • ${q.subTitle || q.chapterTitle}`;
    }

    // Question Text
    const qText = document.getElementById("quizzerQuestionText");
    if (qText) {
      qText.innerHTML = `<span style="color:var(--text-muted); font-size:0.88rem; margin-right:6px;">Q${idx + 1}.</span> ${escapeHtml(q.q)}`;
    }

    // Options List
    const optsContainer = document.getElementById("quizzerOptionsList");
    if (optsContainer) {
      const isAnswered = quizzerState.userAnswers.hasOwnProperty(idx);
      const chosenOpt = isAnswered ? quizzerState.userAnswers[idx] : null;

      let html = "";
      q.opts.forEach((optText, oIdx) => {
        const letters = ["A", "B", "C", "D", "E"];
        const optLetter = letters[oIdx] || (oIdx + 1);

        let optClass = "quizzer-opt-item";
        let statusIcon = "";

        if (quizzerState.mode === "practice") {
          if (isAnswered) {
            if (oIdx === q.ans) {
              optClass += " correct-opt";
              statusIcon = `<span class="opt-status-badge correct">✓ Correct</span>`;
            } else if (oIdx === chosenOpt) {
              optClass += " wrong-opt";
              statusIcon = `<span class="opt-status-badge wrong">✗ Selected</span>`;
            } else {
              optClass += " disabled-opt";
            }
          }
        } else {
          // Exam Mode
          if (chosenOpt === oIdx) {
            optClass += " selected-exam-opt";
          }
        }

        html += `
          <div class="${optClass}" onclick="selectQuizzerOption(${oIdx})">
            <span class="quizzer-opt-letter">${optLetter}</span>
            <span class="quizzer-opt-text">${escapeHtml(optText)}</span>
            ${statusIcon}
          </div>
        `;
      });
      optsContainer.innerHTML = html;
    }

    // Hint Box
    const hintBox = document.getElementById("quizzerHintBox");
    if (hintBox) {
      const isAnswered = quizzerState.userAnswers.hasOwnProperty(idx);
      if (quizzerState.mode === "practice" && isAnswered) {
        const isCorrect = quizzerState.userAnswers[idx] === q.ans;
        hintBox.style.display = "block";
        hintBox.className = `quizzer-hint-box ${isCorrect ? 'hint-correct' : 'hint-wrong'}`;
        hintBox.innerHTML = `
          <strong>💡 ${isCorrect ? "Well Done!" : "Codal Reference & Explanation:"}</strong>
          <p style="margin:4px 0 0 0; font-size:0.9rem;">${escapeHtml(q.hint)}</p>
        `;
      } else {
        hintBox.style.display = "none";
      }
    }

    // Button states
    const btnPrev = document.getElementById("btnQuizzerPrev");
    const btnNext = document.getElementById("btnQuizzerNext");
    if (btnPrev) btnPrev.disabled = (idx === 0);
    if (btnNext) btnNext.disabled = (idx === total - 1);

    updateQuizzerFavoriteButton(q);
    renderQuizzerPalette();
    updateQuizzerScoreLive();
  }

  function renderQuizzerPalette() {
    const pal = document.getElementById("quizzerPalette");
    if (!pal) return;

    const total = quizzerState.activeList.length;
    let html = "";

    // If total exceeds 250 (e.g. All 3,347 questions selected), window around current index to prevent browser freezing
    if (total > 250) {
      const cur = quizzerState.currentIndex;
      const start = Math.max(0, cur - 60);
      const end = Math.min(total, cur + 60);

      if (start > 0) {
        html += `<button class="pal-btn" onclick="jumpToQuizzerQ(0)" title="First Question">1</button>`;
        if (start > 1) html += `<span style="align-self:center; font-size:0.75rem; color:var(--text-muted); padding:0 2px;">…</span>`;
      }

      for (let i = start; i < end; i++) {
        let cls = "pal-btn";
        if (i === cur) cls += " current";
        if (quizzerState.userAnswers.hasOwnProperty(i)) {
          if (quizzerState.mode === "practice") {
            const isCorrect = quizzerState.userAnswers[i] === quizzerState.activeList[i].ans;
            cls += isCorrect ? " pal-correct" : " pal-wrong";
          } else {
            cls += " pal-answered";
          }
        }
        html += `<button class="${cls}" onclick="jumpToQuizzerQ(${i})" title="Go to Question ${i + 1}">${i + 1}</button>`;
      }

      if (end < total) {
        if (end < total - 1) html += `<span style="align-self:center; font-size:0.75rem; color:var(--text-muted); padding:0 2px;">…</span>`;
        html += `<button class="pal-btn" onclick="jumpToQuizzerQ(${total - 1})" title="Last Question">${total}</button>`;
      }
    } else {
      for (let i = 0; i < total; i++) {
        let cls = "pal-btn";
        if (i === quizzerState.currentIndex) cls += " current";

        if (quizzerState.userAnswers.hasOwnProperty(i)) {
          if (quizzerState.mode === "practice") {
            const isCorrect = quizzerState.userAnswers[i] === quizzerState.activeList[i].ans;
            cls += isCorrect ? " pal-correct" : " pal-wrong";
          } else {
            cls += " pal-answered";
          }
        }

        html += `<button class="${cls}" onclick="jumpToQuizzerQ(${i})" title="Go to Question ${i + 1}">${i + 1}</button>`;
      }
    }
    pal.innerHTML = html;
  }

  window.selectQuizzerOption = function(optIdx) {
    if (quizzerState.isSubmitted) return;
    const currIdx = quizzerState.currentIndex;

    if (quizzerState.mode === "practice") {
      if (quizzerState.userAnswers.hasOwnProperty(currIdx)) {
        return; // Already locked in practice mode
      }
      quizzerState.userAnswers[currIdx] = optIdx;
      renderQuizzerQuestion();
    } else {
      // Exam mode allows changing answer
      quizzerState.userAnswers[currIdx] = optIdx;
      renderQuizzerQuestion();
    }
  };

  window.navigateQuizzerQ = function(delta) {
    const total = quizzerState.activeList.length;
    const newIdx = quizzerState.currentIndex + delta;
    if (newIdx >= 0 && newIdx < total) {
      quizzerState.currentIndex = newIdx;
      renderQuizzerQuestion();
    }
  };

  window.jumpToQuizzerQ = function(idx) {
    if (idx >= 0 && idx < quizzerState.activeList.length) {
      quizzerState.currentIndex = idx;
      renderQuizzerQuestion();
    }
  };

  window.submitQuizzerExam = function(force = false) {
    if (quizzerState.isSubmitted) return;

    const total = quizzerState.activeList.length;
    const answered = Object.keys(quizzerState.userAnswers).length;

    if (!force && answered < total) {
      const proceed = confirm(`You have answered ${answered} of ${total} questions. Are you sure you want to finish and submit the exam?`);
      if (!proceed) return;
    }

    if (quizzerState.timerTimer) clearInterval(quizzerState.timerTimer);
    quizzerState.isSubmitted = true;

    // Calculate score
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;
    const missedList = [];
    const paperBreakdown = {};

    quizzerState.activeList.forEach((q, idx) => {
      const p = q.paperBadge || q.paper || "PC";
      if (!paperBreakdown[p]) paperBreakdown[p] = { total: 0, correct: 0, wrong: 0, unattempted: 0 };
      paperBreakdown[p].total++;

      if (quizzerState.userAnswers.hasOwnProperty(idx)) {
        if (quizzerState.userAnswers[idx] === q.ans) {
          correct++;
          paperBreakdown[p].correct++;
        } else {
          wrong++;
          paperBreakdown[p].wrong++;
          missedList.push({ ...q, chosen: quizzerState.userAnswers[idx], qIdx: idx });
        }
      } else {
        unattempted++;
        paperBreakdown[p].unattempted++;
        missedList.push({ ...q, chosen: null, qIdx: idx });
      }
    });

    // Official SAS Negative Marking: -0.25 per wrong answer
    const penalty = +(wrong * 0.25).toFixed(2);
    const rawScore = correct * 1.0;
    const netScore = Math.max(0, +(rawScore - penalty).toFixed(2));
    const percent = total > 0 ? Math.round((netScore / total) * 100) : 0;
    const accuracy = (correct + wrong) > 0 ? Math.round((correct / (correct + wrong)) * 100) : 0;
    const isPass = percent >= 50; // SAS Civil Accounts qualifying benchmark (50%)

    // Save exam attempt in history
    try {
      const hist = JSON.parse(localStorage.getItem("sas_exam_history") || "[]");
      hist.unshift({
        date: new Date().toISOString(),
        paper: quizzerState.selectedPaper,
        total,
        correct,
        wrong,
        netScore,
        percent,
        isPass
      });
      const sliced = hist.slice(0, 20);
      localStorage.setItem("sas_exam_history", JSON.stringify(sliced));

      if (window.SasAuth && typeof window.SasAuth.syncProgressToCloud === "function") {
        const totalAns = sliced.reduce((s, h) => s + (h.total || 0), 0);
        const totalCor = sliced.reduce((s, h) => s + (h.correct || 0), 0);
        const overallAcc = totalAns > 0 ? Math.round((totalCor / totalAns) * 100) : 0;
        window.SasAuth.syncProgressToCloud({
          quizStats: {
            testsAttempted: sliced.length,
            totalAnswered: totalAns,
            correctAnswers: totalCor,
            accuracy: overallAcc,
            history: sliced,
          },
        });
      }
    } catch(e) {}

    // Build Diagnostic Matrix HTML
    let diagRows = "";
    for (const [pName, stats] of Object.entries(paperBreakdown)) {
      const pNet = Math.max(0, +(stats.correct - stats.wrong * 0.25).toFixed(2));
      const pPct = stats.total > 0 ? Math.round((pNet / stats.total) * 100) : 0;
      const statusBadge = pPct >= 60 ? "<span style='color:#10b981; font-weight:700;'>🟢 Strong</span>" :
                          (pPct >= 50 ? "<span style='color:#f59e0b; font-weight:700;'>🟡 Borderline</span>" :
                                        "<span style='color:#ef4444; font-weight:700;'>🔴 Needs Revision</span>");
      diagRows += `
        <tr>
          <td style="padding:6px 10px; border-bottom:1px solid var(--border); font-weight:600;">${pName}</td>
          <td style="padding:6px 10px; border-bottom:1px solid var(--border); text-align:center;">${stats.total}</td>
          <td style="padding:6px 10px; border-bottom:1px solid var(--border); text-align:center; color:#10b981;">${stats.correct}</td>
          <td style="padding:6px 10px; border-bottom:1px solid var(--border); text-align:center; color:#ef4444;">${stats.wrong}</td>
          <td style="padding:6px 10px; border-bottom:1px solid var(--border); text-align:center; font-weight:700;">${pNet} (${pPct}%)</td>
          <td style="padding:6px 10px; border-bottom:1px solid var(--border); text-align:center;">${statusBadge}</td>
        </tr>
      `;
    }

    // Show Results Card
    const resultsArea = document.getElementById("quizzerResultsArea");
    const activeArea = document.getElementById("quizzerActiveArea");
    const btnTogglePal = document.getElementById("btnTogglePalette");
    if (activeArea) activeArea.style.display = "none";
    if (btnTogglePal) btnTogglePal.style.display = "none";

    if (resultsArea) {
      resultsArea.style.display = "block";
      resultsArea.innerHTML = `
        <div class="quizzer-score-card ${isPass ? 'pass-card' : 'fail-card'}">
          <div style="font-size:2.8rem; margin-bottom:8px;">${isPass ? "🏆" : "📚"}</div>
          <h2>${isPass ? "Congratulations! Pass Standard Achieved" : "Review Required - Below 50% Benchmark"}</h2>
          
          <div class="score-display">
            <span class="score-num">${netScore}</span>
            <span class="score-total">/ ${total} Net Marks</span>
            <span class="score-percent">(${percent}%)</span>
          </div>

          <div style="font-size:0.86rem; color:var(--text-muted); margin: 6px 0 16px 0;">
            Paper: <strong>${PAPERS_INFO[quizzerState.selectedPaper]?.name || quizzerState.selectedPaper}</strong> | Mode: <strong>${quizzerState.mode.toUpperCase()}</strong>
          </div>

          <div class="result-stats-row">
            <div class="stat-box stat-correct">
              <div class="stat-val">${correct}</div>
              <div class="stat-label">Correct (+${rawScore})</div>
            </div>
            <div class="stat-box stat-wrong">
              <div class="stat-val">${wrong}</div>
              <div class="stat-label">Wrong (-${penalty})</div>
            </div>
            <div class="stat-box stat-unattempted">
              <div class="stat-val">${unattempted}</div>
              <div class="stat-label">Unanswered</div>
            </div>
            <div class="stat-box" style="background:var(--bg-card-subtle); border:1px solid var(--border);">
              <div class="stat-val" style="color:var(--primary);">${accuracy}%</div>
              <div class="stat-label">Accuracy</div>
            </div>
          </div>

          <!-- Paper-wise Diagnostic Matrix -->
          <div style="margin-top:20px; text-align:left; background:var(--bg-card); border:1px solid var(--border); border-radius:8px; padding:12px 16px;">
            <h4 style="margin:0 0 8px 0; font-size:0.92rem; color:var(--text-main);">📊 Paper-Wise Performance & Diagnostic Matrix</h4>
            <table style="width:100%; border-collapse:collapse; font-size:0.82rem;">
              <thead>
                <tr style="background:var(--bg-card-subtle); color:var(--text-muted);">
                  <th style="padding:6px 10px; text-align:left;">Paper</th>
                  <th style="padding:6px 10px; text-align:center;">Total</th>
                  <th style="padding:6px 10px; text-align:center;">Correct</th>
                  <th style="padding:6px 10px; text-align:center;">Wrong</th>
                  <th style="padding:6px 10px; text-align:center;">Net Score</th>
                  <th style="padding:6px 10px; text-align:center;">Diagnostic</th>
                </tr>
              </thead>
              <tbody>
                ${diagRows}
              </tbody>
            </table>
          </div>

          <div style="display:flex; justify-content:center; gap:12px; margin-top:20px; flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="restartQuizzerQuiz()">🔄 Start Fresh Quiz</button>
            ${missedList.length > 0 ? `<button class="btn btn-warning" onclick="retakeMissedQuizzer()">🎯 Retake ${missedList.length} Missed Questions</button>` : ''}
            <button class="btn btn-outline" onclick="reviewFullQuizzer()">📋 Review Detailed Explanations</button>
          </div>
        </div>

        <div id="quizzerDetailedReview" style="margin-top:24px;"></div>
      `;
      resultsArea.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  window.retakeMissedQuizzer = function() {
    const missed = [];
    quizzerState.activeList.forEach((q, idx) => {
      if (!quizzerState.userAnswers.hasOwnProperty(idx) || quizzerState.userAnswers[idx] !== q.ans) {
        missed.push(q);
      }
    });

    if (missed.length === 0) {
      alert("No missed questions! You got 100%!");
      return;
    }

    quizzerState.activeList = missed;
    quizzerState.currentIndex = 0;
    quizzerState.userAnswers = {};
    quizzerState.isSubmitted = false;
    quizzerState.mode = "practice";

    const resultsArea = document.getElementById("quizzerResultsArea");
    const activeArea = document.getElementById("quizzerActiveArea");
    if (resultsArea) resultsArea.style.display = "none";
    if (activeArea) activeArea.style.display = "block";

    renderQuizzerQuestion();
    renderQuizzerPalette();
    updateQuizzerScoreLive();
  };

  window.reviewFullQuizzer = function() {
    const revDiv = document.getElementById("quizzerDetailedReview");
    if (!revDiv) return;

    let html = `
      <div style="margin-top:16px; border-top:1px solid var(--border); padding-top:16px;">
        <h3 style="margin-bottom:12px;">Detailed Question-by-Question Review</h3>
    `;

    quizzerState.activeList.forEach((q, idx) => {
      const chosen = quizzerState.userAnswers[idx];
      const isCorrect = chosen === q.ans;
      const isAnswered = quizzerState.userAnswers.hasOwnProperty(idx);

      html += `
        <div class="review-q-item ${isCorrect ? 'rev-correct' : (isAnswered ? 'rev-wrong' : 'rev-skipped')}" style="margin-bottom:14px; padding:12px 14px; border-radius:8px; border:1px solid var(--border); background:var(--bg-card);">
          <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
            <span class="badge" style="font-size:0.75rem;">Q${idx + 1} • ${q.paperBadge}</span>
            <span style="font-weight:600; font-size:0.8rem; color:${isCorrect ? 'var(--success)' : (isAnswered ? 'var(--danger)' : 'var(--text-muted)')};">
              ${isCorrect ? '✓ Correct' : (isAnswered ? '✗ Incorrect' : '○ Skipped')}
            </span>
          </div>
          <div style="font-weight:600; font-size:0.92rem; margin-bottom:8px;">${escapeHtml(q.q)}</div>
          <div style="font-size:0.88rem; display:grid; gap:4px; margin-bottom:8px;">
      `;

      q.opts.forEach((opt, oIdx) => {
        let optStyle = "padding:4px 8px; border-radius:4px;";
        if (oIdx === q.ans) {
          optStyle += " background:rgba(34, 197, 94, 0.15); font-weight:600; color:var(--success); border:1px solid rgba(34, 197, 94, 0.4);";
        } else if (oIdx === chosen) {
          optStyle += " background:rgba(239, 68, 68, 0.15); color:var(--danger); border:1px solid rgba(239, 68, 68, 0.4);";
        }
        html += `<div style="${optStyle}">${String.fromCharCode(65 + oIdx)}. ${escapeHtml(opt)}</div>`;
      });

      html += `
          </div>
          <div style="font-size:0.82rem; color:var(--text-muted); background:var(--bg-main); padding:8px 10px; border-radius:6px; border-left:3px solid var(--primary);">
            <strong>Explanation:</strong> ${escapeHtml(q.hint)}
          </div>
        </div>
      `;
    });

    html += `</div>`;
    revDiv.innerHTML = html;
  };

  // ==========================================
  // 3. SAS ONE-LINERS STATE & ENGINE
  // ==========================================
  let allOneLiners = []; // Flat list with id
  let oneLinerState = {
    initialized: false,
    selectedPaper: "ALL",
    searchQuery: "",
    onlyStarred: false,
    pageSize: 50,
    currentPage: 1,
    filteredList: [],
    starredIds: new Set(),
    srsFilter: "ALL",
    srsRatings: {}
  };

  
  function loadSRSRatings() {
    try {
      const saved = localStorage.getItem("sas_srs_ratings");
      if (saved) {
        oneLinerState.srsRatings = JSON.parse(saved);
      }
    } catch(e) {}
  }

  function saveSRSRatings() {
    try {
      localStorage.setItem("sas_srs_ratings", JSON.stringify(oneLinerState.srsRatings));
      updateSRSCountBadges();
    } catch(e) {}
  }

  function updateSRSCountBadges() {
    const hardCount = Object.values(oneLinerState.srsRatings).filter(r => r === 'hard').length;
    const goodCount = Object.values(oneLinerState.srsRatings).filter(r => r === 'good').length;
    const hardEl = document.getElementById("srsHardCount");
    const goodEl = document.getElementById("srsGoodCount");
    if (hardEl) hardEl.textContent = hardCount;
    if (goodEl) goodEl.textContent = goodCount;
  }

  window.rateSRSOneLiner = function(id, rating) {
    if (oneLinerState.srsRatings[id] === rating) {
      delete oneLinerState.srsRatings[id]; // Toggle off
    } else {
      oneLinerState.srsRatings[id] = rating;
    }
    saveSRSRatings();
    renderOneLinersList();
  }
  window.filterOneLiners = filterOneLiners;;

  window.toggleSRSFilter = function(filter) {
    if (oneLinerState.srsFilter === filter) {
      oneLinerState.srsFilter = "ALL";
    } else {
      oneLinerState.srsFilter = filter;
    }
    const btnHard = document.getElementById("btnHardOnly");
    const btnGood = document.getElementById("btnGoodOnly");
    if (btnHard) btnHard.classList.toggle("active", oneLinerState.srsFilter === "hard");
    if (btnGood) btnGood.classList.toggle("active", oneLinerState.srsFilter === "good");
    oneLinerState.currentPage = 1;
    filterOneLiners();
  };

  function loadStarredOneLiners() {
    try {
      const saved = localStorage.getItem("sas_starred_oneliners");
      if (saved) {
        oneLinerState.starredIds = new Set(JSON.parse(saved));
      }
    } catch (e) {
      console.error("[OneLiners] Failed to load starred items", e);
    }
  }

  function saveStarredOneLiners() {
    try {
      localStorage.setItem("sas_starred_oneliners", JSON.stringify(Array.from(oneLinerState.starredIds)));
    } catch (e) {
      console.error("[OneLiners] Failed to save starred items", e);
    }
  }

  function buildOneLinersDatabase() {
    if (allOneLiners.length > 0) return;
    if (!window.SAS_ONELINERS) {
      console.warn("[SAS OneLiners] SAS_ONELINERS not loaded.");
      return;
    }

    loadStarredOneLiners();
    loadSRSRatings();
    updateSRSCountBadges();
    let idCounter = 1;

    for (const [paperKey, factList] of Object.entries(window.SAS_ONELINERS)) {
      factList.forEach(item => {
        allOneLiners.push({
          id: `ol_${idCounter++}`,
          paper: item.paper || paperKey,
          chapterId: item.chapterId || "",
          chapter: item.chapter || "",
          topic: item.topic || "Core Codal Rule",
          fact: item.fact || "",
          tag: item.tag || "Codal Key Fact"
        });
      });
    }

    console.log(`[SAS OneLiners] Loaded ${allOneLiners.length} one-liners.`);
    const countBadge = document.getElementById("onelinerCountBadge");
    if (countBadge) countBadge.textContent = `${allOneLiners.length.toLocaleString()} Facts`;
  }

  function initOneLiners() {
    buildOneLinersDatabase();
    updateStarredCountBadge();
    filterOneLiners();
    oneLinerState.initialized = true;
  }

  function updateStarredCountBadge() {
    const badge = document.getElementById("starredCount");
    if (badge) badge.textContent = oneLinerState.starredIds.size;
  }

  window.selectOneLinerPaper = function(paperCode) {
    oneLinerState.selectedPaper = paperCode;
    oneLinerState.selectedChapterId = "ALL";
    oneLinerState.currentPage = 1;

    const selP = document.getElementById("onelinerPaperSelect");
    if (selP) selP.value = paperCode;

    // Update pill buttons if present
    const pills = document.querySelectorAll("#onelinerPaperPills .pill-btn");
    pills.forEach(p => {
      const onclickAttr = p.getAttribute("onclick") || "";
      p.classList.toggle("active", onclickAttr.includes(`'${paperCode}'`));
    });

    filterOneLiners();
  };

  let searchDebounce = null;
  window.onOneLinerSearch = function(inputEl) {
    if (searchDebounce) clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      oneLinerState.searchQuery = (inputEl.value || "").trim().toLowerCase();
      oneLinerState.currentPage = 1;
      filterOneLiners();
    }, 150);
  };

  window.toggleStarredOneLiners = function() {
    oneLinerState.onlyStarred = !oneLinerState.onlyStarred;
    oneLinerState.currentPage = 1;
    const btn = document.getElementById("btnStarredOnly");
    if (btn) btn.classList.toggle("active", oneLinerState.onlyStarred);
    filterOneLiners();
  };

  window.onOneLinerPageSizeChange = function() {
    const sel = document.getElementById("onelinerPageSize");
    if (sel) {
      const val = sel.value;
      oneLinerState.pageSize = val === "ALL" ? 99999 : parseInt(val, 10);
      oneLinerState.currentPage = 1;
      filterOneLiners();
    }
  };

  function filterOneLiners() {
    if (allOneLiners.length === 0) buildOneLinersDatabase();

    const pFilter = oneLinerState.selectedPaper;
    const sInput = document.getElementById("onelinerSearchInput");
    if (sInput) oneLinerState.searchQuery = (sInput.value || "").trim().toLowerCase();
    const query = oneLinerState.searchQuery;
    const starredOnly = oneLinerState.onlyStarred;

    oneLinerState.filteredList = allOneLiners.filter(item => {
      if (pFilter !== "ALL" && item.paper !== pFilter) return false;
      if (oneLinerState.selectedChapterId && oneLinerState.selectedChapterId !== "ALL") {
        if (item.chapterId && item.chapterId !== oneLinerState.selectedChapterId) return false;
      }
      if (starredOnly && !oneLinerState.starredIds.has(item.id)) return false;
      if (oneLinerState.srsFilter !== "ALL") {
        const rating = oneLinerState.srsRatings[item.id];
        if (oneLinerState.srsFilter === "hard" && rating !== "hard") return false;
        if (oneLinerState.srsFilter === "good" && rating !== "good") return false;
        if (oneLinerState.srsFilter === "easy" && rating !== "easy") return false;
      }
      if (query) {
        const text = `${item.paper} ${item.topic} ${item.tag} ${item.fact}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    });

    renderOneLinersList();
  }
  window.filterOneLiners = filterOneLiners;

  function renderOneLinersList() {
    const listContainer = document.getElementById("onelinersList");
    const countText = document.getElementById("onelinerCountText");
    const topPag = document.getElementById("onelinerPagination");
    const btmPag = document.getElementById("onelinerPaginationBottom");

    const totalFiltered = oneLinerState.filteredList.length;
    if (countText) {
      countText.innerHTML = `Showing <strong>${totalFiltered.toLocaleString()}</strong> one-liners ${oneLinerState.onlyStarred ? '(Starred Only)' : ''}`;
    }

    if (totalFiltered === 0) {
      if (listContainer) {
        listContainer.innerHTML = `
          <div style="text-align:center; padding:40px 20px; color:var(--text-muted);">
            <div style="font-size:2rem; margin-bottom:8px;">🔍</div>
            <p>No one-liners found matching your filters.</p>
            <button class="btn btn-small" onclick="resetOneLinerFilters()" style="margin-top:8px;">Reset Filters</button>
          </div>
        `;
      }
      if (topPag) topPag.innerHTML = "";
      if (btmPag) btmPag.innerHTML = "";
      return;
    }

    // Pagination math
    const pageSize = oneLinerState.pageSize;
    const totalPages = Math.ceil(totalFiltered / pageSize);
    if (oneLinerState.currentPage > totalPages) oneLinerState.currentPage = totalPages;
    const currPage = oneLinerState.currentPage;

    const startIdx = (currPage - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, totalFiltered);
    const pageItems = oneLinerState.filteredList.slice(startIdx, endIdx);

    // Render items
    let html = "";
    pageItems.forEach((item, idx) => {
      const isStarred = oneLinerState.starredIds.has(item.id);
      const srsVal = oneLinerState.srsRatings[item.id] || "";
      const highlightedFact = highlightKeywords(escapeHtml(item.fact), oneLinerState.searchQuery);

      html += `
        <div class="oneliner-card" id="${item.id}">
          <div class="oneliner-card-header">
            <div class="oneliner-card-meta">
              <span class="badge oneliner-paper-badge">${escapeHtml(item.paper)}</span>
              <span class="oneliner-topic-tag">${escapeHtml(item.topic)}</span>
              ${item.tag ? `<span class="oneliner-subtag">${escapeHtml(item.tag)}</span>` : ''}
            </div>
            <div class="oneliner-card-actions">
              <div class="srs-chips-row">
                <button class="srs-chip srs-chip-hard ${srsVal === 'hard' ? 'active' : ''}" onclick="rateSRSOneLiner('${item.id}', 'hard')" title="Hard: Review Daily">🔴 Hard</button>
                <button class="srs-chip srs-chip-good ${srsVal === 'good' ? 'active' : ''}" onclick="rateSRSOneLiner('${item.id}', 'good')" title="Good: Mastered Soon">🟡 Good</button>
                <button class="srs-chip srs-chip-easy ${srsVal === 'easy' ? 'active' : ''}" onclick="rateSRSOneLiner('${item.id}', 'easy')" title="Easy: Mastered">🟢 Easy</button>
              </div>
              <button class="action-btn-circle ${isStarred ? 'starred' : ''}" onclick="toggleStarOneLiner('${item.id}', this)" title="${isStarred ? 'Remove from Starred' : 'Star for Revision'}">
                ${isStarred ? '★' : '☆'}
              </button>
              <button class="action-btn-circle" onclick="readOneLinerCard('${item.id}')" title="Listen Aloud">
                🔊
              </button>
              <button class="action-btn-circle" onclick="copyOneLinerCard('${item.id}', this)" title="Copy Fact">
                📋
              </button>
            </div>
          </div>
          <div class="oneliner-card-body" id="fact_${item.id}">
            ${highlightedFact}
          </div>
        </div>
      `;
    });

    if (listContainer) listContainer.innerHTML = html;

    // Render Pagination Controls
    const pagHtml = totalPages > 1 ? `
      <div class="pag-wrapper">
        <button class="btn-pag" onclick="goToOnelinerPage(1)" ${currPage === 1 ? 'disabled' : ''} title="First Page">«</button>
        <button class="btn-pag" onclick="goToOnelinerPage(${currPage - 1})" ${currPage === 1 ? 'disabled' : ''} title="Previous Page">‹</button>
        <span class="pag-info">Page <strong>${currPage}</strong> of <strong>${totalPages}</strong> (${startIdx + 1}–${endIdx} of ${totalFiltered})</span>
        <button class="btn-pag" onclick="goToOnelinerPage(${currPage + 1})" ${currPage === totalPages ? 'disabled' : ''} title="Next Page">›</button>
        <button class="btn-pag" onclick="goToOnelinerPage(${totalPages})" ${currPage === totalPages ? 'disabled' : ''} title="Last Page">»</button>
      </div>
    ` : "";

    if (topPag) topPag.innerHTML = pagHtml;
    if (btmPag) btmPag.innerHTML = pagHtml;
  }

  function highlightKeywords(text, query) {
    if (!query || query.length < 2) return text;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    return text.replace(regex, '<mark class="highlight-mark">$1</mark>');
  }

  window.goToOnelinerPage = function(p) {
    oneLinerState.currentPage = p;
    renderOneLinersList();
    const panel = document.getElementById("panel_sas_oneliner");
    if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  window.resetOneLinerFilters = function() {
    oneLinerState.selectedPaper = "ALL";
    oneLinerState.searchQuery = "";
    oneLinerState.onlyStarred = false;
    oneLinerState.currentPage = 1;

    const sInput = document.getElementById("onelinerSearchInput");
    if (sInput) sInput.value = "";

    const btn = document.getElementById("btnStarredOnly");
    if (btn) btn.classList.remove("active");

    const pills = document.querySelectorAll("#onelinerPaperPills .filter-pill");
    pills.forEach((p, idx) => p.classList.toggle("active", idx === 0));

    filterOneLiners();
  };

  window.toggleStarOneLiner = function(id, btnEl) {
    if (oneLinerState.starredIds.has(id)) {
      oneLinerState.starredIds.delete(id);
      if (btnEl) {
        btnEl.classList.remove("starred");
        btnEl.innerHTML = "☆";
        btnEl.title = "Star for Revision";
      }
    } else {
      oneLinerState.starredIds.add(id);
      if (btnEl) {
        btnEl.classList.add("starred");
        btnEl.innerHTML = "★";
        btnEl.title = "Remove from Starred";
      }
    }
    saveStarredOneLiners();
    updateStarredCountBadge();

    // If currently filtering starred only, re-filter
    if (oneLinerState.onlyStarred) {
      filterOneLiners();
    }
  };

  window.readOneLinerCard = function(id) {
    const item = allOneLiners.find(x => x.id === id);
    if (!item) return;

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const text = `${item.paper}. ${item.topic}. ${item.fact}`;
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      utter.pitch = 1.0;
      window.speechSynthesis.speak(utter);
    } else {
      alert("Text-to-speech not supported in this browser.");
    }
  };

  window.copyOneLinerCard = function(id, btnEl) {
    const item = allOneLiners.find(x => x.id === id);
    if (!item) return;

    const text = `[${item.paper}] ${item.topic}\n• ${item.fact}`;
    navigator.clipboard.writeText(text).then(() => {
      const orig = btnEl.innerHTML;
      btnEl.innerHTML = "✓";
      btnEl.style.color = "var(--success)";
      setTimeout(() => {
        btnEl.innerHTML = orig;
        btnEl.style.color = "";
      }, 1500);
    }).catch(err => {
      console.error("Failed to copy", err);
    });
  };

  window.readAllFilteredOneLiners = function() {
    const currItems = oneLinerState.filteredList.slice(
      (oneLinerState.currentPage - 1) * oneLinerState.pageSize,
      oneLinerState.currentPage * oneLinerState.pageSize
    );

    if (currItems.length === 0) {
      alert("No one-liners to read.");
      return;
    }

    if (!("speechSynthesis" in window)) {
      alert("Speech synthesis is not available.");
      return;
    }

    window.speechSynthesis.cancel();
    alert(`Reading aloud ${currItems.length} one-liners from current page. Click speech controls to stop anytime.`);

    let idx = 0;
    function speakNext() {
      if (idx >= currItems.length) return;
      const it = currItems[idx++];
      const utter = new SpeechSynthesisUtterance(`${it.paper}: ${it.fact}`);
      utter.onend = speakNext;
      utter.onerror = () => {};
      window.speechSynthesis.speak(utter);
    }
    speakNext();
  };

  window.copyFilteredOneLiners = function() {
    if (oneLinerState.filteredList.length === 0) {
      alert("No one-liners to copy.");
      return;
    }

    let text = `# SAS Civil Accounts High-Yield One-Liners (${oneLinerState.selectedPaper})\n\n`;
    oneLinerState.filteredList.forEach(item => {
      text += `### [${item.paper}] ${item.topic}\n- **Fact**: ${item.fact}\n- **Category**: ${item.tag}\n\n`;
    });

    navigator.clipboard.writeText(text).then(() => {
      alert(`Copied ${oneLinerState.filteredList.length} one-liners to clipboard!`);
    }).catch(e => {
      console.error("Clipboard copy failed", e);
    });
  };

  // ==========================================
  // 4. GLOBAL TAB ROUTING & RESPONSIVE COLLAPSE
  // ==========================================
  window.collapseMobileSidebar = function() {
    const sidebar = document.querySelector('.sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const container = document.querySelector('.app-container');
    if (sidebar) sidebar.classList.remove('mobile-open');
    if (backdrop) backdrop.classList.remove('active');
    if (container) container.classList.remove('sidebar-mobile-open');
  };

  window.toggleMobileSidebar = function() {
    const sidebar = document.querySelector('.sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const container = document.querySelector('.app-container');

    if (window.innerWidth <= 850) {
      const isOpen = sidebar && sidebar.classList.contains('mobile-open');
      if (isOpen) {
        window.collapseMobileSidebar();
      } else {
        if (sidebar) sidebar.classList.add('mobile-open');
        if (backdrop) backdrop.classList.add('active');
        if (container) container.classList.add('sidebar-mobile-open');
      }
    } else {
      if (container) container.classList.toggle('sidebar-collapsed');
    }
  };

  const originalSwitchTab = window.switchTab;

  window.switchTab = function(tabId) {
    if (window.SasAuth && window.SasAuth.userProfile && typeof window.SasAuth.hasPlatformAccess === "function" && !window.SasAuth.hasPlatformAccess()) {
      if (typeof window.enforceAccessState === "function") {
        window.enforceAccessState({ openModalIfLocked: true });
      } else if (typeof window.openPaywallModal === "function") {
        window.openPaywallModal();
      }
      return;
    }

    if (typeof originalSwitchTab === "function") {
      originalSwitchTab(tabId);
    } else {
      document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.remove("active"));
      const targetBtn = document.getElementById(`tabBtn_${tabId}`);
      const targetPanel = document.getElementById(`panel_${tabId}`);
      if (targetBtn) targetBtn.classList.add("active");
      if (targetPanel) targetPanel.classList.add("active");
    }

    // Sync Top-Right Navigation Tabs
    const topQuizzer = document.getElementById("topNavBtn_quizzer");
    const topOneliner = document.getElementById("topNavBtn_oneliner");
    if (topQuizzer) topQuizzer.classList.toggle("active", tabId === "sas_quizzer");
    if (topOneliner) topOneliner.classList.toggle("active", tabId === "sas_oneliner");

    // Hide section header card on quizzer or oneliner tabs for full height view
    const secHeader = document.querySelector(".section-header-card");
    if (secHeader) {
      if (tabId === "sas_quizzer" || tabId === "sas_oneliner") {
        secHeader.style.display = "none";
      } else {
        secHeader.style.display = "";
      }
    }

    // Scroll content container smoothly to top
    const contentBody = document.querySelector(".content-body");
    if (contentBody) {
      contentBody.scrollTop = 0;
    }

    // Auto-collapse mobile sidebar when switching to right side views
    if (window.innerWidth <= 850) {
      window.collapseMobileSidebar();
    }

    // Lazy-load heavy data bundles on demand (saves ~11 MB on initial page load)
    function ensureLazyScript(src) {
      window.__sasLazyScripts = window.__sasLazyScripts || {};
      if (window.__sasLazyScripts[src]) return window.__sasLazyScripts[src];
      window.__sasLazyScripts[src] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = src;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => {
          delete window.__sasLazyScripts[src];
          reject(new Error(`Failed to load ${src}`));
        };
        document.head.appendChild(s);
      });
      return window.__sasLazyScripts[src];
    }

    // Initialize SAS Quizzer on demand
    if (tabId === "sas_quizzer") {
      if (!window.SAS_QUIZ_BANK) {
        ensureLazyScript("quiz_bank.js?v=1.8.0").then(() => {
          if (!quizzerState.initialized) initQuizzer();
          else updateQuizzerSidebarStats();
        }).catch((err) => console.error(err));
      } else if (!quizzerState.initialized) {
        initQuizzer();
      }
    }

    // Initialize SAS One-Liners on demand
    if (tabId === "sas_oneliner") {
      if (!window.SAS_ONELINERS_RAW) {
        ensureLazyScript("oneliners_data.js?v=1.8.0").then(() => {
          if (!oneLinerState.initialized) initOneLiners();
        }).catch((err) => console.error(err));
      } else if (!oneLinerState.initialized) {
        initOneLiners();
      }
    }

    // Render Favorites on demand
    if (tabId === "sas_favorites") {
      if (!window.SAS_QUIZ_BANK) {
        ensureLazyScript("quiz_bank.js?v=1.8.0").then(() => {
          buildQuizzerDatabase();
          renderFavoritesPanel();
        }).catch((err) => console.error(err));
      } else {
        buildQuizzerDatabase();
        renderFavoritesPanel();
      }
    }
  };

  // ==========================================
  // 5. FAVORITE QUESTIONS ENGINE & SYLLABUS SYNC
  // ==========================================
  let favoriteQuestionsMap = {};
  try {
    const savedFavs = localStorage.getItem("sas_favorite_questions");
    if (savedFavs) favoriteQuestionsMap = JSON.parse(savedFavs) || {};
  } catch (e) {
    favoriteQuestionsMap = {};
  }

  function saveFavoritesStore() {
    try {
      localStorage.setItem("sas_favorite_questions", JSON.stringify(favoriteQuestionsMap));
      if (window.SasAuth && typeof window.SasAuth.syncProgressToCloud === "function") {
        window.SasAuth.syncProgressToCloud({
          starredOneLiners: Object.values(favoriteQuestionsMap).slice(0, 1000),
        });
      }
    } catch (e) {}
    updateFavoritesBadges();
  }

  window.reloadFavoritesFromStorage = function() {
    try {
      const savedFavs = localStorage.getItem("sas_favorite_questions");
      favoriteQuestionsMap = savedFavs ? (JSON.parse(savedFavs) || {}) : {};
    } catch (e) {
      favoriteQuestionsMap = {};
    }
    updateFavoritesBadges();
    const favPanel = document.getElementById("panel_sas_favorites");
    if (favPanel && favPanel.classList.contains("active")) {
      renderFavoritesPanel();
    }
  };

  function getFavKey(q) {
    return (q.q || "").trim().toLowerCase().slice(0, 120);
  }

  function updateFavoritesBadges() {
    const count = Object.keys(favoriteQuestionsMap).length;
    const sb = document.getElementById("sidebarFavCount");
    const pb = document.getElementById("favoritesTotalBadge");
    if (sb) sb.textContent = count;
    if (pb) pb.textContent = `${count} Saved`;
  }

  function updateQuizzerFavoriteButton(q) {
    const btn = document.getElementById("btnFavQuestion");
    if (!btn || !q) return;
    const isFav = !!favoriteQuestionsMap[getFavKey(q)];
    btn.classList.toggle("favorited", isFav);
    btn.innerHTML = isFav ? "⭐ Favorited" : "☆ Like / Favorite";
  }

  window.toggleCurrentQuizzerFavorite = function() {
    const q = quizzerState.activeList[quizzerState.currentIndex];
    if (!q) return;
    const key = getFavKey(q);
    if (favoriteQuestionsMap[key]) {
      delete favoriteQuestionsMap[key];
    } else {
      favoriteQuestionsMap[key] = {
        key,
        id: q.id,
        q: q.q,
        opts: q.opts,
        ans: q.ans,
        hint: q.hint,
        paper: q.paper,
        paperBadge: q.paperBadge,
        chId: q.chId,
        chapterTitle: q.chapterTitle
      };
    }
    saveFavoritesStore();
    updateQuizzerFavoriteButton(q);
  };

  window.removeFavoriteQuestion = function(encodedKey) {
    const key = decodeURIComponent(encodedKey);
    delete favoriteQuestionsMap[key];
    saveFavoritesStore();
    renderFavoritesPanel();
    const curQ = quizzerState.activeList[quizzerState.currentIndex];
    if (curQ) updateQuizzerFavoriteButton(curQ);
  };

  window.clearAllFavorites = function() {
    if (!Object.keys(favoriteQuestionsMap).length) return;
    if (!confirm("Remove all saved favorite questions?")) return;
    favoriteQuestionsMap = {};
    saveFavoritesStore();
    renderFavoritesPanel();
  };

  window.renderFavoritesPanel = function() {
    updateFavoritesBadges();
    const container = document.getElementById("favoritesListContainer");
    if (!container) return;
    const list = Object.values(favoriteQuestionsMap);
    if (!list.length) {
      container.innerHTML = `<div class="source-empty" style="margin-top:16px;">No favorite questions yet. Click <strong>☆ Like / Favorite</strong> on any question in <strong>Quizzes</strong> to save it here automatically!</div>`;
      return;
    }
    const letters = ["A", "B", "C", "D", "E"];
    container.innerHTML = list.map((q, idx) => `
      <div class="fav-q-card">
        <div class="fav-q-header">
          <span class="quizzer-meta-tag" style="margin:0;">${escapeHtml(q.paperBadge || q.paper)} • ${escapeHtml(q.chapterTitle || "")}</span>
          <button class="btn-small" onclick="removeFavoriteQuestion('${encodeURIComponent(q.key)}')" title="Remove from Favorites">✕ Remove</button>
        </div>
        <div class="fav-q-text"><strong>Q${idx + 1}.</strong> ${escapeHtml(q.q)}</div>
        <div class="fav-q-opts">
          ${(q.opts || []).map((o, oi) => `
            <div class="fav-q-opt ${oi === q.ans ? "is-correct" : ""}">
              <strong>${letters[oi]}.</strong> ${escapeHtml(o)} ${oi === q.ans ? "✓" : ""}
            </div>
          `).join("")}
        </div>
        ${q.hint ? `<div class="fav-q-hint">💡 ${escapeHtml(q.hint)}</div>` : ""}
      </div>
    `).join("");
  };

  window.practiceFavoritesQuiz = function() {
    const list = Object.values(favoriteQuestionsMap);
    if (!list.length) {
      alert("You have no favorite questions yet. Like some questions in Quizzes first!");
      return;
    }
    if (typeof window.switchTab === "function") window.switchTab("sas_quizzer");
    if (!quizzerState.initialized) buildQuizzerDatabase();
    
    // Switch to practice mode for favorites so instant hints are shown and timer is cleared
    quizzerState.mode = "practice";
    const btnP = document.getElementById("btnModePractice");
    const btnE = document.getElementById("btnModeExam");
    if (btnP) btnP.classList.add("active");
    if (btnE) btnE.classList.remove("active");
    stopQuizzerTimer();

    quizzerState.activeList = list.slice().sort(() => Math.random() - 0.5);
    quizzerState.currentIndex = 0;
    quizzerState.userAnswers = {};
    quizzerState.isSubmitted = false;

    // Update Topic dropdown to indicate Favorites Practice
    const selTopic = document.getElementById("quizzerTopicSelect");
    if (selTopic) {
      selTopic.innerHTML = `<option value="FAVORITES" selected>⭐ Saved Favorites (${list.length} Questions)</option>`;
    }
    // Deselect specific paper pills to avoid confusion
    document.querySelectorAll("#quizzerPaperPills .pill-btn").forEach(btn => btn.classList.remove("active"));

    const resultsArea = document.getElementById("quizzerResultsArea");
    const activeArea = document.getElementById("quizzerActiveArea");
    if (resultsArea) resultsArea.style.display = "none";
    if (activeArea) activeArea.style.display = "block";
    renderQuizzerQuestion();
    renderQuizzerPalette();
    updateQuizzerScoreLive();
  };

  window.syncQuizzerWithSyllabus = function(paperCode, chId) {
    if (!allQuizzerQuestions.length) buildQuizzerDatabase();
    const normP = normalizePaperCode(paperCode);
    quizzerState.selectedPaper = normP;
    if (window.SAS_QUIZ_SUBTOPICS && window.SAS_QUIZ_SUBTOPICS[chId]) {
      expandedTopicGroups.add(chId);
    }
    populateQuizzerTopicSelect();
    const sel = document.getElementById("quizzerTopicSelect");
    const hasChapterQs = allQuizzerQuestions.some(q => q.chId === chId);
    quizzerState.selectedTopic = hasChapterQs ? chId : "ALL";
    if (sel) sel.value = quizzerState.selectedTopic;
    const selP = document.getElementById("quizzerPaperSelect");
    if (selP) selP.value = paperCode;
    // Highlight paper pill
    document.querySelectorAll("#quizzerPaperPills .pill-btn").forEach(btn => {
      const attr = btn.getAttribute("onclick") || "";
      btn.classList.toggle("active", attr.includes(`'${paperCode}'`));
    });
    if (typeof renderSyllabusTopicsExplorer === "function") renderSyllabusTopicsExplorer();
    restartQuizzerQuiz();
    quizzerState.initialized = true;
  };

  window.syncOneLinerWithSyllabus = function(paperCode, chId) {
    if (!allOneLiners.length) buildOneLinersDatabase();
    oneLinerState.selectedPaper = paperCode;
    oneLinerState.selectedChapterId = chId || "ALL";
    oneLinerState.currentPage = 1;
    const selP = document.getElementById("onelinerPaperSelect");
    if (selP) selP.value = paperCode;
    document.querySelectorAll("#onelinerPaperPills .pill-btn").forEach(btn => {
      const attr = btn.getAttribute("onclick") || "";
      btn.classList.toggle("active", attr.includes(`'${paperCode}'`));
    });
    filterOneLiners();
    oneLinerState.initialized = true;
  };

  function attachLayoutListeners() {
    const mainContent = document.querySelector(".main-content");
    if (mainContent) {
      // Auto-collapse syllabus on mobile when accessing right side of page
      mainContent.addEventListener("click", (e) => {
        if (window.innerWidth <= 850) {
          const sidebar = document.querySelector(".sidebar");
          if (sidebar && sidebar.classList.contains("mobile-open")) {
            if (!e.target.closest("#btnMobileMenu") && !e.target.closest(".btn-toggle-sidebar")) {
              window.collapseMobileSidebar();
            }
          }
        }
      });
    }

    // Auto-collapse when selecting a chapter or section in the syllabus list
    const papersList = document.getElementById("papersList");
    if (papersList) {
      papersList.addEventListener("click", (e) => {
        if (e.target.closest(".section-item") || e.target.closest(".chapter-item")) {
          if (window.innerWidth <= 850) {
            setTimeout(() => {
              window.collapseMobileSidebar();
            }, 120);
          }
        }
      });
    }

    // Add close button to sidebar header for mobile / drawer view
    const brandRow = document.querySelector(".sidebar-brand-row");
    if (brandRow && !document.getElementById("btnSidebarHeaderClose")) {
      const closeBtn = document.createElement("button");
      closeBtn.id = "btnSidebarHeaderClose";
      closeBtn.className = "btn-sidebar-close";
      closeBtn.innerHTML = "✕";
      closeBtn.title = "Collapse Syllabus";
      closeBtn.onclick = function(e) {
        e.stopPropagation();
        window.toggleMobileSidebar();
      };
      brandRow.appendChild(closeBtn);
    }
  }

  // Keyboard navigation for Quizzer (1-4 for options, arrows for prev/next)
  document.addEventListener("keydown", function(e) {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
    const activePanel = document.getElementById("panel_sas_quizzer");
    if (!activePanel || !activePanel.classList.contains("active")) return;
    if (quizzerState.isSubmitted) return;

    if (e.key === "ArrowLeft") {
      e.preventDefault();
      window.navigateQuizzerQ(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      window.navigateQuizzerQ(1);
    } else if (["1", "2", "3", "4"].includes(e.key)) {
      const idx = parseInt(e.key, 10) - 1;
      window.selectQuizzerOption(idx);
    }
  });

  // Helper escape
  function escapeHtml(str) {
    if (!str) return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // Pre-load on DOM ready & setup layout listeners
  function onReadyInit() {
    buildQuizzerDatabase();
    buildOneLinersDatabase();
    updateFavoritesBadges();
    attachLayoutListeners();
  }

  if (document.readyState !== "loading") {
    setTimeout(onReadyInit, 150);
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(onReadyInit, 150);
    });
  }

})();
