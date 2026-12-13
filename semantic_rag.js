/**
 * SAS Exam Prep — In-App Semantic Search & RAG Engine (Part 2)
 * Uses pre-computed Int8 quantized BGE-small-en-v1.5 vectors (embeddings_index.js).
 * Query embedding supports:
 *   1. Cloudflare Workers AI (/embed) when worker is configured
 *   2. In-browser Transformers.js (Xenova/bge-small-en-v1.5) when enabled/loaded
 *   3. Instant hybrid lexical fallback (zero network, zero model download)
 */
(function () {
  "use strict";

  const queryVecCache = new Map();
  let decodedVectors = null;
  let transformersPipelinePromise = null;

  function getIndex() {
    return window.SAS_EMBEDDINGS_INDEX || null;
  }

  function decodeBase64ToInt8(b64) {
    const bin = atob(b64);
    const arr = new Int8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      // Convert unsigned byte 0..255 to signed int8 -128..127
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

  function normalizeVector(vec) {
    let norm = 0;
    for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm) || 1;
    const out = new Float32Array(vec.length);
    for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
    return out;
  }

  function computeLexicalScore(query, chunk) {
    const qLower = query.toLowerCase().trim();
    if (!qLower) return 0;
    const terms = qLower.split(/\s+/).filter((t) => t.length > 2);
    if (terms.length === 0) return 0;

    const titleText = `${chunk.pc || ""} ${chunk.ct || ""} ${chunk.st || ""}`.toLowerCase();
    const bodyText = `${titleText} ${chunk.sn || ""}`.toLowerCase();

    let hits = 0;
    let titleBonus = 0;
    if (bodyText.includes(qLower)) titleBonus += 0.35;
    for (const term of terms) {
      if (titleText.includes(term)) {
        hits += 1.4;
      } else if (bodyText.includes(term)) {
        hits += 1.0;
      }
    }
    return Math.min(1, hits / (terms.length * 1.4) + titleBonus);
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
      // Fallback silently to local/lexical
    }
    return null;
  }

  async function embedViaBrowserTransformers(query) {
    // Only run if user opted in or Transformers.js is already loaded
    if (window.SAS_ENABLE_BROWSER_EMBEDDINGS !== true && !transformersPipelinePromise) {
      return null;
    }
    try {
      if (!transformersPipelinePromise) {
        transformersPipelinePromise = (async () => {
          const mod = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0");
          return mod.pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });
        })();
      }
      const extractor = await transformersPipelinePromise;
      const out = await extractor(query, { pooling: "cls", normalize: true });
      if (out && out.data) {
        return normalizeVector(out.data);
      }
    } catch (e) {
      console.warn("[SAS SemanticRAG] Browser embedding unavailable:", e);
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

  async function search(query, { topK = 6, paperCode = null, minScore = 0.25 } = {}) {
    const idx = getIndex();
    const vecs = ensureDecodedVectors();
    if (!idx || !vecs || !query || query.trim().length < 2) return [];

    const qVec = await getQueryVector(query);
    const dims = idx.dims || 384;
    const scored = [];

    for (let i = 0; i < idx.chunks.length; i++) {
      const ch = idx.chunks[i];
      if (paperCode && ch.pc !== paperCode) continue;

      const lex = computeLexicalScore(query, ch);
      let finalScore = lex;
      let mode = "lexical";

      if (qVec && vecs[i] && vecs[i].length === dims) {
        const iv = vecs[i];
        let dot = 0;
        for (let d = 0; d < dims; d++) {
          dot += qVec[d] * iv[d];
        }
        const cosSim = Math.max(0, dot / 127.0);
        finalScore = 0.78 * cosSim + 0.22 * lex;
        mode = "vector+lexical";
      }

      if (finalScore >= minScore) {
        scored.push({ score: finalScore, mode, chunk: ch });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }

  async function getRagContext(query, { topK = 4, paperCode = null } = {}) {
    const hits = await search(query, { topK, paperCode, minScore: 0.2 });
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
    const hits = await search(query, { topK: 1, paperCode, minScore: 0.22 });
    return hits.length > 0 ? hits[0] : null;
  }

  window.SAS_SEMANTIC_RAG = {
    search,
    getRagContext,
    findRelatedRevision,
    enableBrowserEmbeddings: () => {
      window.SAS_ENABLE_BROWSER_EMBEDDINGS = true;
    },
    isReady: () => Boolean(getIndex()),
  };
})();
