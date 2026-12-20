// SAS Civil Accounts Preparation Master Database & Application Logic
// Platform Release: v1.0.0 (Stable Baseline)
window.APP_VERSION = "1.0.0 (Stable Baseline)";



// Enhanced for 39 Official Syllabus Topics & Subtopics across 8 Civil Accounts Papers







const SAS_CURRICULUM = (window.SAS_CURRICULUM && window.SAS_CURRICULUM.length > 0) 



  ? window.SAS_CURRICULUM 



  : [];







// App State



let currentPaperIndex = 0;



let currentSectionIndex = 0;



let currentChapterIndex = 0;



let activeTab = "content";



let speechUtterance = null;
let isSpeaking = false;
let isPaused = false;
let speechChunks = [];
let speechChunkIndex = 0;
let speechSessionId = 0;
let speechStartTimer = null;
let speechChunkStarted = false;
let speechChunkSpeakTs = 0;
let speechRetriedDefaultVoice = false;



let summaryMode = "chapter"; // "chapter" or "section"







// User Store (persisted to localStorage)







// Standalone Direct Gemini AI Caller (Used on Mobile Phone when PC / start_app.py is offline)



const GEMINI_DIRECT_KEY = localStorage.getItem("sas_gemini_api_key") || "";







// Detect if running on GitHub Pages / any cloud host (no local Python backend available)



const IS_CLOUD_HOSTED = !window.location.hostname.includes("localhost") && 



                         !window.location.hostname.includes("127.0.0.1") &&



                         !/^\d+\.\d+\.\d+\.\d+$/.test(window.location.hostname);



async function callDirectGeminiAPI(prompt, systemInstruction = "") {
  if (
    window.SasAuth &&
    typeof window.SasAuth.isWorkerConfigured === "function" &&
    window.SasAuth.isWorkerConfigured() &&
    window.SasAuth.currentUser &&
    typeof window.SasAuth.currentUser.getIdToken === "function"
  ) {
    const idToken = await window.SasAuth.currentUser.getIdToken();
    const res = await fetch(`${window.SasAuth.PAYMENT_WORKER_URL}/ask-ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ prompt, systemInstruction }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.text) return data.text;
    throw new Error(data.error || "AI proxy request failed.");
  }

  const userKey = localStorage.getItem("sas_gemini_api_key") || GEMINI_DIRECT_KEY;
  if (!userKey) {
    throw new Error("AI Tutor is unavailable offline without a configured Cloudflare Worker (GEMINI_API_KEY) or a personal Gemini API key.");
  }

  const candidateModels = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
  let lastError = null;

  for (const model of candidateModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(userKey)}`;
      const payload = { contents: [{ parts: [{ text: prompt }] }] };
      if (systemInstruction) {
        payload.systemInstruction = { parts: [{ text: systemInstruction }] };
      }
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
        return data.candidates[0].content.parts[0].text;
      }
      if (data.error) {
        lastError = new Error(data.error.message || `Error from ${model}`);
        continue;
      }
    } catch (err) {
      lastError = err;
      continue;
    }
  }

  throw lastError || new Error("Failed to connect to Gemini AI service.");
}



let userStore = {
  status: {},
  chapterStatus: {},
  notes: {},
  checklist: {},
  aiSummaries: {},
  aiCrux: {},
  textEditions: {},
  readingBookmarks: {},
  readRules: {}
};
window.userStore = userStore;







// DOM Elements



const papersListEl = document.getElementById("papersList");



const breadcrumbsEl = document.getElementById("breadcrumbs");



const sectionHeadingEl = document.getElementById("sectionHeading");



const weightagePillEl = document.getElementById("weightagePill");



const statusSelectEl = document.getElementById("statusSelect");



const wholeContentEl = document.getElementById("wholeContent");



const cruxContentEl = document.getElementById("cruxContent");



const summaryContentEl = document.getElementById("summaryContent");



const textEditionInputEl = document.getElementById("textEditionInput");



const whatToCoverChecklistEl = document.getElementById("whatToCoverChecklist");



const coverageProgressBadgeEl = document.getElementById("coverageProgressBadge");



const flashcardsListEl = document.getElementById("flashcardsList");



const overallProgressPctEl = document.getElementById("overallProgressPct");



const overallProgressBarEl = document.getElementById("overallProgressBar");



const searchInputEl = document.getElementById("searchInput");



const tutorChatBoxEl = document.getElementById("tutorChatBox");



const tutorInputEl = document.getElementById("tutorInput");



const editionStatusIndicatorEl = document.getElementById("editionStatusIndicator");







// Markdown Formatter



function formatMarkdown(text) {



  if (!text) return "";



  let md = text.replace(/\r\n/g, "\n");



  



  // Code blocks



  md = md.replace(/```([a-z]*)\n([\s\S]*?)```/g, (match, lang, code) => {



    return `<pre><code>${code.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</code></pre>`;



  });



  



  // Headers



  md = md.replace(/^#### (.*$)/gim, '<h4>$1</h4>');



  md = md.replace(/^### (.*$)/gim, '<h3>$1</h3>');



  md = md.replace(/^## (.*$)/gim, '<h2>$1</h2>');



  md = md.replace(/^# (.*$)/gim, '<h1>$1</h1>');
  
  // Horizontal Dividers
  md = md.replace(/^---+$/gm, '<hr class="story-divider">');



  



  // Alerts



  md = md.replace(/^> \[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\] (.*$)/gim, (match, type, content) => {



    return `<blockquote class="alert-box ${type.toLowerCase()}"><strong>${type}:</strong> ${content}</blockquote>`;



  });



  md = md.replace(/^> (.*$)/gim, '<blockquote>$1</blockquote>');



  



  // Bold & Italic & Inline Code



  md = md.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');



  md = md.replace(/\*(.*?)\*/g, '<em>$1</em>');



  md = md.replace(/`([^`]+)`/g, '<code>$1</code>');



  



  // Tables



  if (md.includes("|")) {



    md = md.replace(/^\|(.+)\|$/gim, (match, row) => {



      const cells = row.split("|").map(c => c.trim()).filter(c => c);



      if (cells.some(c => c.startsWith("---") || c.startsWith(":---"))) {



        return "";



      }



      return `<tr>${cells.map(c => `<td>${c}</td>`).join("")}</tr>`;



    });



    md = md.replace(/((?:<tr>.+?<\/tr>\s*)+)/g, '<div class="table-scroll-wrap"><table class="study-table" border="1" cellpadding="6" style="border-collapse: collapse; width: 100%; border-color: var(--border);">$1</table></div>');



  }







  // Lists



  md = md.replace(/^[-*] (.*$)/gim, '<ul><li>$1</li></ul>');



  md = md.replace(/<\/ul>\s*<ul>/g, '');



  md = md.replace(/^\d+\.\s+(.*$)/gim, '<ol><li>$1</li></ol>');



  md = md.replace(/<\/ol>\s*<ol>/g, '');







  // Paragraphs



  const paragraphs = md.split(/\n\n+/);



  const htmlOut = paragraphs.map(p => {
    p = p.trim();
    if (!p) return "";
    if (
      p.startsWith("<h") ||
      p.startsWith("<hr") ||
      p.startsWith("<ul") ||
      p.startsWith("<ol") ||
      p.startsWith("<pre") ||
      p.startsWith("<blockquote") ||
      p.startsWith("<table") ||
      p.startsWith("<details") ||
      p.startsWith("</details") ||
      p.startsWith("<summary")
    ) {
      return p;
    }
    return `<p>${p.replace(/\n/g, "<br>")}</p>`;
  }).join("");

  // Wrap each <h3> rule block into a visual .rule-card without breaking heading IDs
  return htmlOut.replace(/(<h3>[\s\S]*?)(?=<h[123]>|<hr\b|$)/g, '<section class="rule-card">$1</section>');



}







// App Initialization



function initScrollSpyAndStickyBar() {
  const container = document.getElementById("mainContentBody") || window;
  const stickyBar = document.getElementById("stickyReadingBar");
  const progressLine = document.getElementById("readingProgressLine");
  const btnBackToTop = document.getElementById("btnFloatingBackToTop");
  
  const onScroll = () => {
    let scrollTop = 0;
    let scrollHeight = 0;
    let clientHeight = 0;
    
    if (container === window) {
      scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      scrollHeight = document.documentElement.scrollHeight;
      clientHeight = window.innerHeight;
    } else {
      scrollTop = container.scrollTop;
      scrollHeight = container.scrollHeight;
      clientHeight = container.clientHeight;
    }
    
    // 1. Reading Progress Line
    const maxScroll = scrollHeight - clientHeight;
    const progressPct = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100)) : 0;
    if (progressLine) {
      progressLine.style.width = `${progressPct}%`;
    }
    
    // 2. Sticky Bar Visibility (trigger when scrolled past hero card ~220px)
    if (stickyBar) {
      if (scrollTop > 220) {
        stickyBar.classList.add("visible");
      } else {
        stickyBar.classList.remove("visible");
      }
    }
    
    // 3. Floating Back to Top Button
    if (btnBackToTop) {
      if (scrollTop > 450) {
        btnBackToTop.classList.add("visible");
      } else {
        btnBackToTop.classList.remove("visible");
      }
    }
    
    // 4. ScrollSpy for Table of Contents Outline Drawer
    const outlineItems = document.querySelectorAll("#chapterOutlineList .outline-item");
    if (outlineItems.length > 0) {
      let currentActiveId = null;
      outlineItems.forEach(item => {
        const targetId = item.dataset.targetId;
        if (targetId) {
          const targetEl = document.getElementById(targetId);
          if (targetEl) {
            const rect = targetEl.getBoundingClientRect();
            if (rect.top <= 140) {
              currentActiveId = targetId;
            }
          }
        }
      });
      
      outlineItems.forEach(item => {
        if (item.dataset.targetId === currentActiveId) {
          item.classList.add("active");
        } else {
          item.classList.remove("active");
        }
      });
    }
  };
  
  if (container === window) {
    window.addEventListener("scroll", onScroll, { passive: true });
  } else {
    container.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
  }
}

function initApp() {
  loadUserProgress();
  initCountdown();
  renderPapersNav();
  loadCurrentSection();
  initSpeechSynthesis();
  initSearch();
  initKeyboardNav();
  initScrollSpyAndStickyBar();
  updateProgressUI();
}







// 6-Month Countdown



function initCountdown() {



  const countdownEl = document.getElementById("countdownTimer");



  if (!countdownEl) return;



  



  let targetTimestamp = localStorage.getItem("sas_exam_target_date");



  if (!targetTimestamp) {



    const targetDate = new Date();



    targetDate.setDate(targetDate.getDate() + 180);



    targetTimestamp = targetDate.getTime();



    localStorage.setItem("sas_exam_target_date", targetTimestamp);



  }



  



  function updateTimer() {



    const now = new Date().getTime();



    const diff = targetTimestamp - now;



    if (diff <= 0) {



      countdownEl.textContent = "Exam Target Reached!";



      return;



    }



    const days = Math.floor(diff / (1000 * 60 * 60 * 24));



    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));



    countdownEl.textContent = `${days}d ${hours}h Remaining`;



  }



  updateTimer();



  setInterval(updateTimer, 60000);



}







// Keyboard Navigation (Left / Right Arrow)



function initKeyboardNav() {



  window.addEventListener("keydown", (e) => {



    const activeEl = document.activeElement;



    if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {



      return;



    }



    if (e.key === "ArrowLeft") {



      navigateChapter(-1);



    } else if (e.key === "ArrowRight") {



      navigateChapter(1);



    }



  });



}







// Render Sidebar Navigation with Categorized Topics and Subtopics



function renderPapersNav() {
  const listEl = document.getElementById("papersList") || papersListEl;
  if (!listEl) return;
  listEl.innerHTML = "";



  



  let currentGroup = "";



  SAS_CURRICULUM.forEach((paper, pIdx) => {



    if (paper.group !== currentGroup) {



      currentGroup = paper.group;



      const groupHeading = document.createElement("div");



      groupHeading.className = "paper-group-title";



      groupHeading.textContent = currentGroup;



      (document.getElementById("papersList") || papersListEl).appendChild(groupHeading);



    }







    const accordion = document.createElement("div");



    accordion.className = "paper-accordion";







    const paperBtn = document.createElement("button");



    paperBtn.className = `paper-btn ${pIdx === currentPaperIndex ? "active" : ""}`;



    paperBtn.innerHTML = `



      <div style="display: flex; align-items: center; overflow: hidden;">



        <span class="paper-tag">${paper.paperCode}</span>



        <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${paper.paperTitle}</span>



      </div>



      <span style="font-size: 0.75rem; flex-shrink: 0; margin-left: 4px;">${pIdx === currentPaperIndex ? "▼" : "▶"}</span>



    `;







    const sectionsList = document.createElement("div");



    sectionsList.className = `sections-list ${pIdx === currentPaperIndex ? "open" : ""}`;







    let lastCategory = "";







    paper.sections.forEach((sec, sIdx) => {



      // Grouping logic strictly matching syllabus_complete.pdf (Civil Accounts)



      let categoryHeader = "";



      const code = sec.topicCode || "";



      const pCode = paper.paperCode || "";







      if (pCode === "PC-3") {



        if (code.includes("Theory")) {



          categoryHeader = "Part A: Information Technology (Theory - 60 Marks)";



        } else if (code.includes("Practical")) {



          categoryHeader = "Part B: Practical Examination (40 Marks)";



        }



      }







      if (categoryHeader && categoryHeader !== lastCategory) {



        lastCategory = categoryHeader;



        const subHead = document.createElement("div");



        subHead.className = "sidebar-subheading";



        subHead.textContent = categoryHeader;



        sectionsList.appendChild(subHead);



      }







      const secItem = document.createElement("div");



      secItem.className = `section-item ${pIdx === currentPaperIndex && sIdx === currentSectionIndex ? "active" : ""}`;



      



      const status = getSectionStatus(sec.id);



      const dotClass = status === "completed" ? "completed" : status === "in-progress" ? "in-progress" : status === "revision" ? "revision" : "";







      const shortBadge = sec.topicCode ? sec.topicCode.replace("Subtopic ", "Sub ").replace("Topic ", "T") : `T${sIdx+1}`;







      secItem.innerHTML = `



        <div style="display: flex; align-items: center; overflow: hidden; gap: 4px;">



          <span class="subtopic-badge">${shortBadge}</span>



          <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${sec.title}">${sec.title}</span>



        </div>



        <span class="status-dot ${dotClass}"></span>



      `;







      secItem.onclick = () => {



        // Content Access Gating: Complete access during active 7-day trial or Pro;
        // complete hard-lock across all papers once expired.
        if (window.SasAuth && typeof window.SasAuth.hasPlatformAccess === "function" && !window.SasAuth.hasPlatformAccess()) {
          if (typeof window.enforceAccessState === "function") {
            window.enforceAccessState({ openModalIfLocked: true });
          } else if (typeof window.openPaywallModal === "function") {
            window.openPaywallModal();
          }
          return;
        }

        currentPaperIndex = pIdx;

        currentSectionIndex = sIdx;

        currentChapterIndex = 0;

        stopSpeech();



        renderPapersNav();

        loadCurrentSection();

        // When user is in SAS Quizzer or One-Liner mode, sync the quizzer/one-liner
        // to this section WITHOUT switching over to the SAS Material!
        if (window.currentAppMode === "quizzer" || activeTab === "sas_quizzer" || activeTab === "sas_oneliner" || activeTab === "sas_favorites") {
          const rawPaper = (paper.paperCode || "").replace("-", "");
          if (activeTab === "sas_quizzer" && typeof selectQuizzerPaper === "function") {
            selectQuizzerPaper(rawPaper);
            if (sec.chapters && sec.chapters.length > 0) {
              const firstChId = sec.chapters[0].id;
              const topicSel = document.getElementById("quizzerTopicSelect");
              if (topicSel) {
                for (let i = 0; i < topicSel.options.length; i++) {
                  if (topicSel.options[i].value === firstChId) {
                    topicSel.value = firstChId;
                    if (typeof onQuizzerTopicChange === "function") onQuizzerTopicChange();
                    break;
                  }
                }
              }
            }
          } else if (activeTab === "sas_oneliner" && typeof selectOneLinerPaper === "function") {
            selectOneLinerPaper(paper.paperCode);
          }
        }

        // Auto-close mobile drawer on selection



        const sb = document.querySelector('.sidebar');



        const bd = document.getElementById('sidebarBackdrop');



        if (sb && sb.classList.contains('mobile-open')) {



          sb.classList.remove('mobile-open');



          if (bd) bd.classList.remove('active');



        }



      };







      sectionsList.appendChild(secItem);



    });







    paperBtn.onclick = () => {
      if (window.SasAuth && typeof window.SasAuth.hasPlatformAccess === "function" && !window.SasAuth.hasPlatformAccess()) {
        if (typeof window.enforceAccessState === "function") {
          window.enforceAccessState({ openModalIfLocked: true });
        } else if (typeof window.openPaywallModal === "function") {
          window.openPaywallModal();
        }
        return;
      }

      if (currentPaperIndex === pIdx) {



        sectionsList.classList.toggle("open");



      } else {



        currentPaperIndex = pIdx;



        currentSectionIndex = 0;



        currentChapterIndex = 0;



        stopSpeech();



        renderPapersNav();



        loadCurrentSection();

        // If in Quizzer or One-Liner mode, sync paper filter without switching tabs
        if (window.currentAppMode === "quizzer" || activeTab === "sas_quizzer" || activeTab === "sas_oneliner") {
          const rawPaper = (paper.paperCode || "").replace("-", "");
          if (activeTab === "sas_quizzer" && typeof selectQuizzerPaper === "function") {
            selectQuizzerPaper(rawPaper);
          } else if (activeTab === "sas_oneliner" && typeof selectOneLinerPaper === "function") {
            selectOneLinerPaper(paper.paperCode);
          }
        }
      }



    };







    accordion.appendChild(paperBtn);



    accordion.appendChild(sectionsList);



    (document.getElementById("papersList") || papersListEl).appendChild(accordion);



  });



}







// Chapter Navigation Functions



function navigateChapter(delta) {
  const paper = SAS_CURRICULUM[currentPaperIndex];
  if (!paper) return;
  const section = paper.sections[currentSectionIndex];
  if (!section) return;
  const chapters = section.chapters || [];
  if (chapters.length === 0) return;

  const targetIdx = currentChapterIndex + delta;

  // Case 1: Moving within current section
  if (targetIdx >= 0 && targetIdx < chapters.length) {
    currentChapterIndex = targetIdx;
    stopSpeech();
    scrollToReadingTop();
    renderChapterNavigation();
    loadCurrentChapter();
    
    // Smooth scroll active chapter pill into view
    setTimeout(() => {
      const activePill = document.querySelector("#chaptersTabList .chapter-pill.active");
      if (activePill) activePill.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }, 50);
  }
  // Case 2: Moving forward past the end of current section
  else if (targetIdx >= chapters.length) {
    if (currentSectionIndex < paper.sections.length - 1) {
      currentSectionIndex++;
      currentChapterIndex = 0;
      stopSpeech();
      scrollToReadingTop();
      renderPapersNav();
      loadCurrentSection();
      
      // Auto-scroll active section item in sidebar
      setTimeout(() => {
        const activeSec = document.querySelector(".section-item.active");
        if (activeSec) activeSec.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 100);
    } else if (currentPaperIndex < SAS_CURRICULUM.length - 1) {
      currentPaperIndex++;
      currentSectionIndex = 0;
      currentChapterIndex = 0;
      stopSpeech();
      scrollToReadingTop();
      renderPapersNav();
      loadCurrentSection();
      
      setTimeout(() => {
        const activeSec = document.querySelector(".section-item.active");
        if (activeSec) activeSec.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 100);
    } else {
      // Reached the end of the entire curriculum
      alert("🎉 Congratulations! You have completed all chapters across all 8 Civil Accounts papers!");
    }
  }
  // Case 3: Moving backward before the beginning of current section
  else if (targetIdx < 0) {
    if (currentSectionIndex > 0) {
      currentSectionIndex--;
      const prevSec = paper.sections[currentSectionIndex];
      currentChapterIndex = Math.max(0, (prevSec.chapters || []).length - 1);
      stopSpeech();
      scrollToReadingTop();
      renderPapersNav();
      loadCurrentSection();
      
      setTimeout(() => {
        const activeSec = document.querySelector(".section-item.active");
        if (activeSec) activeSec.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 100);
    } else if (currentPaperIndex > 0) {
      currentPaperIndex--;
      const prevPaper = SAS_CURRICULUM[currentPaperIndex];
      currentSectionIndex = Math.max(0, (prevPaper.sections || []).length - 1);
      const prevSec = prevPaper.sections[currentSectionIndex];
      currentChapterIndex = Math.max(0, (prevSec.chapters || []).length - 1);
      stopSpeech();
      scrollToReadingTop();
      renderPapersNav();
      loadCurrentSection();
      
      setTimeout(() => {
        const activeSec = document.querySelector(".section-item.active");
        if (activeSec) activeSec.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 100);
    }
  }
}

function selectChapter(idx) {
  currentChapterIndex = idx;
  stopSpeech();
  scrollToReadingTop();
  renderChapterNavigation();
  loadCurrentChapter();
}

function renderChapterNavigation() {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  const chapters = section.chapters || [];



  if (chapters.length === 0) return;







  if (currentChapterIndex >= chapters.length) currentChapterIndex = 0;



  const currentChapter = chapters[currentChapterIndex];







  const badgeEl = document.getElementById("chapterNumberBadge");



  const headerEl = document.getElementById("chapterTitleHeader");



  if (badgeEl) badgeEl.textContent = `${currentChapterIndex + 1} of ${chapters.length}`;



  if (headerEl) headerEl.textContent = currentChapter.title;







  const pillsListEl = document.getElementById("chaptersTabList");



  if (pillsListEl) {



    pillsListEl.innerHTML = "";



    chapters.forEach((ch, idx) => {



      const btn = document.createElement("button");



      const isCompleted = !!userStore.chapterStatus[`${section.id}_${ch.id}`];



      btn.className = `chapter-pill-btn ${idx === currentChapterIndex ? "active" : ""} ${isCompleted ? "completed" : ""}`;



      const displayTitle = ch.title.replace(/^Chapter \d+:\s*/, "");



      btn.innerHTML = `<span>${displayTitle}</span>`;



      btn.title = ch.title;



      btn.onclick = () => selectChapter(idx);



      pillsListEl.appendChild(btn);



    });



  }







  const btnPrev = document.getElementById("btnPrevChapterTop");



  if (btnPrev) {



    btnPrev.disabled = currentChapterIndex === 0 && currentSectionIndex === 0 && currentPaperIndex === 0;



  }



}







function loadCurrentSection() {
  window.loadCurrentSection = loadCurrentSection;
  if (window.SasAuth && window.SasAuth.userProfile && typeof window.SasAuth.hasPlatformAccess === "function" && !window.SasAuth.hasPlatformAccess()) {
    if (typeof window.enforceAccessState === "function") {
      window.enforceAccessState({ openModalIfLocked: false });
    }
    return;
  }

  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];







  breadcrumbsEl.textContent = `${paper.paperCode} • ${paper.paperTitle} (${paper.group})`;



  sectionHeadingEl.textContent = section.syllabusHeading || ((section.topicCode ? section.topicCode + ": " : "") + section.title);



  weightagePillEl.textContent = section.weightage;







  statusSelectEl.value = getSectionStatus(section.id);







  renderChapterNavigation();



  loadCurrentChapter();



  renderChecklist(section);







  flashcardsListEl.innerHTML = "";



  (section.flashcards || []).forEach(fc => {



    const card = document.createElement("div");



    card.className = "flashcard";



    card.innerHTML = `



      <div class="flashcard-title">❓ ${fc.q}</div>



      <div class="flashcard-body">💡 <strong>Codal Answer:</strong> ${fc.a}</div>



    `;



    flashcardsListEl.appendChild(card);



  });







  const aiQuizContainer = document.getElementById("aiQuizContainer");



  if (aiQuizContainer) aiQuizContainer.style.display = "none";







  resetTutorChat(paper, section);



}







function loadCurrentChapter() {
  const paper = SAS_CURRICULUM[currentPaperIndex];
  if (!paper) return;
  const section = paper.sections[currentSectionIndex];
  if (!section) return;
  const chapters = section.chapters || [];
  if (chapters.length === 0) return;

  if (currentChapterIndex >= chapters.length) currentChapterIndex = 0;
  const currentChapter = chapters[currentChapterIndex];
  const effChapterKey = `${section.id}_${currentChapter.id}`;
  const isCompleted = !!userStore.chapterStatus[effChapterKey];

  // Calculate intelligent context-aware labels for Next & Previous buttons
  let prevTargetLabel = "◀ Previous Topic";
  let prevTargetDisabled = false;
  if (currentChapterIndex > 0) {
    const prevCh = chapters[currentChapterIndex - 1];
    prevTargetLabel = `◀ Previous Topic: ${prevCh.title.slice(0, 26)}...`;
  } else if (currentSectionIndex > 0) {
    const prevSec = paper.sections[currentSectionIndex - 1];
    prevTargetLabel = `◀ Previous Section: ${prevSec.title.slice(0, 22)}...`;
  } else if (currentPaperIndex > 0) {
    const prevP = SAS_CURRICULUM[currentPaperIndex - 1];
    prevTargetLabel = `◀ Previous Paper: ${prevP.paperCode}`;
  } else {
    prevTargetLabel = "◀ Start of Syllabus";
    prevTargetDisabled = true;
  }

  let nextTargetLabel = "Next Topic ▶";
  let nextTargetDisabled = false;
  if (currentChapterIndex < chapters.length - 1) {
    const nextCh = chapters[currentChapterIndex + 1];
    nextTargetLabel = `Next Topic: ${nextCh.title.slice(0, 26)}... ▶`;
  } else if (currentSectionIndex < paper.sections.length - 1) {
    const nextSec = paper.sections[currentSectionIndex + 1];
    nextTargetLabel = `Next Section: ${nextSec.title.slice(0, 22)}... ▶`;
  } else if (currentPaperIndex < SAS_CURRICULUM.length - 1) {
    const nextP = SAS_CURRICULUM[currentPaperIndex + 1];
    nextTargetLabel = `Next Paper: ${nextP.paperCode} ▶`;
  } else {
    nextTargetLabel = "Syllabus Completed 🎉";
    nextTargetDisabled = true;
  }

  const hasManualChapters = Array.isArray(currentChapter.manualChapters) && currentChapter.manualChapters.length > 0;
  const activeMcMap = (window.__SAS_ACTIVE_MANUAL_CHAPTER = window.__SAS_ACTIVE_MANUAL_CHAPTER || {});
  const savedBm = (userStore.readingBookmarks || {})[currentChapter.id];
  if (hasManualChapters && activeMcMap[currentChapter.id] === undefined && savedBm) {
    const resumeIdx = typeof savedBm.manualIdx === "number" ? savedBm.manualIdx : (savedBm.lastManualIdx || 0);
    activeMcMap[currentChapter.id] = resumeIdx;
  }
  let activeManualIdx = hasManualChapters ? (activeMcMap[currentChapter.id] || 0) : 0;
  if (hasManualChapters && activeManualIdx >= currentChapter.manualChapters.length) activeManualIdx = 0;

  const initialMarkdown = hasManualChapters ? "" : (currentChapter.content || "");
  const wordCount = initialMarkdown.split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(2, Math.round(wordCount / 180));
  
  // Extract all headings for Table of Contents / Outline Drawer
  const headingMatches = [];
  initialMarkdown.replace(/^(#{2,4})\s+(.+)$/gm, (_, hashes, title) => {
    const cleanT = title.replace(/[*_`]/g, "").trim();
    const slug = "sec_hd_" + headingMatches.length;
    headingMatches.push({ level: hashes.length, title: cleanT, slug });
    return _;
  });

  let formattedNotes = formatMarkdown(initialMarkdown);
  let hdIdx = 0;
  formattedNotes = formattedNotes.replace(/<(h[2-4])>/g, (m, tag) => `<${tag} id="sec_hd_${hdIdx++}">`);

  // Update Sticky Bar Metadata (avoid duplicate '1. 1.' prefix)
  const stickyTagEl = document.getElementById("stickyChapterTag");
  const stickyTitleEl = document.getElementById("stickyChapterTitle");
  if (stickyTagEl) stickyTagEl.textContent = paper.paperCode;
  if (stickyTitleEl) {
    const hasNumPrefix = /^\d+\.\s/.test(currentChapter.title || "");
    stickyTitleEl.textContent = hasNumPrefix ? currentChapter.title : `${currentChapterIndex + 1}. ${currentChapter.title}`;
  }

  // Populate Outline Drawer & Sticky Jump Chips
  populateChapterOutline(headingMatches);
  populateStickyJumpChips(headingMatches);
  populateListenFromSelect(headingMatches);

  const manualSelectorHtml = hasManualChapters ? `
    <div class="manual-chapter-bar" id="manualChapterBar">
      <span class="manual-chapter-label">📚 Select Chapter:</span>
      <select id="manualChapterSelect" class="manual-chapter-select" onchange="onSelectManualChapter(this.value)" title="Select chapter to read">
        ${currentChapter.manualChapters.map((mc, idx) => `<option value="${idx}" ${idx === activeManualIdx ? "selected" : ""}>${escapeHtmlSource(mc.label)}</option>`).join("")}
      </select>
      <div class="manual-chapter-nav">
        <button type="button" id="btnPrevManualCh" class="manual-chapter-nav-btn" onclick="stepManualChapter(-1)" ${activeManualIdx === 0 ? "disabled" : ""}>◀ Prev Ch</button>
        <button type="button" id="btnNextManualCh" class="manual-chapter-nav-btn" onclick="stepManualChapter(1)" ${activeManualIdx >= currentChapter.manualChapters.length - 1 ? "disabled" : ""}>Next Ch ▶</button>
        <button type="button" id="btnPrintManualCh" class="manual-chapter-nav-btn manual-chapter-print-btn" onclick="printSelectedChapter()" title="Print the currently selected chapter">🖨️ Print Ch</button>
      </div>
    </div>
  ` : "";

  wholeContentEl.innerHTML = `
    <div class="chapter-content-box" id="wholeContentTop">
      <div class="chapter-hero-card">
        <div class="chapter-hero-meta">
          <span class="chapter-stepper-tag">${paper.paperCode} • ${section.topicCode || "Topic"}: ${section.title}</span>
          <span class="chapter-num-pill">Topic ${currentChapterIndex + 1} of ${chapters.length}</span>
          <span class="read-time-pill" id="chapterReadTimePill">⏱️ ~${readMins} min comprehensive study</span>
        </div>
        <h3 class="chapter-hero-title">${currentChapter.title}</h3>
        ${currentChapter.sourceDoc ? `<div class="chapter-hero-src">📘 <strong>Official Syllabus Authority:</strong> ${currentChapter.sourceDoc}</div>` : ""}
        ${manualSelectorHtml}
        <div class="reading-progress-strip" id="chapterReadingProgressBar"></div>
        <div class="toc-jump-bar" id="chapterTocJumpBar" ${headingMatches.length === 0 ? 'style="display:none;"' : ""}>
          ${headingMatches.length > 0 ? `
            <span class="toc-label">🧭 Sections:</span>
            ${(headingMatches.filter(h => h.level === 2).length > 0
                ? headingMatches.filter(h => h.level === 2)
                : headingMatches.slice(0, 8)
              ).map(h => {
                const t = h.title.replace(/^[^\w\s]+/, '').trim();
                const label = t.length > 26 ? t.slice(0, 26) + "…" : t;
                return `<button class="toc-jump-pill" onclick="scrollToStudyAnchor('${h.slug}')" title="${t.replace(/"/g, '&quot;')}">${label}</button>`;
              }).join("")}
          ` : ""}
        </div>
      </div>

      <div class="formatted-study-content" id="wholeStudyBody">
        ${hasManualChapters ? '<div class="manual-chapter-loading">⏳ Loading full official chapter content...</div>' : formattedNotes}
      </div>

      <div class="chapter-bottom-nav">
        <button class="btn-chapter-bottom" onclick="navigateChapter(-1)" ${prevTargetDisabled ? "disabled style='opacity:0.4; cursor:not-allowed;'" : ""}>
          ${prevTargetLabel}
        </button>

        <div class="chapter-completion-toggle">
          <label style="cursor: pointer; display: flex; align-items: center; gap: 8px;">
            <input type="checkbox" id="chapterCompletedCheckbox" ${isCompleted ? 'checked' : ''} onchange="toggleChapterCompleted(this.checked)" style="width: 18px; height: 18px; cursor: pointer;">
            <span style="font-weight: 600; color: var(--text-main);">Mark Chapter as Mastered</span>
          </label>
        </div>

        <button class="btn-chapter-bottom ${nextTargetDisabled ? '' : 'btn-chapter-next-glow'}" onclick="navigateChapter(1)" ${nextTargetDisabled ? "disabled style='opacity:0.4; cursor:not-allowed;'" : ""}>
          ${nextTargetLabel}
        </button>
      </div>
    </div>
  `;

  if (hasManualChapters) {
    loadSelectedManualChapter(currentChapter, activeManualIdx);
  } else {
    attachHeadingListenButtons();
    loadSummaryForChapter(currentChapter);
  }

  // Content view is now unified and self-contained; no secondary PDF injection needed.

  if (window.currentAppMode === "quizzer") {
    if (typeof window.syncQuizzerWithSyllabus === "function") {
      window.syncQuizzerWithSyllabus(paper.paperCode, currentChapter.id);
    }
    if (typeof window.syncOneLinerWithSyllabus === "function") {
      window.syncOneLinerWithSyllabus(paper.paperCode, currentChapter.id);
    }
  }

  loadCruxForChapter(currentChapter);
  loadTextEditionForChapter(currentChapter);
  loadChapterQuiz();
}

