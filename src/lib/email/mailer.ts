/**
 * Lightweight transactional email sender (zero external npm dependencies).
 * Supports Resend (`RESEND_API_KEY`) or Brevo (`BREVO_API_KEY`) via native fetch.
 */

export interface MailSendResult {
  sent: boolean;
  provider: "resend" | "brevo" | "none";
  error?: string;
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() || process.env.BREVO_API_KEY?.trim()
  );
}

export async function sendTransactionalEmail(params: {
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
}): Promise<MailSendResult> {
  const fromRaw = process.env.EMAIL_FROM?.trim() || "1win <noreply@1whf.cc>";

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromRaw,
          to: [params.toEmail],
          subject: params.subject,
          text: params.textBody,
          html: params.htmlBody,
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.error("[email/resend]", res.status, errText);
        return {
          sent: false,
          provider: "resend",
          error: `Email service error (${res.status}).`,
        };
      }
      return { sent: true, provider: "resend" };
    } catch (err) {
      console.error("[email/resend] network error", err);
      return { sent: false, provider: "resend", error: "Failed to reach email service." };
    }
  }

  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    const emailMatch = fromRaw.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1].trim() : fromRaw;
    const senderName = emailMatch
      ? fromRaw.replace(/<[^>]+>/, "").trim() || "1win"
      : "1win";
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: params.toEmail }],
          subject: params.subject,
          textContent: params.textBody,
          htmlContent: params.htmlBody,
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.error("[email/brevo]", res.status, errText);
        return {
          sent: false,
          provider: "brevo",
          error: `Email service error (${res.status}).`,
        };
      }
      return { sent: true, provider: "brevo" };
    } catch (err) {
      console.error("[email/brevo] network error", err);
      return { sent: false, provider: "brevo", error: "Failed to reach email service." };
    }
  }

  return {
    sent: false,
    provider: "none",
    error: "Email delivery service is not configured yet.",
  };
}

export async function sendPasswordRecoveryEmail(
  toEmail: string,
  code: string
): Promise<MailSendResult> {
  return sendTransactionalEmail({
    toEmail,
    subject: "Password reset confirmation is required",
    textBody: [
      "Enter the code to complete the operation",
      `Password recovery code: ${code}.`,
      "Ignore the email if you have not tried to change your account information.",
    ].join("\n"),
    htmlBody: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #111827; font-size: 14px; line-height: 1.6;">
        <p style="margin: 0 0 6px;">Enter the code to complete the operation</p>
        <p style="margin: 0 0 6px;">Password recovery code: <strong style="letter-spacing: 1px;">${code}</strong>.</p>
        <p style="margin: 0; color: #4b5563;">Ignore the email if you have not tried to change your account information.</p>
      </div>
    `.trim(),
  });
}

export async function sendWithdrawalVerificationEmail(
  toEmail: string,
  code: string
): Promise<MailSendResult> {
  return sendTransactionalEmail({
    toEmail,
    subject: "Withdrawal confirmation is required",
    textBody: [
      "Enter the code to confirm your withdrawal details",
      `Withdrawal verification code: ${code}.`,
      "Ignore the email if you did not request a withdrawal.",
    ].join("\n"),
    htmlBody: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #111827; font-size: 14px; line-height: 1.6;">
        <p style="margin: 0 0 6px;">Enter the code to confirm your withdrawal details</p>
        <p style="margin: 0 0 6px;">Withdrawal verification code: <strong style="letter-spacing: 1px;">${code}</strong>.</p>
        <p style="margin: 0; color: #4b5563;">Ignore the email if you did not request a withdrawal.</p>
      </div>
    `.trim(),
  });
}
