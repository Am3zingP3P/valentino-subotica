/**
 * E-mail via the Resend REST API (no SDK). Without RESEND_API_KEY every send is skipped silently
 * (logged once) — the booking itself, the confirmation page and the .ics download still work.
 * In demo mode nothing is ever sent (logged only).
 */
import { isDemoConfig } from "@/lib/db/config";

export interface EmailAttachment {
  filename: string;
  /** base64 content */
  content: string;
  contentType?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
  /** Resend de-duplicates sends with the same key for 24 h. */
  idempotencyKey?: string;
  replyTo?: string;
}

export type SendResult = { sent: true; id?: string } | { sent: false; skipped: true } | { sent: false; error: string };

let warned = false;

export function emailEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY) && !isDemoConfig();
}

export async function sendEmail(message: EmailMessage, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  if (isDemoConfig()) {
    // Demo mode: never send — only log what would have gone out (no addresses, they are fake anyway).
    console.info(`[email] demo mode — not sent: "${message.subject}"${message.attachments?.length ? ` (+${message.attachments.length} attachment)` : ""}`);
    return { sent: false, skipped: true };
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (!warned) {
      warned = true;
      console.info("[email] RESEND_API_KEY is not set — booking e-mails are skipped.");
    }
    return { sent: false, skipped: true };
  }
  const from = process.env.EMAIL_FROM || "Valentino <onboarding@resend.dev>";
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.attachments?.length
          ? { attachments: message.attachments.map((a) => ({ filename: a.filename, content: a.content, content_type: a.contentType })) }
          : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[email] Resend responded ${res.status}: ${body.slice(0, 300)}`);
      return { sent: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { sent: true, id: data.id };
  } catch (error) {
    console.error("[email] send failed:", error);
    return { sent: false, error: error instanceof Error ? error.message : "unknown" };
  }
}