window.__SAS_CHAPTER_CACHE = window.__SAS_CHAPTER_CACHE || {};
window.__SAS_ACTIVE_MANUAL_CHAPTER = window.__SAS_ACTIVE_MANUAL_CHAPTER || {};

function getActiveReadingContext() {
  const paper = SAS_CURRICULUM[currentPaperIndex];
  const sec = paper?.sections?.[currentSectionIndex];
  const ch = sec?.chapters?.[currentChapterIndex];
  if (!ch) return null;
  const hasMc = Array.isArray(ch.manualChapters) && ch.manualChapters.length > 0;
  const manualIdx = hasMc ? ((window.__SAS_ACTIVE_MANUAL_CHAPTER || {})[ch.id] || 0) : 0;
  const mcId = hasMc && ch.manualChapters[manualIdx] ? ch.manualChapters[manualIdx].id : "base";
  return { topicId: ch.id, chapter: ch, manualIdx, chapterKey: `${ch.id}__${mcId}` };
}

function attachHeadingListenButtons() {
  const studyBodyEl = document.getElementById("wholeStudyBody") || wholeContentEl.querySelector(".formatted-study-content");
  if (!studyBodyEl) return;
  studyBodyEl.querySelectorAll("h2[id], h3[id], h4[id]").forEach((hd) => {
    if (hd.querySelector(".rule-action-strip")) return;
    const rawTitle = (hd.textContent || "").replace(/[🔊✏️✓]/g, "").trim();

    const strip = document.createElement("span");
    strip.className = "rule-action-strip";
    strip.setAttribute("data-no-speech", "true");

    const btnRead = document.createElement("button");
    btnRead.type = "button";
    btnRead.className = "btn-rule-read";
    btnRead.title = "Mark this rule/section as Read";
    btnRead.textContent = "✓ Read";
    btnRead.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleRuleRead(hd.id);
    });

    const btnPencil = document.createElement("button");
    btnPencil.type = "button";
    btnPencil.className = "btn-pencil-mark";
    btnPencil.title = "Pencil Bookmark: mark as last-read spot";
    btnPencil.textContent = "✏️ Mark Here";
    btnPencil.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleRuleBookmark(hd.id, rawTitle);
    });

    const btnListen = document.createElement("button");
    btnListen.type = "button";
    btnListen.className = "heading-listen-btn";
    btnListen.title = "Listen from this section";
    btnListen.setAttribute("aria-label", "Listen from this section");
    btnListen.textContent = "🔊";
    btnListen.addEventListener("click", (ev) => {
      ev.stopPropagation();
      listenFromHeading(hd.id);
    });

    strip.appendChild(btnRead);
    strip.appendChild(btnPencil);
    strip.appendChild(btnListen);
    hd.appendChild(strip);
  });
  applyReadingProgressToDOM();
}

