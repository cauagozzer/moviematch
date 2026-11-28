import { expect, test, type Page } from '@playwright/test';
import { getVerificationCode } from '../support/mailpit';
import {
  login,
  loginAndGoto,
  newUser,
  PASSWORD,
  register,
  registerAndVerify,
} from '../support/user';

async function typeCode(page: Page, code: string) {
  await page.getByLabel('Dígito 1 de 6').click();
  await page.keyboard.type(code);
}

test('verificação por código confirma a conta e permite login', async ({
  page,
}) => {
  const user = newUser();
  await register(page, user);
  await page.waitForURL('**/register/verify');
  await typeCode(page, await getVerificationCode(user.email));
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Conta confirmada!')).toBeVisible();
  await page.getByRole('link', { name: 'Ir para o login' }).click();
  await expect(page).toHaveURL(/\/$/);
  await login(page, user.email, PASSWORD);
  await expect(page).toHaveURL(/\/matches$/);
});

test('código errado mostra erro e limpa as caixas', async ({ page }) => {
  const user = newUser();
  await register(page, user);
  await page.waitForURL('**/register/verify');
  const real = await getVerificationCode(user.email);
  await typeCode(page, real === '111111' ? '222222' : '111111');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Código inválido ou expirado')).toBeVisible();
  await expect(page.getByLabel('Dígito 1 de 6')).toHaveValue('');
  await expect(page.getByLabel('Dígito 1 de 6')).toBeFocused();
});

test('código incompleto pede os 6 dígitos', async ({ page }) => {
  const user = newUser();
  await register(page, user);
  await page.waitForURL('**/register/verify');
  await typeCode(page, '123');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Digite os 6 dígitos do código.')).toBeVisible();
});

test('/register/verify sem e-mail pendente pede o e-mail', async ({ page }) => {
  await page.goto('/register/verify');
  await expect(page.getByText('Confirme seu e-mail')).toBeVisible();
  await page.getByLabel('E-mail').fill('alguem@test.com');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByLabel('Dígito 1 de 6')).toBeVisible();
  await expect(
    page.locator('strong', { hasText: 'alguem@test.com' }),
  ).toBeVisible();
});

test('"Voltar ao cadastro" leva a /register', async ({ page }) => {
  await page.goto('/register/verify');
  await page.getByRole('link', { name: 'Voltar ao cadastro' }).click();
  await expect(page).toHaveURL(/\/register$/);
});

test('reenviar código mostra aviso e desabilita o botão', async ({ page }) => {
  const user = newUser();
  await register(page, user);
  await page.waitForURL('**/register/verify');
  await page.getByRole('button', { name: 'Reenviar código' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Se o e-mail existir, enviamos um novo código.',
  );
  await expect(
    page.getByRole('button', { name: /Reenviar em/ }),
  ).toBeDisabled();
});

test('link de verificação sem token ou inválido é recusado', async ({
  page,
}) => {
  for (const path of ['/verify-email', '/verify-email?token=abc']) {
    await page.goto(path);
    await expect(page.getByText('Link inválido ou expirado')).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Reenviar e-mail de confirmação' }),
    ).toHaveAttribute('href', '/register/verify');
  }
});

test('logout: cancelar mantém a sessão, confirmar encerra', async ({
  page,
}) => {
  await loginAndGoto(page, newUser(), '/matches');
  await page.getByRole('button', { name: 'Sair' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Deseja sair da sua conta?');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/matches$/);

  await page.getByRole('button', { name: 'Sair' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(
    await page.evaluate(() => localStorage.getItem('moviematch:auth_token')),
  ).toBeNull();
  await page.goto('/matches');
  await expect(page).toHaveURL(/\/$/);
});

test('sessão persiste no reload e / redireciona para /matches', async ({
  page,
}) => {
  await loginAndGoto(page, newUser(), '/matches');
  await page.reload();
  await expect(page).toHaveURL(/\/matches$/);
  await expect(page.getByRole('link', { name: 'Buscar' })).toBeVisible();
  await page.goto('/');
  await expect(page).toHaveURL(/\/matches$/);
});

test('token inválido volta para / após 401', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem('moviematch:auth_token', 'garbage'),
  );
  await page.goto('/history');
  await expect(page).toHaveURL(/\/$/);
});

test('validação do login', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('#login-error')).toHaveText(
    'Preencha o e-mail e a senha.',
  );
  await login(page, 'abc', 'qualquer');
  await expect(page.locator('#login-error')).toHaveText(
    'Informe um e-mail válido.',
  );
  await login(page, `nao-existe-${newUser().username}@test.com`, PASSWORD);
  await expect(page.locator('#login-error')).toHaveText(
    'E-mail ou senha inválidos',
  );
});

test('validação do cadastro', async ({ page }) => {
  await page.goto('/register');
  await page.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(page.getByText('Informe seu e-mail.')).toBeVisible();
  await expect(page.getByText('Informe um username.')).toBeVisible();
  await expect(page.getByText('Crie uma senha.')).toBeVisible();

  await page.getByLabel('E-mail', { exact: true }).fill('abc');
  await page.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(page.getByText('Digite um e-mail válido.')).toBeVisible();

  await page.getByLabel('Username', { exact: true }).fill('ab');
  await page.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(
    page.getByText('O username deve ter de 3 a 30 caracteres.'),
  ).toBeVisible();

  await page.getByLabel('Username', { exact: true }).fill('com espaço!');
  await page.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(page.getByText('Use apenas letras, números e _')).toBeVisible();
});

// Bug conhecido: a API devolve os issues do zod em `{ message: [...] }`, mas o
// RegisterForm só trata `res.data` como array; o usuário não vê o motivo.
test.fixme('senha sem maiúscula mostra o erro da API', async ({ page }) => {
  await register(page, newUser(), 'senha@1234');
  await expect(
    page.getByText('A senha deve conter pelo menos uma letra maiúscula'),
  ).toBeVisible();
});

test('username duplicado é recusado', async ({ page }) => {
  const first = newUser();
  await registerAndVerify(page, first);
  await register(page, { email: newUser().email, username: first.username });
  await expect(page.getByText('Username já em uso.')).toBeVisible();
});

test('links entre login e cadastro', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Cadastre-se' }).click();
  await expect(page).toHaveURL(/\/register$/);
  await page.getByRole('link', { name: /Entrar/ }).click();
  await expect(page).toHaveURL(/\/$/);
});
