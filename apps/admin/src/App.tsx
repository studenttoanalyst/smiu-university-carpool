import { createAdminApiClient } from "./api/client";
import type { AdminVerificationItem, AdminReport, AuditEntry } from "@smiu/contract";

type View = "login" | "verifications" | "reports" | "moderation" | "audit";

let currentView: View = "login";
const client = createAdminApiClient();

// ─── State ───
let currentUser: { id: string; fullName: string } | null = null;
let verifications: AdminVerificationItem[] = [];
let reports: AdminReport[] = [];
let auditEntries: AuditEntry[] = [];
let loading = false;
let error: string | null = null;
let selectedVerificationId: string | null = null;

function $(selector: string): HTMLElement | null {
  return document.querySelector(selector);
}

function setInnerHTML(el: HTMLElement | null, html: string): void {
  if (!el) return;
  el.innerHTML = html;
}

// ─── Helpers ───

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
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
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return d.toLocaleDateString();
  } catch {
    return iso;
  }
}

// ─── Login screen ───

function renderLogin() {
  const root = $("#app");
  if (!root) return;
  setInnerHTML(root, `
    <div class="login-page">
      <div class="login-card">
        <div class="login-header">
          <div class="login-icon">🚗</div>
          <div class="login-brand">
            <div class="login-brand-name">SMIU Carpool</div>
            <div class="login-brand-sub">Admin Console</div>
          </div>
        </div>
        <h1 class="login-title">Administrator Sign In</h1>
        <p class="login-subtitle">Sign in with your authorized university email and one-time session code.</p>

        <div class="form-group">
          <label class="form-label" for="email">Admin Email</label>
          <input class="form-input" id="email" type="email" placeholder="Email" autocomplete="email" />
        </div>

        <div class="form-group">
          <div class="form-label-row">
            <span class="form-label">Session Code</span>
            <a href="#" class="link-teal">Send code</a>
          </div>
          <input class="form-input" id="password" type="text" placeholder="6-digit code" autocomplete="off" />
        </div>

        <button class="btn-primary" id="loginBtn">Sign In</button>

        <div id="error" class="error-message" style="display:none"></div>

        <div class="login-notice">
          <span class="login-notice-icon">🔒</span>
          <span class="login-notice-text">Restricted to authorized SMIU student affairs staff. All verification reviews and moderation actions are logged.</span>
        </div>
      </div>
      <footer class="login-footer">SMIU Carpool Administration · Karachi</footer>
    </div>
  `);

  const btn = $("#loginBtn");
  if (btn) {
    btn.addEventListener("click", async () => {
      const email = $("#email") as HTMLInputElement;
      const password = $("#password") as HTMLInputElement;
      const errEl = $("#error");
      if (errEl) errEl.style.display = "none";
      btn.setAttribute("disabled", "true");
      try {
        const result = await client.login({ email: email.value, password: password.value });
        currentUser = result.user;
        currentView = "verifications";
        await loadVerifications();
        render();
      } catch (e) {
        if (errEl) {
          errEl.textContent = humanError(e);
          errEl.style.display = "block";
        }
      } finally {
        btn.removeAttribute("disabled");
      }
    });
  }
}

// ─── Navigation ───

function renderNav() {
  return `
    <nav class="sidebar">
      <div class="sidebar-brand">
        <div class="sidebar-brand-icon">🚗</div>
        <div class="sidebar-brand-text">
          <div class="sidebar-brand-name">SMIU Carpool</div>
          <div class="sidebar-brand-sub">Admin Console</div>
        </div>
      </div>
      <div class="sidebar-nav">
        <button class="nav-item ${currentView === "verifications" ? "active" : ""}" data-view="verifications">
          Verifications
        </button>
        <button class="nav-item ${currentView === "reports" ? "active" : ""}" data-view="reports">
          Reports
        </button>
        <button class="nav-item ${currentView === "moderation" ? "active" : ""}" data-view="moderation">
          Moderation
        </button>
        <button class="nav-item ${currentView === "audit" ? "active" : ""}" data-view="audit">
          Audit Log
        </button>
      </div>
      <div class="sidebar-footer">
        <div class="sidebar-user-name">${escapeHtml(currentUser?.fullName ?? "Admin")}</div>
        <div class="sidebar-user-email">${escapeHtml(currentUser?.id ?? "")}</div>
        <button class="btn-logout" id="logoutBtn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 18l6-6-6-6M8 6l-4 4 4 4"></path>
          </svg>
          Logout
        </button>
      </div>
    </nav>
  `;
}

