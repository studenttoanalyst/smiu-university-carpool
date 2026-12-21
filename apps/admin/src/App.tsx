import { createAdminApiClient } from "./api/client";
import type {
  AdminVerificationItem,
  AdminReport,
  AuditEntry,
} from "@smiu/contract";

type View = "login" | "verifications" | "reports" | "moderation" | "audit";

let currentView: View = "login";
const client = createAdminApiClient();

function $(selector: string): HTMLElement | null {
  return document.querySelector(selector);
}

function renderLogin() {
  const root = $("#app");
  if (!root) return;
  root.innerHTML = `
    <div style="padding:40;max-width:400;margin:0 auto;font-family:sans-serif">
      <h2 style="text-align:center;margin-bottom:24">Admin Login</h2>
      <input id="email" type="email" placeholder="Email" style="width:100%;margin-bottom:12;padding:8" />
      <input id="password" type="password" placeholder="Password" style="width:100%;margin-bottom:24;padding:8" />
      <button id="loginBtn" style="width:100%;padding:10">Sign In</button>
      <p id="error" style="color:red"></p>
    </div>
  `;
  const btn = $("#loginBtn");
  if (btn) {
    btn.addEventListener("click", async () => {
      const email = ($("#email") as HTMLInputElement)?.value ?? "";
      const password = ($("#password") as HTMLInputElement)?.value ?? "";
      try {
        await client.login({ email, password });
        currentView = "verifications";
        render();
      } catch (e) {
        const err = $("#error");
        if (err) err.textContent = (e as Error).message;
      }
    });
  }
}

function renderNav() {
  return `
    <nav style="display:flex;gap:12;padding:16;border-bottom:1px solid #ccc;margin-bottom:16">
      <button onclick="window.__nav('verifications')">Verifications</button>
      <button onclick="window.__nav('reports')">Reports</button>
      <button onclick="window.__nav('moderation')">Moderation</button>
      <button onclick="window.__nav('audit')">Audit Logs</button>
      <button onclick="window.__logout()">Logout</button>
    </nav>
  `;
}

(window as any).__nav = (view: View) => {
  currentView = view;
  render();
};

(window as any).__logout = () => {
  client.logout();
  currentView = "login";
  render();
};

function renderVerifications() {
  const root = $("#app");
  if (!root) return;
  root.innerHTML = renderNav() + `<div id="content" style="padding:16">Loading...</div>`;
  loadVerifications();
}

async function loadVerifications() {
  const content = $("#content");
  if (!content) return;
  try {
    const items = await client.listVerifications();
    content.innerHTML = `
      <h2>Verification Queue</h2>
      ${items
        .map(
          (item) => `
        <div style="border:1px solid #ccc;padding:12;margin-bottom:12">
          <p><strong>${item.fullName ?? "Unknown"}</strong> (${item.userId})</p>
          <p>Status: ${item.status}</p>
          <p>Created: ${item.createdAt}</p>
          <button onclick="window.__viewCard('${item.id}')">View Card</button>
          <button onclick="window.__decide('${item.id}','approved')">Approve</button>
          <button onclick="window.__decide('${item.id}','rejected')">Reject</button>
        </div>
      `,
        )
        .join("")}
    `;
  } catch (e) {
    content.innerHTML = `<p style="color:red">${(e as Error).message}</p>`;
  }
}

(window as any).__viewCard = async (id: string) => {
  try {
    const { bytes, contentType } = await client.viewCard(id);
    const blob = new Blob([bytes], { type: contentType });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
  } catch (e) {
    alert((e as Error).message);
  }
};

(window as any).__decide = async (id: string, decision: "approved" | "rejected") => {
  try {
    await client.decideVerification(id, { decision });
    alert(`Decision recorded: ${decision}`);
    loadVerifications();
  } catch (e) {
    alert((e as Error).message);
  }
};

function renderReports() {
  const root = $("#app");
  if (!root) return;
  root.innerHTML = renderNav() + `<div id="content" style="padding:16">Loading...</div>`;
  loadReports();
}

async function loadReports() {
  const content = $("#content");
  if (!content) return;
  try {
    const items = await client.listReports();
    content.innerHTML = `
      <h2>Safety Reports</h2>
      ${items
        .map(
          (item) => `
        <div style="border:1px solid #ccc;padding:12;margin-bottom:12">
          <p><strong>Report ${item.id}</strong></p>
          <p>Reporter: ${item.reporterId}</p>
          <p>Target: ${item.targetUserId}</p>
          <p>Reason: ${item.reason}</p>
          <p>Status: ${item.status}</p>
          <p>Created: ${item.createdAt}</p>
        </div>
      `,
        )
        .join("")}
    `;
  } catch (e) {
    content.innerHTML = `<p style="color:red">${(e as Error).message}</p>`;
  }
}

function renderModeration() {
  const root = $("#app");
  if (!root) return;
  root.innerHTML = `
    ${renderNav()}
    <div style="padding:16">
      <h2>Moderation</h2>
      <input id="userId" placeholder="User ID" style="width:100%;margin-bottom:12;padding:8" />
      <select id="action" style="width:100%;margin-bottom:12;padding:8">
        <option value="suspend">Suspend</option>
        <option value="ban">Ban</option>
        <option value="reinstate">Reinstate</option>
      </select>
      <input id="reason" placeholder="Reason (optional)" style="width:100%;margin-bottom:12;padding:8" />
      <button onclick="window.__moderate()" style="padding:8">Apply</button>
      <p id="modResult" style="color:green"></p>
      <p id="modError" style="color:red"></p>
    </div>
  `;
}

(window as any).__moderate = async () => {
  const userId = ($("#userId") as HTMLInputElement)?.value ?? "";
  const action = ($("#action") as HTMLSelectElement)?.value as "suspend" | "ban" | "reinstate";
  const reason = ($("#reason") as HTMLInputElement)?.value ?? "";
  try {
    await client.moderate(userId, { action, reason: reason || undefined });
    const res = $("#modResult");
    if (res) res.textContent = `Action ${action} applied successfully.`;
  } catch (e) {
    const err = $("#modError");
    if (err) err.textContent = (e as Error).message;
  }
};

function renderAudit() {
  const root = $("#app");
  if (!root) return;
  root.innerHTML = renderNav() + `<div id="content" style="padding:16">Loading...</div>`;
  loadAudit();
}

async function loadAudit() {
  const content = $("#content");
  if (!content) return;
  try {
    const items = await client.listAuditLog(50);
    content.innerHTML = `
      <h2>Audit Log</h2>
      ${items
        .map(
          (item) => `
        <div style="border:1px solid #ccc;padding:12;margin-bottom:12">
          <p><strong>${item.action}</strong></p>
          <p>Actor: ${item.actorId ?? "system"}</p>
          <p>Target: ${item.targetType ?? ""} ${item.targetId ?? ""}</p>
          <p>Created: ${item.createdAt}</p>
        </div>
      `,
        )
        .join("")}
    `;
  } catch (e) {
    content.innerHTML = `<p style="color:red">${(e as Error).message}</p>`;
  }
}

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

// Initial render
render();
