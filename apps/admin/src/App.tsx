import { createAdminApiClient } from "./api/client";
import type {
  AdminReport,
  AdminReportEvidence,
  AdminSettings,
  AdminVerificationItem,
  AdminWeeklyStats,
  AuditEntry,
  Place,
  PlaceSuggestion,
} from "@smiu/contract";

type View =
  | "login"
  | "verifications"
  | "reports"
  | "moderation"
  | "suggestions"
  | "places"
  | "stats"
  | "settings"
  | "audit";

let currentView: View = "login";
const client = createAdminApiClient();

let currentUser: { id: string; fullName: string } | null = null;
let verifications: AdminVerificationItem[] = [];
let reports: AdminReport[] = [];
let selectedReportId: string | null = null;
let selectedReportEvidence: AdminReportEvidence[] = [];
let places: Place[] = [];
let placeQuery = "";
let placeSuggestions: PlaceSuggestion[] = [];
let weeklyStats: AdminWeeklyStats | null = null;
let settings: AdminSettings | null = null;
let auditEntries: AuditEntry[] = [];
let loading = false;
let error: string | null = null;
let selectedVerificationId: string | null = null;
let cardPreviewUrl: string | null = null;

function $(selector: string): HTMLElement | null {
  return document.querySelector(selector);
}