function applyReadingProgressToDOM() {
  const ctx = getActiveReadingContext();
  if (!ctx) return;
  userStore.readingBookmarks = userStore.readingBookmarks || {};
  userStore.readRules = userStore.readRules || {};

  const bm = userStore.readingBookmarks[ctx.topicId] || null;
  const readMap = userStore.readRules[ctx.chapterKey] || {};
  const studyBodyEl = document.getElementById("wholeStudyBody") || wholeContentEl.querySelector(".formatted-study-content");
  if (!studyBodyEl) return;

  const trackHeadings = Array.from(studyBodyEl.querySelectorAll("h3[id]"));
  const fallbackHeadings = trackHeadings.length > 0 ? trackHeadings : Array.from(studyBodyEl.querySelectorAll("h2[id]"));

  studyBodyEl.querySelectorAll(".is-pencil-bookmarked, .is-rule-read").forEach((el) => {
    el.classList.remove("is-pencil-bookmarked", "is-rule-read");
  });
  studyBodyEl.querySelectorAll(".pencil-bookmark-ribbon").forEach((el) => el.remove());

  fallbackHeadings.forEach((hd) => {
    const card = hd.closest(".rule-card") || hd;
    const isRead = !!readMap[hd.id];
    const isBookmarked = !!(bm && bm.slug && bm.manualIdx === ctx.manualIdx && bm.slug === hd.id);

    const readBtn = hd.querySelector(".btn-rule-read");
    if (readBtn) {
      readBtn.classList.toggle("active", isRead);
      readBtn.textContent = isRead ? "✓ Read" : "○ Mark Read";
    }
    const pencilBtn = hd.querySelector(".btn-pencil-mark");
    if (pencilBtn) {
      pencilBtn.classList.toggle("active", isBookmarked);
      pencilBtn.textContent = isBookmarked ? "✏️ Bookmarked" : "✏️ Mark Here";
    }

    if (isRead) card.classList.add("is-rule-read");
    if (isBookmarked) {
      card.classList.add("is-pencil-bookmarked");
      const rib = document.createElement("div");
      rib.className = "pencil-bookmark-ribbon";
      rib.setAttribute("data-no-speech", "true");
      rib.textContent = "✏️ Last Read Here";
      card.insertBefore(rib, card.firstChild);
    }
  });

  // Update Progress Bar & Resume Button
  const total = fallbackHeadings.length;
  const doneCount = fallbackHeadings.filter((hd) => !!readMap[hd.id]).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const barEl = document.getElementById("chapterReadingProgressBar");
  if (barEl) {
    const hasBm = !!(bm && bm.slug);
    const bmShort = hasBm && bm.label ? (bm.label.length > 32 ? bm.label.slice(0, 32) + "…" : bm.label) : "Bookmark";
    const resumeHtml = hasBm
      ? `<button type="button" class="btn-resume-bookmark" onclick="jumpToSavedBookmark()" title="Jump to your saved pencil bookmark">🔖 Resume: ${escapeHtmlSource(bmShort)}</button>`
      : `<span class="reading-bm-hint">Tip: Click <strong>✏️ Mark Here</strong> on any rule to save your spot</span>`;
    barEl.innerHTML = `
      <div class="reading-progress-meta">
        <span class="reading-progress-label">📖 Reading Progress: <strong>${doneCount} / ${total}</strong> ${trackHeadings.length > 0 ? "Rules" : "Sections"} (${pct}%)</span>
        ${resumeHtml}
      </div>
      <div class="reading-progress-track"><div class="reading-progress-fill" style="width:${pct}%"></div></div>
    `;
  }

  // Update dropdown icons (🔖 for bookmarked chapter)
  const selEl = document.getElementById("manualChapterSelect");
  if (selEl && Array.isArray(ctx.chapter.manualChapters)) {
    Array.from(selEl.options).forEach((opt, idx) => {
      const mc = ctx.chapter.manualChapters[idx];
      if (!mc) return;
      const isBmCh = !!(bm && bm.slug && bm.manualIdx === idx);
      opt.textContent = (isBmCh ? "🔖 " : "") + mc.label;
    });
  }
}

window.toggleRuleRead = function(slug) {
  const ctx = getActiveReadingContext();
  if (!ctx) return;
  userStore.readRules = userStore.readRules || {};
  userStore.readRules[ctx.chapterKey] = userStore.readRules[ctx.chapterKey] || {};
  if (userStore.readRules[ctx.chapterKey][slug]) {
    delete userStore.readRules[ctx.chapterKey][slug];
  } else {
    userStore.readRules[ctx.chapterKey][slug] = true;
  }
  saveUserProgress();
  applyReadingProgressToDOM();
};

window.toggleRuleBookmark = function(slug, label) {
  const ctx = getActiveReadingContext();
  if (!ctx) return;
  userStore.readingBookmarks = userStore.readingBookmarks || {};
  const existing = userStore.readingBookmarks[ctx.topicId];
  if (existing && existing.manualIdx === ctx.manualIdx && existing.slug === slug) {
    userStore.readingBookmarks[ctx.topicId] = { lastManualIdx: ctx.manualIdx };
  } else {
    userStore.readingBookmarks[ctx.topicId] = {
      manualIdx: ctx.manualIdx,
      lastManualIdx: ctx.manualIdx,
      slug,
      label: label || slug,
      updatedAt: Date.now()
    };
  }
  saveUserProgress();
  applyReadingProgressToDOM();
};

window.jumpToSavedBookmark = async function() {
  const ctx = getActiveReadingContext();
  if (!ctx) return;
  const bm = (userStore.readingBookmarks || {})[ctx.topicId];
  if (!bm || !bm.slug) return;
  if (typeof bm.manualIdx === "number" && bm.manualIdx !== ctx.manualIdx && Array.isArray(ctx.chapter.manualChapters)) {
    await loadSelectedManualChapter(ctx.chapter, bm.manualIdx);
  }
  const target = document.getElementById(bm.slug);
  if (target) {
    const card = target.closest(".rule-card") || target;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("bookmark-pulse");
    setTimeout(() => card.classList.remove("bookmark-pulse"), 1800);
  }
};

function renderLoadedManualChapter(topicChapter, manualMeta, payload) {
  const studyBodyEl = document.getElementById("wholeStudyBody");
  if (!studyBodyEl) return;

  const md = payload.content || "";
  const wordCount = md.split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(2, Math.round(wordCount / 180));
  const readTimeEl = document.getElementById("chapterReadTimePill");
  if (readTimeEl) readTimeEl.textContent = `⏱️ ~${readMins} min comprehensive study (${wordCount.toLocaleString()} words)`;

  const headingMatches = [];
  md.replace(/^(#{2,4})\s+(.+)$/gm, (_, hashes, title) => {
    const cleanT = title.replace(/[*_`]/g, "").trim();
    const slug = "sec_hd_" + headingMatches.length;
    headingMatches.push({ level: hashes.length, title: cleanT, slug });
    return _;
  });

  let formattedNotes = formatMarkdown(md);
  let hdIdx = 0;
  formattedNotes = formattedNotes.replace(/<(h[2-4])>/g, (m, tag) => `<${tag} id="sec_hd_${hdIdx++}">`);

  studyBodyEl.innerHTML = formattedNotes;

  const tocBar = document.getElementById("chapterTocJumpBar");
  if (tocBar) {
    if (headingMatches.length > 0) {
      const h3List = headingMatches.filter(h => h.level === 3);
      const h2List = headingMatches.filter(h => h.level === 2);
      const sourceList = h3List.length >= 2 ? h3List : (h2List.length > 0 ? h2List : headingMatches);
      const seenLabels = new Set();
      const pills = [];
      for (const h of sourceList) {
        const t = h.title.replace(/^[^\w\s]+/, "").trim();
        const key = t.toLowerCase();
        if (!t || seenLabels.has(key)) continue;
        seenLabels.add(key);
        pills.push({ slug: h.slug, t });
        if (pills.length >= 40) break;
      }
      tocBar.style.display = "";
      tocBar.innerHTML = `<span class="toc-label">🧭 Sections:</span>` + pills.map(p => {
        const label = p.t.length > 28 ? p.t.slice(0, 28) + "…" : p.t;
        return `<button class="toc-jump-pill" onclick="scrollToStudyAnchor('${p.slug}')" title="${p.t.replace(/"/g, '&quot;')}">${label}</button>`;
      }).join("");
    } else {
      tocBar.style.display = "none";
      tocBar.innerHTML = "";
    }
  }

  populateChapterOutline(headingMatches);
  populateStickyJumpChips(headingMatches);
  populateListenFromSelect(headingMatches);
  attachHeadingListenButtons();

  loadSummaryForChapter({
    ...topicChapter,
    title: `${topicChapter.title} — ${manualMeta.label}`,
    content: md,
    summaryMd: payload.summaryMd || ""
  });
}

async function loadSelectedManualChapter(topicChapter, idx) {
  const list = topicChapter.manualChapters || [];
  if (!list[idx]) return;
  const meta = list[idx];
  window.__SAS_ACTIVE_MANUAL_CHAPTER[topicChapter.id] = idx;
  userStore.readingBookmarks = userStore.readingBookmarks || {};
  const prevBm = userStore.readingBookmarks[topicChapter.id] || {};
  userStore.readingBookmarks[topicChapter.id] = Object.assign({}, prevBm, { lastManualIdx: idx });
  localStorage.setItem("sas_prep_user_data_v3", JSON.stringify(userStore));

  const prevBtn = document.getElementById("btnPrevManualCh");
  const nextBtn = document.getElementById("btnNextManualCh");
  const selEl = document.getElementById("manualChapterSelect");
  if (selEl && selEl.value !== String(idx)) selEl.value = String(idx);
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx >= list.length - 1;

  const studyBodyEl = document.getElementById("wholeStudyBody");
  if (window.__SAS_CHAPTER_CACHE[meta.file]) {
    renderLoadedManualChapter(topicChapter, meta, window.__SAS_CHAPTER_CACHE[meta.file]);
    return;
  }

  if (studyBodyEl) {
    studyBodyEl.innerHTML = `<div class="manual-chapter-loading">⏳ Loading <strong>${escapeHtmlSource(meta.label)}</strong>...</div>`;
  }

  try {
    let data = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(meta.file);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        data = await res.json();
        break;
      } catch (e) {
        lastErr = e;
        if (attempt < 2) await new Promise(r => setTimeout(r, 350 * (attempt + 1)));
      }
    }
    if (!data) throw lastErr || new Error("Fetch failed");
    window.__SAS_CHAPTER_CACHE[meta.file] = data;
    // Ensure user is still on the same topic & selected index
    const paper = SAS_CURRICULUM[currentPaperIndex];
    const sec = paper?.sections[currentSectionIndex];
    const curCh = sec?.chapters[currentChapterIndex];
    if (curCh && curCh.id === topicChapter.id && window.__SAS_ACTIVE_MANUAL_CHAPTER[topicChapter.id] === idx) {
      renderLoadedManualChapter(topicChapter, meta, data);
    }
  } catch (err) {
    if (studyBodyEl) {
      studyBodyEl.innerHTML = `<div class="alert-box warning">⚠️ Unable to load <strong>${escapeHtmlSource(meta.label)}</strong> (${escapeHtmlSource(err.message)}). <button class="manual-chapter-nav-btn" style="margin-left:8px;" onclick="onSelectManualChapter('${idx}')">🔄 Retry</button></div>`;
    }
  }
}

window.printSelectedChapter = function() {
  window.print();
};

window.addEventListener("resize", () => {
  if (window.innerWidth > 850) {
    document.getElementById("sidebarBackdrop")?.classList.remove("active");
    document.getElementById("sidebar")?.classList.remove("open");
  }
});

window.onSelectManualChapter = function(val) {
  const idx = parseInt(val, 10) || 0;
  const paper = SAS_CURRICULUM[currentPaperIndex];
  const sec = paper?.sections[currentSectionIndex];
  const curCh = sec?.chapters[currentChapterIndex];
  if (curCh && Array.isArray(curCh.manualChapters)) {
    loadSelectedManualChapter(curCh, idx);
    scrollToReadingTop();
  }
};

window.stepManualChapter = function(delta) {
  const paper = SAS_CURRICULUM[currentPaperIndex];
  const sec = paper?.sections[currentSectionIndex];
  const curCh = sec?.chapters[currentChapterIndex];
  if (!curCh || !Array.isArray(curCh.manualChapters)) return;
  const curIdx = window.__SAS_ACTIVE_MANUAL_CHAPTER[curCh.id] || 0;
  const nextIdx = Math.max(0, Math.min(curCh.manualChapters.length - 1, curIdx + delta));
  if (nextIdx !== curIdx) {
    loadSelectedManualChapter(curCh, nextIdx);
    scrollToReadingTop();
  }
};
// ============================================================
// Full Official Source Material Loader & Renderer per Chapter
// ============================================================
window.__SAS_SOURCE_CACHE = window.__SAS_SOURCE_CACHE || {};

