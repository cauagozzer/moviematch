import { expect, test } from '@playwright/test';
import {
  API_URL,
  getToken,
  loginAndGoto,
  newUser,
  seedRating,
} from '../support/user';

const star = (page: import('@playwright/test').Page, n: number) =>
  page.locator('label.star', {
    hasText: `${n} ${n === 1 ? 'estrela' : 'estrelas'}`,
  });

test('avaliar um filme salva a nota e trava o formulário', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/movies/603');
  await expect(
    page.getByRole('heading', { name: 'Sua avaliação' }),
  ).toBeVisible();
  const submit = page.getByRole('button', { name: 'Enviar avaliação' });
  await expect(submit).toBeDisabled();
  await expect(
    page.getByText('Escolha uma nota para liberar o botão.'),
  ).toBeVisible();

  await star(page, 4).click();
  await expect(page.getByText('Muito bom')).toBeVisible();
  await submit.click();

  await expect(page.getByRole('status')).toContainText('Avaliação salva!');
  await expect(page.getByText(/✓ Avaliado em/)).toBeVisible();
  await expect(submit).toHaveCount(0);
  await expect(page.getByRole('radio', { name: '4 estrelas' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '4 estrelas' })).toBeDisabled();
});

test('a avaliação persiste após recarregar', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/movies/603');
  await star(page, 4).click();
  await page.getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.getByText(/✓ Avaliado em/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/✓ Avaliado em/)).toBeVisible();
  await expect(page.getByRole('radio', { name: '4 estrelas' })).toBeChecked();
  await expect(
    page.getByRole('button', { name: 'Enviar avaliação' }),
  ).toHaveCount(0);
});

test('o toast pode ser fechado', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/movies/603');
  await star(page, 5).click();
  await page.getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar mensagem' }).click();
  await expect(page.getByRole('status')).toHaveCount(0, { timeout: 1000 });
});

const ratingUrl = (url: URL) => url.pathname === '/movies/603/rating';

test('falha ao salvar permite tentar novamente', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/movies/603');
  const fail = (route: import('@playwright/test').Route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 500, json: { message: 'erro' } })
      : route.continue();
  await page.route(ratingUrl, fail);

  await star(page, 3).click();
  await page.getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.locator('.rating-toast.error')).toContainText(
    'Não foi possível salvar',
  );
  const retry = page.getByRole('button', { name: 'Tentar novamente' });
  await expect(retry).toBeVisible();

  await page.unroute(ratingUrl, fail);
  await retry.click();
  await expect(page.getByText(/✓ Avaliado em/)).toBeVisible();
});

test('falha ao carregar a avaliação mostra erro e permite tentar de novo', async ({
  page,
}) => {
  await loginAndGoto(page, newUser(), '/movies/603');
  const broken = (route: import('@playwright/test').Route) =>
    route.fulfill({ status: 500, json: { message: 'erro' } });
  await page.route(ratingUrl, broken);
  await page.reload();
  await expect(page.locator('.rating-error')).toHaveText(
    'Não foi possível carregar sua avaliação.',
  );
  await page.unroute(ratingUrl, broken);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(
    page.getByRole('button', { name: 'Enviar avaliação' }),
  ).toBeVisible();
  await expect(page.locator('.rating-error')).toHaveCount(0);
});

test('histórico vazio convida a explorar filmes', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/history');
  await expect(
    page.getByText('Você ainda não avaliou nenhum filme.'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Explorar filmes' }),
  ).toHaveAttribute('href', '/search');
});

test('histórico lista as avaliações da mais recente para a mais antiga', async ({
  page,
}) => {
  await loginAndGoto(page, newUser(), '/matches');
  await seedRating(page, 603, 5);
  await seedRating(page, 27205, 3);
  await page.goto('/history');

  const items = page.locator('li.history-item');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0).getByRole('link')).toHaveAttribute(
    'href',
    '/movies/27205',
  );
  await expect(
    items.nth(0).getByRole('radiogroup', { name: 'Nota 3 de 5' }),
  ).toBeVisible();
  await expect(items.nth(1).getByRole('link')).toHaveAttribute(
    'href',
    '/movies/603',
  );
  // TMDB indisponível (token dummy): o título cai no fallback.
  await expect(items.nth(0)).toContainText('Filme #27205');
  await expect(items.nth(1)).toContainText('Filme #603');

  // Reavaliar o mais antigo (via API) o move para o topo.
  await seedRating(page, 603, 4);
  await page.reload();
  await expect(items.nth(0).getByRole('link')).toHaveAttribute(
    'href',
    '/movies/603',
  );
  await expect(
    items.nth(0).getByRole('radiogroup', { name: 'Nota 4 de 5' }),
  ).toBeVisible();

  await items.nth(0).getByRole('link').click();
  await expect(page).toHaveURL(/\/movies\/603$/);
  await expect(page.getByText(/✓ Avaliado em/)).toBeVisible();
});

test('o histórico de um usuário não aparece para outro', async ({
  browser,
}) => {
  const a = await (await browser.newContext()).newPage();
  await loginAndGoto(a, newUser(), '/matches');
  await seedRating(a, 603, 5);

  const b = await (await browser.newContext()).newPage();
  await loginAndGoto(b, newUser(), '/history');
  await expect(
    b.getByText('Você ainda não avaliou nenhum filme.'),
  ).toBeVisible();
});

test('rotas de avaliação exigem login', async ({ page, request }) => {
  for (const path of ['/history', '/movies/603']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
  }
  const res = await request.put(`${API_URL}/movies/603/rating`, {
    data: { value: 4 },
  });
  expect(res.status()).toBe(401);
});

test('a API recusa notas fora de 1 a 5', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/matches');
  const headers = { Authorization: `Bearer ${await getToken(page)}` };
  for (const value of [0, 6]) {
    const res = await page.request.put(`${API_URL}/movies/603/rating`, {
      headers,
      data: { value },
    });
    expect(res.status()).toBe(400);
  }
});
