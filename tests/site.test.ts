import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type { Browser, Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';
import { looksOf, looksSame } from '../src/maker/looks.ts';
import { DEFAULT_RECIPE, fromHash, toHash, type PetRecipe } from '../src/maker/recipe.ts';
import { v3 } from '../src/spec/index.ts';
import { launchChrome, projectRoot } from './helpers.ts';

let server: ViteDevServer;
let browser: Browser | null = null;
let url = '';

before(async () => {
  browser = await launchChrome();
  if (!browser) return;
  server = await createServer({ configFile: path.join(projectRoot, 'vite.site.config.ts'), server: { port: 0, strictPort: false }, logLevel: 'error' });
  await server.listen();
  url = server.resolvedUrls!.local[0]!;
});

after(async () => {
  await browser?.close();
  await server?.close();
});

const focused = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim());

function screen(name: string, run: (page: Page) => Promise<void>, options: Parameters<Browser['newContext']>[0] = {}): void {
  test(name, async (t) => {
    if (!browser) {
      t.skip('Google Chrome이 없습니다.');
      return;
    }
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
    try {
      const page = await context.newPage();
      await page.goto(url);
      await run(page);
    } finally {
      await context.close();
    }
  });
}

screen('상황 단추마다 이름에 맞는 동작을 보여 준다', async (page) => {
  const shown = new Map<string, string>();
  for (const button of await page.getByRole('group', { name: '상황' }).getByRole('button').all()) {
    // 마우스로 누르면 쉬는 동안 시선이 포인터를 따라가므로 키보드로 누른다.
    await button.press('Enter');
    const cell = await page.getByTestId('pet').getAttribute('data-cell');
    shown.set(cell!.split('/')[0]!, await button.innerText());
  }
  const states = v3.actions.filter(({ kind }) => kind === 'state').map(({ id }) => id as string);
  assert.deepEqual([...shown.keys()].sort(), states.sort());
  assert.match(shown.get('jumping')!, /포인터/, '앱에서는 포인터를 올렸을 때 나온다');
  assert.match(shown.get('waiting')!, /기다릴/);
  assert.match(shown.get('failed')!, /막혔/);
});

/** 펫을 내려받아 넣는 방법을 알리는 창을 연다. */
async function openInstall(page: Page, press: 'click' | 'tap' = 'click') {
  const opener = page.getByRole('button', { name: '내 펫 내려받기' });
  const [download] = await Promise.all([page.waitForEvent('download'), opener[press]()]);
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  return { dialog, download };
}

screen('창을 어떻게 닫아도 초점이 창을 연 단추로 돌아간다', async (page) => {
  const ways = [
    () => page.keyboard.press('Escape'),
    () => page.getByRole('dialog').getByRole('button', { name: '닫기' }).click(),
    () => page.mouse.click(990, 740),
  ];
  for (const close of ways) {
    const { dialog, download } = await openInstall(page);
    assert.match(download.suggestedFilename(), /^cat-[a-z0-9]{7}\.zip$/);
    await close();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await focused(page), '내 펫 내려받기');
  }
});

for (const [system, label, userAgent] of [
  ['Mac', '직접 넣기(Mac)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'],
  ['Windows', '직접 넣기(Windows, 시험 중)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'],
  ['휴대폰', '직접 넣기(Mac)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'],
] as const) {
  screen(`${system}에서 열면 직접 넣는 방법을 먼저 보여 준다`, async (page) => {
    const { dialog } = await openInstall(page);
    const ways = dialog.getByRole('group', { name: '넣는 방법' });
    assert.equal(await ways.getByRole('button', { pressed: true }).innerText(), label);
    assert.match(await ways.getByRole('button').last().innerText(), /^앱에 부탁하기/);
  }, { userAgent });
}

screen('터치로 창 바깥을 눌러도 뒤에 있는 단추는 눌리지 않는다', async (page) => {
  const { x, y, width, height } = (await page.getByRole('button', { name: '내 펫 내려받기' }).boundingBox())!;
  const { dialog } = await openInstall(page, 'tap');
  let again = false;
  page.on('download', () => (again = true));
  await page.touchscreen.tap(x + width - 10, y + height / 2);
  await dialog.waitFor({ state: 'detached' });
  // 뒤의 단추가 눌렸다면 펫을 다시 만들어 내려받는다.
  await page.waitForTimeout(2500);
  assert.deepEqual([again, await dialog.count()], [false, 0]);
}, { hasTouch: true });

/** 화면의 펫은 주소에도 남는다. */
const now = async (page: Page) => fromHash(await page.evaluate(() => window.location.hash))!;
/** 선택지는 화면이 한가할 때 다시 그리므로 눌린 단추가 바뀔 때까지 기다린다. */
const chosen = (page: Page, name: string) => page.getByRole('button', { name, exact: true, pressed: true }).waitFor();
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const noticeOf = (page: Page) => page.getByRole('status').innerText();
const lookOf = (species: PetRecipe['species'], name: string) => looksOf(DEFAULT_RECIPE, species).find(({ label }) => label === name)!.recipe;
/** 안내에 적힌 모습이 지금 펫과 같은지 */
async function matchesNotice(page: Page): Promise<void> {
  const text = await noticeOf(page);
  const pet = await now(page);
  const look = looksOf(pet, pet.species).find(({ label }) => text.startsWith(`${label} 모습으로 바꿨어요`));
  assert.ok(look && looksSame(look.recipe, pet), text);
}

