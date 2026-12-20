import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

// =========================================================================
// FIREBASE CONFIGURATION (sas-exam-prep)
// =========================================================================
const firebaseConfig = {
  apiKey: "AIzaSyC3R1HHZceNtr97vUFTnhhzGgWh2CqSiPo",
  authDomain: "sas-exam-prep.firebaseapp.com",
  projectId: "sas-exam-prep",
  storageBucket: "sas-exam-prep.firebasestorage.app",
  messagingSenderId: "767488153309",
  appId: "1:767488153309:web:aad29ad5af3575eae92d34",
  measurementId: "G-XZYFBRE0QW"
};

// Replace with your deployed Cloudflare Worker URL (see cloudflare_worker/SETUP_GUIDE.md)
export const PAYMENT_WORKER_URL = "https://sas-prep-payment-worker.YOUR_SUBDOMAIN.workers.dev";

export const PLAN_CATALOG = {
  "1_year_pro": {
    id: "1_year_pro",
    label: "1-Year Pro Access",
    priceInr: 699,
    durationDays: 365,
    isLifetime: false,
  },
  lifetime_pro: {
    id: "lifetime_pro",
    label: "Lifetime Pro Access",
    priceInr: 1599,
    upgradePriceInr: 900, // ₹1,599 - ₹699 upgrade differential for active 1-Year users
    durationDays: null,
    isLifetime: true,
  },
};

let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.warn("Firebase initialization deferred or using local fallback mode:", e);
}

// State
export let currentUser = null;
export let userProfile = null;
export let trialDaysRemaining = 7;
export let isSubscriptionActive = false;
export let isTrialActive = true;
export let isLifetime = false;
export let serverTimeOffsetMs = 0;

let activeAuthCallback = null;
let serverClockPromise = null;
let unsubscribeUserSnapshot = null;
const PENDING_SYNC_KEY = "sas_pending_cloud_sync";
const TRIAL_DURATION_DAYS = 7;
const TRIAL_DURATION_MS = TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getTrustedNow() {
  return Date.now() + serverTimeOffsetMs;
}

export function isWorkerConfigured() {
  return Boolean(PAYMENT_WORKER_URL && !PAYMENT_WORKER_URL.includes("YOUR_SUBDOMAIN"));
}

export async function syncServerClock() {
  if (serverClockPromise) return serverClockPromise;
  if (!isWorkerConfigured()) return serverTimeOffsetMs;

  serverClockPromise = (async () => {
    try {
      const before = Date.now();
      const res = await fetch(`${PAYMENT_WORKER_URL}/time`, { cache: "no-store" });
      if (!res.ok) return serverTimeOffsetMs;
      const data = await res.json();
      const after = Date.now();
      if (typeof data?.serverTimeMs === "number") {
        const midpointLocal = Math.round((before + after) / 2);
        serverTimeOffsetMs = data.serverTimeMs - midpointLocal;
      }
    } catch (e) {
      // Keep local clock offset if offline
    } finally {
      serverClockPromise = null;
    }
    return serverTimeOffsetMs;
  })();

  return serverClockPromise;
}

