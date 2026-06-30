import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly brevoApiKey: string;
  private readonly senderName: string;
  private readonly senderEmail: string;

  constructor(private readonly configService: ConfigService) {
    this.brevoApiKey = this.configService.get<string>('BREVO_API_KEY') || '';
    this.senderName =
      this.configService.get<string>('SMTP_USERNAME') || 'Bandhan';
    this.senderEmail =
      this.configService.get<string>('EMAIL_FROM') || 'no-reply@bandhan.com';
  }

  private buildOtpHtml(otp: string, purpose: string): string {
    return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#f6f6f6;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:40px 0;">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
        <tr><td style="background:#4A154B;padding:24px 32px;">
          <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;">Bandhan</h1>
        </td></tr>
        <tr><td style="padding:32px;">
          <h2 style="margin:0 0 12px;color:#222;font-size:18px;">${purpose}</h2>
          <p style="margin:0 0 24px;color:#555;font-size:15px;">Use the code below to complete your request. This code expires in <strong>10 minutes</strong>.</p>
          <div style="text-align:center;margin:24px 0;">
            <span style="display:inline-block;background:#f0e6f6;color:#4A154B;font-size:36px;font-weight:800;letter-spacing:12px;padding:16px 28px;border-radius:8px;">${otp}</span>
          </div>
          <p style="margin:24px 0 0;color:#999;font-size:13px;">If you did not request this, please ignore this email. Do not share this code with anyone.</p>
        </td></tr>
        <tr><td style="background:#f9f9f9;padding:16px 32px;text-align:center;">
          <p style="margin:0;color:#bbb;font-size:12px;">&copy; ${new Date().getFullYear()} Bandhan. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  }

  private async sendEmail(
    email: string,
    subject: string,
    htmlContent: string,
  ) {
    if (!this.brevoApiKey) {
      this.logger.warn(
        `[DEV MODE] Email skipped – BREVO_API_KEY missing. To: ${email} | Subject: ${subject}`,
      );
      return { success: true, devMode: true };
    }

    try {
      const response = await axios.post(
        'https://api.brevo.com/v3/smtp/email',
        {
          sender: { name: this.senderName, email: this.senderEmail },
          to: [{ email }],
          subject,
          htmlContent,
          textContent: htmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        },
        {
          headers: {
            accept: 'application/json',
            'api-key': this.brevoApiKey,
            'content-type': 'application/json',
          },
          timeout: 10000,
        },
      );

      this.logger.log(`Email sent to ${email}`);
      return response.data;
    } catch (err: any) {
      this.logger.error(
        `Email error to ${email}: ${err?.response?.data?.message || err.message}`,
      );
      throw new InternalServerErrorException('Failed to send email');
    }
  }

  async sendRegistrationOtp(email: string, otp: string) {
    return this.sendEmail(
      email,
      'Bandhan – Verify Your Email Address',
      this.buildOtpHtml(otp, 'Email Verification'),
    );
  }

  async sendForgotPasswordOtp(email: string, otp: string) {
    return this.sendEmail(
      email,
      'Bandhan – Reset Your Password',
      this.buildOtpHtml(otp, 'Password Reset'),
    );
  }

  async sendWelcomeEmail(email: string, fullName: string) {
    const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background:#f6f6f6;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:40px 0;">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
        <tr><td style="background:#4A154B;padding:24px 32px;">
          <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;">Bandhan</h1>
        </td></tr>
        <tr><td style="padding:32px;">
          <h2 style="margin:0 0 12px;color:#222;font-size:18px;">Welcome, ${fullName}!</h2>
          <p style="margin:0 0 16px;color:#555;font-size:15px;">Your account has been verified and is now active. You can log in and access all Bandhan services.</p>
          <p style="margin:16px 0 0;color:#999;font-size:13px;">If you have any questions, feel free to reach out to our support team.</p>
        </td></tr>
        <tr><td style="background:#f9f9f9;padding:16px 32px;text-align:center;">
          <p style="margin:0;color:#bbb;font-size:12px;">&copy; ${new Date().getFullYear()} Bandhan. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
    return this.sendEmail(email, 'Welcome to Bandhan!', html);
  }
}
