import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { AgendaDto, ExecutionPageDto, RoundDto, SessionDto, UserDto } from '@oberon/contracts';
import { type APIRequestContext, expect, test } from '@playwright/test';
import { pointCameraAt } from './fake-camera.js';

const PASSWORD = 'uma frase longa de teste';
const API = 'http://localhost:3398';

/** Longe da meia-noite, para que uma ronda que começa já ainda seja de hoje. */
const hour = new Date().getUTCHours();
const timeZone = hour >= 1 && hour < 4 ? 'America/Rio_Branco' : 'America/Sao_Paulo';

const gate = { latitude: -22.76, longitude: -47.7 };
const dock = { latitude: -22.7612, longitude: -47.7 };
const yard = { latitude: -22.7624, longitude: -47.7 };

test.use({ timezoneId: timeZone, geolocation: gate, permissions: ['geolocation', 'camera'] });

/** Fala com a API como o administrador faria pelo web. */
class Admin {
  private token = '';
  constructor(private readonly request: APIRequestContext) {}

  async send<T>(method: string, path: string, data?: object): Promise<T> {
    const response = await this.request.fetch(API + path, {
      method,
      ...(data ? { data } : {}),
      headers: this.token ? { authorization: `Bearer ${this.token}` } : {},
    });
    const text = await response.text();
    expect(response.ok(), text).toBe(true);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  async definePassword(email: string): Promise<void> {
    let token = '';
    await expect(async () => {
      const response = await this.request.get(`http://localhost:3399/emails?to=${email}`);
      const emails = (await response.json()) as { text: string }[];
      token = /definir-senha#([\w-]+)/.exec(emails.at(-1)?.text ?? '')?.[1] ?? '';
      expect(token).not.toBe('');
    }).toPass();
    await this.send('POST', '/v1/passwords', { token, password: PASSWORD });
  }

  async signIn(email: string): Promise<void> {
    const body = { email, password: PASSWORD, client: 'mobile' };
    this.token = (await this.send<SessionDto>('POST', '/v1/sessions', body)).accessToken;
  }
}

test('o vigilante faz a ronda pelo app, com GPS, QR code e um trecho sem internet', async ({
  page,
  context,
  request,
}) => {
  const problems: string[] = [];
  context.on('weberror', (e) => problems.push(e.error().message));
  // O leitor de QR code da versão web é baixado de uma CDN. No celular, é o do sistema.
  const reader = createRequire(import.meta.url).resolve('zxing-wasm/reader/zxing_reader.wasm');
  await context.route('https://fastly.jsdelivr.net/**', (route) =>
    route.fulfill({ contentType: 'application/wasm', body: readFileSync(reader) }),
  );

  const admin = new Admin(request);
  let yardCode = '';
  await test.step('o administrador prepara a ronda', async () => {
    await admin.send('POST', '/v1/companies', {
      cnpj: '11.222.333/0001-81',
      companyName: 'Vigilância Alfa',
      adminName: 'Ana Souza',
      adminEmail: 'ana@alfa.com',
    });
    await admin.definePassword('ana@alfa.com');
    await admin.signIn('ana@alfa.com');
    const guard = await admin.send<UserDto>('POST', '/v1/users', {
      name: 'Bruno Lima',
      email: 'bruno@alfa.com',
      role: 'guard',
    });
    await admin.definePassword('bruno@alfa.com');
    const clock = (minutes: number) =>
      new Date(Date.now() + minutes * 60_000).toLocaleTimeString('pt-BR', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
      });
    const round = await admin.send<RoundDto>('POST', '/v1/rounds', {
      title: 'Ronda do galpão',
      guardId: guard.id,
      checkpoints: [
        { name: 'Portaria', ...gate },
        { name: 'Doca', ...dock },
        { name: 'Pátio', ...yard },
      ],
      schedule: {
        startsOn: new Date().toLocaleDateString('en-CA', { timeZone }),
        startTime: clock(10),
        endTime: clock(60),
        timeZone,
      },
    });
    const { code } = await admin.send<{ code: string }>(
      'POST',
      `/v1/rounds/${round.id}/checkpoints/${round.checkpoints[2]!.id}/qr-code`,
    );
    yardCode = code;
  });

  await test.step('entra no app e vê a ronda de hoje', async () => {
    await page.goto('/');
    await page.getByLabel('E-mail').fill('bruno@alfa.com');
    await page.getByLabel('Senha', { exact: true }).fill('senha errada');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByLabel('Senha', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Olá, Bruno Lima.')).toBeVisible();
    await expect(page.getByText('Agendada')).toBeVisible();
    await page.getByRole('link', { name: /^Ronda do galpão/ }).click();
  });

  await test.step('começa a ronda, e o GPS confirma a portaria', async () => {
    await page.getByRole('button', { name: 'Começar ronda' }).click();
    // A localização de antes do início não vale: só a próxima confirma.
    await expect(page.getByText('a menos de 10 m')).toBeVisible();
    await expect(page.getByText('0 de 3 pontos visitados')).toBeVisible();
    await context.setGeolocation({ ...gate, latitude: gate.latitude + 0.00001 });
    await expect(page.getByText(/^Visitado às/)).toHaveCount(1);
    await expect(page.getByText('130 m ao sul')).toBeVisible();
  });

  await test.step('lê o QR code do pátio, onde o GPS não confirmou', async () => {
    pointCameraAt(yardCode);
    await page.getByRole('button', { name: 'Ler QR code' }).click();
    await expect(page.getByText('Registro manual feito: Pátio.')).toBeVisible();
    await page.getByRole('button', { name: 'Voltar para a ronda' }).click();
    await expect(page.getByText(/^Registro manual às/)).toBeVisible();
  });

  await test.step('sem internet, a doca é confirmada e a ronda é encerrada', async () => {
    await context.setOffline(true);
    await context.setGeolocation(dock);
    await expect(page.getByText('3 de 3 pontos visitados')).toBeVisible();
    await page.getByRole('button', { name: 'Encerrar ronda' }).click();
    await page.getByRole('button', { name: 'Encerrar', exact: true }).click();
    await expect(page.getByText('Encerrada').filter({ visible: true })).toBeVisible();
    await expect(
      page.getByText(/^Guardado no celular.*Sem conexão/).filter({ visible: true }),
    ).toBeVisible();
  });

  await test.step('quando a internet volta, tudo chega ao servidor', async () => {
    await context.setOffline(false);
    await expect(page.getByText(/^Guardado no celular/).filter({ visible: true })).toBeHidden();
    const { items } = await admin.send<AgendaDto>('GET', '/v1/agenda');
    const { date } = items[0]!;
    const page1 = await admin.send<ExecutionPageDto>(
      'GET',
      `/v1/executions?from=${date}&to=${date}`,
    );
    expect(page1.executions).toMatchObject([
      {
        status: 'finished',
        coveragePercent: 100,
        manualCount: 1,
        checkpoints: [{ visitMethod: 'gps' }, { visitMethod: 'gps' }, { visitMethod: 'manual' }],
      },
    ]);
  });

  await test.step('sai do app', async () => {
    await page.goBack();
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  });

  expect(problems).toEqual([]);
});
