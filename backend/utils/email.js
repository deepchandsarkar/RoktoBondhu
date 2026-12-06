import nodemailer from "nodemailer";

// Sends the password-reset email.
// If EMAIL_USER / EMAIL_PASS are empty, the link is printed in the terminal instead,
// so you can test the whole flow without setting up email.
export async function sendResetEmail(to, link) {
  const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS } = process.env;

  if (!EMAIL_USER || !EMAIL_PASS) {
    console.log(`\n[DEV] Password reset link for ${to}:\n${link}\n`);
    return;
  }

  const port = Number(EMAIL_PORT || 465);

  const transporter = nodemailer.createTransport({
    host: EMAIL_HOST,
    port,
    secure: port === 465,
    auth: { user: EMAIL_USER, pass: EMAIL_PASS },
  });

  await transporter.sendMail({
    from: `"RoktoBondhu" <${EMAIL_USER}>`,
    to,
    subject: "Reset your RoktoBondhu password",
    html: `<p>Click the link below to choose a new password. It works for 1 hour.</p>
           <p><a href="${link}">${link}</a></p>
           <p>If you did not ask for this, you can ignore this email.</p>`,
  });
}

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Emergency alert to matching donors. Without email settings it is printed in the terminal.
export async function sendEmergencyEmail(to, r, link) {
  const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS } = process.env;
  const subject = `URGENT: ${r.blood_group} blood needed at ${r.hospital_name}`;

  if (!EMAIL_USER || !EMAIL_PASS) {
    console.log(`[DEV] Emergency alert to ${to}: ${subject}`);
    return;
  }

  const port = Number(EMAIL_PORT || 465);
  const transporter = nodemailer.createTransport({
    host: EMAIL_HOST,
    port,
    secure: port === 465,
    auth: { user: EMAIL_USER, pass: EMAIL_PASS },
  });

  await transporter.sendMail({
    from: `"RoktoBondhu" <${EMAIL_USER}>`,
    to,
    subject,
    html: `<h2 style="color:#d42a3c">Emergency: ${esc(r.blood_group)} blood needed</h2>
           <p><b>${esc(r.units_needed)} bag(s)</b> at <b>${esc(r.hospital_name)}</b>, ${esc(r.city)}, ${esc(r.district)}.</p>
           <p>Contact: <b>${esc(r.contact_number)}</b>${r.requester_name ? ` (${esc(r.requester_name)})` : ""}</p>
           <p><a href="${link}">Open RoktoBondhu to accept</a></p>
           <p style="color:#777">You get this because you're an available ${esc(r.blood_group)} donor.</p>`,
  });
}