(window as any).__nav = async (view: View) => {
  currentView = view;
  if (view === "verifications") await loadVerifications();
  if (view === "reports") await loadReports();
  if (view === "audit") await loadAudit();
  render();
};

(window as any).__logout = () => {
  currentUser = null;
  verifications = [];
  reports = [];
  auditEntries = [];
  currentView = "login";
  render();
};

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

async function loadAudit() {
  loading = true;
  error = null;
  try {
    auditEntries = await client.listAuditLog(50);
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
    tableHtml = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><div>${escapeHtml(error)}</div></div>`;
  } else if (verifications.length === 0) {
    tableHtml = `<div class="empty-state"><div class="empty-state-icon">📋</div><div>No pending verifications</div></div>`;
  } else {
    tableHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Department</th>
              <th>Submitted</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${verifications.map((v) => `
              <tr>
                <td>
                  <div class="student-name">${escapeHtml(v.fullName ?? "Unknown")}</div>
                  <div class="student-email">${escapeHtml(v.userId)}</div>
                </td>
                <td>—</td>
                <td>${formatDate(v.createdAt)}</td>
                <td><span class="badge badge-${v.status}">${escapeHtml(v.status)}</span></td>
                <td>
                  <button class="btn btn-review" data-action="review" data-id="${escapeHtml(v.id)}">Review</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  setInnerHTML(root, `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Verification Queue</h1>
          <p class="page-subtitle">Review private student ID uploads and account standing</p>
          <p class="page-meta">${pendingCount} pending review</p>
        </header>

        <div class="toolbar">
          <div class="search-input-wrap">
            <span class="search-icon">🔍</span>
            <input class="search-input" placeholder="Search student or ID..." />
          </div>
          <select class="filter-select">
            <option value="all">All Departments</option>
          </select>
        </div>

        <div class="segmented">
          <button class="segmented-btn active">Pending</button>
          <button class="segmented-btn">Approved</button>
          <button class="segmented-btn">Rejected</button>
          <button class="segmented-btn">All</button>
        </div>

        ${tableHtml}
      </div>

      ${selectedVerificationId ? renderCardReviewPanel() : ""}
    </div>
  `);

  // Wire review buttons
  root.querySelectorAll("[data-action='review']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = (btn as HTMLElement).dataset.id;
      if (id) {
        selectedVerificationId = id;
        renderVerifications();
      }
    });
  });

  // Wire logout button
  const logoutBtn = $("#logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => (window as any).__logout());
  }

  // Wire nav items
  root.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = (btn as HTMLElement).dataset.view as View;
      if (view && view !== currentView) {
        (window as any).__nav(view);
      }
    });
  });

  // Close button for right panel
  const closeBtn = root.querySelector(".btn-close");
  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      selectedVerificationId = null;
      renderVerifications();
    });
  }

  // Wire verification decision buttons
  setTimeout(wireVerificationActions, 0);
}

function renderCardReviewPanel(): string {
  const v = verifications.find((x) => x.id === selectedVerificationId);
  if (!v) return "";

  return `
    <div class="right-panel">
      <div class="panel-header">
        <h2 class="panel-title">Card Review</h2>
        <button class="btn-close" aria-label="Close">&times;</button>
      </div>
      <div class="student-info">
        <div class="student-info-name">${escapeHtml(v.fullName ?? "Unknown")}</div>
        <div class="student-info-email">${escapeHtml(v.userId)}</div>
        <div class="student-info-meta">Status: ${escapeHtml(v.status)} · Submitted ${formatDate(v.createdAt)}</div>
      </div>

      <div class="id-preview">
        <div class="id-preview-header">
          <span>ID: ${escapeHtml(v.id)}</span>
          <span class="id-preview-badge">Gated</span>
        </div>
        <div class="id-card">
          <div class="id-card-university">SINDH MADRESSATUL ISLAM UNIVERSITY</div>
          <div class="id-card-name">${escapeHtml((v.fullName ?? "Unknown").toUpperCase())}</div>
          <div class="id-card-id">${escapeHtml(v.id)}</div>
          <div class="id-card-photo">👤</div>
        </div>
      </div>

      <div class="gated-notice">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0"></path>
        </svg>
        <span>Gated private preview with no public URLs. Viewing this student card is recorded in the admin audit log.</span>
      </div>

      <div class="review-note">
        <label>Review note (required for reject/suspend)</label>
        <textarea id="reviewNote" placeholder="e.g., Card photo is clear and matches university email..."></textarea>
      </div>

      <div class="action-buttons">
        <div class="action-row">
          <button class="btn btn-approve" id="approveBtn">Approve</button>
          <button class="btn btn-reject" id="rejectBtn">Reject</button>
        </div>
        <button class="btn btn-danger" id="suspendBtn">Suspend Account</button>
      </div>
    </div>
  `;
}

