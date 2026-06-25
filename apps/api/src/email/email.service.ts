import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../queue/queue.service';
import { Resend } from 'resend';

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private resend: Resend | null = null;

  constructor(private readonly queueService: QueueService) {}

  onModuleInit() {
    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey) {
      this.resend = new Resend(apiKey);
    } else {
      this.logger.warn(
        'RESEND_API_KEY is not defined. Email service running in MOCK mode.',
      );
    }

    this.queueService.registerHandler(
      'email-dispatch',
      async (data: { to: string; subject: string; html: string }) => {
        await this.sendEmailDirect(data.to, data.subject, data.html);
      },
    );
  }

  async sendEmail(to: string, subject: string, html: string) {
    await this.queueService.addJob('email-dispatch', { to, subject, html });
  }

  private async sendEmailDirect(to: string, subject: string, html: string) {
    this.logger.log(`Dispatching email to ${to} with subject "${subject}"`);
    if (this.resend) {
      try {
        const response = await this.resend.emails.send({
          from: 'Regdar Compliance <compliance@regdar.app>',
          to,
          subject,
          html,
        });
        this.logger.log(
          `Email dispatched successfully via Resend: ${response.data?.id}`,
        );
      } catch (error) {
        this.logger.error(`Failed to send email via Resend: ${error.message}`);
        throw error;
      }
    } else {
      this.logger.log(
        `[MOCK EMAIL] To: ${to} | Subject: ${subject} | Content: ${html}`,
      );
    }
  }
}