function setInnerHTML(el: HTMLElement | null, html: string): void {
  if (!el) return;
  el.innerHTML = html;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function iconImg(name: string, invert = false, small = false): string {
  const cls = ["ui-icon", small ? "ui-icon-sm" : "", invert ? "ui-icon-invert" : ""]
    .filter(Boolean)
    .join(" ");
  return `<img class="${cls}" src="/assets/icons/${name}.svg" alt="" aria-hidden="true" />`;
}

function humanError(e: unknown): string {
  if (e instanceof Error) {
    if (e.name === "ZodError") {
      return "Please check your input and try again.";
    }
    return e.message;
  }
  return "Something went wrong.";
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 60) return `${Math.max(0, diffMin)}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return d.toLocaleDateString();
  } catch {
    return iso;
  }
}

function revokeCardPreview(): void {
  if (cardPreviewUrl) {
    URL.revokeObjectURL(cardPreviewUrl);
    cardPreviewUrl = null;
  }
}

// ─── Login screen (uses official wordmark_en_light, wordmark_ur_naskh_light & art_smiu_arches) ───

function renderLogin() {
  const root = $("#app");
  if (!root) return;
  setInnerHTML(
    root,
    `
    <div class="login-page">
      <div class="login-card">
        <img class="login-arches" src="/assets/illustrations/art_smiu_arches.png" alt="SMIU Arches" />
        <div class="login-logo-row">
          <img class="login-wordmark" src="/assets/logo/wordmark_en_light.svg" alt="Humraah" />
        </div>
        <h1 class="login-title">Admin Console</h1>
        <p class="login-subtitle">Sign in with your authorized SMIU administrator credentials.</p>

        <div class="form-group">
          <label class="form-label" for="email">Admin Email</label>
          <input class="form-input" id="email" type="email" placeholder="admin@smiu.local" autocomplete="email" />
        </div>

        <div class="form-group">
          <div class="form-label-row">
            <label class="form-label" for="password">Password</label>
          </div>
          <input class="form-input" id="password" type="password" placeholder="Admin password" autocomplete="current-password" />
        </div>

        <button class="btn-primary" id="loginBtn">Sign In</button>

        <div id="error" class="error-message" style="display:none"></div>

        <div class="login-notice">
          ${iconImg("ic_safety_shield", false, true)}
          <span class="login-notice-text">Restricted to authorized SMIU student affairs staff. Every read, verification review, and moderation action is recorded in the audit log.</span>
        </div>
      </div>
      <footer class="login-footer">Humraah · SMIU University Carpool · Karachi</footer>
    </div>
  `,
  );

  const btn = $("#loginBtn");
  if (btn) {
    btn.addEventListener("click", async () => {
      const email = $("#email") as HTMLInputElement;
      const password = $("#password") as HTMLInputElement;
      const errEl = $("#error");
      if (errEl) errEl.style.display = "none";
      btn.setAttribute("disabled", "true");
      try {
        const result = await client.login({
          email: email.value,
          password: password.value,
        });
        currentUser = result.user;
        currentView = "verifications";
        await loadVerifications();
        render();
      } catch (e) {
        if (errEl) {
          errEl.textContent = humanError(e);
          errEl.style.display = "flex";
        }
      } finally {
        btn.removeAttribute("disabled");
      }
    });
  }
}

// ─── Deep Pine Sidebar (matches design/admin/verification.png + wordmark_en_dark.svg) ───

function renderNav() {
  const navItem = (view: View, label: string, icon: string, badge?: number) => `
    <button class="nav-item ${currentView === view ? "active" : ""}" data-view="${view}">
      <span class="nav-item-label">
        ${iconImg(icon, true, false)}
        <span>${label}</span>
      </span>
      ${badge !== undefined && badge > 0 ? `<span class="nav-badge">${badge}</span>` : ""}
    </button>
  `;

  return `
    <nav class="sidebar">
      <div class="sidebar-brand">
        <img class="sidebar-wordmark" src="/assets/logo/wordmark_en_dark.svg" alt="Humraah" />
        <div class="sidebar-brand-sub">Admin Console</div>
      </div>
      <div class="sidebar-nav">
        ${navItem("verifications", "Verification", "ic_verified_badge", verifications.filter((v) => v.status === "pending").length)}
        ${navItem("reports", "Reports", "ic_report_flag", reports.filter((r) => r.status === "open").length)}
        ${navItem("moderation", "Moderation", "ic_safety_shield")}
        ${navItem("suggestions", "Suggestions", "ic_pickup_pin", placeSuggestions.filter((s) => s.status === "pending").length)}
        ${navItem("places", "Places", "ic_campus_arch_pin")}
        ${navItem("stats", "Weekly Stats", "ic_calendar_recurring")}
        ${navItem("settings", "Settings", "ic_filter")}
        ${navItem("audit", "Audit log", "ic_note_140")}
      </div>
      <div class="sidebar-footer">
        <div class="sidebar-user-name">${escapeHtml(currentUser?.fullName || "Admin")}</div>
        <div class="sidebar-user-email">${escapeHtml(currentUser?.id.slice(0, 8) ?? "")}</div>
        <button class="btn-logout" id="logoutBtn">
          ${iconImg("ic_cancel", true, true)}
          <span>Sign Out</span>
        </button>
      </div>
    </nav>
  `;
}

function wireCommonNav(root: HTMLElement): void {
  const logoutBtn = $("#logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      revokeCardPreview();
      currentUser = null;
      verifications = [];
      reports = [];
      places = [];
      placeSuggestions = [];
      auditEntries = [];
      weeklyStats = null;
      settings = null;
      currentView = "login";
      render();
    });
  }

  root.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const view = (btn as HTMLElement).dataset.view as View;
      if (view && view !== currentView) {
        await navigateTo(view);
      }
    });
  });
}

async function navigateTo(view: View): Promise<void> {
  currentView = view;
  if (view === "verifications") await loadVerifications();
  if (view === "reports") await loadReports();
  if (view === "suggestions") await loadSuggestions();
  if (view === "places") await loadPlaces();
  if (view === "stats") await loadStats();
  if (view === "settings") await loadSettings();
  if (view === "audit") await loadAudit();
  render();
}

// ─── Data loaders ───

async function loadVerifications() {
  loading = true;
  error = null;
  try {
    verifications = await client.listVerifications();
  } catch (e) {
    error = humanError(e);
    verifications = [];
  } finally {
    loading = false;
  }
}

async function loadReports() {
  loading = true;
  error = null;
  try {
    reports = await client.listReports();
  } catch (e) {
    error = humanError(e);
    reports = [];
  } finally {
    loading = false;
  }
}

async function loadSuggestions() {
  loading = true;
  error = null;
  try {
    placeSuggestions = await client.listPlaceSuggestions();
  } catch (e) {
    error = humanError(e);
    placeSuggestions = [];
  } finally {
    loading = false;
  }
}

async function loadPlaces() {
  loading = true;
  error = null;
  try {
    places = await client.listPlaces();
  } catch (e) {
    error = humanError(e);
    places = [];
  } finally {
    loading = false;
  }
}

async function loadStats() {
  loading = true;
  error = null;
  try {
    weeklyStats = await client.getWeeklyStats();
  } catch (e) {
    error = humanError(e);
    weeklyStats = null;
  } finally {
    loading = false;
  }
}

async function loadSettings() {
  loading = true;
  error = null;
  try {
    settings = await client.getSettings();
  } catch (e) {
    error = humanError(e);
    settings = null;
  } finally {
    loading = false;
  }
}

async function loadAudit() {
  loading = true;
  error = null;
  try {
    auditEntries = await client.listAuditLog(100);
  } catch (e) {
    error = humanError(e);
    auditEntries = [];
  } finally {
    loading = false;
  }
}

// ─── Verification Queue ───

function renderVerifications() {
  const root = $("#app");
  if (!root) return;

  const pendingCount = verifications.filter((v) => v.status === "pending").length;
  let tableHtml = "";
  if (loading) {
    tableHtml = `<div class="loading">Loading verifications...</div>`;
  } else if (error) {
    tableHtml = `<div class="error-message">${iconImg("ic_warning", false, true)}<span>${escapeHtml(error)}</span></div>`;
  } else if (verifications.length === 0) {
    tableHtml = `
      <div class="empty-state">
        <img class="empty-art" src="/assets/illustrations/verification_pending.svg" alt="" />
        <div>No pending verifications</div>
      </div>
    `;
  } else {
    tableHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Submitted</th>
              <th>Card</th>
              <th>Decision</th>
            </tr>
          </thead>
          <tbody>
            ${verifications
              .map(
                (v) => `
              <tr>
                <td>
                  <div class="student-name">${escapeHtml(v.fullName ?? "Student")}</div>
                  <div class="student-email">${escapeHtml(v.userId)}</div>
                </td>
                <td class="mono">${formatDate(v.createdAt)}</td>
                <td>
                  <button class="btn btn-sm btn-review" data-action="review" data-id="${escapeHtml(v.id)}">View card</button>
                </td>
                <td>
                  <span class="badge badge-${v.status}">${escapeHtml(v.status)}</span>
                </td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Verification</h1>
          <p class="page-subtitle">Review private student ID uploads (EXIF stripped, deleted immediately after decision)</p>
          <p class="page-meta">${pendingCount} pending review</p>
        </header>
        ${tableHtml}
      </div>
      ${selectedVerificationId ? renderCardReviewPanel() : ""}
    </div>
  `,
  );

  wireCommonNav(root);

  root.querySelectorAll("[data-action='review']").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).dataset.id;
      if (!id) return;
      revokeCardPreview();
      selectedVerificationId = id;
      try {
        const image = await client.viewCard(id);
        const blob = new Blob([image.bytes], { type: image.contentType });
        cardPreviewUrl = URL.createObjectURL(blob);
      } catch {
        cardPreviewUrl = null;
      }
      renderVerifications();
    });
  });

  root.querySelector(".btn-close")?.addEventListener("click", () => {
    revokeCardPreview();
    selectedVerificationId = null;
    renderVerifications();
  });

  wireVerificationActions();
}

function renderCardReviewPanel(): string {
  const v = verifications.find((x) => x.id === selectedVerificationId);
  if (!v) return "";

  return `
    <div class="right-panel">
      <div class="panel-header">
        <h2 class="panel-title">Card Review</h2>
        <button class="btn-close" aria-label="Close">${iconImg("ic_close", false, true)}</button>
      </div>
      <div class="student-info">
        <div class="student-info-name">${escapeHtml(v.fullName ?? "Student")}</div>
        <div class="student-info-email">${escapeHtml(v.userId)}</div>
        <div class="student-info-meta">Status: ${escapeHtml(v.status)} · Submitted ${formatDate(v.createdAt)}</div>
      </div>

      <div class="id-preview">
        <div class="id-preview-header">
          <span>ID: ${escapeHtml(v.id.slice(0, 8))}</span>
          <span class="id-preview-badge">${iconImg("ic_safety_shield", false, true)} Private · Audited</span>
        </div>
        ${
          cardPreviewUrl
            ? `<img class="id-preview-img" src="${cardPreviewUrl}" alt="Student ID preview" />`
            : `<div class="empty-state" style="padding:16px">Card preview unavailable</div>`
        }
      </div>

      <div class="gated-notice">
        ${iconImg("ic_verified_badge", false, true)}
        <span>Private storage outside public paths. Viewing or deciding writes an AuditEntry and deletes the image file immediately after decision.</span>
      </div>

      <div class="review-note">
        <label>Review note (required for reject/suspend)</label>
        <textarea id="reviewNote" placeholder="Reason or verification note..."></textarea>
      </div>

      <div class="action-buttons">
        <div class="action-row">
          <button class="btn btn-approve" id="approveBtn">${iconImg("ic_check", true, true)} Approve</button>
          <button class="btn btn-reject" id="rejectBtn">${iconImg("ic_close", false, true)} Reject</button>
        </div>
        <button class="btn btn-danger" id="suspendBtn">Suspend Account</button>
      </div>
    </div>
  `;
}

function wireVerificationActions() {
  const approveBtn = $("#approveBtn");
  const rejectBtn = $("#rejectBtn");
  const suspendBtn = $("#suspendBtn");

  if (approveBtn && selectedVerificationId) {
    approveBtn.addEventListener("click", async () => {
      const note = $("#reviewNote") as HTMLTextAreaElement;
      approveBtn.setAttribute("disabled", "true");
      try {
        await client.decideVerification(selectedVerificationId!, {
          decision: "approved",
          reason: note?.value || undefined,
        });
        revokeCardPreview();
        selectedVerificationId = null;
        await loadVerifications();
        renderVerifications();
      } catch (e) {
        alert(humanError(e));
      } finally {
        approveBtn.removeAttribute("disabled");
      }
    });
  }

  if (rejectBtn && selectedVerificationId) {
    rejectBtn.addEventListener("click", async () => {
      const note = $("#reviewNote") as HTMLTextAreaElement;
      if (!note?.value.trim()) {
        alert("A review note is required for rejection.");
        return;
      }
      rejectBtn.setAttribute("disabled", "true");
      try {
        await client.decideVerification(selectedVerificationId!, {
          decision: "rejected",
          reason: note.value.trim(),
        });
        revokeCardPreview();
        selectedVerificationId = null;
        await loadVerifications();
        renderVerifications();
      } catch (e) {
        alert(humanError(e));
      } finally {
        rejectBtn.removeAttribute("disabled");
      }
    });
  }

  if (suspendBtn && selectedVerificationId) {
    suspendBtn.addEventListener("click", async () => {
      const note = $("#reviewNote") as HTMLTextAreaElement;
      if (!note?.value.trim()) {
        alert("A review note is required for suspension.");
        return;
      }
      suspendBtn.setAttribute("disabled", "true");
      try {
        const v = verifications.find((x) => x.id === selectedVerificationId);
        if (v) {
          await client.moderate(v.userId, {
            action: "suspend",
            reason: note.value.trim(),
          });
        }
        revokeCardPreview();
        selectedVerificationId = null;
        await loadVerifications();
        renderVerifications();
      } catch (e) {
        alert(humanError(e));
      } finally {
        suspendBtn.removeAttribute("disabled");
      }
    });
  }
}

// ─── Reports & Evidence ───

function renderReports() {
  const root = $("#app");
  if (!root) return;

  let contentHtml = "";
  if (loading) {
    contentHtml = `<div class="loading">Loading reports...</div>`;
  } else if (error) {
    contentHtml = `<div class="error-message">${iconImg("ic_warning", false, true)}<span>${escapeHtml(error)}</span></div>`;
  } else if (reports.length === 0) {
    contentHtml = `
      <div class="empty-state">
        <img class="empty-art" src="/assets/illustrations/no_messages.svg" alt="" />
        <div>No reports found</div>
      </div>
    `;
  } else {
    contentHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Reporter</th>
              <th>Against</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${reports
              .map(
                (r) => `
              <tr>
                <td class="mono">${escapeHtml(r.reporterId.slice(0, 8))}</td>
                <td class="mono">${escapeHtml(r.targetUserId.slice(0, 8))}</td>
                <td>${escapeHtml(r.reason)}</td>
                <td><span class="badge badge-${r.status === "open" ? "pending" : r.status === "closed" ? "approved" : "rejected"}">${escapeHtml(r.status)}</span></td>
                <td><button class="btn btn-sm btn-review" data-report-id="${escapeHtml(r.id)}">Open report</button></td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  const selectedReport = reports.find((r) => r.id === selectedReportId);
  const rightPanel = selectedReport
    ? `
      <div class="right-panel">
        <div class="panel-header">
          <h2 class="panel-title">Report Evidence</h2>
          <button class="btn-close" id="closeReportPanel">${iconImg("ic_close", false, true)}</button>
        </div>
        <div class="student-info">
          <div class="student-info-name">${escapeHtml(selectedReport.reason)}</div>
          <div class="student-info-email">Target: ${escapeHtml(selectedReport.targetUserId)}</div>
          <div class="student-info-meta">${escapeHtml(selectedReport.details ?? "No extra details provided.")}</div>
        </div>
        <div class="gated-notice">
          ${iconImg("ic_safety_shield", false, true)}
          <span>BR-12: Admins view only the conversation snapshot captured at report time.</span>
        </div>
        <h3 class="content-card-title">Captured Evidence (${selectedReportEvidence.length})</h3>
        ${
          selectedReportEvidence.length === 0
            ? `<p class="page-subtitle">No conversation evidence attached.</p>`
            : selectedReportEvidence
                .map(
                  (ev) =>
                    `<div class="evidence-box">${escapeHtml(JSON.stringify(ev.snapshot ?? {}, null, 2))}</div>`,
                )
                .join("")
        }
        <div class="action-buttons" style="margin-top:16px">
          <div class="action-row">
            <button class="btn btn-reject" id="markReviewingBtn">Mark Reviewing</button>
            <button class="btn btn-approve" id="closeReportBtn">Close Report</button>
          </div>
        </div>
      </div>
    `
    : "";

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Reports</h1>
          <p class="page-subtitle">Review safety reports and attached conversation evidence snapshots</p>
          <p class="page-meta">${reports.length} reports</p>
        </header>
        ${contentHtml}
      </div>
      ${rightPanel}
    </div>
  `,
  );

  wireCommonNav(root);

  root.querySelectorAll("[data-report-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).dataset.reportId;
      if (!id) return;
      selectedReportId = id;
      try {
        selectedReportEvidence = await client.listReportEvidence(id);
      } catch {
        selectedReportEvidence = [];
      }
      renderReports();
    });
  });

  $("#closeReportPanel")?.addEventListener("click", () => {
    selectedReportId = null;
    selectedReportEvidence = [];
    renderReports();
  });

  $("#markReviewingBtn")?.addEventListener("click", async () => {
    if (!selectedReportId) return;
    await client.decideReport(selectedReportId, { status: "reviewing" });
    await loadReports();
    renderReports();
  });

  $("#closeReportBtn")?.addEventListener("click", async () => {
    if (!selectedReportId) return;
    await client.decideReport(selectedReportId, { status: "closed" });
    await loadReports();
    renderReports();
  });
}

// ─── Moderation & Trip Takedown ───

function renderModeration() {
  const root = $("#app");
  if (!root) return;

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Moderation</h1>
          <p class="page-subtitle">Atomic account moderation cascades and immediate trip removal</p>
        </header>

        <div class="content-card moderation-form">
          <h2 class="content-card-title">User Account Moderation</h2>
          <div class="form-row">
            <label for="userId">User UUID</label>
            <input id="userId" class="form-input mono" placeholder="User UUID" />
          </div>
          <div class="form-row">
            <label for="action">Action</label>
            <select id="action" class="form-select">
              <option value="suspend">Suspend (pause trips, revoke sessions)</option>
              <option value="ban">Ban (remove trips, hash normalized email)</option>
              <option value="reinstate">Reinstate</option>
            </select>
          </div>
          <div class="form-row">
            <label for="reason">Reason (optional)</label>
            <textarea id="reason" class="form-input" placeholder="Moderation reason" rows="3"></textarea>
          </div>
          <button class="btn-primary" id="moderateBtn">Apply Account Moderation</button>
          <p id="modResult" style="color:var(--pine);margin-top:8px;font-weight:600"></p>
          <p id="modError" class="error-message" style="display:none"></p>
        </div>

        <div class="content-card moderation-form">
          <h2 class="content-card-title">Trip Takedown</h2>
          <div class="form-row">
            <label for="takedownTripId">Trip UUID</label>
            <input id="takedownTripId" class="form-input mono" placeholder="Trip UUID" />
          </div>
          <div class="form-row">
            <label for="takedownReason">Reason (optional)</label>
            <input id="takedownReason" class="form-input" placeholder="Safety or policy reason" />
          </div>
          <button class="btn btn-danger" id="takedownBtn">Take Down Trip</button>
          <p id="takedownResult" style="color:var(--pine);margin-top:8px;font-weight:600"></p>
          <p id="takedownError" class="error-message" style="display:none"></p>
        </div>
      </div>
    </div>
  `,
  );

  wireCommonNav(root);

  $("#moderateBtn")?.addEventListener("click", async () => {
    const userId = $("#userId") as HTMLInputElement;
    const action = $("#action") as HTMLSelectElement;
    const reason = $("#reason") as HTMLTextAreaElement;
    const modResult = $("#modResult");
    const modError = $("#modError");
    if (modResult) modResult.textContent = "";
    if (modError) modError.style.display = "none";

    if (!userId.value.trim()) {
      if (modError) {
        modError.textContent = "Please enter a user UUID.";
        modError.style.display = "flex";
      }
      return;
    }

    try {
      await client.moderate(userId.value.trim(), {
        action: action.value as "suspend" | "ban" | "reinstate",
        reason: reason.value.trim() || undefined,
      });
      if (modResult) modResult.textContent = `Applied ${action.value} successfully.`;
      userId.value = "";
      reason.value = "";
    } catch (e) {
      if (modError) {
        modError.textContent = humanError(e);
        modError.style.display = "flex";
      }
    }
  });

  $("#takedownBtn")?.addEventListener("click", async () => {
    const tripId = $("#takedownTripId") as HTMLInputElement;
    const reason = $("#takedownReason") as HTMLInputElement;
    const resEl = $("#takedownResult");
    const errEl = $("#takedownError");
    if (resEl) resEl.textContent = "";
    if (errEl) errEl.style.display = "none";
    if (!tripId.value.trim()) {
      if (errEl) {
        errEl.textContent = "Please enter a trip UUID.";
        errEl.style.display = "flex";
      }
      return;
    }
    try {
      await client.takedownTrip(tripId.value.trim(), {
        reason: reason.value.trim() || undefined,
      });
      if (resEl) resEl.textContent = "Trip removed and open requests cancelled.";
      tripId.value = "";
      reason.value = "";
    } catch (e) {
      if (errEl) {
        errEl.textContent = humanError(e);
        errEl.style.display = "flex";
      }
    }
  });
}

