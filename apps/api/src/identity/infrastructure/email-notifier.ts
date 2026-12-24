import { Logger, type OnApplicationShutdown } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import type { Notifier } from '../application/ports.js';

export class EmailNotifier implements Notifier, OnApplicationShutdown {
  private readonly logger = new Logger(EmailNotifier.name);
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly transport: Pick<Transporter, 'sendMail'>,
    private readonly from: string,
    private readonly webOrigin: string,
  ) {}

  static overSmtp(smtpUrl: string, from: string, webOrigin: string): EmailNotifier {
    return new EmailNotifier(createTransport(smtpUrl), from, webOrigin);
  }

  invite(m: { to: string; name: string; companyName: string; token: string }): void {
    this.deliver(
      m.to,
      'Seu acesso ao Oberon',
      `Olá, ${m.name}!\n\nVocê foi convidado para o Oberon pela empresa ${m.companyName}.\n` +
        `Crie sua senha neste link, válido por 3 dias:\n\n${this.link(m.token)}\n`,
    );
  }

  passwordReset(m: { to: string; name: string; token: string }): void {
    this.deliver(
      m.to,
      'Recuperação de senha do Oberon',
      `Olá, ${m.name}!\n\nCrie uma senha nova neste link, válido por 1 hora:\n\n` +
        `${this.link(m.token)}\n\nSe você não pediu isso, ignore esta mensagem.\n`,
    );
  }

  /** O token vai depois de "#", para não aparecer em logs de servidor nem no Referer. */
  private link(token: string): string {
    return `${this.webOrigin}/definir-senha#${token}`;
  }

  private deliver(to: string, subject: string, text: string): void {
    const delivery = this.transport
      .sendMail({ from: this.from, to, subject, text })
      .then(
        () => {},
        (error: Error) => this.logger.error(`Falha ao enviar "${subject}": ${error.message}`),
      )
      .finally(() => this.pending.delete(delivery));
    this.pending.add(delivery);
  }

  /** Ao desligar, espera as mensagens que já estavam saindo. */
  async onApplicationShutdown(): Promise<void> {
    await Promise.all(this.pending);
  }
}