// ─── Reports ───

function renderReports() {
  const root = $("#app");
  if (!root) return;

  let contentHtml = "";
  if (loading) {
    contentHtml = `<div class="loading">Loading reports...</div>`;
  } else if (error) {
    contentHtml = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><div>${escapeHtml(error)}</div></div>`;
  } else if (reports.length === 0) {
    contentHtml = `<div class="empty-state"><div class="empty-state-icon">📋</div><div>No reports found</div></div>`;
  } else {
    contentHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Report ID</th>
              <th>Reporter</th>
              <th>Target</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            ${reports.map((r) => `
              <tr>
                <td class="student-name">${escapeHtml(r.id.slice(0, 8))}</td>
                <td>${escapeHtml(r.reporterId.slice(0, 8))}</td>
                <td>${escapeHtml(r.targetUserId.slice(0, 8))}</td>
                <td>${escapeHtml(r.reason)}</td>
                <td><span class="badge badge-${r.status === "open" ? "pending" : r.status === "closed" ? "approved" : "rejected"}">${escapeHtml(r.status)}</span></td>
                <td>${formatDate(r.createdAt)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  setInnerHTML(root, `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Reports</h1>
          <p class="page-subtitle">Safety reports and incidents</p>
          <p class="page-meta">${reports.length} reports</p>
        </header>

        <div class="content-card">
          <h2 class="content-card-title">Recent Reports</h2>
          ${contentHtml}
        </div>
      </div>

      <div class="right-panel">
        <div class="panel-header">
          <h2 class="panel-title">Safety Reports</h2>
        </div>
        <div class="empty-state">
          <div class="empty-state-icon">📋</div>
          <div>Select a report to view details</div>
        </div>
      </div>
    </div>
  `);

  const logoutBtn = $("#logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => (window as any).__logout());
  }

  root.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = (btn as HTMLElement).dataset.view as View;
      if (view && view !== currentView) {
        (window as any).__nav(view);
      }
    });
  });
}

// ─── Moderation ───

function renderModeration() {
  const root = $("#app");
  if (!root) return;

  setInnerHTML(root, `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Moderation</h1>
          <p class="page-subtitle">User moderation actions</p>
        </header>

        <div class="content-card moderation-form">
          <div class="form-row">
            <label for="userId">User ID</label>
            <input id="userId" class="form-input" placeholder="User ID" />
          </div>
          <div class="form-row">
            <label for="action">Action</label>
            <select id="action" class="form-select">
              <option value="suspend">Suspend</option>
              <option value="ban">Ban</option>
              <option value="reinstate">Reinstate</option>
            </select>
          </div>
          <div class="form-row">
            <label for="reason">Reason (optional)</label>
            <textarea id="reason" class="form-input" placeholder="Reason (optional)" rows="3"></textarea>
          </div>
          <button class="btn-primary" id="moderateBtn" style="margin-top:8; width:100%">Apply</button>
          <p id="modResult" style="color:green;margin-top:8"></p>
          <p id="modError" style="color:red;margin-top:8"></p>
        </div>
      </div>

      <div class="right-panel">
        <div class="panel-header">
          <h2 class="panel-title">Moderation</h2>
        </div>
        <div class="empty-state">
          <div class="empty-state-icon">🛡️</div>
          <div>Enter a user ID and select an action</div>
        </div>
      </div>
    </div>
  `);

  const moderateBtn = $("#moderateBtn");
  if (moderateBtn) {
    moderateBtn.addEventListener("click", async () => {
      const userId = $("#userId") as HTMLInputElement;
      const action = $("#action") as HTMLSelectElement;
      const reason = $("#reason") as HTMLTextAreaElement;
      const modResult = $("#modResult");
      const modError = $("#modError");
      if (modResult) modResult.textContent = "";
      if (modError) modError.textContent = "";

      if (!userId.value.trim()) {
        if (modError) modError.textContent = "Please enter a user ID.";
        return;
      }

      moderateBtn.setAttribute("disabled", "true");
      try {
        await client.moderate(userId.value.trim(), {
          action: action.value as "suspend" | "ban" | "reinstate",
          reason: reason.value.trim() || undefined,
        });
        if (modResult) modResult.textContent = `Action ${action.value} applied successfully.`;
        userId.value = "";
        reason.value = "";
      } catch (e) {
        if (modError) modError.textContent = humanError(e);
      } finally {
        moderateBtn.removeAttribute("disabled");
      }
    });
  }

  const logoutBtn = $("#logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => (window as any).__logout());
  }

  root.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = (btn as HTMLElement).dataset.view as View;
      if (view && view !== currentView) {
        (window as any).__nav(view);
      }
    });
  });
}