function escapeHtmlSource(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function scrollToReadingTop() {
  const body = document.getElementById("mainContentBody") || document.querySelector(".content-body");
  if (body) {
    body.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function scrollToStudyAnchor(id) {
  const el = document.getElementById(id);
  if (!el) return;
  
  // Close outline drawer if open on mobile/compact screens
  if (window.innerWidth < 1024) {
    toggleChapterOutline(false);
  }
  
  const container = document.getElementById("mainContentBody") || document.querySelector(".content-body");
  if (container) {
    const elTop = el.getBoundingClientRect().top;
    const containerTop = container.getBoundingClientRect().top;
    const targetScroll = container.scrollTop + (elTop - containerTop) - 120;
    container.scrollTo({ top: Math.max(0, targetScroll), behavior: "smooth" });
  } else {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// Global Outline Drawer toggle
window.toggleChapterOutline = function(forceOpen) {
  const drawer = document.getElementById("chapterOutlineDrawer");
  const backdrop = document.getElementById("outlineBackdrop");
  if (!drawer) return;
  const isOpen = typeof forceOpen === "boolean" ? forceOpen : !drawer.classList.contains("open");
  drawer.classList.toggle("open", isOpen);
  if (backdrop) backdrop.classList.toggle("open", isOpen);
};

// Populate Table of Contents / Outline Drawer dynamically
function populateChapterOutline(headingMatches) {
  const listEl = document.getElementById("chapterOutlineList");
  const badgeEl = document.getElementById("outlineCountBadge");
  const stickyBadgeEl = document.getElementById("stickyOutlineBadge");
  if (!listEl) return;
  
  listEl.innerHTML = "";
  
  const totalItems = headingMatches ? headingMatches.length : 0;
  if (badgeEl) badgeEl.textContent = totalItems;
  if (stickyBadgeEl) stickyBadgeEl.textContent = totalItems;
  
  // 1. Sub-topics and Modules
  if (headingMatches && headingMatches.length > 0) {
    headingMatches.forEach((h, idx) => {
      const item = document.createElement("div");
      const lvlClass = h.level === 2 ? "outline-h2" : (h.level === 3 ? "outline-h3" : "outline-h4");
      item.className = `outline-item ${lvlClass}`;
      item.dataset.targetId = h.slug;
      
      let icon = "🔹";
      if (h.title.includes("Sub-topic 1") || h.title.includes("Stage 1") || h.title.includes("Tier 1")) icon = "🏛️";
      else if (h.title.includes("Sub-topic 2") || h.title.includes("Stage 2") || h.title.includes("Tier 2")) icon = "📋";
      else if (h.title.includes("Sub-topic 3") || h.title.includes("Stage 3") || h.title.includes("Tier 3")) icon = "⚖️";
      else if (h.title.includes("Sub-topic 4") || h.title.includes("Stage 4") || h.title.includes("Tier 4")) icon = "📝";
      else if (h.title.includes("Sub-topic 5") || h.title.includes("Stage 5") || h.title.includes("Tier 5")) icon = "📬";
      else if (h.title.includes("Sub-topic 6") || h.title.includes("Stage 6")) icon = "🏗️";
      else if (h.title.includes("Sub-topic 7") || h.title.includes("Stage 7")) icon = "🏛️";
      else if (h.title.includes("Codal Study Notes") || h.title.includes("Scenario")) icon = "📖";
      
      item.innerHTML = `<span class="outline-bullet">${icon}</span> <span>${h.title}</span>`;
      item.onclick = () => scrollToStudyAnchor(h.slug);
      listEl.appendChild(item);
    });
  }
}

// Populate Sticky Quick Jump Chips
function populateStickyJumpChips(headingMatches) {
  const container = document.getElementById("stickyJumpChips");
  if (!container) return;
  container.innerHTML = "";
  
  // Look for Sub-topic / Stage headings first, then Tier headings, then level 2 headings
  const subtopicMatches = (headingMatches || []).filter(h => /(?:sub-topic|stage)\s*\d+/i.test(h.title));
  if (subtopicMatches.length > 0) {
    subtopicMatches.forEach(match => {
      const numMatch = match.title.match(/(?:sub-topic|stage)\s*(\d+)/i);
      const num = numMatch ? numMatch[1] : "";
      const chip = document.createElement("button");
      chip.className = "sticky-chip";
      let icon = "🔹";
      if (num === "1") icon = "🏛️";
      else if (num === "2") icon = "📋";
      else if (num === "3") icon = "⚖️";
      else if (num === "4") icon = "📝";
      else if (num === "5") icon = "📬";
      else if (num === "6") icon = "🏗️";
      else if (num === "7") icon = "🏛️";
      chip.innerHTML = `${icon} Sub-topic ${num}`;
      chip.title = match.title;
      chip.onclick = () => scrollToStudyAnchor(match.slug);
      container.appendChild(chip);
    });
  } else {
    const tierMatches = (headingMatches || []).filter(h => /tier\s*\d+/i.test(h.title));
    if (tierMatches.length > 0) {
      tierMatches.forEach((match, idx) => {
        const chip = document.createElement("button");
        chip.className = "sticky-chip";
        chip.innerHTML = `🎯 Tier ${idx + 1}`;
        chip.title = match.title;
        chip.onclick = () => scrollToStudyAnchor(match.slug);
        container.appendChild(chip);
      });
    } else {
      (headingMatches || []).filter(h => h.level === 2).slice(0, 6).forEach((match) => {
        const chip = document.createElement("button");
        chip.className = "sticky-chip";
        chip.innerHTML = `📌 ${match.title.slice(0, 16)}`;
        chip.title = match.title;
        chip.onclick = () => scrollToStudyAnchor(match.slug);
        container.appendChild(chip);
      });
    }
  }
  
}

function formatSourceText(rawText, query) {
  let safe = escapeHtmlSource(rawText || "");
  // Split inline new points onto their own lines so every point starts a fresh paragraph
  safe = safe
    .replace(/([.;:?!])\s+(?=(?:\(\d{1,3}\)|\([a-z]{1,3}\)|\([ivxlc]{1,5}\)|\d{1,2}[\.\)]|[•●▪])\s+)/gi, "$1\n")
    .replace(/([.;:?!])\s+(?=(?:NOTE|Note|Exception|Provided\s+that|Explanation|Proviso|Important)\b)/g, "$1\n")
    .replace(/\s+([•●▪])\s+/g, "\n$1 ");

  const lines = safe.split(/\n/);
  const blocks = [];
  let paraBuf = [];
  let activePointMode = false;

  const flushPara = () => {
    if (!paraBuf.length) return;
    const text = paraBuf.join(" ").trim();
    if (text) {
      if (/^(?:NOTE|Exception|Provided\s+that|Explanation|Important|Proviso)\b/i.test(text)) {
        blocks.push(`<div class="src-callout">${text}</div>`);
      } else if (activePointMode) {
        blocks.push(`<div class="src-list-item">${text}</div>`);
      } else {
        blocks.push(`<p>${text}</p>`);
      }
    }
    paraBuf = [];
    activePointMode = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i].trim();
    if (!ln) {
      flushPara();
      continue;
    }

    const isHeading =
      /^(?:CHAPTER|PART|SECTION|ARTICLE|SCHEDULE|APPENDIX|ANNEXURE)\s+[A-Z0-9IVX]+/i.test(ln) ||
      /^(?:\d+\.\d+(?:\.\d+)?)\s+[A-Z]/.test(ln) ||
      (ln.length >= 6 && ln.length <= 85 && ln === ln.toUpperCase() && /[A-Z]{3,}/.test(ln) && !/^\d+$/.test(ln));

    const isNewPoint = /^(?:[•●▪\-\*]|\([a-z0-9]{1,4}\)|[a-z]\)|\d{1,2}[\.\)])\s+/i.test(ln);

    if (isHeading) {
      flushPara();
      blocks.push(`<h5 class="src-heading">${ln}</h5>`);
    } else if (isNewPoint) {
      flushPara();
      activePointMode = true;
      paraBuf.push(ln);
    } else {
      paraBuf.push(ln);
      const curLen = paraBuf.join(" ").length;
      const endsSentence = /[\.\?\:\!]$/.test(ln);
      // Flush at natural PDF paragraph ends or after ~220 chars at a sentence boundary
      if (endsSentence && (curLen > 220 || ln.length < 58)) {
        flushPara();
      }
    }
  }
  flushPara();

  let html = blocks.join("");

  // Highlight codal references like Article 148, Rule 149, Section 13, F.R. 56, S.R. 22
  html = html.replace(/(<[^>]+>)|([^<]+)/g, (m, tag, txt) => {
    if (tag) return tag;
    return txt.replace(/\b((?:Article|Rule|Section|Para|F\.R\.|S\.R\.|Form|Schedule)\s+\d+[A-Za-z0-9\.\(\)\-]*)/g, '<span class="src-ref-chip">$1</span>');
  });

  if (query && query.length >= 2) {
    const escapedQ = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(${escapedQ})`, "gi");
    html = html.replace(/(<[^>]+>)|([^<]+)/g, (m, tag, txt) => {
      if (tag) return tag;
      return txt.replace(re, '<mark class="source-highlight">$1</mark>');
    });
  }
  return html;
}

async function fetchPaperSources(paperCode) {
  if (window.__SAS_SOURCE_CACHE[paperCode]) {
    return window.__SAS_SOURCE_CACHE[paperCode];
  }
  const resp = await fetch(`./data/sources/${encodeURIComponent(paperCode)}.json?v=1.7.4`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  window.__SAS_SOURCE_CACHE[paperCode] = data;
  return data;
}

async function loadChapterSourceMaterial(paperCode, chapterId, scopeMode = "chapter") {
  const container = document.getElementById("chapterSourceMaterial");
  if (!container) return;

  try {
    const bundle = await fetchPaperSources(paperCode);
    // Guard against rapid chapter switching
    const activePaper = SAS_CURRICULUM[currentPaperIndex];
    const activeSec = activePaper && activePaper.sections[currentSectionIndex];
    const activeCh = activeSec && activeSec.chapters[currentChapterIndex];
    if (!activeCh || activeCh.id !== chapterId) return;

    const targetChapters = scopeMode === "section"
      ? (activeSec.chapters || [])
      : [activeCh];

    // Collect unique docId -> ordered Set of secIds across targetChapters
    const docSecMap = new Map();
    const docOrder = [];
    targetChapters.forEach(ch => {
      const refs = (bundle.chapters && bundle.chapters[ch.id]) || [];
      refs.forEach(r => {
        if (!docSecMap.has(r.docId)) {
          docSecMap.set(r.docId, new Set());
          docOrder.push(r.docId);
        }
        const set = docSecMap.get(r.docId);
        (r.secIds || []).forEach(sid => set.add(sid));
      });
    });

    if (!docOrder.length) {
      container.innerHTML = `<div class="source-empty">No additional source PDF sections mapped for this chapter.</div>`;
      return;
    }

    const docEntries = docOrder.map(docId => {
      const doc = bundle.docs[docId];
      if (!doc) return null;
      const secSet = docSecMap.get(docId);
      const secs = doc.secs.filter(s => secSet.has(s.id));
      return { docId, title: doc.title, secs };
    }).filter(d => d && d.secs.length > 0);

    const totalSecs = docEntries.reduce((acc, d) => acc + d.secs.length, 0);
    const totalChars = docEntries.reduce((acc, d) => acc + d.secs.reduce((a, s) => a + (s.text || "").length, 0), 0);

    const chapterEntries = targetChapters.map((ch, cIdx) => {
      const refs = (bundle.chapters && bundle.chapters[ch.id]) || [];
      const chDocs = refs.map(r => {
        const doc = bundle.docs[r.docId];
        if (!doc) return null;
        const secSet = new Set(r.secIds);
        const secs = doc.secs.filter(s => secSet.has(s.id));
        return { docId: r.docId, title: doc.title, secs };
      }).filter(d => d && d.secs.length > 0);
      return {
        chId: ch.id,
        chNum: cIdx + 1,
        chTitle: ch.title,
        chContent: ch.content || "",
        docs: chDocs
      };
    });

    window.__ACTIVE_CHAPTER_SOURCES = {
      paperCode,
      chapterId,
      sectionTitle: activeSec.title,
      scopeMode,
      docEntries,
      chapterEntries,
      selectedDocId: "ALL",
      query: ""
    };
    renderChapterSourceUI(container, totalSecs, totalChars);
  } catch (err) {
    console.warn("Source material load error:", err);
    container.innerHTML = `<div class="source-empty">⚠️ Could not load full source PDFs (${escapeHtmlSource(err.message)}).</div>`;
  }
}

function switchSourceScope(scopeMode) {
  const st = window.__ACTIVE_CHAPTER_SOURCES;
  if (!st) return;
  loadChapterSourceMaterial(st.paperCode, st.chapterId, scopeMode);
}

function renderChapterSourceUI(container, totalSecs, totalChars) {
  const state = window.__ACTIVE_CHAPTER_SOURCES;
  if (!state) return;
  const { docEntries, scopeMode } = state;
  const approxPages = Math.max(1, Math.round(totalChars / 2200));

  const filterPills = [
    `<button class="source-doc-pill active" data-doc="ALL" onclick="filterChapterSources('ALL')">All Sources (${totalSecs})</button>`,
    ...docEntries.map(d =>
      `<button class="source-doc-pill" data-doc="${escapeHtmlSource(d.docId)}" onclick="filterChapterSources('${escapeHtmlSource(d.docId)}')">${escapeHtmlSource(d.title)} (${d.secs.length})</button>`
    )
  ].join("");

  container.innerHTML = `
    <div class="source-header-bar">
      <div class="source-header-title">
        <h4>📚 Complete Official Source Material from PDFs</h4>
        <div class="source-scope-toggle">
          <button class="source-scope-btn ${scopeMode === "chapter" ? "active" : ""}" onclick="switchSourceScope('chapter')">📄 This Chapter</button>
          <button class="source-scope-btn ${scopeMode === "section" ? "active" : ""}" onclick="switchSourceScope('section')">📚 Entire Topic (All Chapters)</button>
        </div>
        <span class="source-meta-badge">${docEntries.length} Document${docEntries.length > 1 ? "s" : ""} • ${totalSecs} Sections (~${approxPages} pages)</span>
      </div>
      <div class="source-controls">
        <input type="text" id="sourceSearchInput" class="source-search-input" placeholder="🔍 Search within source material..." oninput="onSourceSearchInput(this.value)">
        <button class="btn-small" onclick="toggleAllSourceSections(true)">Expand All</button>
        <button class="btn-small" onclick="toggleAllSourceSections(false)">Collapse All</button>
      </div>
      <div class="source-doc-pills">${filterPills}</div>
    </div>
    <div id="sourceSectionsBody" class="source-sections-body"></div>
  `;

  renderFilteredSourceSections();
}

function filterChapterSources(docId) {
  if (!window.__ACTIVE_CHAPTER_SOURCES) return;
  window.__ACTIVE_CHAPTER_SOURCES.selectedDocId = docId;
  document.querySelectorAll(".source-doc-pill").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-doc") === docId);
  });
  renderFilteredSourceSections();
}

function onSourceSearchInput(val) {
  if (!window.__ACTIVE_CHAPTER_SOURCES) return;
  window.__ACTIVE_CHAPTER_SOURCES.query = (val || "").trim();
  renderFilteredSourceSections();
}

function toggleAllSourceSections(expand) {
  document.querySelectorAll("#sourceSectionsBody details.source-sec-card").forEach(el => {
    el.open = expand;
  });
}

function renderFilteredSourceSections() {
  const bodyEl = document.getElementById("sourceSectionsBody");
  const state = window.__ACTIVE_CHAPTER_SOURCES;
  if (!bodyEl || !state) return;

  const { docEntries, chapterEntries, scopeMode, selectedDocId, query } = state;
  const qLower = query.toLowerCase();

  let html = "";

  // In "section" (Entire Topic) mode, organize cleanly Chapter-by-Chapter with a Topic Roadmap!
  if (scopeMode === "section" && chapterEntries && chapterEntries.length > 0) {
    html += `
      <div class="topic-roadmap-box">
        <div class="topic-roadmap-title">🗺️ Topic Chapters Roadmap (${chapterEntries.length} Chapters in "${escapeHtmlSource(state.sectionTitle)}")</div>
        <div class="topic-roadmap-grid">
          ${chapterEntries.map(ce => `
            <button class="topic-roadmap-pill" onclick="scrollToStudyAnchor('topic_ch_${escapeHtmlSource(ce.chId)}')">
              <span class="roadmap-num">Ch ${ce.chNum}</span>
              <span>${escapeHtmlSource(ce.chTitle)}</span>
            </button>
          `).join("")}
        </div>
      </div>
    `;

    chapterEntries.forEach(ce => {
      const filteredDocs = ce.docs
        .filter(d => selectedDocId === "ALL" || d.docId === selectedDocId)
        .map(d => ({
          ...d,
          secs: qLower ? d.secs.filter(s => (s.title + "\n" + s.text).toLowerCase().includes(qLower)) : d.secs
        }))
        .filter(d => d.secs.length > 0);

      const notesMatch = !qLower || (ce.chTitle + "\n" + ce.chContent).toLowerCase().includes(qLower);
      if (!filteredDocs.length && !notesMatch) return;

      html += `
        <div class="topic-chapter-block" id="topic_ch_${escapeHtmlSource(ce.chId)}">
          <div class="topic-chapter-banner">
            <span class="topic-ch-badge">Chapter ${ce.chNum}</span>
            <h4 class="topic-ch-heading">${escapeHtmlSource(ce.chTitle)}</h4>
            <button class="btn-small" onclick="scrollToStudyAnchor('wholeContentTop')" style="margin-left:auto;">↑ Top</button>
          </div>
          ${ce.chContent && notesMatch ? `
            <div class="topic-ch-notes formatted-study-content">
              ${formatMarkdown(ce.chContent)}
            </div>
          ` : ""}
          ${filteredDocs.map(doc => `
            <div class="source-doc-group">
              <div class="source-doc-group-header">
                <span class="source-doc-icon">📄</span>
                <span class="source-doc-name">${escapeHtmlSource(doc.title)}</span>
                <span class="source-doc-count">${doc.secs.length} section${doc.secs.length > 1 ? "s" : ""}</span>
              </div>
              ${doc.secs.map(sec => `
                <details class="source-sec-card" open>
                  <summary class="source-sec-summary">
                    <span class="source-sec-title">${escapeHtmlSource(sec.title)}</span>
                    <span class="source-sec-chars">${Math.round((sec.text || "").length / 100) / 10}k chars</span>
                  </summary>
                  <div class="source-sec-body">
                    ${formatSourceText(sec.text, query)}
                  </div>
                </details>
              `).join("")}
            </div>
          `).join("")}
        </div>
      `;
    });

    bodyEl.innerHTML = html || `<div class="source-empty">No sections match "${escapeHtmlSource(query)}".</div>`;
    return;
  }

  // In "chapter" mode, group cleanly by Source Document with jump links
  const visibleDocs = docEntries.filter(doc => selectedDocId === "ALL" || doc.docId === selectedDocId);
  visibleDocs.forEach(doc => {
    const secs = qLower
      ? doc.secs.filter(s => (s.title + "\n" + s.text).toLowerCase().includes(qLower))
      : doc.secs;
    if (!secs.length) return;

    html += `
      <div class="source-doc-group" id="src_doc_${escapeHtmlSource(doc.docId)}">
        <div class="source-doc-group-header">
          <span class="source-doc-icon">📄</span>
          <span class="source-doc-name">${escapeHtmlSource(doc.title)}</span>
          <span class="source-doc-count">${secs.length} section${secs.length > 1 ? "s" : ""}</span>
          <button class="btn-small" onclick="scrollToStudyAnchor('wholeContentTop')" style="margin-left:8px;">↑ Top</button>
        </div>
        ${secs.map((sec, idx) => `
          <details class="source-sec-card" open>
            <summary class="source-sec-summary">
              <span class="source-sec-title">${escapeHtmlSource(sec.title)}</span>
              <span class="source-sec-chars">${Math.round((sec.text || "").length / 100) / 10}k chars</span>
            </summary>
            <div class="source-sec-body">
              ${formatSourceText(sec.text, query)}
            </div>
          </details>
        `).join("")}
      </div>
    `;
  });

  if (!html) {
    html = `<div class="source-empty">No sections match "${escapeHtmlSource(query)}".</div>`;
  }
  bodyEl.innerHTML = html;
}







function escapeSummaryHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatSummaryInlineMd(str) {
  let s = escapeSummaryHtml(str);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  return s;
}

function isRuleOrRegulationPoint(text) {
  return /\b(rule|rules|regulation|regulations|reg\.|article|art\.|section|sec\.|para|paras|mso|gfr|ctr|dpc act|act\b|code|clause|schedule|as-\d+|ind\s*as|mandatory|prohibited|forbidden|shall\b|must\b|time\s*limit|within\s+\d+|weeks?|months?|years?|days?|₹|crore|lakh|%)\b/i.test(text);
}

function extractSummaryPointsFromSection(sectionBody) {
  // Remove fenced code blocks (templates / ASCII diagrams)
  const cleanedBody = String(sectionBody || "")
    .replace(/```[\s\S]*?```/g, "\n")
    .replace(/^---+$/gm, "\n");

  const lines = cleanedBody.split(/\r?\n/);
  const rawPoints = [];
  let tableHeaders = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      tableHeaders = [];
      continue;
    }
    // Skip ASCII box-drawing lines
    if (/[┌┐└┘│─├┤┬┴┼▼▲]/.test(trimmed)) continue;

    // Handle Markdown Table rows
    if (trimmed.startsWith("|")) {
      // Skip separator row like | :--- | :--- |
      if (/^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed)) continue;
      const cells = trimmed
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map(c => c.trim())
        .filter(Boolean);
      if (cells.length >= 2) {
        if (tableHeaders.length === 0 && i + 1 < lines.length && /^\|?[\s:-]+\|/.test(lines[i + 1].trim())) {
          tableHeaders = cells;
        } else {
          // Format data row as a concise point
          const first = cells[0].replace(/\*\*/g, "");
          const rest = cells.slice(1).join(" — ");
          if (first && rest) {
            rawPoints.push({
              text: `**${first}**: ${rest}`,
              priority: isRuleOrRegulationPoint(trimmed) ? 3 : 2
            });
          }
        }
      }
      continue;
    }
    tableHeaders = [];

    // Skip ### / #### subheadings themselves, unless they carry inline rule citations? No, let their bullets/text speak, or capture subheading as prefix if needed.
    if (/^#{3,6}\s+/.test(trimmed)) {
      continue;
    }

    // Bullet or numbered list item
    const listMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (listMatch) {
      let item = listMatch[1].trim();
      // Skip purely negative "Incorrect:" anti-examples to keep summary crisp
      if (/^\*?Incorrect\b/i.test(item)) continue;
      if (item.length > 12) {
        rawPoints.push({
          text: item,
          priority: isRuleOrRegulationPoint(item) ? 4 : 2
        });
      }
      continue;
    }

    // Blockquote rule/formula
    if (trimmed.startsWith(">")) {
      const quote = trimmed.replace(/^>+\s*/, "").trim();
      if (quote.length > 15 && quote.length <= 260) {
        rawPoints.push({
          text: quote,
          priority: isRuleOrRegulationPoint(quote) ? 3 : 1
        });
      }
      continue;
    }

    // Regular narrative paragraph: extract high-value sentences (rules, regulations, facts, definitions)
    const sentences = trimmed.match(/[^.!?]+[.!?]+/g) || [trimmed];
    for (const s of sentences) {
      const sent = s.trim();
      if (sent.length < 24 || sent.length > 300) continue;
      if (isRuleOrRegulationPoint(sent) || /\*\*[^*]+\*\*/.test(sent)) {
        rawPoints.push({
          text: sent,
          priority: isRuleOrRegulationPoint(sent) ? 3 : 1
        });
      }
    }
  }

  // Deduplicate and sort by priority (preserving relative order within same priority)
  const seen = new Set();
  const unique = [];
  rawPoints.forEach((pt, idx) => {
    const norm = pt.text.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    unique.push({ ...pt, idx });
  });

  if (unique.length === 0) {
    // Fallback for sections that primarily contain model blueprints / code blocks (e.g. Sub-topic 7)
    const subHeadings = Array.from(String(sectionBody || "").matchAll(/^#{3,4}\s+(.+)$/gm)).map(m => m[1].trim());
    subHeadings.slice(0, 5).forEach((sh, idx) => {
      unique.push({ text: `**${sh}**`, priority: 2, idx });
    });
    if (unique.length === 0) {
      const codeMatch = String(sectionBody || "").match(/```[\s\S]*?\n([\s\S]*?)```/);
      if (codeMatch) {
        const firstLines = codeMatch[1].split(/\r?\n/).map(l => l.trim()).filter(l => l && !/[┌┐└┘│─├┤┬┴┼]/.test(l)).slice(0, 3);
        if (firstLines.length > 0) {
          unique.push({ text: `Model Blueprint: ${firstLines.join(" — ").slice(0, 200)}`, priority: 2, idx: 0 });
        }
      }
    }
  }

  // Keep up to 12 most important points per section, restoring original reading order
  const selected = unique
    .sort((a, b) => (b.priority - a.priority) || (a.idx - b.idx))
    .slice(0, 12)
    .sort((a, b) => a.idx - b.idx);

  return selected;
}

function buildStructuredChapterSummaryHtml(chapter, section) {
  const rawContent = String(chapter?.content || "");
  const parts = rawContent.split(/^##\s+/m);
  const introBlock = parts[0] || "";
  const sections = [];

  for (let i = 1; i < parts.length; i++) {
    const chunk = parts[i];
    const nlIdx = chunk.indexOf("\n");
    const heading = (nlIdx === -1 ? chunk : chunk.slice(0, nlIdx)).trim();
    const body = nlIdx === -1 ? "" : chunk.slice(nlIdx + 1);
    const points = extractSummaryPointsFromSection(body);
    if (heading && points.length > 0) {
      sections.push({ heading, points });
    }
  }

  const sectionLabel = section?.title ? `${section.topicCode ? section.topicCode + ": " : ""}${section.title}` : "";

  let html = `
    <div class="alert-box success">
      <strong>📌 Chapter Summary: ${escapeSummaryHtml(chapter.title)}</strong>
      ${sectionLabel ? `<p style="margin-top: 4px; font-size: 0.86rem; opacity: 0.92;"><strong>Section:</strong> ${escapeSummaryHtml(sectionLabel)}</p>` : ""}
      ${chapter.summary ? `<p style="margin-top: 6px;">${escapeSummaryHtml(chapter.summary)}</p>` : ""}
      ${chapter.sourceDoc ? `<p style="margin-top: 6px; font-size: 0.85rem; opacity: 0.9;"><strong>Codal &amp; Regulatory Authority:</strong> ${escapeSummaryHtml(chapter.sourceDoc)}</p>` : ""}
    </div>
  `;

  if (sections.length === 0) {
    const fallbackPoints = extractSummaryPointsFromSection(introBlock);
    if (fallbackPoints.length > 0) {
      html += `
        <div class="summary-section-block">
          <h3 class="summary-section-heading">Key Facts, Rules &amp; Regulations</h3>
          <ul class="summary-bullet-list">
            ${fallbackPoints.map(pt => `<li>${pt.priority >= 3 ? '<span class="summary-rule-tag">RULE / FACT</span>' : ''}${formatSummaryInlineMd(pt.text)}</li>`).join("")}
          </ul>
        </div>
      `;
    }
    return html;
  }

  for (const sec of sections) {
    html += `
      <div class="summary-section-block">
        <h3 class="summary-section-heading">${formatSummaryInlineMd(sec.heading)}</h3>
        <ul class="summary-bullet-list">
          ${sec.points.map(pt => `<li>${pt.priority >= 3 ? '<span class="summary-rule-tag">RULE / FACT</span>' : ''}${formatSummaryInlineMd(pt.text)}</li>`).join("")}
        </ul>
      </div>
    `;
  }

  return html;
}

function formatPreGeneratedSummary(summaryMd) {
  let html = formatMarkdown(summaryMd || "");
  // Highlight semantic summary tags
  html = html.replace(/<strong>(?:CORE|TAKEAWAY):<\/strong>/g, '<span class="summary-badge core">TAKEAWAY</span>');
  html = html.replace(/<strong>(EXCEPTION(?:\s*\/\s*PROVISO|\s*\/\s*CONDITION)?):<\/strong>/g, '<span class="summary-badge exception">$1</span>');
  html = html.replace(/<strong>NOTE:<\/strong>/g, '<span class="summary-badge note">NOTE</span>');
  html = html.replace(/<strong>KEY LIMITS \/ FIGURES:<\/strong>/g, '<span class="summary-badge limit">KEY LIMITS</span>');
  return `<div class="summary-pregen-body">${html}</div>`;
}

window.onSelectSummaryChapter = function(val) {
  const idx = parseInt(val, 10) || 0;
  const paper = SAS_CURRICULUM[currentPaperIndex];
  const sec = paper?.sections[currentSectionIndex];
  const curCh = sec?.chapters[currentChapterIndex];
  if (curCh && Array.isArray(curCh.manualChapters)) {
    loadSelectedManualChapter(curCh, idx);
  }
};

function loadSummaryForChapter(chapter) {
  const paper = SAS_CURRICULUM[currentPaperIndex];
  const section = paper?.sections[currentSectionIndex];
  const hasMc = Array.isArray(chapter?.manualChapters) && chapter.manualChapters.length > 0;
  const activeIdx = hasMc ? ((window.__SAS_ACTIVE_MANUAL_CHAPTER || {})[chapter.id] || 0) : 0;
  const activeMeta = hasMc ? chapter.manualChapters[activeIdx] : null;
  const cachedPayload = activeMeta ? (window.__SAS_CHAPTER_CACHE || {})[activeMeta.file] : null;
  const pregenMd = chapter?.summaryMd || cachedPayload?.summaryMd || "";

  const selectorHtml = hasMc ? `
    <div class="manual-chapter-bar summary-chapter-bar" id="summaryChapterBar">
      <span class="manual-chapter-label">📌 Chapter Summary:</span>
      <select id="summaryChapterSelect" class="manual-chapter-select" onchange="onSelectSummaryChapter(this.value)" title="Select chapter summary">
        ${chapter.manualChapters.map((mc, idx) => `<option value="${idx}" ${idx === activeIdx ? "selected" : ""}>${escapeHtmlSource(mc.label)}</option>`).join("")}
      </select>
      <div class="manual-chapter-nav">
        <button type="button" class="manual-chapter-nav-btn" onclick="stepManualChapter(-1)" ${activeIdx === 0 ? "disabled" : ""}>◀ Prev Ch</button>
        <button type="button" class="manual-chapter-nav-btn" onclick="stepManualChapter(1)" ${activeIdx >= chapter.manualChapters.length - 1 ? "disabled" : ""}>Next Ch ▶</button>
        <button type="button" class="manual-chapter-nav-btn manual-chapter-print-btn" onclick="printSelectedChapter()">🖨️ Print</button>
      </div>
    </div>
  ` : "";

  if (pregenMd) {
    summaryContentEl.innerHTML = selectorHtml + formatPreGeneratedSummary(pregenMd);
  } else {
    summaryContentEl.innerHTML = selectorHtml + buildStructuredChapterSummaryHtml(chapter, section);
  }
}







function loadCruxForChapter(chapter) {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  const effKey = `${section.id}_${chapter.id}`;







  const cached = userStore.aiCrux[effKey];



  if (cached) {



    cruxContentEl.innerHTML = `



      <div class="alert-box info">



        <strong>✨ AI Crux for ${chapter.title} (Cached):</strong>



      </div>



    ` + formatMarkdown(cached);



  } else {



    cruxContentEl.innerHTML = `



      <div class="alert-box info">



        <strong>📘 Codal Crux: ${chapter.title}</strong>



        <p style="margin-top: 6px;">${chapter.crux}</p>



      </div>



      <div class="formatted-study-content" style="margin-top: 14px;">



        ${formatMarkdown(section.cruxMaterial)}



      </div>



    `;



  }



}







function loadTextEditionForChapter(chapter) {



  const section = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  const effKey = `${section.id}_${chapter.id}`;







  editionStatusIndicatorEl.textContent = "Loading chapter notes...";



  if (userStore.textEditions[effKey]) {



    textEditionInputEl.value = userStore.textEditions[effKey];



    editionStatusIndicatorEl.textContent = "Loaded from Local Storage";



    return;



  }







  if (IS_CLOUD_HOSTED || window.location.port === "8765" || window.location.protocol === "file:") {
    const saved = userStore.textEditions[effKey] || localStorage.getItem(`sas_notes_${effKey}`);
    if (saved) {
      textEditionInputEl.value = saved;
      editionStatusIndicatorEl.textContent = "Loaded from Local Storage";
    } else {
      textEditionInputEl.value = `# ${chapter.title}\n\n## 1. Statutory Provisions\n${chapter.crux || ''}\n\n## 2. Personal Notes & Mnemonics\n- Add your exam points here...`;
      editionStatusIndicatorEl.textContent = "Ready";
    }
    return;
  }

  fetch(`/api/load-text-edition?sectionId=${section.id}&chapterId=${chapter.id}`)
    .then(r => { if (!r.ok) throw new Error("Static host"); return r.json(); })



    .then(data => {



      if (data.success && data.content) {



        textEditionInputEl.value = data.content;



        userStore.textEditions[effKey] = data.content;



        editionStatusIndicatorEl.textContent = "Loaded from Server Cache";



      } else {



        const defaultText = `# ${chapter.title}\n\n## 1. Statutory Provisions\n${chapter.crux}\n\n## 2. Personal Notes & Mnemonics\n- Add your exam points here...`;



        textEditionInputEl.value = defaultText;



        editionStatusIndicatorEl.textContent = "Template Ready";



      }



    })



    .catch(() => {



      textEditionInputEl.value = `# ${chapter.title}\n\n${chapter.content}`;



      editionStatusIndicatorEl.textContent = "Ready";



    });



}







