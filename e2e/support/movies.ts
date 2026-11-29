import type { Page } from '@playwright/test';
import { API_URL } from './user';

export type MockMovie = {
  id: number;
  title: string;
  year: number | null;
  posterUrl: string | null;
};

// Mocka GET {api}/movies no browser. Predicado (não glob) para não pegar a navegação para /movies/:id do www.
export async function mockMovies(
  page: Page,
  movies: MockMovie[],
  opts: { status?: number } = {},
) {
  await page.route(
    (url) => url.host === new URL(API_URL).host && url.pathname === '/movies',
    (route) => {
      if (opts.status)
        return route.fulfill({
          status: opts.status,
          json: { message: 'erro' },
        });
      const q = new URL(route.request().url()).searchParams
        .get('q')
        ?.toLowerCase();
      const result = q
        ? movies.filter((m) => m.title.toLowerCase().includes(q))
        : movies;
      return route.fulfill({ json: result });
    },
  );
}
