import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildCharacter } from './build.ts';
import { Workspace } from './character.ts';
import { createFromTemplate, importCharacter, templates, unpackFrames, type Template } from './create.ts';
import { StudioError, messageOf } from './errors.ts';
import { defaultCodexHome, installPet } from './install.ts';
import { runOfficialChecks } from './official.ts';
import type { Report } from './report.ts';
import { describeErrors, inspectPet, packCharacter, readPet, summarizeAll } from './studio.ts';
import { validatePet } from './validate.ts';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const workspace = new Workspace(process.env.DOT_PETS_ROOT ?? projectRoot);

const HELP = `Dot Pets Studio

사용법: npm run pet <명령> <id> [-- 옵션]

  list                        캐릭터 목록과 상태
  new <id>                    템플릿으로 새 캐릭터 만들기
      --template draw|frames  코드로 그리기(기본값) 또는 프레임 가져오기
      --name, --description   표시할 이름과 설명
  import <id> --from <경로>   ZIP, 펫 폴더, 프레임 폴더, 시트 파일 가져오기
      --name, --description   표시할 이름과 설명
      --pixel-scale <배수>    작은 도트 프레임을 키울 배수(1, 2, 4, 8, 16)
  build <id...> | --all       시트와 pet.json 만들기
  validate <id>               빌드한 결과물 검사 (--zip: ZIP 검사, --json: JSON 출력)
  pack <id>                   검사를 통과하면 dist/<id>-v3.zip 만들기
  release <id>                build, validate, pack을 차례로 실행
  official <id>               공식 hatch-pet 도구로 확인 (--json: JSON 출력)
  unpack <id> --out <폴더>    빌드한 시트를 프레임별 PNG로 나누기
  install <id>                ZIP의 펫을 설치 (기본: \${CODEX_HOME:-$HOME/.codex}/pets/<id>/)
      --codex-home <폴더>     다른 폴더에 설치
      --as <새 id>            다른 id로 설치
`;

const config = {
  allowPositionals: true,
  options: {
    all: { type: 'boolean' },
    as: { type: 'string' },
    'codex-home': { type: 'string' },
    description: { type: 'string' },
    from: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
    json: { type: 'boolean' },
    name: { type: 'string' },
    out: { type: 'string' },
    'pixel-scale': { type: 'string' },
    template: { type: 'string' },
    zip: { type: 'boolean' },
  },
} as const;

type Options = ReturnType<typeof parseArgs<typeof config>>['values'];
let values: Options = {};

/**
 * `npm run pet install x --codex-home y`처럼 `--` 없이 부르면 npm이 옵션을 가져가 버린다.
 * 모른 채 진행하면 엉뚱한 곳에 설치할 수 있어, npm이 남긴 환경 변수로 알아채고 멈춘다.
 */
function rejectSwallowedOptions(command: string | undefined, id: string | undefined): void {
  if (process.env.npm_lifecycle_event !== 'pet') return;
  const taken = (name: string) => !(name in values) && Boolean(process.env[`npm_config_${name.replaceAll('-', '_')}`]);
  // json과 all은 npm에도 있는 설정이라 .npmrc에 적혀 있을 수 있다. json은 출력 모양만 바꾸므로 받아들인다.
  if (taken('json')) values = { ...values, json: true };
  const swallowed = Object.keys(config.options).some((name) =>
    name === 'all' ? taken(name) && command === 'build' && !id : name !== 'json' && taken(name),
  );
  if (swallowed) throw new StudioError(`npm이 옵션을 가져가 전달되지 않았습니다. ${DASH_HINT}`);
}

const DASH_HINT = '옵션을 쓸 때는 명령 앞에 --를 넣어 주세요. 예: npm run pet -- validate ttoki --zip';

const show = (file: string) => {
  const relative = path.relative(process.cwd(), file);
  return relative.startsWith('..') ? file : relative;
};

function required(value: string | undefined, message: string): string {
  if (!value) throw new StudioError(message);
  return value;
}

function printReport(title: string, report: Report): void {
  const errors = report.issues.filter((issue) => issue.severity === 'error');
  const warnings = report.issues.filter((issue) => issue.severity === 'warning');
  console.log(`${title}: ${report.ok ? '통과' : '실패'} (오류 ${errors.length}개, 확인할 점 ${warnings.length}개)`);
  for (const issue of errors) console.log(`  [오류] ${issue.message}`);
  for (const issue of warnings) console.log(`  [확인] ${issue.message}`);
}

/** 예상한 오류는 이유만, 뜻밖의 오류는 원인을 찾을 수 있게 스택까지 보여 준다. */
function explain(error: unknown): string {
  if (error instanceof StudioError) return error.message;
  if (error instanceof Error && 'code' in error && String(error.code).startsWith('ERR_PARSE_ARGS')) {
    return `${error.message}\n\n${HELP}`;
  }
  return (error instanceof Error && error.stack) || messageOf(error);
}

async function build(id: string): Promise<void> {
  const character = await workspace.load(id);
  await buildCharacter(workspace, character);
  console.log(`빌드했습니다: ${show(workspace.versionDir(id, character.config.specVersion))}`);
}

async function validate(id: string): Promise<boolean> {
  const report = await inspectPet(workspace, id, values.zip ? 'zip' : 'build');
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else printReport(`자체 검사(${id}, ${values.zip ? 'ZIP' : '빌드본'})`, report);
  return report.ok;
}