screen('동물을 바꾸면 바뀐 모습을 알려 주고 되돌릴 수 있다', async (page) => {
  const nameBox = page.getByRole('textbox', { name: '이름' });
  await press(page, '강아지');
  await chosen(page, '강아지');
  await matchesNotice(page);
  assert.equal((await now(page)).species, 'dog');
  assert.equal(await nameBox.inputValue(), '치즈');
  // 이미 고른 동물을 다시 눌러도 그대로다.
  await press(page, '강아지');
  await matchesNotice(page);
  // 이름은 되돌려도 남고, 안내는 사라진다.
  await nameBox.fill('나비');
  await matchesNotice(page);
  await press(page, '되돌리기');
  await chosen(page, '고양이');
  assert.equal(await noticeOf(page), '');
  assert.deepEqual(await now(page), { ...DEFAULT_RECIPE, name: '나비' });
  // 되돌릴 것이 없어 단추가 사라져도 초점을 잃지 않는다.
  assert.equal(await page.getByRole('button', { name: '되돌리기' }).count(), 0);
  assert.equal(await focused(page), '아무거나 골라 보기');
});

screen('아무거나 고르면 바뀐 모습을 알려 주고, 소품이 바뀌었을 때만 소품도 알린다', async (page) => {
  let before: PetRecipe = DEFAULT_RECIPE;
  for (let i = 0; i < 12; i += 1) {
    await press(page, '아무거나 골라 보기');
    await matchesNotice(page);
    const pet = await now(page);
    assert.equal(pet.species, 'cat');
    const swapped = pet.accessory !== before.accessory || (pet.accessory !== 'none' && pet.accessoryColor !== before.accessoryColor);
    assert.equal((await noticeOf(page)).includes('소품도 바꿨어요'), swapped);
    before = pet;
  }
  // 직접 고치면 안내에 적힌 모습이 아닐 수 있으므로 안내를 지운다.
  await press(page, '몸');
  await page.getByRole('button', { name: /날씬|통통/, pressed: false }).first().click();
  assert.equal(await noticeOf(page), '');
});

screen('목록에서 닮은 모습을 고르면 이름과 소품은 두고 갈아입는다', async (page) => {
  const list = page.getByRole('group', { name: /가장 닮은 모습/ });
  const labels = () => list.getByRole('button').allInnerTexts();
  const undo = page.getByRole('button', { name: '되돌리기' });
  const drawingOf = (name: string) => list.getByRole('button', { name, exact: true }).locator('canvas').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  assert.deepEqual(await labels(), looksOf(DEFAULT_RECIPE, 'cat').map(({ label }) => label));
  await chosen(page, '치즈 태비');
  // 이미 입은 모습을 다시 눌러도 되돌릴 것이 생기지 않는다.
  await press(page, '치즈 태비');
  assert.equal(await undo.count(), 0);

  await page.getByRole('textbox', { name: '이름' }).fill('나비');
  const bare = await drawingOf('턱시도');
  await press(page, '소품');
  await press(page, '안경');
  await press(page, '소품 색: 노란색');
  await press(page, '동물');
  await chosen(page, '치즈 태비');
  assert.notEqual(await drawingOf('턱시도'), bare, '목록의 그림도 지금 소품을 입는다');
  await press(page, '턱시도');
  await chosen(page, '턱시도');
  await matchesNotice(page);
  assert.equal(await list.getByRole('button', { pressed: true }).count(), 1);
  const mine = { name: '나비', accessory: 'glasses', accessoryColor: '#f2c22e' } as const;
  assert.deepEqual(await now(page), { ...lookOf('cat', '턱시도'), ...mine });

  await press(page, '토끼');
  await list.getByRole('button', { name: '하바나' }).waitFor();
  assert.deepEqual(await labels(), looksOf(DEFAULT_RECIPE, 'rabbit').map(({ label }) => label));
});

screen('여러 번 바꿔도 처음 모습까지 한 단계씩 되돌린다', async (page) => {
  const steps: PetRecipe[] = [DEFAULT_RECIPE];
  const step = async (act: () => Promise<void>) => {
    await act();
    steps.push(await now(page));
  };
  await step(() => press(page, '턱시도'));
  await step(() => press(page, '샴'));
  await press(page, '눈과 코');
  await step(() => press(page, '까망'));
  await press(page, '털');
  // 색을 끄는 동안에는 값이 잇따라 바뀌지만 한 번에 되돌린다.
  await step(async () => {
    const picker = page.getByLabel('털색 직접 고르기');
    for (const color of ['#112233', '#223344', '#334455']) await picker.fill(color);
  });
  await step(() => press(page, '털색: 흰색'));
  assert.equal(new Set(steps.map((pet) => JSON.stringify(pet))).size, 6);
  for (const pet of steps.slice(0, -1).reverse()) {
    await press(page, '되돌리기');
    assert.deepEqual(await now(page), pet);
  }
  assert.equal(await page.getByRole('button', { name: '되돌리기' }).count(), 0);
});

