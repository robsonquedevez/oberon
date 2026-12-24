import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmailNotifier } from './email-notifier.js';

afterEach(() => vi.restoreAllMocks());

const message = { to: 'ana@alfa.com', name: 'Ana', token: 'segredo' };

describe('EmailNotifier', () => {
  it('envia o link com o token fora do caminho e da query', async () => {
    const sendMail = vi.fn().mockResolvedValue({});
    const notifier = new EmailNotifier({ sendMail }, 'oberon@x.com', 'https://app.x.com');
    notifier.passwordReset(message);
    await notifier.onApplicationShutdown();
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ana@alfa.com',
        text: expect.stringContaining('https://app.x.com/definir-senha#segredo'),
      }),
    );
  });

  it('registra a falha sem derrubar quem chamou e sem expor o token', async () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const sendMail = vi.fn().mockRejectedValue(new Error('conexão recusada'));
    const notifier = new EmailNotifier({ sendMail }, 'oberon@x.com', 'https://app.x.com');
    notifier.invite({ ...message, companyName: 'Alfa' });
    await notifier.onApplicationShutdown();
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain('segredo');
  });
});
