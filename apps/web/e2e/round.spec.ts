import type { AgendaDto, SessionDto } from '@oberon/contracts';
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const PASSWORD = 'uma frase longa de teste';
const API = 'http://localhost:3398';
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mO88Pz5fwAIWwOcKm3a8QAAAABJRU5ErkJggg==',
  'base64',
);

/** Longe da meia-noite, para que uma ronda que começa já ainda seja de hoje. */
const isLate = new Date().getUTCHours() >= 1 && new Date().getUTCHours() < 4;
const zone = isLate
  ? { id: 'America/Rio_Branco', label: 'Acre' }
  : { id: 'America/Sao_Paulo', label: 'Brasília' };

test.use({
  timezoneId: zone.id,
  geolocation: { latitude: -22.7601, longitude: -47.7002 },
  permissions: ['geolocation'],
});

async function linkFor(request: APIRequestContext, email: string): Promise<string> {
  let link = '';
  await expect(async () => {
    const response = await request.get('http://localhost:3399/emails', { params: { to: email } });
    const emails = (await response.json()) as { text: string }[];
    link = /http:\S+\/definir-senha#[\w-]+/.exec(emails.at(-1)?.text ?? '')?.[0] ?? '';
    expect(link).not.toBe('');
  }).toPass();
  return link;
}

