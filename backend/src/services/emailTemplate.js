const { escapeHtml } = require("../utils/authTokens");

function renderEmail({ name, intro, code, actionLabel, actionUrl, expiry, outro }) {
  const greeting = name ? `Hi ${escapeHtml(name)},` : "Hello,";
  const action = actionLabel && actionUrl
    ? `<p style="margin:22px 0;text-align:center"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#800000;color:#ffffff;font-size:14px;font-weight:bold;text-decoration:none">${escapeHtml(actionLabel)}</a></p><p style="margin:0;font-size:12px;line-height:1.6;color:#756b68;word-break:break-all">If the button does not work, copy and paste this link:<br>${escapeHtml(actionUrl)}</p>`
    : "";
  const codeBlock = code
    ? `<div style="padding:18px 12px;border:1px solid #f0dfac;border-radius:9px;background:#fffaf0;text-align:center;color:#700000;font-size:30px;font-weight:bold;letter-spacing:8px">${escapeHtml(code)}</div>`
    : "";
  const timing = expiry ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.7;color:#554946">${escapeHtml(expiry)}</p>` : "";
  const closing = outro ? `<p style="margin:14px 0 0;font-size:13px;line-height:1.7;color:#554946">${escapeHtml(outro)}</p>` : "";
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f5f2f0;font-family:Arial,Helvetica,sans-serif;color:#3f302d">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#f5f2f0;padding:28px 12px">
      <tr><td align="center">
        <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="width:100%;max-width:560px;border:1px solid #e8dfdc;border-top:5px solid #f2b705;border-radius:12px;background:#ffffff;border-collapse:separate;border-spacing:0;overflow:hidden">
          <tr><td style="padding:24px 30px;background:#800000;color:#ffffff">
            <div style="font-size:10px;font-weight:bold;letter-spacing:2px;color:#f2d675">EASTERN VISAYAS STATE UNIVERSITY</div>
            <div style="margin-top:6px;font-family:Georgia,serif;font-size:20px;font-weight:bold">Research Repository</div>
          </td></tr>
          <tr><td style="padding:30px">
            <p style="margin:0 0 16px;font-size:15px;line-height:1.6">${greeting}</p>
            <p style="margin:0 0 20px;font-size:14px;line-height:1.7;color:#554946">${escapeHtml(intro)}</p>
            ${codeBlock}${action}${timing}${closing}
          </td></tr>
          <tr><td style="padding:14px 30px;border-top:1px solid #eee7e3;background:#fcfbfa;color:#8b7d78;font-size:11px;line-height:1.6">Automated message from the EVSU Research Repository. Please do not share verification codes or password reset links.</td></tr>
        </table>
      </td></tr>
    </table>
  </body></html>`;
}

module.exports = { renderEmail };
