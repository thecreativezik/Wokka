import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

interface SendBookingEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendBookingEmail({ to, subject, html, text }: SendBookingEmailParams) {
  try {
    const { data, error } = await resend.emails.send({
      from: 'Wokka <noreply@wokka.com>',
      to,
      subject,
      html,
      text,
    });
    if (error) {
      console.error('Resend email error:', error);
      return { error };
    }
    return { data };
  } catch (err) {
    console.error('Resend email exception:', err);
    return { error: err };
  }
} 