export function calculateSubscriptionStatus(profile) {
  const now = getTrustedNow();

  if (!profile) {
    return {
      tier: "trial",
      plan: "7_day_trial",
      isTrialActive: true,
      isSubscriptionActive: false,
      isLifetime: false,
      hasAccess: true,
      daysLeft: TRIAL_DURATION_DAYS,
      expiresAt: null,
      canUpgradeToLifetime: false,
      lifetimePriceInr: PLAN_CATALOG.lifetime_pro.priceInr,
      badgeText: `⏳ ${TRIAL_DURATION_DAYS}d Trial`,
    };
  }

  const sub = profile.subscription || {};

  // 1. Lifetime Pro (Permanent, never expires)
  if (sub.status === "active" && (sub.isLifetime === true || sub.plan === "lifetime_pro")) {
    return {
      tier: "lifetime_pro",
      plan: "lifetime_pro",
      isTrialActive: false,
      isSubscriptionActive: true,
      isLifetime: true,
      hasAccess: true,
      daysLeft: Infinity,
      expiresAt: null,
      canUpgradeToLifetime: false,
      lifetimePriceInr: PLAN_CATALOG.lifetime_pro.priceInr,
      badgeText: "👑 Lifetime Pro",
    };
  }

  // 2. Time-Bounded Paid Subscription (1_year_pro or legacy active sub with future currentPeriodEnd)
  if (sub.status === "active" && sub.currentPeriodEnd) {
    const expiresAtMs = new Date(sub.currentPeriodEnd).getTime();
    if (Number.isFinite(expiresAtMs) && expiresAtMs > now) {
      const daysLeft = Math.max(1, Math.ceil((expiresAtMs - now) / DAY_MS));
      const is1Year = !sub.plan || sub.plan === "1_year_pro";
      return {
        tier: sub.plan || "1_year_pro",
        plan: sub.plan || "1_year_pro",
        isTrialActive: false,
        isSubscriptionActive: true,
        isLifetime: false,
        hasAccess: true,
        daysLeft,
        expiresAt: sub.currentPeriodEnd,
        canUpgradeToLifetime: is1Year,
        lifetimePriceInr: is1Year
          ? PLAN_CATALOG.lifetime_pro.upgradePriceInr
          : PLAN_CATALOG.lifetime_pro.priceInr,
        badgeText: `👑 Pro • ${daysLeft}d left`,
      };
    }
  }

  // 3. 7-Day Full Access Trial -> Hard Lock on Expiry
  const parsedStart = profile.trialStartDate ? new Date(profile.trialStartDate).getTime() : now;
  const trialStart = Number.isFinite(parsedStart) ? parsedStart : now;
  const trialEnd = trialStart + TRIAL_DURATION_MS;

  if (now < trialEnd) {
    const daysLeft = Math.max(1, Math.ceil((trialEnd - now) / DAY_MS));
    return {
      tier: "trial",
      plan: "7_day_trial",
      isTrialActive: true,
      isSubscriptionActive: false,
      isLifetime: false,
      hasAccess: true,
      daysLeft,
      expiresAt: new Date(trialEnd).toISOString(),
      canUpgradeToLifetime: false,
      lifetimePriceInr: PLAN_CATALOG.lifetime_pro.priceInr,
      badgeText: `⏳ Trial • ${daysLeft}d left`,
    };
  }

  return {
    tier: "expired",
    plan: sub.plan || "7_day_trial",
    isTrialActive: false,
    isSubscriptionActive: false,
    isLifetime: false,
    hasAccess: false,
    daysLeft: 0,
    expiresAt: new Date(trialEnd).toISOString(),
    canUpgradeToLifetime: false,
    lifetimePriceInr: PLAN_CATALOG.lifetime_pro.priceInr,
    badgeText: "🔒 Trial Expired",
  };
}

export function hasPlatformAccess() {
  return calculateSubscriptionStatus(userProfile).hasAccess;
}

function applyStatusGlobals(status) {
  trialDaysRemaining = status.isLifetime ? 9999 : status.daysLeft;
  isTrialActive = status.isTrialActive;
  isSubscriptionActive = status.isSubscriptionActive;
  isLifetime = status.isLifetime;
}

export function createDefaultProfile(uid, email, displayName) {
  const nowIso = new Date(getTrustedNow()).toISOString();
  const safeName = String(displayName || "Audit Officer Candidate").slice(0, 120);
  let localData = {};
  try {
    localData = JSON.parse(localStorage.getItem("sas_prep_user_data_v3") || "{}");
  } catch (e) {}
  let examHist = [];
  try {
    examHist = JSON.parse(localStorage.getItem("sas_exam_history") || "[]");
  } catch (e) {}
  let favKeys = [];
  try {
    const favMap = JSON.parse(localStorage.getItem("sas_favorite_questions") || "{}");
    favKeys = Array.isArray(favMap) ? favMap : Object.values(favMap);
  } catch (e) {}

  return {
    uid,
    email: email || "guest@sasprep.local",
    displayName: safeName,
    role: "candidate",
    createdAt: nowIso,
    trialStartDate: nowIso,
    subscription: {
      status: "trial",
      plan: "7_day_trial",
      isLifetime: false,
    },
    progress: {
      topicStatuses: localData.status || {},
      chapterStatuses: localData.chapterStatus || {},
      checklist: localData.checklist || {},
    },
    quizStats: {
      testsAttempted: examHist.length,
      totalAnswered: examHist.reduce((s, h) => s + (h.total || 0), 0),
      correctAnswers: examHist.reduce((s, h) => s + (h.correct || 0), 0),
      history: examHist.slice(0, 20),
    },
    starredOneLiners: favKeys.slice(0, 1000),
    customNotes: {
      notes: localData.notes || {},
      textEditions: localData.textEditions || {},
    },
    lastActiveAt: nowIso,
  };
}