function toggleChapterCompleted(isCompleted) {



  const section = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const effKey = `${section.id}_${chapter.id}`;







  userStore.chapterStatus[effKey] = isCompleted;



  saveUserProgress();



  renderChapterNavigation();



}







function triggerAISummary() {
  switchTab('summary');
}







function triggerAICrux() {



  switchTab('crux');



  const section = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const effKey = `${section.id}_${chapter.id}`;







  if (!userStore.aiCrux[effKey]) {



    generateAICrux(false);



  }



}







function openTextEdition() {



  switchTab('edition');



  textEditionInputEl.focus();



}







async function generateAICrux(forceRefresh = false) {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const effKey = `${section.id}_${chapter.id}`;



  const loadingEl = document.getElementById("cruxLoading");







  if (!forceRefresh && userStore.aiCrux[effKey]) {



    cruxContentEl.innerHTML = `<div class="alert-box info"><strong>🎯 AI Codal Crux for ${chapter.title} (Cached):</strong></div>` + formatMarkdown(userStore.aiCrux[effKey]);



    return;



  }







  loadingEl.style.display = "flex";



  cruxContentEl.innerHTML = "";







  if (IS_CLOUD_HOSTED) {



    try {



      const sysPrompt = "You are a senior director of audit and chief examiner for the Subordinate Audit/Accounts Service (SAS) Civil Accounts examination. Extract the absolute codal crux, vital thresholds, time limits, and memory hooks.";



      const userPrompt = `Extract the vital examination crux, time limits, and thresholds for SAS Paper ${paper.paperCode} - ${section.title} (${chapter.title}):\n\n${chapter.content.slice(0, 8000)}`;



      const result = await callDirectGeminiAPI(userPrompt, sysPrompt);



      loadingEl.style.display = "none";



      userStore.aiCrux[effKey] = result;



      saveUserProgress();



      cruxContentEl.innerHTML = `<div class="alert-box info"><strong>🎯 Gemini AI Codal Crux for ${chapter.title}:</strong></div>` + formatMarkdown(result);



    } catch(err) {



      loadingEl.style.display = "none";



      cruxContentEl.innerHTML = `<div class="alert-box warning"><strong>⚠️ Error:</strong> ${err.message || "Please check your internet connection."}</div>`;



    }



    return;



  }







  loadingEl.style.display = "flex";



  try {



    const res = await fetch("/api/generate-crux", {



      method: "POST",



      headers: { "Content-Type": "application/json" },



      body: JSON.stringify({



        paperCode: paper.paperCode,



        sectionId: section.id,



        chapterId: chapter.id,



        title: section.title,



        chapterTitle: chapter.title,



        content: chapter.content,



        whatToCover: section.whatToCover,



        forceRefresh: forceRefresh



      })



    });



    const data = await res.json();



    loadingEl.style.display = "none";



    if (data.success && data.result) {



      userStore.aiCrux[effKey] = data.result;



      saveUserProgress();



      cruxContentEl.innerHTML = `



        <div class="alert-box info">



          <strong>✨ Gemini AI Codal Crux for ${chapter.title} ${data.cached ? "(Instant from Cache)" : "(Freshly Generated)"}:</strong>



        </div>



      ` + formatMarkdown(data.result);



    } else {



      alert("AI Crux generation notice: " + (data.error || "Unable to reach Gemini API."));



    }



  } catch(err) {



    console.warn("Local backend unreachable, falling back to Direct Gemini API on phone...", err);



    try {



      const sysPrompt = "You are a senior director of audit and chief examiner for the Subordinate Audit/Accounts Service (SAS) Civil Accounts examination. Extract the absolute codal crux, vital thresholds, and memory hooks.";



      const userPrompt = `Extract the vital examination crux, time limits, and thresholds for SAS Paper ${paper.paperCode} - ${section.title} (${chapter.title}):\n\n${chapter.content.slice(0, 8000)}`;



      const directResult = await callDirectGeminiAPI(userPrompt, sysPrompt);



      loadingEl.style.display = "none";



      userStore.aiCrux[effKey] = directResult;



      saveUserProgress();



      cruxContentEl.innerHTML = `



        <div class="alert-box info">



          <strong>✨ Gemini AI Codal Crux for ${chapter.title} (Direct Mobile Cloud):</strong>



        </div>



      ` + formatMarkdown(directResult);



    } catch(directErr) {



      loadingEl.style.display = "none";



      console.error("Direct Gemini error:", directErr);



      alert("Unable to reach Gemini API. Please check internet connection.");



    }



  }



}







function saveTextEdition() {



  const section = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const effKey = `${section.id}_${chapter.id}`;



  const val = textEditionInputEl.value;







  userStore.textEditions[effKey] = val;



  saveUserProgress();







  editionStatusIndicatorEl.textContent = "Saving to server...";



  if (window.location.hostname.includes("github.io") || window.location.protocol === "file:") {
    localStorage.setItem(`sas_notes_${effKey}`, content);
    editionStatusIndicatorEl.textContent = "Saved to Local Storage ✓";
    setTimeout(() => { editionStatusIndicatorEl.textContent = "Ready"; }, 2000);
    return;
  }

  fetch("/api/save-text-edition", {



    method: "POST",



    headers: { "Content-Type": "application/json" },



    body: JSON.stringify({



      sectionId: section.id,



      chapterId: chapter.id,



      content: val



    })



  })



  .then(r => r.json())



  .then(d => {



    editionStatusIndicatorEl.textContent = "Saved to Server & Browser Storage";



    setTimeout(() => { editionStatusIndicatorEl.textContent = "Saved"; }, 3000);



  })



  .catch(() => {



    editionStatusIndicatorEl.textContent = "Saved to Browser Storage (Offline)";



  });



}







async function aiEnrichTextEdition() {



  const section = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const currentVal = textEditionInputEl.value;



  



  editionStatusIndicatorEl.textContent = "✨ Gemini AI is analyzing and adding exam points...";







  const doDirectEnrich = async () => {



    const prompt = `Review these chapter notes for SAS Paper ${SAS_CURRICULUM[currentPaperIndex].paperCode} (${section.title} - ${chapter.title}) and append: (1) 3 critical Rule/Codal numbers, (2) One practical audit trap or caveat, and (3) A 1-line memory mnemonic.\n\nNotes:\n` + currentVal;



    const res = await callDirectGeminiAPI(prompt, "You are an expert exam mentor for the IA&AD SAS Civil Accounts examination.");



    textEditionInputEl.value = currentVal + "\n\n### 🌟 AI Exam Enrichments & Statutory Citations\n" + res;



    saveTextEdition();



    editionStatusIndicatorEl.textContent = "Enriched & Saved!";



  };







  if (IS_CLOUD_HOSTED) {



    try { await doDirectEnrich(); } catch(e) { editionStatusIndicatorEl.textContent = "AI enrichment failed: " + (e.message || ""); }



    return;



  }







  try {



    const res = await fetch("/api/ask-ai", {



      method: "POST",



      headers: { "Content-Type": "application/json" },



      body: JSON.stringify({



        paperCode: SAS_CURRICULUM[currentPaperIndex].paperCode,



        title: `${section.title} - ${chapter.title}`,



        context: currentVal,



        question: "Please review these chapter notes and append: (1) 3 critical Rule / Codal numbers often tested, (2) One practical audit trap or caveat, and (3) A 1-line memory mnemonic."



      })



    });



    const d = await res.json();



    if (d.success && d.result) {



      textEditionInputEl.value = currentVal + "\n\n### 🌟 AI Exam Enrichments & Statutory Citations\n" + d.result;



      saveTextEdition();



      editionStatusIndicatorEl.textContent = "Enriched & Saved!";



    }



  } catch(e) {



    try { await doDirectEnrich(); } catch(err2) { editionStatusIndicatorEl.textContent = "AI enrichment failed."; }



  }



}







function insertFormatting(prefix, suffix) {



  const textarea = textEditionInputEl;



  const start = textarea.selectionStart;



  const end = textarea.selectionEnd;



  const selected = textarea.value.substring(start, end);



  const replacement = prefix + selected + suffix;



  textarea.value = textarea.value.substring(0, start) + replacement + textarea.value.substring(end);



  textarea.focus();



  textarea.setSelectionRange(start + prefix.length, end + prefix.length);



}







function exportTextEdition() {



  const section = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const content = textEditionInputEl.value;



  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });



  const url = URL.createObjectURL(blob);



  const a = document.createElement("a");



  a.href = url;



  a.download = `${section.id}_${chapter.id}_Notes.md`;



  a.click();



}







function renderChecklist(section) {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  whatToCoverChecklistEl.innerHTML = "";



  if (!userStore.checklist[section.id]) {



    userStore.checklist[section.id] = {};



  }



  



  // 1. Official Prescribed Syllabus Box



  const syllabusBox = document.createElement("div");



  syllabusBox.className = "official-syllabus-box";



  syllabusBox.innerHTML = `



    <div class="official-syllabus-title">📜 Official Syllabus Prescribed (Verbatim)</div>



    <p class="official-syllabus-text">${section.syllabusText || 'Official syllabus guidelines for ' + section.title}</p>



  `;



  whatToCoverChecklistEl.appendChild(syllabusBox);







  // 2. Prescribed Reading Material & Reference Books



  const readingList = section.readingMaterial || paper.readingMaterial || [];



  if (readingList.length > 0) {



    const refBox = document.createElement("div");



    refBox.className = "reference-books-box";



    refBox.innerHTML = `



      <div class="reference-books-title">📚 Prescribed Books & Codal Rules (C&AG)</div>



      <ul class="reference-books-list">



        ${readingList.map(b => `<li class="reference-books-item">📖 ${b}</li>`).join('')}



      </ul>



    `;



    whatToCoverChecklistEl.appendChild(refBox);



  }







  // 3. Checklist Items



  const checklistHeader = document.createElement("div");



  checklistHeader.style.cssText = "font-weight: 700; color: var(--text-main); margin-bottom: 10px; font-size: 0.95rem;";



  checklistHeader.textContent = "✅ Key Competencies & Checklist Items to Master:";



  whatToCoverChecklistEl.appendChild(checklistHeader);







  let checkedCount = 0;



  (section.whatToCover || []).forEach((item, idx) => {



    const isChecked = !!userStore.checklist[section.id][idx];



    if (isChecked) checkedCount++;







    const itemDiv = document.createElement("div");



    itemDiv.className = `checklist-item ${isChecked ? "checked" : ""}`;



    itemDiv.innerHTML = `



      <input type="checkbox" class="checklist-checkbox" ${isChecked ? "checked" : ""}>



      <span class="checklist-text">${item}</span>



    `;







    const checkbox = itemDiv.querySelector(".checklist-checkbox");



    checkbox.onchange = (e) => {



      userStore.checklist[section.id][idx] = e.target.checked;



      saveUserProgress();



      renderChecklist(section);



    };







    itemDiv.onclick = (e) => {



      if (e.target !== checkbox) {



        checkbox.checked = !checkbox.checked;



        userStore.checklist[section.id][idx] = checkbox.checked;



        saveUserProgress();



        renderChecklist(section);



      }



    };







    whatToCoverChecklistEl.appendChild(itemDiv);



  });







  const total = (section.whatToCover || []).length;



  const pct = total > 0 ? Math.round((checkedCount / total) * 100) : 0;



  coverageProgressBadgeEl.textContent = `${pct}% Checked (${checkedCount}/${total})`;



}







window.currentAppMode = "material";
window.lastMaterialTab = "content";
window.lastQuizzerTab = "sas_quizzer";

// Top Study Utility Bar: Focus Timer, Reading Font Size & Quick Chapter Quiz
let __focusTimerSec = 25 * 60;
let __focusTimerId = null;

window.toggleFocusTimer = function() {
  const btn = document.getElementById("btnFocusTimerToggle");
  if (__focusTimerId) {
    clearInterval(__focusTimerId);
    __focusTimerId = null;
    if (btn) btn.textContent = "▶";
  } else {
    if (btn) btn.textContent = "⏸";
    __focusTimerId = setInterval(() => {
      if (__focusTimerSec > 0) {
        __focusTimerSec--;
        updateFocusTimerDisplay();
      } else {
        clearInterval(__focusTimerId);
        __focusTimerId = null;
        if (btn) btn.textContent = "▶";
        alert("25-minute focus session complete! Great job.");
      }
    }, 1000);
  }
};

window.resetFocusTimer = function() {
  if (__focusTimerId) {
    clearInterval(__focusTimerId);
    __focusTimerId = null;
  }
  __focusTimerSec = 25 * 60;
  const btn = document.getElementById("btnFocusTimerToggle");
  if (btn) btn.textContent = "▶";
  updateFocusTimerDisplay();
};