for (const [device, viewport] of [['휴대폰', { width: 390, height: 844 }], ['낮은 화면', { width: 1366, height: 650 }]] as const) {
  screen(`${device}에서 목록 아래쪽을 골라도 되돌리기가 보인다`, async (page) => {
    await press(page, '페르시안');
    await chosen(page, '페르시안');
    const seen = (name: string) =>
      page.getByRole('button', { name, exact: true }).evaluate((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      });
    assert.deepEqual([await seen('되돌리기'), await seen('페르시안')], [true, true]);
  }, { viewport });
}

screen('휴대폰에서 안내가 두 줄이어도 펫을 가리지 않는다', async (page) => {
  await press(page, '토끼');
  await matchesNotice(page);
  const bar = (await page.locator('.change').boundingBox())!;
  const pet = (await page.getByTestId('pet').boundingBox())!;
  assert.ok(bar.height > 50 && bar.y + bar.height <= pet.y + 1, JSON.stringify({ bar, pet }));
}, { viewport: { width: 390, height: 844 } });

screen('긴 목록을 내린 뒤 다른 탭을 열어도 처음부터 보인다', async (page) => {
  const rows = page.locator('.rows');
  await rows.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  assert.ok((await rows.evaluate((element) => element.scrollTop)) > 100);
  await press(page, '털');
  assert.equal(await rows.evaluate((element) => element.scrollTop), 0);
});

screen('주소에 담긴 펫으로 시작한다', async (page) => {
  const pet: PetRecipe = { ...lookOf('rabbit', '하바나'), name: '콩이', accessory: 'scarf' };
  await page.goto('about:blank');
  await page.goto(`${url}${toHash(pet)}`);
  await chosen(page, '하바나');
  assert.equal(await page.getByRole('textbox', { name: '이름' }).inputValue(), '콩이');
  assert.deepEqual(await now(page), pet);
});

screen('열어 둔 채로 다른 펫의 주소를 넣으면 그 펫으로 바뀐다', async (page) => {
  const pet: PetRecipe = { ...lookOf('rabbit', '하바나'), name: '콩이' };
  const nameBox = page.getByRole('textbox', { name: '이름' });
  await press(page, '턱시도');
  await chosen(page, '턱시도');
  const mine = await now(page);
  // 앞의 글자만 같은 주소라 브라우저가 페이지를 다시 열지 않는다.
  await page.evaluate((hash) => (window.location.hash = hash), toHash(pet));
  await chosen(page, '하바나');
  assert.equal(await nameBox.inputValue(), '콩이');
  assert.deepEqual(await now(page), pet);
  assert.equal(await page.getByRole('button', { name: '되돌리기' }).count(), 0);
  // 뒤로 가면 만들던 펫이 돌아온다.
  await page.goBack();
  await chosen(page, '턱시도');
  assert.equal(await nameBox.inputValue(), '치즈');
  // 이름이 있는 펫을 열면 이름을 적어 달라는 말이 남지 않는다.
  await nameBox.fill('');
  await press(page, '내 펫 내려받기');
  await page.getByText('펫의 이름을 적어 주세요.').waitFor();
  await page.evaluate((hash) => (window.location.hash = hash), toHash(pet));
  await page.getByText('펫의 이름을 적어 주세요.').waitFor({ state: 'detached' });
  await page.evaluate((hash) => (window.location.hash = hash), toHash(mine));
  await chosen(page, '턱시도');
  // 읽을 수 없는 주소는 지금 펫의 주소로 되돌려, 새로 고쳐도 펫이 남게 한다.
  await page.evaluate(() => (window.location.hash = '#pet=%'));
  await page.waitForFunction((hash) => window.location.hash === hash, toHash(mine));
});

screen('내려받을 파일을 만드는 동안 고친 것이 남는다', async (page) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/*.wasm', async (route) => {
    await held;
    await route.continue();
  });
  const downloaded = page.waitForEvent('download');
  await press(page, '내 펫 내려받기');
  await page.getByRole('button', { name: '만드는 중이에요' }).waitFor();
  await press(page, '턱시도');
  await page.getByRole('textbox', { name: '이름' }).fill('나비');
  const mine = await now(page);
  release();
  await downloaded;
  await page.getByRole('dialog', { name: '치즈, 앱에 데려가기' }).waitFor();
  assert.deepEqual(await now(page), mine);
});

screen('내려받으면 이름 칸과 주소의 이름도 파일에 든 이름과 같아진다', async (page) => {
  const nameBox = page.getByRole('textbox', { name: '이름' });
  await nameBox.fill('  나비   공주 ');
  const downloaded = page.waitForEvent('download');
  await press(page, '내 펫 내려받기');
  await downloaded;
  await page.getByRole('dialog', { name: '나비 공주, 앱에 데려가기' }).waitFor();
  assert.equal(await nameBox.inputValue(), '나비 공주');
  assert.equal((await now(page)).name, '나비 공주');
});