function loadOrCreateLocalFallbackProfile() {
  const localProfileRaw = localStorage.getItem("sas_local_user_profile");
  if (localProfileRaw) {
    try {
      const parsed = JSON.parse(localProfileRaw);
      if (parsed && parsed.uid) {
        return parsed;
      }
    } catch (e) {}
  }

  let uid = localStorage.getItem("sas_guest_uid");
  if (!uid) {
    uid = "guest_" + Math.random().toString(36).substring(2, 11);
    localStorage.setItem("sas_guest_uid", uid);
  }
  const profile = createDefaultProfile(uid, "guest@sasprep.local", "Audit Officer Candidate");
  localStorage.setItem("sas_local_user_profile", JSON.stringify(profile));
  return profile;
}

export function initAuthAndSync(onAuthStateReady) {
  activeAuthCallback = onAuthStateReady;

  // Sync server clock non-blocking in background
  syncServerClock().then(() => {
    if (userProfile) {
      const refreshed = calculateSubscriptionStatus(userProfile);
      applyStatusGlobals(refreshed);
      if (activeAuthCallback) activeAuthCallback(userProfile, refreshed);
    }
  });

  if (!auth) {
    const profile = loadOrCreateLocalFallbackProfile();
    currentUser = { uid: profile.uid, email: profile.email, displayName: profile.displayName };
    userProfile = profile;
    const status = calculateSubscriptionStatus(profile);
    applyStatusGlobals(status);
    if (onAuthStateReady) onAuthStateReady(profile, status);
    return;
  }

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      currentUser = user;
      try {
        localStorage.setItem("sas_auth_logged_in", "true");
      } catch (e) {}

      // Hydrate immediately from local cache if matching UID so home page opens without waiting on network
      const localProfile = loadOrCreateLocalFallbackProfile();
      if (localProfile && localProfile.uid === user.uid) {
        userProfile = localProfile;
      } else {
        userProfile = createDefaultProfile(user.uid, user.email, user.displayName);
      }
      const initialStatus = calculateSubscriptionStatus(userProfile);
      applyStatusGlobals(initialStatus);
      if (onAuthStateReady) onAuthStateReady(userProfile, initialStatus);

      // Refresh server clock & Firestore profile in background
      await syncServerClock();
      try {
        const userRef = doc(db, "users", user.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          userProfile = snap.data();
          localStorage.setItem("sas_local_user_profile", JSON.stringify(userProfile));
          hydrateLocalFromProfile(userProfile);
        } else {
          // Preserve earlier guest trialStartDate only if valid and older, preventing trial reset
          const newProfile = createDefaultProfile(user.uid, user.email, user.displayName);
          if (localProfile?.trialStartDate) {
            const localStartMs = new Date(localProfile.trialStartDate).getTime();
            const newStartMs = new Date(newProfile.trialStartDate).getTime();
            if (Number.isFinite(localStartMs) && localStartMs < newStartMs) {
              newProfile.trialStartDate = localProfile.trialStartDate;
            }
          }
          await setDoc(userRef, newProfile);
          userProfile = newProfile;
          localStorage.setItem("sas_local_user_profile", JSON.stringify(userProfile));
        }

        // Flush any queued offline edits from before reconnect
        await flushPendingCloudSync();

        // Attach real-time Firestore listener so updates on another device sync automatically
        if (unsubscribeUserSnapshot) {
          unsubscribeUserSnapshot();
          unsubscribeUserSnapshot = null;
        }
        unsubscribeUserSnapshot = onSnapshot(
          userRef,
          (liveSnap) => {
            if (!liveSnap.exists()) return;
            // Skip local optimistic echoes; apply only confirmed/remote changes
            if (liveSnap.metadata && liveSnap.metadata.hasPendingWrites) return;
            userProfile = liveSnap.data();
            localStorage.setItem("sas_local_user_profile", JSON.stringify(userProfile));
            hydrateLocalFromProfile(userProfile, { authoritative: true });
            const liveStatus = calculateSubscriptionStatus(userProfile);
            applyStatusGlobals(liveStatus);
            if (activeAuthCallback) activeAuthCallback(userProfile, liveStatus);
          },
          (err) => {
            console.warn("Live cloud sync listener error:", err?.message || err);
          }
        );
      } catch (err) {
        console.warn("Firestore read failed (likely Rules/Network/Placeholder keys). Falling back to local:", err);
      }

      const status = calculateSubscriptionStatus(userProfile);
      applyStatusGlobals(status);
      if (onAuthStateReady) onAuthStateReady(userProfile, status);
    } else {
      if (unsubscribeUserSnapshot) {
        unsubscribeUserSnapshot();
        unsubscribeUserSnapshot = null;
      }
      try {
        localStorage.removeItem("sas_auth_logged_in");
      } catch (e) {}
      const profile = loadOrCreateLocalFallbackProfile();
      currentUser = { uid: profile.uid, email: profile.email, displayName: profile.displayName };
      userProfile = profile;

      const status = calculateSubscriptionStatus(profile);
      applyStatusGlobals(status);
      if (onAuthStateReady) onAuthStateReady(profile, status);
    }
  });
}

