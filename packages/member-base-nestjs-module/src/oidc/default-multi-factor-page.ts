import { escapeHtml } from './escape-html';
import type { OidcMultiFactorRenderParams } from './oidc-provider.options';

/** The methods a form without script can submit. */
const CODE_METHODS = { totp: 'Authenticator code', recovery_code: 'Recovery code' } as const;

/**
 * The development counterpart of the default login page, under the same terms:
 * it works, it is plain, and reaching it logs a warning.
 */
export const renderDefaultMultiFactorPage = ({
  mfaToken,
  methods,
  error,
  submitUrl,
}: OidcMultiFactorRenderParams): string => {
  const usable = (Object.keys(CODE_METHODS) as (keyof typeof CODE_METHODS)[]).filter(method =>
    methods.includes(method),
  );

  const banner = error ? `<p class="error">${escapeHtml(error)}</p>` : '';

  const body = usable.length
    ? `<form method="post" action="${escapeHtml(submitUrl)}">
  <h1>Two-step verification</h1>
  ${banner}
  <input type="hidden" name="mfaToken" value="${escapeHtml(mfaToken)}">
  <input type="hidden" name="methods" value="${escapeHtml(usable.join(','))}">
  <label for="method">Verify with</label>
  <select id="method" name="method">
    ${usable.map(method => `<option value="${method}">${CODE_METHODS[method]}</option>`).join('')}
  </select>
  <label for="code">Code</label>
  <input id="code" name="code" autocomplete="one-time-code" autofocus required>
  <button type="submit">Verify</button>
</form>`
    : `<main>
  <h1>Two-step verification</h1>
  ${banner}
  <p>This account needs a verification method this page does not support. Contact the administrator.</p>
</main>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Two-step verification</title>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;
  font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f6f8;color:#1c2536}
form,main{width:100%;max-width:360px;padding:32px;background:#fff;border-radius:8px;
  box-shadow:0 2px 8px rgb(0 0 0/10%);display:flex;flex-direction:column;gap:14px}
h1{font-size:20px;font-weight:600;margin-bottom:6px}
label,p{font-size:13px;color:#5b6577}
input,select{width:100%;padding:9px 12px;font-size:14px;border:1px solid #d9dee5;border-radius:4px}
input:focus,select:focus{outline:none;border-color:#027ae4}
button{margin-top:6px;padding:10px;font-size:14px;font-weight:500;color:#fff;background:#027ae4;
  border:none;border-radius:4px;cursor:pointer}
button:hover{background:#0167c1}
.error{padding:10px;background:#fff1f0;color:#d4380d;border-radius:4px;text-align:center}
</style>
</head>
<body>
${body}
</body>
</html>`;
};
