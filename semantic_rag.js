/**
 * SAS Exam Prep — In-App Semantic Search & Hybrid RAG Engine
 * Uses pre-computed Int8 quantized BGE-small-en-v1.5 sub-chunk vectors (embeddings_index.js).
 * Query embedding & ranking:
 *   1. Cloudflare Workers AI (/embed) when worker is configured
 *   2. In-browser Transformers.js (Xenova/bge-small-en-v1.5, cached once in IndexedDB)
 *   3. Instant BM25-style + SAS Acronym Expansion hybrid fallback (zero latency offline)
 */
(function () {
  "use strict";

  const queryVecCache = new Map();
  let decodedVectors = null;
  let transformersPipelinePromise = null;
  let lastSearchMode = "lexical+bm25";
  let idfCache = null;

  const SAS_SYNONYMS = {
    gfr: ["general financial rules", "rule 21", "propriety", "utilization certificate"],
    fr: ["fundamental rules", "pay fixation", "lien", "subsistence", "retirement"],
    sr: ["supplementary rules", "travelling allowance", "medical fitness"],
    gpf: ["general provident fund", "8009", "dlis", "deposit linked insurance"],
    nps: ["national pension system", "pfrda", "pran", "8342", "annuity"],
    cpwa: ["central public works accounts", "measurement book", "muster roll", "works abstract"],
    lmmh: ["list of major and minor heads", "major head", "minor head", "object head"],
    mso: ["manual of standing orders", "broadsheet", "transfer entry"],
    dfpr: ["delegation of financial powers", "re-appropriation", "object head"],
    gar: ["government accounting rules", "cash basis", "consolidated fund", "public account"],
    ctg: ["composite transfer grant", "transfer travelling allowance"],
    uc: ["utilization certificate", "gfr 12-a", "gfr 12-c"],
    dcc: ["detailed countersigned contingent", "gar-31", "abstract contingent"],
    ac: ["abstract contingent", "gar-30"],
    pac: ["public accounts committee", "action taken note", "atn"],
    copu: ["committee on public undertakings"],
    cag: ["comptroller and auditor general", "article 148", "article 151", "dpc act"],
    dpc: ["duties powers and conditions of service", "dpc act 1971"],
    pao: ["pay and accounts office", "8658", "pre-check"],
    ddo: ["drawing and disbursing officer", "gar-1", "cash book"],
    hba: ["house building advance"],
    ccl: ["child care leave", "730 days", "rule 43-c"],
    el: ["earned leave", "300 days", "rule 26"],
    hpl: ["half pay leave", "commuted leave", "rule 29"],
    lnd: ["leave not due", "rule 31"],
    eap: ["externally aided projects", "caaa"],
    dpdp: ["digital personal data protection", "data fiduciary", "consent"],
    gigw: ["guidelines for indian government websites"],
    caat: ["computer assisted audit techniques", "idea", "knime"],
    cssa: ["cash settlement suspense account"],
    mpwsa: ["material purchase settlement suspense account"],
    mwa: ["miscellaneous works advances"],
    igas: ["indian government accounting standards"],
    gasab: ["government accounting standards advisory board"],
    ipsas: ["international public sector accounting standards"],
    frbm: ["fiscal responsibility and budget management", "escape clause"],
    sar: ["separate audit report", "autonomous bodies"],
    pdp: ["potential draft paragraph"],
    kdf: ["key document folder"],
    atn: ["action taken note"],
  };

  function getIndex() {
    return window.SAS_EMBEDDINGS_INDEX || null;
  }

  function decodeBase64ToInt8(b64) {
    const bin = atob(b64);
    const arr = new Int8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      const b = bin.charCodeAt(i);
      arr[i] = b > 127 ? b - 256 : b;
    }
    return arr;
  }

  function ensureDecodedVectors() {
    if (decodedVectors) return decodedVectors;
    const idx = getIndex();
    if (!idx || !Array.isArray(idx.chunks)) return null;
    decodedVectors = idx.chunks.map((ch) => decodeBase64ToInt8(ch.v));
    return decodedVectors;
  }

  function ensureIdf() {
    if (idfCache) return idfCache;
    const idx = getIndex();
    if (!idx || !Array.isArray(idx.chunks)) return null;
    const df = new Map();
    const n = idx.chunks.length || 1;
    for (const ch of idx.chunks) {
      const words = new Set(
        `${ch.pc || ""} ${ch.ct || ""} ${ch.st || ""} ${ch.sn || ""}`
          .toLowerCase()
          .split(/[^a-z0-9-]+/)
          .filter((w) => w.length > 1)
      );
      for (const w of words) df.set(w, (df.get(w) || 0) + 1);
    }
    idfCache = { df, n };
    return idfCache;
  }

  function normalizeVector(vec) {
    let norm = 0;
    for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm) || 1;
    const out = new Float32Array(vec.length);
    for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
    return out;
  }

  function expandQueryTerms(query) {
    const qLower = query.toLowerCase().trim();
    const baseTerms = qLower.split(/[^a-z0-9-]+/).filter((t) => t.length > 1);
    const expandedPhrases = [];
    for (const t of baseTerms) {
      if (SAS_SYNONYMS[t]) {
        expandedPhrases.push(...SAS_SYNONYMS[t]);
      }
    }
    return { qLower, baseTerms, expandedPhrases };
  }

  function computeLexicalScore(queryInfo, chunk) {
    const { qLower, baseTerms, expandedPhrases } = queryInfo;
    if (baseTerms.length === 0) return 0;

    const titleText = `${chunk.pc || ""} ${chunk.ct || ""} ${chunk.st || ""}`.toLowerCase();
    const bodyText = `${titleText} ${chunk.sn || ""}`.toLowerCase();
    const idfData = ensureIdf();

    let score = 0;
    let maxPossible = 0;

    if (bodyText.includes(qLower)) {
      score += 2.2;
    }

    for (const term of baseTerms) {
      const df = idfData ? (idfData.df.get(term) || 1) : 1;
      const n = idfData ? idfData.n : 500;
      const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      const weight = Math.max(0.5, idf);
      maxPossible += weight * 1.4;

      if (titleText.includes(term)) {
        score += weight * 1.4;
      } else if (bodyText.includes(term)) {
        score += weight * 1.0;
      }
    }

    for (const phrase of expandedPhrases) {
      if (bodyText.includes(phrase)) {
        score += 0.85;
      }
    }

    return Math.min(1, score / Math.max(1.5, maxPossible));
  }

  async function embedViaWorker(query) {
    if (
      !window.SasAuth ||
      typeof window.SasAuth.isWorkerConfigured !== "function" ||
      !window.SasAuth.isWorkerConfigured()
    ) {
      return null;
    }
    try {
      const headers = { "Content-Type": "application/json" };
      if (window.SasAuth.currentUser && typeof window.SasAuth.currentUser.getIdToken === "function") {
        const token = await window.SasAuth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`${window.SasAuth.PAYMENT_WORKER_URL}/embed`, {
        method: "POST",
        headers,
        body: JSON.stringify({ text: query }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (Array.isArray(data.embedding) && data.embedding.length > 0) {
        return normalizeVector(data.embedding);
      }
    } catch (e) {
      // Fallback silently
    }
    return null;
  }

  function initBrowserEmbeddings() {
    if (transformersPipelinePromise) return transformersPipelinePromise;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
    transformersPipelinePromise = (async () => {
      const mod = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0");
      return mod.pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });
    })().catch((e) => {
      transformersPipelinePromise = null;
      console.warn("[SAS SemanticRAG] Browser embedding init skipped:", e);
      return null;
    });
    return transformersPipelinePromise;
  }

  async function embedViaBrowserTransformers(query) {
    if (window.SAS_ENABLE_BROWSER_EMBEDDINGS === false) return null;
    try {
      const p = initBrowserEmbeddings();
      if (!p) return null;
      const extractor = await p;
      if (!extractor) return null;
      const out = await extractor(query, { pooling: "cls", normalize: true });
      if (out && out.data) {
        return normalizeVector(out.data);
      }
    } catch (e) {
      console.warn("[SAS SemanticRAG] Browser embedding failed:", e);
    }
    return null;
  }

  async function getQueryVector(query) {
    const key = query.trim().toLowerCase();
    if (queryVecCache.has(key)) return queryVecCache.get(key);

    let vec = await embedViaWorker(query);
    if (!vec) {
      vec = await embedViaBrowserTransformers(query);
    }
    if (vec) {
      queryVecCache.set(key, vec);
    }
    return vec;
  }

  async function search(query, { topK = 6, paperCode = null, minScore = 0.22 } = {}) {
    const idx = getIndex();
    const vecs = ensureDecodedVectors();
    if (!idx || !vecs || !query || query.trim().length < 2) return [];

    const queryInfo = expandQueryTerms(query);
    const qVec = await getQueryVector(query);
    const dims = idx.dims || 384;
    const bestBySubtopic = new Map();
    lastSearchMode = qVec ? "vector+bm25" : "lexical+bm25";

    for (let i = 0; i < idx.chunks.length; i++) {
      const ch = idx.chunks[i];
      if (paperCode && ch.pc !== paperCode) continue;

      const lex = computeLexicalScore(queryInfo, ch);
      let finalScore = lex;
      let mode = "lexical+bm25";

      if (qVec && vecs[i] && vecs[i].length === dims) {
        const iv = vecs[i];
        let dot = 0;
        for (let d = 0; d < dims; d++) {
          dot += qVec[d] * iv[d];
        }
        const cosSim = Math.max(0, dot / 127.0);
        finalScore = 0.72 * cosSim + 0.28 * lex;
        mode = "vector+bm25";
      }

      if (finalScore >= minScore) {
        const dedupKey = `${ch.p}_${ch.s}_${ch.c}_${ch.sl || ""}`;
        const existing = bestBySubtopic.get(dedupKey);
        if (!existing || finalScore > existing.score) {
          bestBySubtopic.set(dedupKey, { score: finalScore, mode, chunk: ch });
        }
      }
    }

    const scored = Array.from(bestBySubtopic.values());
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }

  async function getRagContext(query, { topK = 4, paperCode = null } = {}) {
    const hits = await search(query, { topK, paperCode, minScore: 0.18 });
    return hits.map((h) => ({
      score: h.score,
      mode: h.mode,
      label: `${h.chunk.pc} - ${h.chunk.ct} > ${h.chunk.st}`,
      snippet: h.chunk.sn,
      paperIdx: h.chunk.p,
      sectionIdx: h.chunk.s,
      chapterIdx: h.chunk.c,
      slug: h.chunk.sl,
    }));
  }

  async function findRelatedRevision(query, { paperCode = null } = {}) {
    const hits = await search(query, { topK: 1, paperCode, minScore: 0.2 });
    return hits.length > 0 ? hits[0] : null;
  }

  window.SAS_SEMANTIC_RAG = {
    search,
    getRagContext,
    findRelatedRevision,
    warmupBrowserEmbeddings: () => initBrowserEmbeddings(),
    getLastMode: () => lastSearchMode,
    isReady: () => Boolean(getIndex()),
  };
})();