export async function refreshSubscriptionFromCloud() {
  await syncServerClock();
  if (!auth || !db || !currentUser || String(currentUser.uid).startsWith("guest_")) {
    const status = calculateSubscriptionStatus(userProfile);
    applyStatusGlobals(status);
    if (activeAuthCallback) activeAuthCallback(userProfile, status);
    return status;
  }

  try {
    const userRef = doc(db, "users", currentUser.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      userProfile = snap.data();
    }
  } catch (err) {
    console.warn("Failed to refresh subscription from Firestore:", err);
  }

  const status = calculateSubscriptionStatus(userProfile);
  applyStatusGlobals(status);
  if (activeAuthCallback) activeAuthCallback(userProfile, status);
  return status;
}

function hydrateLocalFromProfile(profile, { authoritative = false } = {}) {
  if (!profile) return;
  try {
    const existing = JSON.parse(localStorage.getItem("sas_prep_user_data_v3") || "{}");
    const prog = profile.progress || {};
    const notesObj = profile.customNotes || {};
    const merged = {
      status: { ...(existing.status || {}), ...(prog.topicStatuses || prog.status || {}) },
      chapterStatus: { ...(existing.chapterStatus || {}), ...(prog.chapterStatuses || prog.chapterStatus || {}) },
      checklist: { ...(existing.checklist || {}), ...(prog.checklist || {}) },
      notes: { ...(existing.notes || {}), ...(notesObj.notes || {}) },
      textEditions: { ...(existing.textEditions || {}), ...(notesObj.textEditions || {}) },
      aiSummaries: existing.aiSummaries || {},
      aiCrux: existing.aiCrux || {},
    };
    localStorage.setItem("sas_prep_user_data_v3", JSON.stringify(merged));
  } catch (e) {}

  if (Array.isArray(profile.starredOneLiners)) {
    try {
      const targetFavs = authoritative ? {} : JSON.parse(localStorage.getItem("sas_favorite_questions") || "{}");
      for (const item of profile.starredOneLiners) {
        if (item && typeof item === "object" && item.q) {
          const key = String(item.q).trim().toLowerCase().slice(0, 120);
          targetFavs[key] = item;
        }
      }
      localStorage.setItem("sas_favorite_questions", JSON.stringify(targetFavs));
    } catch (e) {}
  }

  if (profile.quizStats && Array.isArray(profile.quizStats.history) && profile.quizStats.history.length > 0) {
    try {
      const localHist = JSON.parse(localStorage.getItem("sas_exam_history") || "[]");
      const seen = new Set(localHist.map((h) => h.date));
      const mergedHist = [...localHist];
      for (const h of profile.quizStats.history) {
        if (h && h.date && !seen.has(h.date)) {
          mergedHist.push(h);
          seen.add(h.date);
        }
      }
      mergedHist.sort((a, b) => new Date(b.date) - new Date(a.date));
      localStorage.setItem("sas_exam_history", JSON.stringify(mergedHist.slice(0, 20)));
    } catch (e) {}
  }
}