function updateFocusTimerDisplay() {
  const el = document.getElementById("focusTimerDisplay");
  if (!el) return;
  const m = Math.floor(__focusTimerSec / 60);
  const s = __focusTimerSec % 60;
  el.textContent = `⏱️ ${m}:${s < 10 ? "0" : ""}${s}`;
}

let __studyFontScale = parseFloat(localStorage.getItem("sas_study_font_scale") || "1");
if (!Number.isFinite(__studyFontScale)) __studyFontScale = 1;

function applyStudyFontScale() {
  document.documentElement.style.setProperty("--study-font-scale", String(__studyFontScale));
  const lbl = document.getElementById("fontScaleLabel");
  if (lbl) lbl.textContent = Math.round(__studyFontScale * 100) + "%";
}

window.adjustStudyFontSize = function(delta) {
  __studyFontScale = +(Math.min(1.48, Math.max(0.84, __studyFontScale + delta * 0.08))).toFixed(2);
  localStorage.setItem("sas_study_font_scale", String(__studyFontScale));
  applyStudyFontScale();
};

window.resetStudyFontSize = function() {
  __studyFontScale = 1;
  localStorage.setItem("sas_study_font_scale", "1");
  applyStudyFontScale();
};

applyStudyFontScale();
document.addEventListener("DOMContentLoaded", applyStudyFontScale);

window.toggleStudyToolsPopover = function(ev) {
  if (ev) ev.stopPropagation();
  const pop = document.getElementById("studyToolsPopover");
  if (!pop) return;
  pop.style.display = pop.style.display === "none" ? "flex" : "none";
};
document.addEventListener("click", () => {
  const pop = document.getElementById("studyToolsPopover");
  if (pop && pop.style.display !== "none") pop.style.display = "none";
});

window.launchChapterQuizFromBar = function() {
  const paper = SAS_CURRICULUM[currentPaperIndex];
  const sec = paper && paper.sections[currentSectionIndex];
  const ch = sec && sec.chapters[currentChapterIndex];
  window.setAppMode("quizzer");
  switchTab("sas_quizzer");
  if (paper && ch && typeof window.syncQuizzerWithSyllabus === "function") {
    window.syncQuizzerWithSyllabus(paper.paperCode, ch.id);
  }
};

window.setAppMode = function(mode) {
  if (window.SasAuth && window.SasAuth.userProfile && typeof window.SasAuth.hasPlatformAccess === "function" && !window.SasAuth.hasPlatformAccess()) {
    if (typeof window.enforceAccessState === "function") {
      window.enforceAccessState({ openModalIfLocked: true });
    } else if (typeof window.openPaywallModal === "function") {
      window.openPaywallModal();
    }
    return;
  }

  window.currentAppMode = mode === "quizzer" ? "quizzer" : "material";
  const isQuizzer = window.currentAppMode === "quizzer";

  const btnMat = document.getElementById("modeBtn_material");
  const btnQuiz = document.getElementById("modeBtn_quizzer");
  if (btnMat) btnMat.classList.toggle("active", !isQuizzer);
  if (btnQuiz) btnQuiz.classList.toggle("active", isQuizzer);

  const navMat = document.getElementById("sidebarMaterialNav");
  const navQuiz = document.getElementById("sidebarQuizzerNav");
  if (navMat) navMat.style.display = isQuizzer ? "none" : "flex";
  if (navQuiz) navQuiz.style.display = isQuizzer ? "flex" : "none";

  // Toggle Left Sidebar content: In Quizzer mode, replace Syllabus tree with Profile & Efficiency Tracker
  const papersListEl = document.getElementById("papersList");
  const quizzerDashboardEl = document.getElementById("quizzerSidebarDashboard");
  const syllabusLabelEl = document.getElementById("sidebarSyllabusLabel");

  if (papersListEl) papersListEl.style.display = isQuizzer ? "none" : "block";
  if (quizzerDashboardEl) quizzerDashboardEl.style.display = isQuizzer ? "flex" : "none";
  if (syllabusLabelEl) syllabusLabelEl.style.display = isQuizzer ? "none" : "block";

  // Update Quizzer sidebar metrics if entering quizzer mode
  if (isQuizzer && typeof window.updateQuizzerSidebarStats === "function") {
    window.updateQuizzerSidebarStats();
  }

  const strip = document.getElementById("materialChaptersStrip");
  const navBtns = document.getElementById("materialChapterNavBtns");
  if (strip) strip.style.display = isQuizzer ? "none" : "";
  if (navBtns) navBtns.style.display = isQuizzer ? "none" : "flex";

  if (isQuizzer) {
    switchTab(window.lastQuizzerTab || "sas_quizzer");
  } else {
    switchTab(window.lastMaterialTab || "content");
  }
};

function switchTab(tabId) {
  if (window.SasAuth && window.SasAuth.userProfile && typeof window.SasAuth.hasPlatformAccess === "function" && !window.SasAuth.hasPlatformAccess()) {
    if (typeof window.enforceAccessState === "function") {
      window.enforceAccessState({ openModalIfLocked: true });
    } else if (typeof window.openPaywallModal === "function") {
      window.openPaywallModal();
    }
    return;
  }

  activeTab = tabId;

  const isQuizzerTab = (tabId === "sas_quizzer" || tabId === "sas_oneliner" || tabId === "sas_favorites");
  if (isQuizzerTab) {
    window.lastQuizzerTab = tabId;
    if (window.currentAppMode !== "quizzer") {
      window.currentAppMode = "quizzer";
      const btnMat = document.getElementById("modeBtn_material");
      const btnQuiz = document.getElementById("modeBtn_quizzer");
      if (btnMat) btnMat.classList.remove("active");
      if (btnQuiz) btnQuiz.classList.add("active");
      const navMat = document.getElementById("sidebarMaterialNav");
      const navQuiz = document.getElementById("sidebarQuizzerNav");
      if (navMat) navMat.style.display = "none";
      if (navQuiz) navQuiz.style.display = "flex";

      const papersListEl = document.getElementById("papersList");
      const quizzerDashboardEl = document.getElementById("quizzerSidebarDashboard");
      const syllabusLabelEl = document.getElementById("sidebarSyllabusLabel");
      if (papersListEl) papersListEl.style.display = "none";
      if (quizzerDashboardEl) quizzerDashboardEl.style.display = "flex";
      if (syllabusLabelEl) syllabusLabelEl.style.display = "none";

      if (typeof window.updateQuizzerSidebarStats === "function") {
        window.updateQuizzerSidebarStats();
      }
      const strip = document.getElementById("materialChaptersStrip");
      const navBtns = document.getElementById("materialChapterNavBtns");
      if (strip) strip.style.display = "none";
      if (navBtns) navBtns.style.display = "none";
    }
  } else {
    window.lastMaterialTab = tabId;
    if (window.currentAppMode !== "material") {
      window.currentAppMode = "material";
      const btnMat = document.getElementById("modeBtn_material");
      const btnQuiz = document.getElementById("modeBtn_quizzer");
      if (btnMat) btnMat.classList.add("active");
      if (btnQuiz) btnQuiz.classList.remove("active");
      const navMat = document.getElementById("sidebarMaterialNav");
      const navQuiz = document.getElementById("sidebarQuizzerNav");
      if (navMat) navMat.style.display = "flex";
      if (navQuiz) navQuiz.style.display = "none";

      const papersListEl = document.getElementById("papersList");
      const quizzerDashboardEl = document.getElementById("quizzerSidebarDashboard");
      const syllabusLabelEl = document.getElementById("sidebarSyllabusLabel");
      if (papersListEl) papersListEl.style.display = "block";
      if (quizzerDashboardEl) quizzerDashboardEl.style.display = "none";
      if (syllabusLabelEl) syllabusLabelEl.style.display = "block";
      const strip = document.getElementById("materialChaptersStrip");
      const navBtns = document.getElementById("materialChapterNavBtns");
      if (strip) strip.style.display = "";
      if (navBtns) navBtns.style.display = "flex";
    }
  }

  const dailyCard = document.getElementById("dailyStudyPlanCard");
  if (dailyCard) {
    dailyCard.style.display = (isQuizzerTab || tabId === "edition") ? "none" : "";
  }

  document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
  document.querySelectorAll(".side-nav-btn").forEach(btn => btn.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.remove("active"));
  document.querySelectorAll(".btn-top-tab").forEach(btn => btn.classList.remove("active"));

  const targetBtn = document.getElementById(`tabBtn_${tabId}`);
  const sideBtn = document.getElementById(`sideBtn_${tabId}`);
  const targetPanel = document.getElementById(`panel_${tabId}`);

  if (targetBtn) targetBtn.classList.add("active");
  if (sideBtn) sideBtn.classList.add("active");
  if (targetPanel) targetPanel.classList.add("active");

  if (tabId === 'sas_quizzer') {
    const topBtn = document.getElementById('topNavBtn_quizzer');
    if (topBtn) topBtn.classList.add('active');
  } else if (tabId === 'sas_oneliner') {
    const topBtn = document.getElementById('topNavBtn_oneliner');
    if (topBtn) topBtn.classList.add('active');
  }

  // Update mobile bottom navigation buttons
  document.querySelectorAll(".bnav-btn").forEach(btn => btn.classList.remove("active"));
  const bnavMap = {
    'content': 'bnav_content',
    'sas_quizzer': 'bnav_quizzer',
    'sas_oneliner': 'bnav_oneliner',
    'cheatsheet': 'bnav_cheatsheet'
  };
  const bnavId = bnavMap[tabId];
  if (bnavId) {
    const bBtn = document.getElementById(bnavId);
    if (bBtn) bBtn.classList.add("active");
  }

  const contentBody = document.querySelector('.content-body');
  if (contentBody) {
    const isGlobal = (tabId === 'sas_quizzer' || tabId === 'sas_oneliner' || tabId === 'cheatsheet');
    contentBody.classList.toggle('global-mode-active', isGlobal);
  }

  // Auto-collapse mobile sidebar when switching to panels on small screens
  if (window.innerWidth <= 850) {
    const sidebar = document.querySelector('.sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (sidebar && sidebar.classList.contains('mobile-open')) {
      sidebar.classList.remove('mobile-open');
      if (backdrop) backdrop.classList.remove('active');
    }
  }
}







async function triggerAIQuiz() {



  switchTab('flashcards');



  generateAIQuiz();



}







async function generateAIQuiz() {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const aiQuizContainer = document.getElementById("aiQuizContainer");



  const aiQuizContent = document.getElementById("aiQuizContent");







  aiQuizContainer.style.display = "block";



  aiQuizContent.innerHTML = "<p>✨ Gemini AI is generating 3 high-yield SAS Civil Accounts exam questions (MCQ + Case Study + Short Note)...</p>";







  const doDirectQuiz = async () => {



    const prompt = `Generate 3 high-yield SAS Civil Accounts exam questions for SAS Paper ${paper.paperCode} - ${section.title} (${chapter.title}): (1) MCQ with 4 options and explanation, (2) Practical Audit Scenario/Case Study with model answer, (3) Short Note question with model answer.\n\nContext:\n${chapter.content.slice(0, 8000)}`;



    const res = await callDirectGeminiAPI(prompt, "You are a senior director of audit and chief examiner for the IA&AD SAS Civil Accounts examination.");



    aiQuizContent.innerHTML = `<div class="alert-box success"><strong>✨ Gemini AI Practice Quiz:</strong></div>` + formatMarkdown(res);



  };







  if (IS_CLOUD_HOSTED) {



    try { await doDirectQuiz(); } catch(err) { aiQuizContent.innerHTML = `<p style="color: var(--danger);">Quiz failed: ${err.message || "Check internet connection."}</p>`; }



    return;



  }







  try {



    const res = await fetch("/api/generate-quiz", {



      method: "POST",



      headers: { "Content-Type": "application/json" },



      body: JSON.stringify({



        paperCode: paper.paperCode,



        title: `${section.title} - ${chapter.title}`,



        context: chapter.content



      })



    });



    const data = await res.json();



    if (data.success && data.result) {



      aiQuizContent.innerHTML = formatMarkdown(data.result);



    } else {



      aiQuizContent.innerHTML = `<p style="color: var(--danger);">Error generating quiz: ${data.error}</p>`;



    }



  } catch(err) {



    try { await doDirectQuiz(); } catch(err2) { aiQuizContent.innerHTML = `<p style="color: var(--danger);">Unable to generate quiz. Please check internet connection.</p>`; }



  }



}







function resetTutorChat(paper, section) {



  tutorChatBoxEl.innerHTML = `



    <div class="chat-message ai-message">



      <div class="chat-avatar">🤖</div>



      <div class="chat-bubble">



        <strong>Hello! I am your AI Mentor for ${paper.paperCode} (${section.title}).</strong>



        <p>Ask me anything regarding rules, codal procedures, accounting entries (e.g. Form 26, CPWA suspense accounts), or how to frame exam answers for this chapter.</p>



      </div>



    </div>



  `;



}







function clearTutorChat() {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  resetTutorChat(paper, section);



}







// Global Search across entire Civil Accounts syllabus

function findGlobalSyllabusContext(query) {

  const qTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);

  let matchedMatches = [];



  SAS_CURRICULUM.forEach(paper => {

    (paper.sections || []).forEach(sec => {

      (sec.chapters || []).forEach(ch => {

        const text = `${paper.paperCode} ${sec.title} ${ch.title} ${ch.gist || ''} ${ch.crux || ''} ${ch.content || ''}`.toLowerCase();

        let score = 0;

        qTerms.forEach(term => {

          if (text.includes(term)) score += 1;

        });

        if (score > 0) {

          matchedMatches.push({

            score,

            label: `${paper.paperCode} - ${sec.title} > ${ch.title}`,

            snippet: (ch.crux || ch.gist || ch.content || '').slice(0, 800)

          });

        }

      });

    });

  });



  matchedMatches.sort((a, b) => b.score - a.score);

  return matchedMatches.slice(0, 4);

}



async function sendTutorQuestion() {

  const q = tutorInputEl.value.trim();

  if (!q) return;

  tutorInputEl.value = "";



  const paper = SAS_CURRICULUM[currentPaperIndex];

  const section = paper ? paper.sections[currentSectionIndex] : null;

  const chapter = section && section.chapters ? section.chapters[currentChapterIndex] : null;



  const userMsg = document.createElement("div");

  userMsg.className = "chat-message user-message";

  userMsg.innerHTML = `<div class="chat-avatar">👤</div><div class="chat-bubble">${q}</div>`;

  tutorChatBoxEl.appendChild(userMsg);



  const aiMsg = document.createElement("div");

  aiMsg.className = "chat-message ai-message";

  aiMsg.innerHTML = `<div class="chat-avatar">🤖</div><div class="chat-bubble"><em>Searching complete Civil Accounts syllabus & analyzing codal rules...</em></div>`;

  tutorChatBoxEl.appendChild(aiMsg);

  tutorChatBoxEl.scrollTop = tutorChatBoxEl.scrollHeight;



  const doDirectChat = async () => {

    let globalContexts = [];
    if (window.SAS_SEMANTIC_RAG && window.SAS_SEMANTIC_RAG.isReady()) {
      try {
        globalContexts = await window.SAS_SEMANTIC_RAG.getRagContext(q, { topK: 4 });
      } catch (e) {}
    }
    if (!globalContexts || globalContexts.length === 0) {
      globalContexts = findGlobalSyllabusContext(q);
    }

    let contextText = "";

    if (globalContexts.length > 0) {

      contextText += "\n--- MATCHED SYLLABUS REFERENCES ---\n";

      globalContexts.forEach(c => {

        contextText += `[${c.label}]:\n${c.snippet}\n\n`;

      });

    }

    if (chapter) {

      contextText += `\n--- CURRENTLY ACTIVE TOPIC: ${paper.paperCode} - ${section.title} (${chapter.title}) ---\n${(chapter.content || '').slice(0, 3000)}`;

    }



    const prompt = `User Query: "${q}"\n\nRelevant Syllabus & Codal Information:${contextText}`;

    const sysPrompt = "You are an authoritative, universal AI Exam Mentor for the Indian Audit & Accounts Department (IA&AD) Subordinate Accounts Service (SAS) Examination (Civil Accounts Branch). Answer the user's question clearly and accurately, regardless of which part of the syllabus it touches (PC-1, PC-2, PC-3, PC-4, PC-9, PC-11, PC-13, or PC-15). Quote exact rule numbers (e.g. GFR 2017 Rule 149, CPWA Code, FR 22, CCS Leave Rules 1972, DPC Act 1971), article numbers of the Constitution, and practical exam advice.";



    const res = await callDirectGeminiAPI(prompt, sysPrompt);

    aiMsg.querySelector(".chat-bubble").innerHTML = formatMarkdown(res);

    tutorChatBoxEl.scrollTop = tutorChatBoxEl.scrollHeight;

  };



  if (IS_CLOUD_HOSTED) {

    try {

      await doDirectChat();

    } catch(err) {

      aiMsg.querySelector(".chat-bubble").innerHTML = `<span style="color: var(--danger);">AI Mentor error: ${err.message || "Check internet connection."}</span>`;

      tutorChatBoxEl.scrollTop = tutorChatBoxEl.scrollHeight;

    }

    return;

  }



  try {

    const res = await fetch("/api/ask-ai", {

      method: "POST",

      headers: { "Content-Type": "application/json" },

      body: JSON.stringify({

        paperCode: paper.paperCode,

        title: `${section.title} - ${chapter ? chapter.title : ''}`,

        question: q,

        context: chapter ? chapter.content : ''

      })

    });

    const d = await res.json();

    if (d.success && d.result) {

      aiMsg.querySelector(".chat-bubble").innerHTML = formatMarkdown(d.result);

    } else {

      await doDirectChat();

    }

  } catch(err) {

    try {

      await doDirectChat();

    } catch(err2) {

      aiMsg.querySelector(".chat-bubble").innerHTML = `<span style="color: var(--danger);">AI Mentor error: ${err2.message || "Please check internet connection."}</span>`;

    }

  }

  tutorChatBoxEl.scrollTop = tutorChatBoxEl.scrollHeight;

}



function showAudioNotice(msg) {
  console.warn("[SAS Audio]", msg);
  let el = document.getElementById("sasAudioNotice");
  if (!el) {
    el = document.createElement("div");
    el.id = "sasAudioNotice";
    el.style.cssText = "position:fixed;bottom:68px;right:16px;z-index:960;max-width:340px;padding:10px 14px;border-radius:10px;background:#1e293b;color:#f8fafc;border:1px solid #d4a853;font-size:0.8rem;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,0.35);";
    document.body.appendChild(el);
  }
  el.textContent = "🔊 " + msg;
  el.style.display = "block";
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => {
    el.style.display = "none";
  }, 4500);
}

function hasNativeTtsBridge() {
  return !!(
    (window.AndroidTTS && typeof window.AndroidTTS.speak === "function") ||
    (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech)
  );
}

