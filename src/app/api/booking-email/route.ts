import { NextRequest, NextResponse } from 'next/server';
import { sendBookingEmail } from '@/lib/email/sendBookingEmail';

export async function POST(req: NextRequest) {
  try {
    const { to, subject, html, text } = await req.json();
    if (!to || !subject || !html) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const result = await sendBookingEmail({ to, subject, html, text });
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err }, { status: 500 });
  }
} 