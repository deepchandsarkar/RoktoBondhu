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