async function createPasswordAndSignIn(page: Page, link: string, email: string) {
  await page.goto(link);
  await page.getByLabel(/^Nova senha/).fill(PASSWORD);
  await page.getByLabel(/^Repita/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await page.getByRole('link', { name: 'Entrar' }).click();
  await page.getByLabel(/^E-mail/).fill(email);
  await page.getByLabel(/^Senha/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Hoje' })).toBeVisible();
}

/** Lê o código a partir da imagem na tela, como faria a câmera do celular. */
async function readQrCode(page: Page, label: string): Promise<string> {
  const image = await page.getByRole('img', { name: label }).screenshot();
  const { data, width, height } = PNG.sync.read(image);
  return jsQR(new Uint8ClampedArray(data), width, height)?.data ?? '';
}

/** Nenhum teste busca imagens no servidor público de mapas. Erros no console reprovam o teste. */
async function prepare(context: BrowserContext, problems: string[]) {
  await context.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  context.on('weberror', (e) => problems.push(e.error().message));
  context.on('console', (m) => {
    // O 401 ao abrir o app sem sessão é esperado, e o navegador sempre o registra.
    if (m.type() === 'error' && !m.text().includes('401')) problems.push(m.text());
  });
}

test('do cadastro da empresa ao relatório da ronda', async ({ page, browser, request }) => {
  const problems: string[] = [];
  await prepare(page.context(), problems);

  await test.step('a empresa se cadastra', async () => {
    await page.goto('/cadastrar');
    await page.getByLabel(/^Nome da empresa/).fill('Vigilância Alfa');
    await page.getByLabel(/^CNPJ/).fill('11.222.333/0001-81');
    await page.getByLabel(/^Seu nome/).fill('Ana Souza');
    await page.getByLabel(/^Seu e-mail/).fill('ana@alfa.com');
    await page.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(page.getByText('Confira seu e-mail')).toBeVisible();
    await createPasswordAndSignIn(page, await linkFor(request, 'ana@alfa.com'), 'ana@alfa.com');
  });

  await test.step('recarregar várias abas juntas não derruba a sessão', async () => {
    const other = await page.context().newPage();
    await other.goto('/');
    for (let i = 0; i < 3; i++) await Promise.all([page.reload(), other.reload()]);
    for (const tab of [page, other]) {
      await expect(tab.getByRole('heading', { name: 'Hoje' })).toBeVisible();
    }
    await other.close();
  });

  const guardContext = await browser.newContext({ timezoneId: zone.id, locale: 'pt-BR' });
  await prepare(guardContext, problems);
  const guardPage = await guardContext.newPage();
  await test.step('convida um vigilante, que cria a senha e entra', async () => {
    await page.getByRole('link', { name: 'Usuários' }).click();
    await page.getByRole('button', { name: 'Convidar usuário' }).click();
    await page.getByLabel(/^Nome/).fill('Bruno Lima');
    await page.getByLabel(/^E-mail/).fill('bruno@alfa.com');
    await page.getByRole('button', { name: 'Enviar convite' }).click();
    await expect(page.getByRole('cell', { name: 'Convite enviado' })).toBeVisible();
    const link = await linkFor(request, 'bruno@alfa.com');
    await createPasswordAndSignIn(guardPage, link, 'bruno@alfa.com');
    await expect(guardPage.getByText('Nenhuma ronda para hoje.')).toBeVisible();
  });

  await test.step('cria uma ronda para daqui a pouco, com três pontos no mapa', async () => {
    await page.getByRole('link', { name: 'Rondas' }).click();
    await page.getByRole('link', { name: 'Nova ronda' }).click();
    await page.getByLabel(/^Título/).fill('Ronda do galpão');
    await page.getByLabel(/^Vigilante/).click();
    await page.getByRole('option', { name: 'Bruno Lima' }).click();
    const clock = (minutes: number) =>
      new Date(Date.now() + minutes * 60_000).toLocaleTimeString('pt-BR', {
        timeZone: zone.id,
        hour: '2-digit',
        minute: '2-digit',
      });
    await page.getByLabel(/^Início/).fill(clock(10));
    await page.getByLabel(/^Fim/).fill(clock(60));
    await page.getByLabel('Horário de').click();
    await page.getByRole('option', { name: zone.label }).click();

    await page.getByRole('button', { name: 'Ir para onde estou' }).click();
    const map = page.getByRole('region', { name: 'Mapa dos pontos da ronda' });
    await expect(map.getByRole('button', { name: 'Zoom in' })).toBeVisible();
    await page.waitForTimeout(1000); // a animação do mapa
    for (const position of [
      { x: 150, y: 120 },
      { x: 420, y: 160 },
    ]) {
      await map.click({ position });
    }
    await page.getByRole('button', { name: 'Adicionar no centro do mapa' }).click();
    for (const [i, name] of ['Portaria', 'Doca', 'Pátio'].entries()) {
      await page
        .getByLabel(`Ponto ${i + 1}`, { exact: true })
        .and(page.locator('input'))
        .fill(name);
    }
    await page.getByRole('button', { name: 'Criar ronda' }).click();
    await expect(page.getByRole('link', { name: 'Ronda do galpão', exact: true })).toBeVisible();
  });

  let yardCode = '';
  await test.step('gera e imprime o QR code dos pontos', async () => {
    await page.getByRole('link', { name: 'QR codes de Ronda do galpão' }).click();
    await page.getByRole('button', { name: 'Gerar QR code de Pátio' }).click();
    await expect(page.getByRole('img', { name: 'QR code de Pátio' })).toBeVisible();
    await page.getByRole('button', { name: 'Gerar os que faltam' }).click();
    await expect(page.getByRole('img', { name: /^QR code de/ })).toHaveCount(3);

    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('button', { name: 'Imprimir' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Relatórios' })).toBeHidden();
    yardCode = await readQrCode(page, 'QR code de Pátio');
    expect(yardCode).toMatch(/^oberon:/);
    await page.emulateMedia({ media: 'screen' });
  });

  await test.step('o vigilante faz a ronda pelo celular, passa por dois pontos e lê o QR code do terceiro', async () => {
    const post = async <T>(method: 'POST' | 'PUT', path: string, token: string, data: object) => {
      const response = await request.fetch(API + path, {
        method,
        data,
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      expect(response.ok(), await response.text()).toBe(true);
      return (await response.json()) as T;
    };
    const { accessToken } = await post<SessionDto>('POST', '/v1/sessions', '', {
      email: 'bruno@alfa.com',
      password: PASSWORD,
      client: 'mobile',
    });
    const agenda = (await (
      await request.get(`${API}/v1/agenda`, {
        headers: { authorization: `Bearer ${accessToken}` },
      })
    ).json()) as AgendaDto;
    const { round, date } = agenda.items[0]!;
    const [gate, dock] = round.checkpoints;
    const execution = `/v1/executions/${crypto.randomUUID()}`;
    const startedAt = Date.now() - 60_000;
    await post('PUT', execution, accessToken, {
      roundId: round.id,
      date,
      startedAt: new Date(startedAt).toISOString(),
    });
    const points = Array.from({ length: 11 }, (_, i) => ({
      recordedAt: new Date(startedAt + i * 5000).toISOString(),
      latitude: gate!.latitude + ((dock!.latitude - gate!.latitude) * i) / 10,
      longitude: gate!.longitude + ((dock!.longitude - gate!.longitude) * i) / 10,
      accuracyMeters: 5,
    }));
    await post('POST', `${execution}/points`, accessToken, { points });

    await post('POST', `${execution}/manual-visits`, accessToken, {
      code: yardCode,
      visitedAt: new Date().toISOString(),
    });

    await page.getByRole('link', { name: 'Hoje' }).click();
    await page.reload();
    await expect(page.getByText('Em andamento')).toBeVisible();
    await expect(page.getByText('Bruno Lima, 3 de 3 pontos visitados')).toBeVisible();

    await post('POST', `${execution}/finish`, accessToken, {
      finishedAt: new Date().toISOString(),
    });
  });

  await test.step('o administrador vê o relatório e o trajeto', async () => {
    await page.getByRole('link', { name: 'Relatórios' }).click();
    await page.getByLabel('Ronda', { exact: true }).click();
    await page.getByRole('option', { name: 'Ronda do galpão' }).click();
    const row = page.getByRole('row').filter({ hasText: '3 de 3 (1 manual)' });
    await expect(row.getByText('Encerrada')).toBeVisible();
    await row.getByRole('link').click();
    await expect(page.getByText('Pátio')).toBeVisible();
    await expect(page.getByText(/^Registro manual às/)).toHaveCount(1);
    await expect(page.locator('.map-pin--manual')).toHaveCount(1);
    await expect(page.locator('.map-pin--visited')).toHaveCount(2);
    await expect(page.locator('path[stroke="#f28c00"]')).toHaveCount(1);
  });

  await test.step('desativar o vigilante tira o acesso dele', async () => {
    await page.getByRole('link', { name: 'Usuários' }).click();
    await page.getByRole('button', { name: 'Desativar Bruno Lima' }).click();
    await page.getByRole('button', { name: 'Desativar', exact: true }).click();
    await expect(page.getByRole('cell', { name: 'Desativado' })).toBeVisible();
    await guardPage.reload();
    await expect(guardPage.getByRole('button', { name: 'Entrar' })).toBeVisible();
  });

  expect(problems).toEqual([]);
});