async function pack(id: string): Promise<void> {
  const result = await packCharacter(workspace, id);
  console.log(`ZIP을 만들었습니다: ${show(result.path)} (${(result.bytes / 1024).toFixed(1)}KB)`);
}

async function official(id: string): Promise<boolean> {
  const report = await runOfficialChecks(await readPet(workspace, id, values.zip ? 'zip' : 'build'));
  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (!report.available) {
    console.log(`공식 도구 확인을 건너뛰었습니다: ${report.reason}\n자체 검사와 미리보기는 그대로 쓸 수 있습니다.`);
  } else {
    console.log(`공식 도구: ${report.skillDir}\nPython: ${report.python}`);
    const labels = { passed: '통과', failed: '실패', skipped: '건너뜀' };
    for (const check of report.checks) {
      console.log(`  [${labels[check.status]}] ${check.name}: ${check.detail}`);
      for (const warning of check.warnings) console.log(`      ${warning}`);
    }
  }
  return report.checks.every((check) => check.status !== 'failed');
}

async function install(id: string): Promise<void> {
  const { config } = await workspace.load(id);
  const pet = await readPet(workspace, id, 'zip');
  const [summary] = (await summarizeAll(workspace)).filter((item) => item.id === id);
  // 기존 펫을 덮어쓰지 않으므로, 이전 내용을 잘못 설치하면 사용자가 직접 지워야 한다.
  const outdated = summary?.build && (summary.build.stale ?? (summary.zip?.matchesBuild ? null : 'ZIP이 지금 빌드와 다른 이전 내용입니다.'));
  if (outdated) throw new StudioError(`${outdated} 설치하기 전에 다시 내보내 주세요: npm run pet release ${id}`);
  const report = await validatePet(pet, config.specVersion, id);
  if (!report.ok) throw new StudioError(`ZIP이 검사를 통과하지 못해 설치하지 않았습니다.\n${describeErrors(report)}`);
  const home = values['codex-home'] ? path.resolve(values['codex-home']) : defaultCodexHome();
  const destination = await installPet(pet, home, values.as);
  console.log(`설치했습니다: ${destination}\n앱의 Settings > Pets에서 Refresh를 누르고 고르면 됩니다.`);
}

async function main(): Promise<boolean> {
  const parsed = parseArgs(config);
  values = parsed.values;
  const [command, id, ...rest] = parsed.positionals;
  rejectSwallowedOptions(command, id);
  if (rest.length > 0 && command !== 'build') {
    throw new StudioError(`알 수 없는 값이 있습니다: ${rest.join(', ')}. ${DASH_HINT}`);
  }
  if (values.help || !command) {
    console.log(HELP);
    return true;
  }
  const need = () => required(id, `캐릭터 id를 적어 주세요. 예: npm run pet ${command} ttoki`);
  const labels = { displayName: values.name, description: values.description };
  switch (command) {
    case 'list':
      for (const item of await summarizeAll(workspace)) {
        const state = item.problem ?? (item.build ? (item.build.stale ? '다시 빌드 필요' : '빌드됨') : '빌드 전');
        console.log(`${item.id}\t${item.displayName}\t${item.sourceLabel}\t${state}${item.zip ? (item.build && !item.zip.matchesBuild ? '\t이전 ZIP' : '\tZIP 있음') : ''}`);
      }
      return true;
    case 'new': {
      const template = (values.template ?? 'draw') as Template;
      if (!templates.includes(template)) throw new StudioError(`템플릿은 ${templates.join(', ')} 가운데 하나입니다.`);
      const dir = await createFromTemplate(workspace, path.join(projectRoot, 'templates'), need(), template, labels);
      console.log(`캐릭터를 만들었습니다: ${show(dir)}`);
      return true;
    }
    case 'import': {
      const from = required(values.from, '--from에 가져올 파일이나 폴더를 적어 주세요.');
      const scale = values['pixel-scale'] === undefined ? {} : { pixelScale: Number(values['pixel-scale']) };
      const dir = await importCharacter(workspace, need(), from, { ...labels, ...scale });
      console.log(`캐릭터로 가져왔습니다: ${show(dir)}`);
      return true;
    }
    case 'build': {
      const ids = values.all ? await workspace.listIds() : [need(), ...rest];
      if (ids.length === 0) throw new StudioError('빌드할 캐릭터가 없습니다.');
      // 한 캐릭터가 잘못돼도 나머지는 빌드한다.
      let ok = true;
      for (const item of ids) {
        try {
          await build(item);
        } catch (error) {
          ok = false;
          console.error(ids.length > 1 ? `${item}: ${explain(error)}` : explain(error));
        }
      }
      return ok;
    }
    case 'validate':
      return validate(need());
    case 'pack':
      await pack(need());
      return true;
    case 'release':
      await build(need());
      if (!(await validate(need()))) return false;
      await pack(need());
      return true;
    case 'official':
      return official(need());
    case 'unpack': {
      const out = required(values.out, '--out에 저장할 폴더를 적어 주세요.');
      const count = await unpackFrames(workspace, await workspace.load(need()), out);
      console.log(`프레임 ${count}개를 저장했습니다: ${show(path.resolve(out))}`);
      return true;
    }
    case 'install':
      await install(need());
      return true;
    default:
      throw new StudioError(`모르는 명령입니다: ${command}\n\n${HELP}`);
  }
}

try {
  if (!(await main())) process.exitCode = 1;
} catch (error) {
  console.error(explain(error));
  process.exitCode = 1;
}
