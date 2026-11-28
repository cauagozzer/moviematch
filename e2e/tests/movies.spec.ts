import { expect, test, type Page } from '@playwright/test';
import { mockMovies, type MockMovie } from '../support/movies';
import { loginAndGoto, newUser } from '../support/user';

const MOVIES: MockMovie[] = [
  { id: 603, title: 'The Matrix', year: 1999, posterUrl: null },
  {
    id: 624860,
    title: 'The Matrix Resurrections',
    year: 2021,
    posterUrl: null,
  },
  { id: 27205, title: 'A Origem', year: 2010, posterUrl: null },
];

async function openSearch(page: Page, movies = MOVIES, status?: number) {
  await mockMovies(page, movies, { status });
  await loginAndGoto(page, newUser(), '/search');
}

const searchFor = async (page: Page, term: string) => {
  await page.getByLabel('Buscar filmes').fill(term);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
};

test('estado inicial mostra a dica e nenhum filme', async ({ page }) => {
  await openSearch(page);
  await expect(
    page.getByRole('heading', { name: 'Buscar filmes' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Busque por título ou ator, ou escolha um gênero para começar.',
    ),
  ).toBeVisible();
  await expect(page.locator('.movie-card')).toHaveCount(0);
});

test('busca por título lista os filmes e mostra o filtro ativo', async ({
  page,
}) => {
  await openSearch(page);
  await searchFor(page, 'matrix');
  await expect(
    page.getByRole('heading', { name: '2 filmes com “matrix”' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: /The Matrix Resurrections/ }),
  ).toHaveAttribute('href', '/movies/624860');
  await expect(page.getByText('Filtros ativos:')).toContainText(
    'Filme: "matrix"',
  );
});

test('modo ator troca o placeholder e o filtro ativo', async ({ page }) => {
  await openSearch(page);
  await page.getByRole('button', { name: 'Ator' }).click();
  await expect(page.getByRole('button', { name: 'Ator' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.getByPlaceholder('Digite o nome do ator ou atriz'),
  ).toBeVisible();
  await page.getByLabel('Buscar por ator ou atriz').fill('keanu');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText('Filtros ativos:')).toContainText(
    'Ator: "keanu"',
  );
});

test('gênero busca na hora e é enviado junto com o texto', async ({ page }) => {
  await openSearch(page);
  await page.getByRole('button', { name: 'Drama' }).click();
  await expect(page.getByRole('button', { name: 'Drama' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('Filtros ativos:')).toContainText(
    'Gênero: Drama',
  );
  await expect(page.locator('.movie-card')).toHaveCount(3);

  const request = page.waitForRequest(
    (r) => r.url().includes('/movies?') && r.url().includes('q=matrix'),
  );
  await searchFor(page, 'matrix');
  const url = new URL((await request).url());
  expect(url.searchParams.get('genre')).toBe('Drama');
});

test('sem resultados mostra o estado vazio e permite limpar', async ({
  page,
}) => {
  await openSearch(page);
  await searchFor(page, 'xyzxyz');
  await expect(
    page.getByRole('heading', { name: 'Nenhum filme encontrado' }),
  ).toBeVisible();
  await expect(page.getByText('Não achamos resultados para')).toContainText(
    'xyzxyz',
  );
  await page
    .locator('.empty-state')
    .getByRole('button', { name: 'Limpar busca' })
    .click();
  await expect(page.getByText('Busque por título ou ator')).toBeVisible();
});

test('erro da API mostra a mensagem de falha', async ({ page }) => {
  await openSearch(page, MOVIES, 502);
  await searchFor(page, 'matrix');
  await expect(
    page.getByRole('heading', { name: 'Não foi possível buscar' }),
  ).toBeVisible();
});

test('"Limpar filtros" volta ao estado inicial', async ({ page }) => {
  await openSearch(page);
  await page.getByRole('button', { name: 'Drama' }).click();
  await searchFor(page, 'matrix');
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.getByLabel('Buscar filmes')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Drama' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(page.getByText('Busque por título ou ator')).toBeVisible();
});

test('clicar em um filme abre a página de avaliação', async ({ page }) => {
  await openSearch(page);
  await searchFor(page, 'matrix');
  await page.getByRole('link', { name: /^The Matrix(?! Res)/ }).click();
  await expect(page).toHaveURL(/\/movies\/603$/);
  await expect(
    page.getByRole('heading', { name: 'Sua avaliação' }),
  ).toBeVisible();
});

test('/search sem login volta para /', async ({ page }) => {
  await page.goto('/search');
  await expect(page).toHaveURL(/\/$/);
});
