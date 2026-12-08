import nodemailer from "nodemailer";

/*
  All emails go through this file.

  Set these in the backend environment (see .env.example):
    EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS   your SMTP account
    EMAIL_FROM                                       optional, e.g. "RoktoBondhu <no-reply@yourdomain.com>"
                                                     (needed for Brevo / Resend / SendGrid; Gmail can leave it empty)

  OR, if your host blocks SMTP ports (Render free plan does), send over HTTPS with Brevo's API:
    BREVO_API_KEY                                    a Brevo "API key" (not the SMTP key)
    EMAIL_FROM                                       a sender you verified in Brevo, REQUIRED in this mode
  When BREVO_API_KEY is set it is used instead of SMTP.

  Without EMAIL_USER + EMAIL_PASS nothing is sent: links are printed in the server log instead,
  so local testing still works.
*/

export const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim().replace(/\/$/, "");

export const emailConfigured = () => Boolean(process.env.BREVO_API_KEY || (process.env.EMAIL_USER && process.env.EMAIL_PASS));

// Email verification is ON automatically when email sending is set up.
// Force it with REQUIRE_EMAIL_VERIFICATION=true or switch it off with =false.
export function verificationRequired() {
  const v = (process.env.REQUIRE_EMAIL_VERIFICATION || "").toLowerCase();
  if (v === "true") return true;
  if (v === "false") return false;
  return emailConfigured();
}

let transporter;
function getTransporter() {
  if (transporter) return transporter;
  const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS } = process.env;
  const port = Number(EMAIL_PORT || 465);
  transporter = nodemailer.createTransport({
    host: EMAIL_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: { user: EMAIL_USER, pass: EMAIL_PASS },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
  return transporter;
}

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// One consistent look for every email
function layout(title, bodyHtml, button) {
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#222">
  <h2 style="margin:0 0 4px;color:#c62839">RoktoBondhu</h2>
  <p style="margin:0 0 20px;color:#888;font-size:13px">Blood donor network</p>
  <h3 style="margin:0 0 12px">${esc(title)}</h3>
  ${bodyHtml}
  ${button ? `<p style="margin:24px 0"><a href="${esc(button.href)}" style="background:#c62839;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;display:inline-block;font-weight:600">${esc(button.label)}</a></p>
  <p style="color:#888;font-size:12px">Button not working? Copy this link into your browser:<br>${esc(button.href)}</p>` : ""}
</div>`;
}

// "RoktoBondhu <no-reply@x.com>"  ->  { name: "RoktoBondhu", email: "no-reply@x.com" }
function parseFrom() {
  const raw = process.env.EMAIL_FROM || process.env.EMAIL_USER || "";
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || "RoktoBondhu", email: m[2].trim() };
  return { name: "RoktoBondhu", email: raw.trim() };
}

// Sends over HTTPS (port 443), which every host allows
async function sendViaBrevoApi({ to, subject, html }) {
  const sender = parseFrom();
  if (!sender.email.includes("@")) throw new Error("EMAIL_FROM must be set to the sender address you verified in Brevo");
  const res = await fetch(process.env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender, to: [{ email: to }], subject, htmlContent: html }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Brevo API ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

async function send({ to, subject, html, devNote }) {
  if (!emailConfigured()) {
    console.log(`\n[DEV, email not configured] To: ${to}\nSubject: ${subject}\n${devNote || ""}\n`);
    return;
  }
  try {
    if (process.env.BREVO_API_KEY) {
      await sendViaBrevoApi({ to, subject, html });
    } else {
      await getTransporter().sendMail({
        from: process.env.EMAIL_FROM || `"RoktoBondhu" <${process.env.EMAIL_USER}>`,
        to,
        subject,
        html,
      });
    }
    console.log(`Email sent: "${subject}" -> ${to}`);
  } catch (err) {
    // The real reason shows up in the Render logs (e.g. ETIMEDOUT = port blocked, 401 = wrong key)
    console.error(`Email FAILED: "${subject}" -> ${to}: ${err.code || ""} ${err.message}`);
    throw err;
  }
}

export function sendVerificationEmail(to, name, link) {
  return send({
    to,
    subject: "Confirm your email for RoktoBondhu",
    devNote: `Verification link: ${link}`,
    html: layout(
      `Welcome, ${name}!`,
      `<p>Please confirm that this is your email address so you can log in and help save lives. The link works for 24 hours.</p>`,
      { href: link, label: "Confirm my email" }
    ),
  });
}

export function sendResetEmail(to, link) {
  return send({
    to,
    subject: "Reset your RoktoBondhu password",
    devNote: `Password reset link: ${link}`,
    html: layout(
      "Reset your password",
      `<p>Click the button to choose a new password. It works for 1 hour.</p><p style="color:#777">If you did not ask for this, you can ignore this email.</p>`,
      { href: link, label: "Choose a new password" }
    ),
  });
}

// Emergency alert to matching donors
export function sendEmergencyEmail(to, r, link) {
  return send({
    to,
    subject: `URGENT: ${r.blood_group} blood needed at ${r.hospital_name}`,
    devNote: "(emergency alert)",
    html: layout(
      `Emergency: ${r.blood_group} blood needed`,
      `<p><b>${esc(r.units_needed)} bag(s)</b> at <b>${esc(r.hospital_name)}</b>, ${esc(r.city)}, ${esc(r.district)}.</p>
       <p>Contact: <b>${esc(r.contact_number)}</b>${r.requester_name ? ` (${esc(r.requester_name)})` : ""}</p>
       <p style="color:#777">You get this because you are an available ${esc(r.blood_group)} donor.</p>`,
      { href: link, label: "Open RoktoBondhu to accept" }
    ),
  });
}

// A seeker sent a request to one donor, or posted an open request that matches the donor
export function sendRequestEmail(to, r, link, direct) {
  return send({
    to,
    subject: direct
      ? `${r.blood_group} blood request for you at ${r.hospital_name}`
      : `New ${r.blood_group} blood request near you`,
    devNote: "(request alert)",
    html: layout(
      direct ? "Someone asked you for blood" : "A patient needs your blood group",
      `<p><b>${esc(r.units_needed)} bag(s)</b> of <b>${esc(r.blood_group)}</b> at <b>${esc(r.hospital_name)}</b>, ${esc(r.city)}, ${esc(r.district)}.</p>
       <p>Needed by <b>${esc(r.required_date)}</b>. Log in to see the details and accept or decline. Contact numbers are shared only after you accept.</p>`,
      { href: link, label: "View the request" }
    ),
  });
}

// A donor accepted; tell the seeker
export function sendAcceptedEmail(to, seekerName, donorName, r, link) {
  return send({
    to,
    subject: `${donorName} accepted your blood request`,
    devNote: "(accepted alert)",
    html: layout(
      "Good news: a donor accepted",
      `<p>Hi ${esc(seekerName)}, <b>${esc(donorName)}</b> accepted your request for <b>${esc(r.blood_group)}</b> blood at <b>${esc(r.hospital_name)}</b>.</p>
       <p>Open <b>My Requests</b> to see the donor's phone number and arrange the donation.</p>`,
      { href: link, label: "Open My Requests" }
    ),
  });
}