// ─── Place Suggestions Review ───

function renderSuggestions() {
  const root = $("#app");
  if (!root) return;

  let bodyHtml = "";
  if (loading) {
    bodyHtml = `<div class="loading">Loading suggestions...</div>`;
  } else if (error) {
    bodyHtml = `<div class="error-message">${iconImg("ic_warning", false, true)}<span>${escapeHtml(error)}</span></div>`;
  } else if (placeSuggestions.length === 0) {
    bodyHtml = `
      <div class="empty-state">
        <img class="empty-art" src="/assets/illustrations/no_requests.svg" alt="" />
        <div>No student place suggestions submitted yet.</div>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Suggested Place</th>
              <th>Nearby Area</th>
              <th>Status</th>
              <th>Submitted</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${placeSuggestions
              .map(
                (s) => `
              <tr>
                <td class="student-name">${escapeHtml(s.name)}</td>
                <td>${escapeHtml(s.nearbyArea ?? "—")}</td>
                <td><span class="badge badge-${s.status}">${escapeHtml(s.status)}</span></td>
                <td class="mono">${formatDate(s.createdAt)}</td>
                <td>
                  ${
                    s.status === "pending"
                      ? `
                    <div class="action-row">
                      <button class="btn btn-sm btn-approve" data-approve-sug="${escapeHtml(s.id)}">Approve</button>
                      <button class="btn btn-sm btn-reject" data-reject-sug="${escapeHtml(s.id)}">Reject</button>
                    </div>
                  `
                      : "Decided"
                  }
                </td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Place Suggestions</h1>
          <p class="page-subtitle">Review student-submitted Karachi stops and promote approved stops into the catalog</p>
        </header>
        ${bodyHtml}
      </div>
    </div>
  `,
  );

  wireCommonNav(root);

  root.querySelectorAll("[data-approve-sug]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).dataset.approveSug;
      if (!id) return;
      const latStr = prompt("Enter latitude (e.g. 24.8607):", "24.8607");
      const lngStr = prompt("Enter longitude (e.g. 67.0011):", "67.0011");
      const lat = latStr ? Number(latStr) : undefined;
      const lng = lngStr ? Number(lngStr) : undefined;
      try {
        await client.decidePlaceSuggestion(id, {
          decision: "approved",
          ...(Number.isFinite(lat) ? { lat } : {}),
          ...(Number.isFinite(lng) ? { lng } : {}),
        });
        await loadSuggestions();
        renderSuggestions();
      } catch (e) {
        alert(humanError(e));
      }
    });
  });

  root.querySelectorAll("[data-reject-sug]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).dataset.rejectSug;
      if (!id) return;
      const reason = prompt("Reason for rejection (optional):") ?? undefined;
      try {
        await client.decidePlaceSuggestion(id, {
          decision: "rejected",
          reason,
        });
        await loadSuggestions();
        renderSuggestions();
      } catch (e) {
        alert(humanError(e));
      }
    });
  });
}

// ─── Places CRUD (matches design/admin/places.png) ───

function renderPlaces() {
  const root = $("#app");
  if (!root) return;

  const filtered = places.filter((p) => {
    const q = placeQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.nearbyArea ?? "").toLowerCase().includes(q) ||
      p.type.toLowerCase().includes(q)
    );
  });

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Places</h1>
          <p class="page-subtitle">Manage curated Karachi stops; edits immediately refresh search catalog</p>
          <p class="page-meta">${places.length} total places</p>
        </header>

        <div class="toolbar">
          <div class="search-input-wrap">
            <img class="search-icon-img" src="/assets/icons/ic_nav_search.svg" alt="" aria-hidden="true" />
            <input id="placeSearchInput" class="search-input" placeholder="Search 373 places" value="${escapeHtml(placeQuery)}" />
          </div>
        </div>

        <div class="content-card">
          <h2 class="content-card-title">Add New Place</h2>
          <div class="toolbar">
            <input id="newPlaceName" class="form-input" placeholder="Place name" style="flex:2;min-width:180px" />
            <input id="newPlaceArea" class="form-input" placeholder="Nearby area" style="flex:1;min-width:140px" />
            <input id="newPlaceType" class="form-input" placeholder="Type (stop/landmark)" value="stop" style="flex:1;min-width:120px" />
            <input id="newPlaceLat" class="form-input mono" placeholder="Lat" style="width:120px" />
            <input id="newPlaceLng" class="form-input mono" placeholder="Lng" style="width:120px" />
            <button id="addPlaceBtn" class="btn btn-approve">Add Place</button>
          </div>
          <p id="placeErr" class="error-message" style="display:none"></p>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Latitude</th>
                <th>Longitude</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .slice(0, 100)
                .map(
                  (p) => `
                <tr>
                  <td>
                    <div class="student-name">${escapeHtml(p.name)}</div>
                    <div class="student-email">${escapeHtml(p.nearbyArea ?? p.type)}</div>
                  </td>
                  <td class="mono">${p.lat.toFixed(4)}</td>
                  <td class="mono">${p.lng.toFixed(4)}</td>
                  <td>
                    <div class="action-row">
                      <button class="btn btn-sm btn-reject" data-edit-place="${escapeHtml(p.id)}">${iconImg("ic_edit", false, true)} Edit</button>
                      <button class="btn btn-sm btn-reject" data-del-place="${escapeHtml(p.id)}">Delete</button>
                    </div>
                  </td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  );

  wireCommonNav(root);

  $("#placeSearchInput")?.addEventListener("input", (e) => {
    placeQuery = (e.target as HTMLInputElement).value;
    renderPlaces();
  });

  $("#addPlaceBtn")?.addEventListener("click", async () => {
    const name = ($("#newPlaceName") as HTMLInputElement).value.trim();
    const nearbyArea = ($("#newPlaceArea") as HTMLInputElement).value.trim();
    const type = ($("#newPlaceType") as HTMLInputElement).value.trim() || "stop";
    const lat = Number(($("#newPlaceLat") as HTMLInputElement).value);
    const lng = Number(($("#newPlaceLng") as HTMLInputElement).value);
    const errEl = $("#placeErr");
    if (errEl) errEl.style.display = "none";

    try {
      await client.createPlace({
        name,
        type,
        aliases: nearbyArea ? [nearbyArea] : [],
        ...(nearbyArea ? { nearbyArea } : {}),
        lat,
        lng,
      });
      await loadPlaces();
      renderPlaces();
    } catch (e) {
      if (errEl) {
        errEl.textContent = humanError(e);
        errEl.style.display = "flex";
      }
    }
  });

  root.querySelectorAll("[data-edit-place]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).dataset.editPlace;
      const item = places.find((p) => p.id === id);
      if (!item) return;
      const name = prompt("Place name:", item.name);
      if (!name) return;
      const nearbyArea = prompt("Nearby area:", item.nearbyArea ?? "") ?? undefined;
      try {
        await client.updatePlace(item.id, {
          name: name.trim(),
          ...(nearbyArea ? { nearbyArea: nearbyArea.trim() } : {}),
        });
        await loadPlaces();
        renderPlaces();
      } catch (e) {
        alert(humanError(e));
      }
    });
  });

  root.querySelectorAll("[data-del-place]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = (btn as HTMLElement).dataset.delPlace;
      if (!id || !confirm("Delete this place from the catalog?")) return;
      try {
        await client.deletePlace(id);
        await loadPlaces();
        renderPlaces();
      } catch (e) {
        alert(humanError(e));
      }
    });
  });
}

