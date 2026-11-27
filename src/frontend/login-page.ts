import { createHash } from "node:crypto";

// Adapt the Ovis pairing dialog's Codex palette, layout and code field without
// loading the Ovis app or any assets before authentication.
const style = `
:root {
  color-scheme: light;
  --bg: #f3f3f3;
  --panel: #f9f9f9;
  --field: #fff;
  --border: #e5e5e5;
  --field-border: #828282;
  --text: #1a1c1f;
  --muted: #5d6067;
  --primary: #1a1c1f;
  --primary-hover: #33363b;
  --button-text: #fff;
  --focus: #0855cf;
  --danger: #b12421;
  --danger-bg: #f9e9e8;
  --shadow: 0 8px 24px rgb(0 0 0 / 12%);
}
@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --bg: #181818;
    --panel: #1f1f1f;
    --field: #212121;
    --border: #353535;
    --field-border: #777;
    --text: #ececec;
    --muted: #a3a3a3;
    --primary: #fff;
    --primary-hover: #e5e5e5;
    --button-text: #181818;
    --focus: #81b0fa;
    --danger: #ffd0ce;
    --danger-bg: #3a2424;
    --shadow: 0 8px 24px rgb(0 0 0 / 36%);
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
    max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  background: var(--bg);
  color: var(--text);
  font: 15px/1.5 system-ui, sans-serif;
}
.login-card {
  width: min(100%, 448px);
  min-width: 0;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: var(--shadow);
}
.login-header { display: flex; align-items: center; gap: 12px; padding: 20px 20px 0; }
.login-mark { display: block; flex: none; }
.login-brand { margin: 0; color: var(--muted); font-size: 12px; font-weight: 600; }
h1 { margin: 0; font-size: 19px; font-weight: 650; line-height: 1.3; }
.login-content { padding: 16px 20px 20px; }
.login-copy { margin: 0 0 16px; color: var(--muted); }
code, input { font-family: ui-monospace, monospace; }
code { color: var(--text); overflow-wrap: anywhere; }
label { display: block; margin-bottom: 6px; font-size: 14px; font-weight: 600; }
input {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--field-border);
  border-radius: 8px;
  background: var(--field);
  color: var(--text);
  font-size: 16px;
  letter-spacing: .04em;
  text-align: center;
}
input[aria-invalid="true"] { border-color: var(--danger); }
.login-error {
  margin: 12px 0 0;
  padding: 8px 12px;
  border: 1px solid var(--danger);
  border-radius: 8px;
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 14px;
}
.login-actions { display: flex; justify-content: flex-end; padding: 12px 20px; border-top: 1px solid var(--border); }
button {
  min-height: 44px;
  min-width: 96px;
  padding: 8px 16px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--primary);
  color: var(--button-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
@media (hover: hover) { button:hover { background: var(--primary-hover); } }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
@media (max-width: 480px) { button { width: 100%; } }
`;

const hash = createHash("sha256").update(style).digest("base64");
export const LOGIN_CSP = `default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; style-src 'sha256-${hash}'`;

export function loginPage(error?: "invalid_code" | "login_rate_limited") {
  const message = error === "invalid_code" ? "That code is invalid or expired. Generate a new code on the server and try again."
    : error === "login_rate_limited" ? "Too many sign-in attempts. Wait up to 10 minutes, then try again with a new code." : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Herdgate sign in</title>
<style>${style}</style>
</head>
<body>
<main class="login-card" aria-labelledby="login-title">
  <header class="login-header">
    <svg class="login-mark" width="40" height="40" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#11131a"/>
      <path d="M18 46V20h5v26zM41 46V20h5v26zM18 18h28v4H18z" fill="#7aa2f7"/>
      <path d="M26 32l6 5-6 5" fill="none" stroke="#e7e9ee" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    <div><p class="login-brand">Herdgate Web</p><h1 id="login-title">Sign in with a code</h1></div>
  </header>
  <form method="post" action="/herdgate/login">
    <div class="login-content">
      <p class="login-copy">On the server, run <code>herdgate frontend login</code>. Paste the one-time code below within 2 minutes.</p>
      <label for="login-code">One-time code</label>
      <input id="login-code" name="code" type="text" autocomplete="one-time-code" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="64" required${error === "invalid_code" ? ' aria-describedby="login-error" aria-invalid="true"' : ""}>
      ${message ? `<p class="login-error" role="alert" id="login-error">${message}</p>` : ""}
    </div>
    <footer class="login-actions"><button type="submit">Sign in</button></footer>
  </form>
</main>
</body>
</html>`;
}