function queuePendingSync(safeUpdate) {
  try {
    const existing = JSON.parse(localStorage.getItem(PENDING_SYNC_KEY) || "{}");
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify({ ...existing, ...safeUpdate }));
  } catch (e) {}
}

export async function flushPendingCloudSync() {
  if (!currentUser || String(currentUser.uid).startsWith("guest_") || !db) return false;
  let queued = null;
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return true;
    queued = JSON.parse(raw);
  } catch (e) {
    return false;
  }
  if (!queued || Object.keys(queued).length === 0) return true;

  try {
    const userRef = doc(db, "users", currentUser.uid);
    await updateDoc(userRef, queued);
    localStorage.removeItem(PENDING_SYNC_KEY);
    return true;
  } catch (err) {
    console.warn("Pending cloud sync retry deferred:", err?.message || err);
    return false;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    flushPendingCloudSync();
  });
}

export async function syncProgressToCloud(partialUpdate) {
  if (!userProfile) return;

  Object.assign(userProfile, partialUpdate);
  userProfile.lastActiveAt = new Date(getTrustedNow()).toISOString();

  // Never overwrite protected billing fields if client is guest
  localStorage.setItem("sas_local_user_profile", JSON.stringify(userProfile));

  const safeUpdate = { lastActiveAt: userProfile.lastActiveAt };
  const allowedFields = [
    "displayName",
    "photoURL",
    "progress",
    "quizStats",
    "starredOneLiners",
    "customNotes",
  ];
  for (const field of allowedFields) {
    if (partialUpdate[field] !== undefined) {
      safeUpdate[field] = partialUpdate[field];
    }
  }

  if (currentUser && !String(currentUser.uid).startsWith("guest_") && db) {
    try {
      const userRef = doc(db, "users", currentUser.uid);
      await updateDoc(userRef, safeUpdate);
      localStorage.removeItem(PENDING_SYNC_KEY);
    } catch (err) {
      console.warn("Cloud sync queued for retry:", err.message);
      queuePendingSync(safeUpdate);
    }
  }
}

export async function signInWithGoogle() {
  if (!auth) {
    alert("Firebase Auth is not initialized cleanly. Ensure live API keys are placed in firebase_auth_sync.js");
    return null;
  }
  const provider = new GoogleAuthProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    if (result?.user) {
      try { localStorage.setItem("sas_auth_logged_in", "true"); } catch (e) {}
    }
    return result.user;
  } catch (err) {
    console.error("Google Sign-In failed:", err);
    alert("Sign-In failed: " + err.message);
    return null;
  }
}

export async function signOutUser() {
  if (unsubscribeUserSnapshot) {
    unsubscribeUserSnapshot();
    unsubscribeUserSnapshot = null;
  }
  try {
    localStorage.removeItem("sas_auth_logged_in");
    localStorage.removeItem("sas_local_user_profile");
    localStorage.removeItem("sas_prep_user_data_v3");
    localStorage.removeItem("sas_exam_history");
    localStorage.removeItem("sas_favorite_questions");
    localStorage.removeItem(PENDING_SYNC_KEY);
  } catch (e) {}
  if (!auth) return;
  try {
    await signOut(auth);
    window.location.reload();
  } catch (err) {
    console.error("Sign-Out error:", err);
  }
}

/**
 * Starts real server-verified Razorpay Checkout for "1_year_pro" (₹699) or "lifetime_pro" (₹1,599 / ₹900 upgrade).
 * Requires a Google-signed-in Firebase Auth account so access unlocks cleanly in Firestore users/{uid}.
 */