// ─── Weekly Stats ───

function renderStats() {
  const root = $("#app");
  if (!root) return;

  const statCard = (label: string, value: number | string, tone = "") => `
    <div class="stat-card">
      <div class="stat-label">${escapeHtml(label)}</div>
      <div class="stat-value ${tone}">${escapeHtml(String(value))}</div>
    </div>
  `;

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Weekly Platform Stats</h1>
          <p class="page-subtitle">7-day operational overview across trips, requests, verification, and safety</p>
        </header>

        ${
          loading
            ? `<div class="loading">Loading weekly stats...</div>`
            : error
              ? `<div class="error-message">${iconImg("ic_warning", false, true)}<span>${escapeHtml(error)}</span></div>`
              : weeklyStats
                ? `
            <div class="stats-grid">
              ${statCard("Total Users", weeklyStats.totalUsers)}
              ${statCard("Verified Students", weeklyStats.verifiedUsers, "pine")}
              ${statCard("Active Trips", weeklyStats.activeTrips, "pine")}
              ${statCard("Trips Created (7d)", weeklyStats.tripsCreatedThisWeek, "terracotta")}
              ${statCard("Pending Requests", weeklyStats.pendingSeatRequests)}
              ${statCard("Accepted Seats (7d)", weeklyStats.acceptedSeatRequestsThisWeek, "pine")}
              ${statCard("Pending Verifications", weeklyStats.pendingVerifications, "terracotta")}
              ${statCard("Open Safety Reports", weeklyStats.openReports, "terracotta")}
              ${statCard("Pending Place Suggestions", weeklyStats.pendingPlaceSuggestions)}
            </div>
          `
                : ""
        }
      </div>
    </div>
  `,
  );

  wireCommonNav(root);
}

// ─── System Settings ───

function renderSettings() {
  const root = $("#app");
  if (!root) return;

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">System Settings</h1>
          <p class="page-subtitle">Configure platform limits stored in PostgreSQL setting table (audited)</p>
        </header>

        ${
          loading
            ? `<div class="loading">Loading settings...</div>`
            : error
              ? `<div class="error-message">${iconImg("ic_warning", false, true)}<span>${escapeHtml(error)}</span></div>`
              : settings
                ? `
            <div class="content-card moderation-form">
              <div class="form-row">
                <label for="maxTrips">Max Active Trips per User (BR-02)</label>
                <input id="maxTrips" type="number" class="form-input mono" value="${settings.maxActiveTripsPerUser}" />
              </div>
              <div class="form-row">
                <label for="maxReqs">Max Pending Seat Requests per User (BR-02)</label>
                <input id="maxReqs" type="number" class="form-input mono" value="${settings.maxPendingRequestsPerUser}" />
              </div>
              <div class="form-row">
                <label for="primaryRadius">Primary Search Radius (km, FR-32)</label>
                <input id="primaryRadius" type="number" step="0.5" class="form-input mono" value="${settings.searchPrimaryRadiusKm}" />
              </div>
              <div class="form-row">
                <label for="fallbackRadius">Fallback Search Radius (km, FR-32)</label>
                <input id="fallbackRadius" type="number" step="0.5" class="form-input mono" value="${settings.searchFallbackRadiusKm}" />
              </div>
              <button class="btn-primary" id="saveSettingsBtn">Save Settings</button>
              <p id="settingsSaved" style="color:var(--pine);margin-top:8px;font-weight:600"></p>
              <p id="settingsError" class="error-message" style="display:none"></p>
            </div>
          `
                : ""
        }
      </div>
    </div>
  `,
  );

  wireCommonNav(root);

  $("#saveSettingsBtn")?.addEventListener("click", async () => {
    const savedEl = $("#settingsSaved");
    const errEl = $("#settingsError");
    if (savedEl) savedEl.textContent = "";
    if (errEl) errEl.style.display = "none";
    try {
      settings = await client.updateSettings({
        maxActiveTripsPerUser: Number(($("#maxTrips") as HTMLInputElement).value),
        maxPendingRequestsPerUser: Number(($("#maxReqs") as HTMLInputElement).value),
        searchPrimaryRadiusKm: Number(($("#primaryRadius") as HTMLInputElement).value),
        searchFallbackRadiusKm: Number(($("#fallbackRadius") as HTMLInputElement).value),
      });
      if (savedEl) savedEl.textContent = "Settings saved and logged to AuditEntry.";
    } catch (e) {
      if (errEl) {
        errEl.textContent = humanError(e);
        errEl.style.display = "flex";
      }
    }
  });
}