function initSpeechSynthesis() {
  if (!("speechSynthesis" in window) && !hasNativeTtsBridge()) {
    const btn = document.getElementById("btnPlayAudio");
    if (btn) {
      btn.disabled = true;
      btn.title = "Text-to-Speech is not supported on this browser/device";
    }
    const label = document.getElementById("playAudioLabel");
    if (label) label.textContent = "No Audio";
    return;
  }

  if (!("speechSynthesis" in window)) return;

  function populateVoices() {
    const voiceSelect = document.getElementById("voiceSelect");
    if (!voiceSelect) return;

    let voices = [];
    try {
      voices = window.speechSynthesis.getVoices() || [];
    } catch (e) {
      voices = [];
    }

    if (!voices.length) {
      if (voiceSelect.options.length === 0) {
        const opt = document.createElement("option");
        opt.value = "-1";
        opt.textContent = "Default Voice";
        voiceSelect.appendChild(opt);
      }
      return;
    }

    const prevVal = voiceSelect.value;
    voiceSelect.innerHTML = "";

    const enVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith("en"));
    const displayVoices = enVoices.length > 0 ? enVoices : voices;

    displayVoices.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = String(voices.indexOf(v));
      opt.textContent = `${v.name} (${v.lang})`;
      if (v.lang === "en-IN" || v.lang === "en_IN") opt.selected = true;
      voiceSelect.appendChild(opt);
    });

    if (prevVal && voiceSelect.querySelector(`[value="${prevVal}"]`)) {
      voiceSelect.value = prevVal;
    }
  }

  populateVoices();
  if (typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
    window.speechSynthesis.onvoiceschanged = populateVoices;
  }
  setTimeout(populateVoices, 300);
  setTimeout(populateVoices, 1000);
  setTimeout(populateVoices, 2500);
}

function sanitizeTextForSpeech(rawText) {
  if (!rawText) return "";
  return String(rawText)
    // Remove markdown table separator rows like | :--- | :--- |
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, " ")
    // Replace currency & symbols with spoken equivalents
    .replace(/₹\s*/g, "Rupees ")
    .replace(/→|=>/g, ", ")
    .replace(/≤/g, " less than or equal to ")
    .replace(/≥/g, " greater than or equal to ")
    .replace(/&/g, " and ")
    // Remove emojis and pictographs so TTS does not stall or read unicode names
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    // Clean markdown syntax and table pipes
    .replace(/\|/g, ", ")
    .replace(/[#*`_>~]/g, " ")
    .replace(/\[!\w+\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitTextIntoSpeechChunks(text, maxLen = 185) {
  if (!text) return [];
  const sentences = text.match(/[^.!?\n;]+[.!?\n;]*\s*/g) || [text];
  const chunks = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if ((current + " " + sentence).trim().length <= maxLen) {
      current = (current ? current + " " : "") + sentence;
      continue;
    }

    if (current) {
      chunks.push(current.trim());
      current = "";
    }

    if (sentence.length <= maxLen) {
      current = sentence;
    } else {
      // Split overly long sentence on commas or word boundaries
      const words = sentence.split(/\s+/);
      let part = "";
      for (const word of words) {
        if ((part + " " + word).trim().length <= maxLen) {
          part = (part ? part + " " : "") + word;
        } else {
          if (part) chunks.push(part.trim());
          part = word;
        }
      }
      if (part) current = part;
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}

function populateListenFromSelect(headingMatches) {
  const sel = document.getElementById("listenFromSelect");
  if (!sel) return;
  sel.innerHTML = '<option value="">🔊 From Beginning</option>';
  if (!Array.isArray(headingMatches) || headingMatches.length === 0) return;

  headingMatches.forEach((h) => {
    const opt = document.createElement("option");
    opt.value = h.slug;
    const prefix = h.level > 2 ? "  ↳ " : "";
    const cleanTitle = (h.title || "").replace(/^[^\w\s]+/, "").trim();
    opt.textContent = `${prefix}${cleanTitle.slice(0, 42)}${cleanTitle.length > 42 ? "…" : ""}`;
    sel.appendChild(opt);
  });
}

function highlightListenStartHeading(anchorId) {
  const wholeEl = document.getElementById("wholeContent");
  if (!wholeEl) return;
  wholeEl.querySelectorAll(".listening-start-heading").forEach((el) => {
    el.classList.remove("listening-start-heading");
  });
  if (!anchorId) return;
  const target = document.getElementById(anchorId);
  if (target && wholeEl.contains(target)) {
    target.classList.add("listening-start-heading");
  }
}

function onListenFromSelectChange(anchorId) {
  highlightListenStartHeading(anchorId);
  if (anchorId && typeof scrollToStudyAnchor === "function") {
    scrollToStudyAnchor(anchorId);
  }
  if (isSpeaking) {
    playWholeContentFromAnchor(anchorId || "");
  }
}

function listenFromHeading(anchorId) {
  const sel = document.getElementById("listenFromSelect");
  if (sel) sel.value = anchorId || "";
  highlightListenStartHeading(anchorId);
  playWholeContentFromAnchor(anchorId || "");
}

function getElementTextFromAnchor(container, anchorId) {
  if (!container) return "";
  if (!anchorId) return container.innerText || container.textContent || "";
  const anchorEl = document.getElementById(anchorId);
  if (!anchorEl || !container.contains(anchorEl)) {
    return container.innerText || container.textContent || "";
  }
  if (anchorEl.parentElement === container) {
    const parts = [];
    let node = anchorEl;
    while (node) {
      const txt = (node.innerText || node.textContent || "").trim();
      if (txt) parts.push(txt);
      node = node.nextElementSibling;
    }
    return parts.join(". ");
  }
  const range = document.createRange();
  range.setStartBefore(anchorEl);
  range.setEnd(container, container.childNodes.length);
  return range.toString();
}

function playWholeContentFromAnchor(anchorId = "") {
  const wholeEl = document.getElementById("wholeContent");
  const paper = SAS_CURRICULUM[currentPaperIndex];
  const chapter = paper?.sections[currentSectionIndex]?.chapters[currentChapterIndex];
  const studyBody = wholeEl ? (wholeEl.querySelector(".formatted-study-content") || wholeEl) : null;

  let textToRead = "";
  if (studyBody && studyBody.innerText && studyBody.innerText.trim().length > 20) {
    if (anchorId) {
      textToRead = getElementTextFromAnchor(studyBody, anchorId);
    } else {
      textToRead = `${paper?.paperCode || ""}: ${chapter?.title || ""}. ` + getElementTextFromAnchor(studyBody, "");
    }
  } else if (chapter) {
    textToRead = `${paper?.paperCode || ""}: ${chapter.title}. ${chapter.summary || ""}. ${chapter.content || ""}`;
  }

  playSpeechText(textToRead);
}

function readActiveText(containerId) {
  if (containerId === "wholeContent") {
    const sel = document.getElementById("listenFromSelect");
    playWholeContentFromAnchor(sel ? sel.value : "");
    return;
  }
  const el = document.getElementById(containerId);
  if (!el) return;
  const rawText = el.innerText || el.textContent || "";
  playSpeechText(rawText);
}

function togglePlayPauseSpeech() {
  if (isSpeaking && !isPaused) {
    pauseSpeech();
  } else {
    playSpeech();
  }
}

function onSpeechRateChange() {
  if (isSpeaking && !isPaused && speechChunks.length > 0 && "speechSynthesis" in window) {
    const session = ++speechSessionId;
    window.speechSynthesis.cancel();
    clearTimeout(speechStartTimer);
    speechStartTimer = setTimeout(() => {
      if (session === speechSessionId) speakNextChunk(session);
    }, 60);
  }
}

function onSpeechVoiceChange() {
  onSpeechRateChange();
}

function playSpeech() {
  if (isPaused) {
    isPaused = false;
    isSpeaking = true;
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.resume();
      } catch (e) {}
      // Mobile/Chrome fallback: if synthesis dropped paused state, re-speak current chunk
      setTimeout(() => {
        if (isSpeaking && !isPaused && !window.speechSynthesis.speaking && speechChunks.length > 0) {
          const session = ++speechSessionId;
          speakNextChunk(session);
        }
      }, 150);
    }
    updateAudioUI(true, false);
    return;
  }

  let textToRead = "";
  if (activeTab === "summary") {
    const el = document.getElementById("summaryContent");
    const chapter = SAS_CURRICULUM[currentPaperIndex]?.sections[currentSectionIndex]?.chapters[currentChapterIndex];
    textToRead = `Summary for ${chapter?.title || "Section"}. ` + (el?.innerText || chapter?.summary || "");
  } else if (activeTab === "crux") {
    const el = document.getElementById("cruxContent");
    const chapter = SAS_CURRICULUM[currentPaperIndex]?.sections[currentSectionIndex]?.chapters[currentChapterIndex];
    textToRead = `Crux Material for ${chapter?.title || "Section"}. ` + (el?.innerText || chapter?.crux || "");
  } else if (activeTab === "edition") {
    const inputEl = document.getElementById("textEditionInput");
    textToRead = inputEl ? inputEl.value : "";
  } else {
    const sel = document.getElementById("listenFromSelect");
    playWholeContentFromAnchor(sel ? sel.value : "");
    return;
  }

  playSpeechText(textToRead);
}

function playSpeechText(rawText) {
  const wasActive =
    isSpeaking ||
    isPaused ||
    ("speechSynthesis" in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending || window.speechSynthesis.paused));

  stopSpeech();

  const cleanText = sanitizeTextForSpeech(rawText);
  if (!cleanText) {
    showAudioNotice("Nothing to read in this section.");
    return;
  }

  // Native Android WebView / Capacitor fallback if Web Speech API is absent
  if (!("speechSynthesis" in window)) {
    const speedSelect = document.getElementById("speedSelect");
    const rate = speedSelect ? parseFloat(speedSelect.value) || 1 : 1;
    if (window.AndroidTTS && typeof window.AndroidTTS.speak === "function") {
      isSpeaking = true;
      isPaused = false;
      updateAudioUI(true, false);
      window.AndroidTTS.speak(cleanText, rate);
      return;
    }
    if (window.Capacitor?.Plugins?.TextToSpeech) {
      isSpeaking = true;
      isPaused = false;
      updateAudioUI(true, false);
      window.Capacitor.Plugins.TextToSpeech.speak({ text: cleanText, lang: "en-IN", rate })
        .then(() => {
          isSpeaking = false;
          updateAudioUI(false, false);
          if (typeof window.onSasSpeechFinished === "function") window.onSasSpeechFinished();
        })
        .catch(() => {
          isSpeaking = false;
          updateAudioUI(false, false);
        });
      return;
    }
    showAudioNotice("Speech playback is not supported on this device.");
    return;
  }

  speechChunks = splitTextIntoSpeechChunks(cleanText, 185);
  speechChunkIndex = 0;
  speechRetriedDefaultVoice = false;
  if (speechChunks.length === 0) return;

  const session = ++speechSessionId;
  isSpeaking = true;
  isPaused = false;
  updateAudioUI(true, false);

  // Preserve user-gesture activation by speaking synchronously when synth was idle;
  // only defer after cancel() if an active utterance was just cancelled.
  if (wasActive) {
    speechStartTimer = setTimeout(() => {
      if (session === speechSessionId) {
        speakNextChunk(session, false);
      }
    }, 60);
  } else {
    speakNextChunk(session, false);
  }
}

function speakNextChunk(session, forceDefaultVoice = false) {
  if (session !== speechSessionId || !isSpeaking || isPaused) return;
  if (speechChunkIndex >= speechChunks.length) {
    isSpeaking = false;
    isPaused = false;
    speechUtterance = null;
    updateAudioUI(false, false);
    if (typeof window.onSasSpeechFinished === "function") {
      window.onSasSpeechFinished();
    }
    return;
  }

  const chunkText = speechChunks[speechChunkIndex];
  const utter = new SpeechSynthesisUtterance(chunkText);
  speechUtterance = utter;
  speechChunkStarted = false;
  speechChunkSpeakTs = Date.now();

  const voiceSelect = document.getElementById("voiceSelect");
  let voices = [];
  try {
    voices = window.speechSynthesis.getVoices() || [];
  } catch (e) {
    voices = [];
  }

  const selectedIdx = voiceSelect ? parseInt(voiceSelect.value, 10) : -1;
  let chosenVoice = null;
  if (!forceDefaultVoice && !speechRetriedDefaultVoice && voices.length > 0) {
    if (!isNaN(selectedIdx) && selectedIdx >= 0 && voices[selectedIdx]) {
      chosenVoice = voices[selectedIdx];
    } else {
      chosenVoice =
        voices.find(v => (v.lang === "en-IN" || v.lang === "en_IN") && v.localService) ||
        voices.find(v => v.lang && v.lang.toLowerCase().startsWith("en") && v.localService) ||
        voices.find(v => v.lang === "en-IN" || v.lang === "en_IN") ||
        voices.find(v => v.lang && v.lang.toLowerCase().startsWith("en")) ||
        voices[0];
    }
  }

  if (chosenVoice) {
    utter.voice = chosenVoice;
    utter.lang = chosenVoice.lang || "en-IN";
  } else {
    utter.lang = "en-IN";
  }

  const speedSelect = document.getElementById("speedSelect");
  utter.rate = speedSelect ? (parseFloat(speedSelect.value) || 1) : 1;
  utter.pitch = 1;
  utter.volume = 1;

  utter.onstart = () => {
    if (session !== speechSessionId) return;
    speechChunkStarted = true;
    isSpeaking = true;
    isPaused = false;
    updateAudioUI(true, false);
  };

  utter.onend = () => {
    if (session !== speechSessionId || isPaused) return;
    const elapsed = Date.now() - speechChunkSpeakTs;
    // Guard against silent/broken engine dropping utterances without ever firing onstart
    if (!speechChunkStarted && elapsed < 40) {
      if (!speechRetriedDefaultVoice && chosenVoice) {
        speechRetriedDefaultVoice = true;
        speechStartTimer = setTimeout(() => {
          if (session === speechSessionId) speakNextChunk(session, true);
        }, 50);
        return;
      }
      isSpeaking = false;
      isPaused = false;
      updateAudioUI(false, false);
      showAudioNotice("Audio engine did not start playback. Check device TTS/audio output.");
      return;
    }
    speechChunkIndex += 1;
    speechStartTimer = setTimeout(() => {
      if (session === speechSessionId) speakNextChunk(session, false);
    }, 25);
  };

  utter.onerror = (ev) => {
    if (session !== speechSessionId) return;
    const errCode = ev && ev.error ? ev.error : "unknown";
    if (errCode === "canceled" || errCode === "interrupted") return;
    console.warn("[SAS Audio] SpeechSynthesisUtterance error:", errCode, ev);
    if (!speechRetriedDefaultVoice && chosenVoice) {
      speechRetriedDefaultVoice = true;
      speechStartTimer = setTimeout(() => {
        if (session === speechSessionId) speakNextChunk(session, true);
      }, 60);
      return;
    }
    isSpeaking = false;
    isPaused = false;
    updateAudioUI(false, false);
    showAudioNotice(`Audio playback error (${errCode}). Check device TTS voice settings.`);
  };

  updateAudioUI(true, false);
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    window.speechSynthesis.speak(utter);
  } catch (e) {
    isSpeaking = false;
    isPaused = false;
    updateAudioUI(false, false);
    showAudioNotice("Speech synthesis threw an error on this device.");
  }
}

function pauseSpeech() {
  if (isSpeaking && !isPaused) {
    isPaused = true;
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.pause();
      } catch (e) {}
    }
    updateAudioUI(true, true);
  }
}

function stopSpeech() {
  speechSessionId += 1;
  clearTimeout(speechStartTimer);
  speechChunks = [];
  speechChunkIndex = 0;
  speechUtterance = null;
  if ("speechSynthesis" in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending || window.speechSynthesis.paused) {
        window.speechSynthesis.cancel();
      }
    } catch (e) {}
  }
  if (window.AndroidTTS && typeof window.AndroidTTS.stop === "function") {
    try { window.AndroidTTS.stop(); } catch (e) {}
  }
  isSpeaking = false;
  isPaused = false;
  updateAudioUI(false, false);
}

function onAudioSeekPreview(val) {
  if (!speechChunks.length) return;
  const idx = Math.max(0, Math.min(speechChunks.length - 1, parseInt(val, 10) || 0));
  const floatStatus = document.getElementById("floatingAudioStatus");
  if (floatStatus) {
    floatStatus.textContent = `⏩ Jump to ${idx + 1}/${speechChunks.length}`;
  }
}

function seekSpeechToChunk(val) {
  if (!speechChunks.length) return;
  const targetIdx = Math.max(0, Math.min(speechChunks.length - 1, parseInt(val, 10) || 0));
  speechChunkIndex = targetIdx;

  if (!("speechSynthesis" in window)) return;
  const session = ++speechSessionId;
  clearTimeout(speechStartTimer);
  try {
    window.speechSynthesis.cancel();
  } catch (e) {}

  if (isPaused) {
    updateAudioUI(true, true);
    return;
  }

  isSpeaking = true;
  isPaused = false;
  updateAudioUI(true, false);
  speechStartTimer = setTimeout(() => {
    if (session === speechSessionId) speakNextChunk(session, false);
  }, 60);
}

function skipSpeechChunk(delta) {
  if (!speechChunks.length) return;
  seekSpeechToChunk(speechChunkIndex + delta);
}

function updateAudioUI(isPlaying, isPausedState = false) {
  const pill = document.getElementById("audioPlayerPill");
  const playLabel = document.getElementById("playAudioLabel");
  const btnPause = document.getElementById("btnPauseAudio");
  const btnStop = document.getElementById("btnStopAudio");
  const floatBar = document.getElementById("floatingAudioBar");
  const floatStatus = document.getElementById("floatingAudioStatus");
  const btnFloatPause = document.getElementById("btnFloatPauseResume");
  const seekSlider = document.getElementById("audioSeekSlider");

  const progressText = speechChunks.length > 1
    ? ` (${Math.min(speechChunkIndex + 1, speechChunks.length)}/${speechChunks.length})`
    : "";

  if (seekSlider) {
    if (speechChunks.length > 1) {
      seekSlider.style.display = "inline-block";
      seekSlider.max = String(speechChunks.length - 1);
      if (document.activeElement !== seekSlider) {
        seekSlider.value = String(Math.min(speechChunkIndex, speechChunks.length - 1));
      }
    } else {
      seekSlider.style.display = "none";
    }
  }

  if (isPlaying && !isPausedState) {
    if (pill) pill.classList.add("playing");
    if (playLabel) playLabel.textContent = "Playing";
    if (btnPause) btnPause.style.display = "inline-flex";
    if (btnStop) btnStop.style.display = "inline-flex";
    if (floatBar) floatBar.style.display = "flex";
    if (floatStatus) floatStatus.textContent = `🔊 Listening${progressText}`;
    if (btnFloatPause) btnFloatPause.textContent = "⏸";
  } else if (isPlaying && isPausedState) {
    if (pill) pill.classList.add("playing");
    if (playLabel) playLabel.textContent = "Resume";
    if (btnPause) btnPause.style.display = "none";
    if (btnStop) btnStop.style.display = "inline-flex";
    if (floatBar) floatBar.style.display = "flex";
    if (floatStatus) floatStatus.textContent = `⏸ Paused${progressText}`;
    if (btnFloatPause) btnFloatPause.textContent = "▶";
  } else {
    if (pill) pill.classList.remove("playing");
    if (playLabel) playLabel.textContent = "Listen";
    if (btnPause) btnPause.style.display = "none";
    if (btnStop) btnStop.style.display = "none";
    if (floatBar) floatBar.style.display = "none";
  }
}







