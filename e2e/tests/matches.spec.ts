import { expect, test } from '@playwright/test';
import {
  API_URL,
  getToken,
  loginAndGoto,
  newUser,
  seedRating,
} from '../support/user';

test('página de matches carrega após o login', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/matches');
  await expect(
    page.getByRole('heading', { name: 'Seus matches' }),
  ).toBeVisible();
});

test('/matches sem login volta para /', async ({ page }) => {
  await page.goto('/matches');
  await expect(page).toHaveURL(/\/$/);
});

test('menu leva a Buscar e Histórico', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/matches');
  await page.getByRole('link', { name: 'Buscar' }).click();
  await expect(page).toHaveURL(/\/search$/);
  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(
    page.getByRole('heading', { name: 'Histórico de avaliações' }),
  ).toBeVisible();
});

test('GET /affinity encontra quem avaliou os mesmos filmes igual', async ({
  browser,
}) => {
  const a = await (await browser.newContext()).newPage();
  const userA = newUser();
  await loginAndGoto(a, userA, '/matches');
  const b = await (await browser.newContext()).newPage();
  const userB = newUser();
  await loginAndGoto(b, userB, '/matches');

  for (const page of [a, b]) {
    await seedRating(page, 603, 5);
    await seedRating(page, 27205, 4);
  }

  const res = await a.request.get(
    `${API_URL}/affinity?minSharedMovies=2&limit=100`,
    {
      headers: { Authorization: `Bearer ${await getToken(a)}` },
    },
  );
  expect(res.ok()).toBeTruthy();
  const match = (await res.json()).find(
    (m: { username: string }) => m.username === userB.username,
  );
  expect(match).toMatchObject({ sharedMovies: 2, similarity: 1 });
});

test('GET /affinity sem avaliações devolve lista vazia', async ({ page }) => {
  await loginAndGoto(page, newUser(), '/matches');
  const res = await page.request.get(`${API_URL}/affinity`, {
    headers: { Authorization: `Bearer ${await getToken(page)}` },
  });
  expect(await res.json()).toEqual([]);
});

test('GET /affinity sem token é recusado', async ({ request }) => {
  expect((await request.get(`${API_URL}/affinity`)).status()).toBe(401);
});

// A UI de matches ainda não existe (a página é só o título).
test.fixme('matches sem avaliações mostra estado vazio', async () => {});
test.fixme('matches lista usuários com gosto parecido', async () => {});
test.fixme('menu tem link para Matches', async () => {});