// ─── Audit Log (matches design/admin/audit_log.png) ───

function renderAudit() {
  const root = $("#app");
  if (!root) return;

  let contentHtml = "";
  if (loading) {
    contentHtml = `<div class="loading">Loading audit log...</div>`;
  } else if (error) {
    contentHtml = `<div class="error-message">${iconImg("ic_warning", false, true)}<span>${escapeHtml(error)}</span></div>`;
  } else if (auditEntries.length === 0) {
    contentHtml = `
      <div class="empty-state">
        <img class="empty-art" src="/assets/illustrations/no_requests.svg" alt="" />
        <div>No audit entries found</div>
      </div>
    `;
  } else {
    contentHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Admin</th>
              <th>Action</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            ${auditEntries
              .map(
                (a) => `
              <tr>
                <td class="mono">${formatDate(a.createdAt)}</td>
                <td class="mono">${escapeHtml(a.actorId?.slice(0, 8) ?? "system")}</td>
                <td class="student-name mono">${escapeHtml(a.action)}</td>
                <td class="mono">${escapeHtml(a.targetType ?? "")} ${escapeHtml(a.targetId?.slice(0, 8) ?? "")}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  setInnerHTML(
    root,
    `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Audit log</h1>
          <p class="page-subtitle">Immutable record of all administrator reads and actions</p>
          <p class="page-meta">${auditEntries.length} entries</p>
        </header>
        ${contentHtml}
      </div>
    </div>
  `,
  );

  wireCommonNav(root);
}

// ─── Render dispatcher ───

function render() {
  switch (currentView) {
    case "login":
      renderLogin();
      break;
    case "verifications":
      renderVerifications();
      break;
    case "reports":
      renderReports();
      break;
    case "moderation":
      renderModeration();
      break;
    case "suggestions":
      renderSuggestions();
      break;
    case "places":
      renderPlaces();
      break;
    case "stats":
      renderStats();
      break;
    case "settings":
      renderSettings();
      break;
    case "audit":
      renderAudit();
      break;
  }
}

render();