// ─── Audit Log ───

function renderAudit() {
  const root = $("#app");
  if (!root) return;

  let contentHtml = "";
  if (loading) {
    contentHtml = `<div class="loading">Loading audit log...</div>`;
  } else if (error) {
    contentHtml = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><div>${escapeHtml(error)}</div></div>`;
  } else if (auditEntries.length === 0) {
    contentHtml = `<div class="empty-state"><div class="empty-state-icon">📋</div><div>No audit entries found</div></div>`;
  } else {
    contentHtml = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Action</th>
              <th>Actor</th>
              <th>Target</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            ${auditEntries.map((a) => `
              <tr>
                <td class="student-name">${escapeHtml(a.action)}</td>
                <td>${escapeHtml(a.actorId ?? "system")}</td>
                <td>${escapeHtml(a.targetType ?? "")} ${escapeHtml(a.targetId ?? "")}</td>
                <td>${formatDate(a.createdAt)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  setInnerHTML(root, `
    <div class="app-shell">
      ${renderNav()}
      <div class="main-content">
        <header class="page-header">
          <h1 class="page-title">Audit Log</h1>
          <p class="page-subtitle">Administrator actions log</p>
          <p class="page-meta">${auditEntries.length} entries</p>
        </header>

        <div class="content-card">
          <h2 class="content-card-title">Recent Audit Entries</h2>
          ${contentHtml}
        </div>
      </div>

      <div class="right-panel">
        <div class="panel-header">
          <h2 class="panel-title">Audit Details</h2>
        </div>
        <div class="empty-state">
          <div class="empty-state-icon">📋</div>
          <div>Select an entry to view details</div>
        </div>
      </div>
    </div>
  `);

  const logoutBtn = $("#logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => (window as any).__logout());
  }

  root.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = (btn as HTMLElement).dataset.view as View;
      if (view && view !== currentView) {
        (window as any).__nav(view);
      }
    });
  });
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
    case "audit":
      renderAudit();
      break;
  }
}

// ─── Wire verification decision buttons (after render) ───

function wireVerificationActions() {
  const approveBtn = $("#approveBtn");
  const rejectBtn = $("#rejectBtn");
  const suspendBtn = $("#suspendBtn");

  if (approveBtn && selectedVerificationId) {
    approveBtn.addEventListener("click", async () => {
      const note = $("#reviewNote") as HTMLTextAreaElement;
      approveBtn.setAttribute("disabled", "true");
      try {
        await client.decideVerification(selectedVerificationId!, { decision: "approved", reason: note?.value || undefined });
        await loadVerifications();
        selectedVerificationId = null;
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
        await client.decideVerification(selectedVerificationId!, { decision: "rejected", reason: note.value.trim() });
        await loadVerifications();
        selectedVerificationId = null;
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
        // Suspend is a moderation action; use the moderate endpoint
        const v = verifications.find((x) => x.id === selectedVerificationId);
        if (v) {
          await client.moderate(v.userId, { action: "suspend", reason: note.value.trim() });
        }
        await loadVerifications();
        selectedVerificationId = null;
        renderVerifications();
      } catch (e) {
        alert(humanError(e));
      } finally {
        suspendBtn.removeAttribute("disabled");
      }
    });
  }
}

// Initial render
render();

// Wire verification actions when view changes to verifications
// (handled inside renderVerifications via setTimeout)