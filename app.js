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



let summaryMode = "chapter"; // "chapter" or "section"







// User Store (persisted to localStorage)







// Standalone Direct Gemini AI Caller (Used on Mobile Phone when PC / start_app.py is offline)



const GEMINI_DIRECT_KEY = localStorage.getItem("sas_gemini_api_key") || 



  atob("QVEuQWI4Uk42SkJFRHRfMzFRcDFENmdOR2R4cHloLWpMNkhGbkZnbTVuUHBhclctUDM2Q3c=");







// Detect if running on GitHub Pages / any cloud host (no local Python backend available)



const IS_CLOUD_HOSTED = !window.location.hostname.includes("localhost") && 



                         !window.location.hostname.includes("127.0.0.1") &&



                         !/^\d+\.\d+\.\d+\.\d+$/.test(window.location.hostname);



async function callDirectGeminiAPI(prompt, systemInstruction = "") {

  const candidateModels = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"];

  let lastError = null;



  for (const model of candidateModels) {

    try {

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_DIRECT_KEY}`;

      const payload = {

        contents: [{ parts: [{ text: prompt }] }]

      };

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



  textEditions: {}



};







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



const filesRefListEl = document.getElementById("filesRefList");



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



    md = md.replace(/((?:<tr>.+?<\/tr>\s*)+)/g, '<table class="study-table" border="1" cellpadding="6" style="border-collapse: collapse; margin: 14px 0; width: 100%; border-color: var(--border);">$1</table>');



  }







  // Lists



  md = md.replace(/^[-*] (.*$)/gim, '<ul><li>$1</li></ul>');



  md = md.replace(/<\/ul>\s*<ul>/g, '');



  md = md.replace(/^\d+\.\s+(.*$)/gim, '<ol><li>$1</li></ol>');



  md = md.replace(/<\/ol>\s*<ol>/g, '');







  // Paragraphs



  const paragraphs = md.split(/\n\n+/);



  return paragraphs.map(p => {



    p = p.trim();



    if (!p) return "";



    if (p.startsWith("<h") || p.startsWith("<hr") || p.startsWith("<ul") || p.startsWith("<ol") || p.startsWith("<pre") || p.startsWith("<blockquote") || p.startsWith("<table")) {



      return p;



    }



    return `<p>${p.replace(/\n/g, "<br>")}</p>`;



  }).join("");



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



        currentPaperIndex = pIdx;

        currentSectionIndex = sIdx;

        currentChapterIndex = 0;

        // Content Access Gating: Paper 1 (pIdx === 0) is always free preview.
        // Papers 2-9 require an active trial or paid Pro subscription.
        if (pIdx > 0 && window.SasAuth) {
          const subStatus = window.SasAuth.calculateSubscriptionStatus(window.SasAuth.userProfile);
          if (!subStatus.isTrialActive && !subStatus.isSubscriptionActive) {
            if (typeof window.openPaywallModal === "function") {
              window.openPaywallModal();
            }
            return;
          }
        }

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







  // Combine and deduplicate local workspace files



  const combinedFiles = Array.from(new Set([...(section.localFiles || []), ...(paper.localFiles || [])]));



  filesRefListEl.innerHTML = "";



  combinedFiles.forEach(file => {



    const li = document.createElement("li");



    li.className = "file-ref-item";



    const encodedPath = encodeURI("file:///f:/AG office gwalior/SAS EXAM/" + file);



    li.innerHTML = `



      <div style="display: flex; align-items: center; gap: 8px;">



        <span>📄</span>



        <a href="${encodedPath}" target="_blank" style="color: var(--primary); text-decoration: none; font-weight: 600;">



          ${file}



        </a>



      </div>



      <span class="file-ref-badge">In Local Workspace</span>



    `;



    filesRefListEl.appendChild(li);



  });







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

  const wordCount = (currentChapter.content || "").split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(2, Math.round(wordCount / 180));
  
  // Extract all headings for Table of Contents / Outline Drawer
  const headingMatches = [];
  (currentChapter.content || "").replace(/^(#{2,4})\s+(.+)$/gm, (_, hashes, title) => {
    const cleanT = title.replace(/[*_`]/g, "").trim();
    const slug = "sec_hd_" + headingMatches.length;
    headingMatches.push({ level: hashes.length, title: cleanT, slug });
    return _;
  });

  let formattedNotes = formatMarkdown(currentChapter.content || "");
  let hdIdx = 0;
  formattedNotes = formattedNotes.replace(/<(h[2-4])>/g, (m, tag) => `<${tag} id="sec_hd_${hdIdx++}">`);

  // Update Sticky Bar Metadata
  const stickyTagEl = document.getElementById("stickyChapterTag");
  const stickyTitleEl = document.getElementById("stickyChapterTitle");
  if (stickyTagEl) stickyTagEl.textContent = paper.paperCode;
  if (stickyTitleEl) stickyTitleEl.textContent = `${currentChapterIndex + 1}. ${currentChapter.title}`;

  // Populate Outline Drawer & Sticky Jump Chips
  populateChapterOutline(headingMatches);
  populateStickyJumpChips(headingMatches);

  wholeContentEl.innerHTML = `
    <div class="chapter-content-box" id="wholeContentTop">
      <div class="chapter-hero-card">
        <div class="chapter-hero-meta">
          <span class="chapter-stepper-tag">${paper.paperCode} • ${section.topicCode || "Topic"}: ${section.title}</span>
          <span class="chapter-num-pill">Chapter ${currentChapterIndex + 1} of ${chapters.length}</span>
          <span class="read-time-pill">⏱️ ~${readMins} min notes + Full PDFs</span>
        </div>
        <h3 class="chapter-hero-title">${currentChapter.title}</h3>
        ${currentChapter.sourceDoc ? `<div class="chapter-hero-src">📘 <strong>Source Manuals:</strong> ${currentChapter.sourceDoc}</div>` : ""}
        <div class="chapter-hero-actions">
          <button class="btn-ai-pill" onclick="triggerAISummary()">✨ Summary</button>
          <button class="btn-ai-pill" style="background: linear-gradient(135deg, #2563eb, #38bdf8);" onclick="triggerAICrux()">💎 Crux</button>
          <button class="btn-save-pill" onclick="openTextEdition()">✍️ Text Edition</button>
          <button class="btn-small" onclick="playSpeech()">🔊 Listen</button>
          <button class="btn-small" style="background:var(--primary); color:#fff; border-color:var(--primary);" onclick="toggleChapterOutline()">📑 Table of Contents</button>
        </div>
        ${headingMatches.length > 0 ? `
          <div class="toc-jump-bar">
            <span class="toc-label">🧭 Jump to:</span>
            ${(headingMatches.filter(h => h.level === 2).length > 0
                ? headingMatches.filter(h => h.level === 2)
                : headingMatches.slice(0, 7)
              ).map(h => `<button class="toc-jump-pill" onclick="scrollToStudyAnchor('${h.slug}')">${h.title.replace(/^[^\w\s]+/, '').trim().slice(0, 24)}</button>`).join("")}
            <button class="toc-jump-pill" onclick="toggleChapterOutline()">📑 Outline (${headingMatches.length}) →</button>
            <button class="toc-jump-pill toc-pdf-pill" onclick="scrollToStudyAnchor('chapterSourceMaterial')">📚 Part 2 Sources ↓</button>
          </div>
        ` : ""}
      </div>

      <div class="study-section-divider">
        <span>📝 PART 1 — STRUCTURED EXAM NOTES</span>
      </div>

      <div class="formatted-study-content">
        ${formattedNotes}
      </div>

      <div class="study-section-divider" style="margin-top:26px;">
        <span>📚 PART 2 — COMPLETE OFFICIAL SOURCE MATERIAL (CHAPTER & TOPIC WISE)</span>
      </div>

      <div id="chapterSourceMaterial" class="chapter-source-material">
        <div class="source-loading">📚 Loading full official source material from PDFs...</div>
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

  loadChapterSourceMaterial(paper.paperCode, currentChapter.id);

  if (window.currentAppMode === "quizzer") {
    if (typeof window.syncQuizzerWithSyllabus === "function") {
      window.syncQuizzerWithSyllabus(paper.paperCode, currentChapter.id);
    }
    if (typeof window.syncOneLinerWithSyllabus === "function") {
      window.syncOneLinerWithSyllabus(paper.paperCode, currentChapter.id);
    }
  }

  loadSummaryForChapter(currentChapter);
  loadCruxForChapter(currentChapter);
  loadTextEditionForChapter(currentChapter);
  loadChapterQuiz();
}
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
  
  const totalItems = (headingMatches ? headingMatches.length : 0) + 1; // +1 for Official PDFs
  if (badgeEl) badgeEl.textContent = totalItems;
  if (stickyBadgeEl) stickyBadgeEl.textContent = totalItems;
  
  // 1. Tiers and Sub-headings
  if (headingMatches && headingMatches.length > 0) {
    headingMatches.forEach((h, idx) => {
      const item = document.createElement("div");
      const lvlClass = h.level === 2 ? "outline-h2" : (h.level === 3 ? "outline-h3" : "outline-h4");
      item.className = `outline-item ${lvlClass}`;
      item.dataset.targetId = h.slug;
      
      let icon = "🔹";
      if (h.title.includes("Stage 1") || h.title.includes("Tier 1")) icon = "🏛️";
      else if (h.title.includes("Stage 2") || h.title.includes("Tier 2")) icon = "📋";
      else if (h.title.includes("Stage 3") || h.title.includes("Tier 3")) icon = "⚖️";
      else if (h.title.includes("Stage 4") || h.title.includes("Tier 4")) icon = "📝";
      else if (h.title.includes("Stage 5") || h.title.includes("Tier 5")) icon = "📬";
      else if (h.title.includes("Stage 6")) icon = "🏗️";
      else if (h.title.includes("Stage 7")) icon = "🏛️";
      else if (h.title.includes("Codal Study Notes") || h.title.includes("Scenario")) icon = "📖";
      
      item.innerHTML = `<span class="outline-bullet">${icon}</span> <span>${h.title}</span>`;
      item.onclick = () => scrollToStudyAnchor(h.slug);
      listEl.appendChild(item);
    });
  }
  
  // 2. Official PDF Source Material link at bottom of outline
  const pdfItem = document.createElement("div");
  pdfItem.className = "outline-item outline-h2";
  pdfItem.dataset.targetId = "chapterSourceMaterial";
  pdfItem.innerHTML = `<span class="outline-bullet">📚</span> <strong>Official Manual PDFs (Part 2)</strong>`;
  pdfItem.onclick = () => scrollToStudyAnchor("chapterSourceMaterial");
  listEl.appendChild(pdfItem);
}

// Populate Sticky Quick Jump Chips
function populateStickyJumpChips(headingMatches) {
  const container = document.getElementById("stickyJumpChips");
  if (!container) return;
  container.innerHTML = "";
  
  // Look for Stage headings first, then Tier headings, then level 2 headings
  const stageMatches = (headingMatches || []).filter(h => /stage\s*\d+/i.test(h.title));
  if (stageMatches.length > 0) {
    stageMatches.forEach(match => {
      const stageNumMatch = match.title.match(/stage\s*(\d+)/i);
      const stageNum = stageNumMatch ? stageNumMatch[1] : "";
      const chip = document.createElement("button");
      chip.className = "sticky-chip";
      let icon = "🔹";
      if (stageNum === "1") icon = "🏛️";
      else if (stageNum === "2") icon = "📋";
      else if (stageNum === "3") icon = "⚖️";
      else if (stageNum === "4") icon = "📝";
      else if (stageNum === "5") icon = "📬";
      else if (stageNum === "6") icon = "🏗️";
      else if (stageNum === "7") icon = "🏛️";
      chip.innerHTML = `${icon} Stage ${stageNum}`;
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
  
  // Official PDFs chip
  const pdfChip = document.createElement("button");
  pdfChip.className = "sticky-chip";
  pdfChip.innerHTML = "📚 Official PDFs";
  pdfChip.onclick = () => scrollToStudyAnchor("chapterSourceMaterial");
  container.appendChild(pdfChip);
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
  const resp = await fetch(`./data/sources/${encodeURIComponent(paperCode)}.json?v=1.0.3`);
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







function loadSummaryForChapter(chapter) {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  const effKey = `${section.id}_${chapter.id}`;







  const cached = userStore.aiSummaries[effKey];



  if (cached) {



    summaryContentEl.innerHTML = `



      <div class="alert-box success">



        <strong>✨ AI Summary for ${chapter.title} (Cached):</strong>



      </div>



    ` + formatMarkdown(cached);



  } else {



    summaryContentEl.innerHTML = `



      <div class="alert-box success">



        <strong>⚡ High-Yield Key Points: ${chapter.title}</strong>



        <p style="margin-top: 6px;">${chapter.summary}</p>



      </div>



      <p style="color: var(--text-muted); font-size: 0.88rem; margin-top: 12px;">



        Click <strong>✨ Regenerate with Gemini AI</strong> above to generate an in-depth AI executive summary for this specific chapter.



      </p>



    `;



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







  if (window.location.hostname.includes("github.io") || window.location.protocol === "file:") {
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



    .then(r => r.json())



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



  const section = SAS_CURRICULUM[currentPaperIndex].sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const effKey = `${section.id}_${chapter.id}`;







  if (!userStore.aiSummaries[effKey]) {



    generateAISummary(false);



  }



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







async function generateAISummary(forceRefresh = false) {



  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  const effKey = `${section.id}_${chapter.id}`;



  const loadingEl = document.getElementById("summaryLoading");







  // Return cached result if available



  if (!forceRefresh && userStore.aiSummaries[effKey]) {



    summaryContentEl.innerHTML = `<div class="alert-box success"><strong>✨ AI Summary for ${chapter.title} (Cached):</strong></div>` + formatMarkdown(userStore.aiSummaries[effKey]);



    return;



  }







  loadingEl.style.display = "flex";



  summaryContentEl.innerHTML = "";







  // On GitHub Pages / cloud: call Gemini directly without local Python backend



  if (IS_CLOUD_HOSTED) {



    try {



      const sysPrompt = "You are an expert exam mentor and senior audit officer specializing in the Indian Audit & Accounts Department (IA&AD) SAS Examination for Civil Accounts. Provide an authoritative, high-yield, structured executive summary designed for rapid exam revision.";



      const userPrompt = `Generate an exam-focused, high-yield summary for SAS Paper ${paper.paperCode} - ${section.title} (${chapter.title}):\n\n${chapter.content.slice(0, 8000)}`;



      const result = await callDirectGeminiAPI(userPrompt, sysPrompt);



      loadingEl.style.display = "none";



      userStore.aiSummaries[effKey] = result;



      saveUserProgress();



      summaryContentEl.innerHTML = `<div class="alert-box success"><strong>✨ Gemini AI Summary for ${chapter.title}:</strong></div>` + formatMarkdown(result);



    } catch(err) {



      loadingEl.style.display = "none";



      summaryContentEl.innerHTML = `<div class="alert-box warning"><strong>⚠️ Error:</strong> ${err.message || "Please check your internet connection."}</div>`;



    }



    return;



  }







  // On local PC: use Python backend



  try {



    const res = await fetch("/api/generate-summary", {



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



      userStore.aiSummaries[effKey] = data.result;



      saveUserProgress();



      summaryContentEl.innerHTML = `



        <div class="alert-box success">



          <strong>✨ Gemini AI Summary for ${chapter.title} ${data.cached ? "(Instant from Cache)" : "(Freshly Generated)"}:</strong>



        </div>



      ` + formatMarkdown(data.result);



    } else {



      alert("AI Summary generation notice: " + (data.error || "Unable to reach Gemini API."));



    }



  } catch(err) {



    loadingEl.style.display = "none";



    summaryContentEl.innerHTML = `<div class="alert-box warning"><strong>⚠️ Backend unreachable:</strong> Please ensure start_app.py is running.</div>`;



  }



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
window.adjustStudyFontSize = function(delta) {
  __studyFontScale = Math.min(1.35, Math.max(0.85, __studyFontScale + delta * 0.08));
  localStorage.setItem("sas_study_font_scale", String(__studyFontScale));
  document.documentElement.style.setProperty("--study-font-scale", String(__studyFontScale));
};
if (__studyFontScale !== 1) {
  document.documentElement.style.setProperty("--study-font-scale", String(__studyFontScale));
}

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

    const globalContexts = findGlobalSyllabusContext(q);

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



function initSpeechSynthesis() {



  if (!('speechSynthesis' in window)) {



    const btn = document.getElementById("btnPlayAudio");



    if (btn) {



      btn.disabled = true;



      btn.textContent = "Audio Not Supported";



    }



    return;



  }







  function populateVoices() {



    const voiceSelect = document.getElementById("voiceSelect");



    if (!voiceSelect) return;



    const voices = window.speechSynthesis.getVoices();



    if (!voices || voices.length === 0) return;



    const prevVal = voiceSelect.value;



    voiceSelect.innerHTML = "";



    const enVoices = voices.filter(v => v.lang.startsWith("en"));



    const displayVoices = enVoices.length > 0 ? enVoices : voices;



    displayVoices.forEach((v) => {



      const opt = document.createElement("option");



      opt.value = voices.indexOf(v);



      opt.textContent = `${v.name} (${v.lang})`;



      if (v.lang === "en-IN") opt.selected = true;



      voiceSelect.appendChild(opt);



    });



    if (prevVal && voiceSelect.querySelector(`[value="${prevVal}"]`)) {



      voiceSelect.value = prevVal;



    }



  }







  populateVoices();



  if (speechSynthesis.onvoiceschanged !== undefined) {



    speechSynthesis.onvoiceschanged = populateVoices;



  }



  // Mobile browsers load voices async - retry



  setTimeout(populateVoices, 300);



  setTimeout(populateVoices, 1000);



  setTimeout(populateVoices, 2500);



}







function readActiveText(containerId) {



  const el = document.getElementById(containerId);



  if (!el) return;



  const rawText = el.innerText || el.textContent;



  playSpeechText(rawText);



}







function playSpeech() {



  if (isPaused) {



    window.speechSynthesis.resume();



    isPaused = false;



    isSpeaking = true;



    updateAudioUI(true);



    return;



  }







  stopSpeech();







  const paper = SAS_CURRICULUM[currentPaperIndex];



  const section = paper.sections[currentSectionIndex];



  const chapter = section.chapters[currentChapterIndex];



  let textToRead = "";







  if (activeTab === "summary") {



    textToRead = `Summary for ${chapter.title}. ` + (summaryContentEl.innerText || chapter.summary);



  } else if (activeTab === "crux") {



    textToRead = `Crux Material for ${chapter.title}. ` + (cruxContentEl.innerText || chapter.crux);



  } else if (activeTab === "edition") {



    textToRead = textEditionInputEl.value;



  } else {



    textToRead = `${paper.paperCode}: ${chapter.title}. ` + chapter.summary + ". Content: " + chapter.content;



  }







  playSpeechText(textToRead);



}







function playSpeechText(rawText) {



  stopSpeech();







  const cleanText = rawText



    .replace(/[#*`_>]/g, " ")



    .replace(/\[!\w+\]/g, " ")



    .replace(/\s+/g, " ")



    .trim();







  speechUtterance = new SpeechSynthesisUtterance(cleanText);



  



  const voiceSelect = document.getElementById("voiceSelect");



  const voices = window.speechSynthesis.getVoices();



  const selectedIdx = voiceSelect ? parseInt(voiceSelect.value) : -1;



  if (voices && voices.length > 0 && selectedIdx >= 0 && voices[selectedIdx]) {



    speechUtterance.voice = voices[selectedIdx];



  } else if (voices && voices.length > 0) {



    // fallback: find en-IN or first English voice



    const fallbackVoice = voices.find(v => v.lang === "en-IN") || voices.find(v => v.lang.startsWith("en")) || voices[0];



    speechUtterance.voice = fallbackVoice;



  }







  const speedSelect = document.getElementById("speedSelect");



  if (speedSelect) {



    speechUtterance.rate = parseFloat(speedSelect.value);



  }







  speechUtterance.onstart = () => {



    isSpeaking = true;



    isPaused = false;



    updateAudioUI(true);



  };







  speechUtterance.onend = () => {



    isSpeaking = false;



    isPaused = false;



    updateAudioUI(false);



  };







  speechUtterance.onerror = () => {



    isSpeaking = false;



    isPaused = false;



    updateAudioUI(false);



  };







  window.speechSynthesis.speak(speechUtterance);



}







function pauseSpeech() {



  if (isSpeaking && !isPaused) {



    window.speechSynthesis.pause();



    isPaused = true;



    updateAudioUI(false);



  }



}







function stopSpeech() {



  if (window.speechSynthesis) {



    window.speechSynthesis.cancel();



  }



  isSpeaking = false;



  isPaused = false;



  updateAudioUI(false);



}







function updateAudioUI(isPlaying) {



  const visualizer = document.getElementById("audioVisualizer");



  const playLabel = document.getElementById("playAudioLabel");



  if (isPlaying) {



    if (visualizer) visualizer.classList.add("playing");



    if (playLabel) playLabel.textContent = "Listening...";



  } else {



    if (visualizer) visualizer.classList.remove("playing");



    if (playLabel) playLabel.textContent = "Listen to Section";



  }



}







function loadUserProgress() {



  const saved = localStorage.getItem("sas_prep_user_data_v3");



  if (saved) {



    try {



      userStore = Object.assign(userStore, JSON.parse(saved));



    } catch(e) {}



  }



}







function saveUserProgress() {



  localStorage.setItem("sas_prep_user_data_v3", JSON.stringify(userStore));



  updateProgressUI();



  renderPapersNav();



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

