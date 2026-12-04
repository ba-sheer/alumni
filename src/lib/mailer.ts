import nodemailer from "nodemailer";
import { config } from "../config/env.ts";
import { logger } from "../logger.ts";
const transport = config.smtpUrl
  ? nodemailer.createTransport(config.smtpUrl, {
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
    })
  : null;
/** Best-effort transactional mail. With no SMTP_URL set it does nothing, so the app runs without mail. */
export async function send(msg: {
  to: string | null | undefined;
  subject: string;
  text: string;
}): Promise<void> {
  if (!transport || !msg.to) return;
  try {
    await transport.sendMail({
      from: config.mailFrom,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
    });
  } catch (e) {
    logger.error({
      msg: "mail failed",
      err: e instanceof Error ? e.message : "unknown",
    });
  }
}