function loadUserProgress() {
  const saved = localStorage.getItem("sas_prep_user_data_v3");
  if (saved) {
    try {
      userStore = Object.assign(userStore, JSON.parse(saved));
      window.userStore = userStore;
    } catch(e) {}
  }
}
window.loadUserProgress = loadUserProgress;

let __cloudSyncTimer = null;
function buildCloudProgressPayload() {
  let totalTopics = 0;
  if (typeof SAS_CURRICULUM !== "undefined") {
    SAS_CURRICULUM.forEach((p) => { totalTopics += (p.sections || []).length; });
  }
  const completedCount = Object.values(userStore.status || {}).filter((s) => s === "completed").length;
  const pct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;
  return {
    progress: {
      topicStatuses: userStore.status || {},
      chapterStatuses: userStore.chapterStatus || {},
      checklist: userStore.checklist || {},
      completedTopicsCount: completedCount,
      totalTopics,
      overallPercentage: pct,
    },
    customNotes: {
      notes: userStore.notes || {},
      textEditions: userStore.textEditions || {},
    },
  };
}

function flushCloudProgressSync() {
  if (!__cloudSyncTimer) return;
  clearTimeout(__cloudSyncTimer);
  __cloudSyncTimer = null;
  if (window.SasAuth && typeof window.SasAuth.syncProgressToCloud === "function") {
    window.SasAuth.syncProgressToCloud(buildCloudProgressPayload());
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushCloudProgressSync();
});
window.addEventListener("pagehide", flushCloudProgressSync);

function saveUserProgress() {
  localStorage.setItem("sas_prep_user_data_v3", JSON.stringify(userStore));
  window.userStore = userStore;
  updateProgressUI();
  renderPapersNav();

  if (window.SasAuth && typeof window.SasAuth.syncProgressToCloud === "function") {
    clearTimeout(__cloudSyncTimer);
    __cloudSyncTimer = setTimeout(() => {
      __cloudSyncTimer = null;
      window.SasAuth.syncProgressToCloud(buildCloudProgressPayload());
    }, 300);
  }
}







function getSectionStatus(secId) {



  return userStore.status[secId] || "not_started";



}







function onStatusChange(newStatus) {



  const sec = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  userStore.status[sec.id] = newStatus;



  saveUserProgress();



}







function updateProgressUI() {



  let totalChapters = 0;



  let completedChapters = 0;







  SAS_CURRICULUM.forEach(paper => {



    paper.sections.forEach(sec => {



      (sec.chapters || []).forEach(ch => {



        totalChapters++;



        if (userStore.chapterStatus[`${sec.id}_${ch.id}`]) {



          completedChapters++;



        }



      });



    });



  });







  const pct = totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0;



  overallProgressPctEl.textContent = `${pct}% (${completedChapters}/${totalChapters} Chapters)`;



  overallProgressBarEl.style.width = `${pct}%`;



}







function initSearch() {

  if (!searchInputEl) return;

  searchInputEl.addEventListener("input", (e) => {



    const query = e.target.value.toLowerCase().trim();



    if (!query) {



      renderPapersNav();



      return;



    }







    papersListEl.innerHTML = "";



    SAS_CURRICULUM.forEach((paper, pIdx) => {



      paper.sections.forEach((sec, sIdx) => {



        const matches = sec.title.toLowerCase().includes(query) || 



                        sec.cruxMaterial.toLowerCase().includes(query) ||



                        (sec.chapters || []).some(c => c.title.toLowerCase().includes(query) || c.content.toLowerCase().includes(query));



        



        if (matches) {



          const item = document.createElement("div");



          item.className = "section-item";



          item.style.padding = "8px 12px";



          item.innerHTML = `



            <div>



              <span class="paper-tag">${paper.paperCode}</span>



              <span>${sec.title}</span>



            </div>



          `;



          item.onclick = () => {



            currentPaperIndex = pIdx;



            currentSectionIndex = sIdx;



            currentChapterIndex = 0;



            renderPapersNav();



            loadCurrentSection();



          };



          (document.getElementById("papersList") || papersListEl).appendChild(item);



        }



      });



    });



  });



}







function copyText(elementId) {



  const el = document.getElementById(elementId);



  if (!el) return;



  const text = el.innerText || el.textContent;



  navigator.clipboard.writeText(text).then(() => {



    alert("Content copied to clipboard!");



  });



}







function exportBackup() {



  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(userStore, null, 2));



  const dlAnchor = document.createElement('a');



  dlAnchor.setAttribute("href", dataStr);



  dlAnchor.setAttribute("download", `SAS_Civil_Accounts_Progress_Backup_${new Date().toISOString().slice(0,10)}.json`);



  dlAnchor.click();



}







function importBackup(event) {



  const file = event.target.files[0];



  if (!file) return;



  const reader = new FileReader();



  reader.onload = (e) => {



    try {



      userStore = JSON.parse(e.target.result);



      saveUserProgress();



      loadCurrentSection();



      alert("Backup successfully restored!");



    } catch(err) {



      alert("Invalid backup JSON file.");



    }



  };



  reader.readAsText(file);



}







if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}

window.addEventListener("load", () => {
  if (typeof initApp === "function") {
    const listEl = document.getElementById("papersList");
    if (listEl && listEl.children.length === 0) {
      console.log("[SAS Prep] Initializing on window load fallback...");
      initApp();
    }
  }
});











// ==========================================





// ==========================================

// INTERACTIVE CHAPTER & CPWA QUIZZER SYSTEM

// Supports: Chapter Quiz, Section Quiz, Paper Mock, CPWA Mock

// ==========================================



var activeQuizScope = "chapter"; // "chapter", "section", "paper", "cpwa"

let activeQuizState = {

  scope: "chapter",

  scopeId: null,

  questions: [],

  userSelections: {}, // qIdx -> selectedOptionIndex (0-3)

  isSubmitted: false

};



function switchQuizScope(scope) {

  activeQuizScope = scope;

  ["chapter", "section", "paper", "cpwa"].forEach(s => {

    const pill = document.getElementById(`quizScope_${s}`);

    if (pill) pill.classList.toggle("active", s === scope);

  });



  if (scope === "chapter") {

    loadChapterQuiz(true);

  } else if (scope === "section") {

    loadSectionQuiz(true);

  } else if (scope === "paper") {

    loadPaperQuiz(true);

  } else if (scope === "cpwa") {

    loadCpwaBonusQuiz();

  }

}



function resetActiveQuiz() {

  switchQuizScope(activeQuizScope);

}



function loadChapterQuiz(forceReset = false) {

  activeQuizScope = "chapter";

  const paper = SAS_CURRICULUM[currentPaperIndex];

  if (!paper || !paper.sections) return;

  const section = paper.sections[currentSectionIndex];

  if (!section || !section.chapters) return;

  const chapter = section.chapters[currentChapterIndex];

  if (!chapter) return;



  const headerTitle = document.getElementById("quizHeaderTitle");

  const subTitle = document.getElementById("quizSubTitle");

  if (headerTitle) headerTitle.textContent = `🎯 Chapter Quiz: ${chapter.title}`;

  if (subTitle) subTitle.textContent = `Paper ${paper.paperCode} • ${section.title}. Practicing specific questions for Subtopic ${currentChapterIndex + 1}.`;



  ["chapter", "section", "paper", "cpwa"].forEach(s => {

    const pill = document.getElementById(`quizScope_${s}`);

    if (pill) pill.classList.toggle("active", s === "chapter");

  });



  const scopeKey = `ch_${chapter.id}`;

  if (forceReset || activeQuizState.scopeId !== scopeKey) {

    let qList = [];

    if (window.SAS_QUIZ_BANK && window.SAS_QUIZ_BANK[chapter.id]) {

      qList = window.SAS_QUIZ_BANK[chapter.id];

    } else {

      qList = getFallbackQuestions(paper.paperCode, chapter.title);

    }



    activeQuizState = {

      scope: "chapter",

      scopeId: scopeKey,

      questions: qList,

      userSelections: {},

      isSubmitted: false

    };

  }



  renderInteractiveQuiz();

}



function loadSectionQuiz(forceReset = false) {

  activeQuizScope = "section";

  const paper = SAS_CURRICULUM[currentPaperIndex];

  if (!paper || !paper.sections) return;

  const section = paper.sections[currentSectionIndex];

  if (!section) return;



  const chapters = section.chapters || [];

  const headerTitle = document.getElementById("quizHeaderTitle");

  const subTitle = document.getElementById("quizSubTitle");

  

  ["chapter", "section", "paper", "cpwa"].forEach(s => {

    const pill = document.getElementById(`quizScope_${s}`);

    if (pill) pill.classList.toggle("active", s === "section");

  });



  let combinedQs = [];

  chapters.forEach(ch => {

    if (window.SAS_QUIZ_BANK && window.SAS_QUIZ_BANK[ch.id]) {

      combinedQs = combinedQs.concat(window.SAS_QUIZ_BANK[ch.id]);

    }

  });



  if (headerTitle) headerTitle.textContent = `📚 Whole Section Quiz: ${section.title} (${combinedQs.length} Questions)`;

  if (subTitle) subTitle.textContent = `Paper ${paper.paperCode} • Aggregated across all ${chapters.length} subtopics in this section. Answer all and submit to view your section score.`;



  const scopeKey = `sec_${section.id}`;

  if (forceReset || activeQuizState.scopeId !== scopeKey) {

    activeQuizState = {

      scope: "section",

      scopeId: scopeKey,

      questions: combinedQs,

      userSelections: {},

      isSubmitted: false

    };

  }



  renderInteractiveQuiz();

}



function loadPaperQuiz(forceReset = false) {

  activeQuizScope = "paper";

  const paper = SAS_CURRICULUM[currentPaperIndex];

  if (!paper || !paper.sections) return;



  const headerTitle = document.getElementById("quizHeaderTitle");

  const subTitle = document.getElementById("quizSubTitle");



  ["chapter", "section", "paper", "cpwa"].forEach(s => {

    const pill = document.getElementById(`quizScope_${s}`);

    if (pill) pill.classList.toggle("active", s === "paper");

  });



  let paperQs = [];

  paper.sections.forEach(sec => {

    (sec.chapters || []).forEach(ch => {

      if (window.SAS_QUIZ_BANK && window.SAS_QUIZ_BANK[ch.id]) {

        paperQs = paperQs.concat(window.SAS_QUIZ_BANK[ch.id]);

      }

    });

  });



  if (headerTitle) headerTitle.textContent = `🎓 Full Paper Mock: ${paper.paperCode} - ${paper.paperTitle} (${paperQs.length} Questions)`;

  if (subTitle) subTitle.textContent = `Complete mock examination testing all sections and subtopics of ${paper.paperCode}. Select answers and click Submit.`;



  const scopeKey = `paper_${paper.paperCode}`;

  if (forceReset || activeQuizState.scopeId !== scopeKey) {

    activeQuizState = {

      scope: "paper",

      scopeId: scopeKey,

      questions: paperQs,

      userSelections: {},

      isSubmitted: false

    };

  }



  renderInteractiveQuiz();

}



function loadCpwaBonusQuiz() {

  activeQuizScope = "cpwa";

  const headerTitle = document.getElementById("quizHeaderTitle");

  const subTitle = document.getElementById("quizSubTitle");

  if (headerTitle) headerTitle.textContent = `🏗️ CPWA & Forest Accounts Mock Test (SASQuizzer APK - 99 Questions)`;

  if (subTitle) subTitle.textContent = `Imported directly from SASQuizzer APK. Complete exam test bank covering Divisional Accountant responsibilities, CPWA forms, MBs, cash books, and deposit works.`;



  ["chapter", "section", "paper", "cpwa"].forEach(s => {

    const pill = document.getElementById(`quizScope_${s}`);

    if (pill) pill.classList.toggle("active", s === "cpwa");

  });



  let cpwaQs = (window.SAS_QUIZ_BANK && window.SAS_QUIZ_BANK["cpwa_pc16_bonus"]) ? window.SAS_QUIZ_BANK["cpwa_pc16_bonus"] : [];



  activeQuizState = {

    scope: "cpwa",

    scopeId: "cpwa_pc16_bonus",

    questions: cpwaQs,

    userSelections: {},

    isSubmitted: false

  };



  switchTab("quiz");

  renderInteractiveQuiz();

}



function getFallbackQuestions(paperCode, title) {

  return [

    {

      q: `In the context of ${paperCode}, what is the statutory standard governing ${title}?`,

      opts: [

        "Strict compliance with authorized Codal rules, GFR, and CAG Regulations",

        "Discretionary informal practices without codal support",

        "Exclusively corporate private auditing guidelines",

        "Informal departmental notes without documentation"

      ],

      ans: 0,

      hint: "All public accounting and audit operations must conform strictly to authorized codal and statutory baselines."

    },

    {

      q: `Which authority holds primary responsibility for verifying compliance in this subject area?`,

      opts: [

        "Accountant General / Pay and Accounts Officer per statutory rules",

        "Unauthorized third-party commercial consultants",

        "Private banking entities without government authorization",

        "Informal peer committees"

      ],

      ans: 0,

      hint: "The Accountant General (A&E/Audit) and PAOs hold direct constitutional and codal accountability."

    }

  ];

}



function renderInteractiveQuiz() {

  const container = document.getElementById("quizQuestionsContainer");

  const banner = document.getElementById("quizResultBanner");

  const submitBtn = document.getElementById("btnSubmitQuiz");

  if (!container) return;



  const { questions, userSelections, isSubmitted } = activeQuizState;



  if (isSubmitted && banner) {

    banner.style.display = "block";

    let score = 0;

    questions.forEach((q, idx) => {

      if (userSelections[idx] === q.ans) score++;

    });

    const pct = Math.round((score / questions.length) * 100);

    const scoreText = document.getElementById("quizScoreText");

    const feedbackText = document.getElementById("quizFeedbackText");

    if (scoreText) scoreText.textContent = `Your Score: ${score} / ${questions.length} (${pct}%)`;

    if (feedbackText) {

      if (pct >= 80) feedbackText.textContent = "🌟 Outstanding! Ready for SAS Examination standards.";

      else if (pct >= 50) feedbackText.textContent = "👍 Good effort! Review missed questions and codal references below.";

      else feedbackText.textContent = "⚠️ Needs revision. Carefully examine the correct options and statutory hints.";

    }

    if (submitBtn) submitBtn.style.display = "none";

  } else {

    if (banner) banner.style.display = "none";

    if (submitBtn) submitBtn.style.display = "inline-block";

  }



  if (questions.length === 0) {

    container.innerHTML = `<p style="color: var(--text-muted); text-align: center; padding: 30px;">No quiz questions found for this selection.</p>`;

    return;

  }



  const optionLetters = ["A", "B", "C", "D"];

  let html = "";



  questions.forEach((q, qIdx) => {

    const userSel = userSelections[qIdx];

    const isCorrect = isSubmitted && userSel === q.ans;

    const isWrong = isSubmitted && userSel !== undefined && userSel !== q.ans;

    const isUnanswered = isSubmitted && userSel === undefined;



    let cardBorder = "border: 1px solid rgba(255,255,255,0.08);";

    let statusBadge = "";



    if (isSubmitted) {

      if (isCorrect) {

        cardBorder = "border: 1px solid #10b981; background: rgba(16, 185, 129, 0.05);";

        statusBadge = `<span style="background: #10b981; color: #fff; font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 9999px;">✓ Correct</span>`;

      } else if (isWrong) {

        cardBorder = "border: 1px solid #ef4444; background: rgba(239, 68, 68, 0.05);";

        statusBadge = `<span style="background: #ef4444; color: #fff; font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 9999px;">✗ Incorrect</span>`;

      } else if (isUnanswered) {

        cardBorder = "border: 1px solid #f59e0b; background: rgba(245, 158, 11, 0.05);";

        statusBadge = `<span style="background: #f59e0b; color: #fff; font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 9999px;">⚪ Unanswered</span>`;

      }

    }



    html += `

      <div class="quiz-question-card" style="margin-bottom: 20px; padding: 18px 20px; border-radius: 12px; background: var(--card-bg, #1e293b); ${cardBorder}">

        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px;">

          <h4 style="margin: 0; font-size: 1rem; font-weight: 600; color: var(--text-main, #f8fafc); line-height: 1.5;">

            <span style="color: #38bdf8; margin-right: 6px;">Q${qIdx + 1}.</span> ${q.q}

          </h4>

          ${statusBadge}

        </div>



        <div class="quiz-options-grid" style="display: flex; flex-direction: column; gap: 8px;">

    `;



    q.opts.forEach((optText, oIdx) => {

      const isSelected = userSel === oIdx;

      let optStyle = "padding: 10px 14px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.12); cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 10px;";



      if (!isSubmitted) {

        if (isSelected) {

          optStyle += " background: rgba(37, 99, 235, 0.25); border-color: #3b82f6; font-weight: 600;";

        } else {

          optStyle += " background: rgba(255,255,255,0.03);";

        }

      } else {

        if (oIdx === q.ans) {

          optStyle += " background: rgba(16, 185, 129, 0.2); border-color: #10b981; color: #34d399; font-weight: 700;";

        } else if (isSelected && oIdx !== q.ans) {

          optStyle += " background: rgba(239, 68, 68, 0.2); border-color: #ef4444; color: #f87171;";

        } else {

          optStyle += " opacity: 0.6; background: transparent;";

        }

      }



      const radioChecked = isSelected ? "checked" : "";

      const disabledAttr = isSubmitted ? "disabled" : "";



      html += `

        <div style="${optStyle}" onclick="selectQuizOption(${qIdx}, ${oIdx})">

          <input type="radio" name="quiz_q_${qIdx}" ${radioChecked} ${disabledAttr} style="cursor: pointer; width: 16px; height: 16px;">

          <span style="font-weight: 700; color: #94a3b8; min-width: 20px;">(${optionLetters[oIdx]})</span>

          <span style="flex: 1; line-height: 1.4;">${optText}</span>

          ${isSubmitted && oIdx === q.ans ? '<span style="color: #10b981; font-weight: 700; font-size: 0.85rem;">[Correct Answer]</span>' : ''}

        </div>

      `;

    });



    html += `</div>`;



    if (isSubmitted && q.hint) {

      html += `

        <div style="margin-top: 12px; padding: 10px 14px; border-radius: 8px; background: rgba(56, 189, 248, 0.08); border-left: 3px solid #38bdf8; font-size: 0.88rem; color: #94a3b8;">

          <strong style="color: #38bdf8;">💡 Codal Citation / Rule Rationale:</strong> ${q.hint}

        </div>

      `;

    }



    html += `</div>`;

  });



  container.innerHTML = html;

}



function selectQuizOption(qIdx, oIdx) {

  if (activeQuizState.isSubmitted) return;

  activeQuizState.userSelections[qIdx] = oIdx;

  renderInteractiveQuiz();

}



function submitInteractiveQuiz() {

  if (activeQuizState.isSubmitted) return;



  const total = activeQuizState.questions.length;

  const answered = Object.keys(activeQuizState.userSelections).length;



  if (answered < total) {

    const proceed = confirm(`You have answered ${answered} of ${total} questions. Are you sure you want to submit?`);

    if (!proceed) return;

  }



  activeQuizState.isSubmitted = true;

  renderInteractiveQuiz();



  const banner = document.getElementById("quizResultBanner");

  if (banner) banner.scrollIntoView({ behavior: "smooth", block: "center" });

}