export async function startRazorpayCheckout(planId = "1_year_pro", { onStatusChange } = {}) {
  const notify = (msg, type = "info") => {
    if (typeof onStatusChange === "function") onStatusChange(msg, type);
  };

  if (!PLAN_CATALOG[planId]) {
    throw new Error("Invalid subscription plan selected.");
  }

  // Ensure real Firebase Auth user before creating payment order
  let firebaseUser = auth?.currentUser || null;
  if (!firebaseUser || String(currentUser?.uid || "").startsWith("guest_")) {
    notify("Please sign in with Google first to link your Pro subscription to your account...", "info");
    firebaseUser = await signInWithGoogle();
    if (!firebaseUser) {
      throw new Error("Google Sign-In is required before checkout.");
    }
  }

  if (!isWorkerConfigured()) {
    throw new Error(
      "Payment backend URL is not configured yet. Deploy cloudflare_worker and set PAYMENT_WORKER_URL in firebase_auth_sync.js."
    );
  }

  if (typeof window.Razorpay !== "function") {
    throw new Error("Razorpay Checkout script failed to load. Please check your internet connection and reload.");
  }

  const idToken = await firebaseUser.getIdToken(true);
  notify("Creating secure Razorpay order...", "info");

  const orderRes = await fetch(`${PAYMENT_WORKER_URL}/create-order`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ planId }),
  });

  const orderData = await orderRes.json().catch(() => ({}));
  if (!orderRes.ok) {
    throw new Error(orderData.error || `Order creation failed (${orderRes.status}).`);
  }

  return await new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: orderData.keyId,
      amount: orderData.amount,
      currency: orderData.currency || "INR",
      name: "SAS Exam Prep",
      description: orderData.upgradeDiscountApplied
        ? "Upgrade: 1-Year → Lifetime Pro Access (₹900)"
        : orderData.planLabel,
      order_id: orderData.orderId,
      prefill: {
        name: firebaseUser.displayName || userProfile?.displayName || "",
        email: firebaseUser.email || userProfile?.email || "",
      },
      notes: {
        uid: firebaseUser.uid,
        planId,
      },
      theme: {
        color: "#2563eb",
      },
      modal: {
        ondismiss: () => {
          reject(new Error("Payment checkout was closed before completion."));
        },
      },
      handler: async (response) => {
        try {
          notify("Verifying payment signature with server...", "info");
          const freshToken = await firebaseUser.getIdToken();
          const verifyRes = await fetch(`${PAYMENT_WORKER_URL}/verify-payment`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${freshToken}`,
            },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });

          const verifyData = await verifyRes.json().catch(() => ({}));
          if (!verifyRes.ok) {
            throw new Error(verifyData.error || "Payment verification failed.");
          }

          // Refresh profile from Firestore / verify payload
          if (verifyData.subscription && userProfile) {
            userProfile.subscription = verifyData.subscription;
          }
          const updatedStatus = await refreshSubscriptionFromCloud();
          notify("Subscription activated!", "success");
          resolve(updatedStatus);
        } catch (err) {
          reject(err);
        }
      },
    });

    rzp.on("payment.failed", (resp) => {
      const reason = resp?.error?.description || "Payment failed. Please retry.";
      reject(new Error(reason));
    });

    rzp.open();
  });
}

// Export global wrapper so non-module scripts (app.js / index.html) can interact cleanly
window.SasAuth = {
  get currentUser() { return currentUser; },
  get userProfile() { return userProfile; },
  get trialDaysRemaining() { return trialDaysRemaining; },
  get isSubscriptionActive() { return isSubscriptionActive; },
  get isTrialActive() { return isTrialActive; },
  get isLifetime() { return isLifetime; },
  PAYMENT_WORKER_URL,
  PLAN_CATALOG,
  initAuthAndSync,
  syncServerClock,
  getTrustedNow,
  isWorkerConfigured,
  refreshSubscriptionFromCloud,
  syncProgressToCloud,
  flushPendingCloudSync,
  signInWithGoogle,
  signOutUser,
  startRazorpayCheckout,
  calculateSubscriptionStatus,
  hasPlatformAccess,
};
