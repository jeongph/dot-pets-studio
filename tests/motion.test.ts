import assert from 'node:assert/strict';
import { test } from 'node:test';
import { v3 } from '../src/spec/index.ts';
import { angleFromVector, gazeFromPointer, nextHeading, sectorFromAngle } from '../src/spec/motion.ts';

const vector = (degrees: number, length = 100): [number, number] => {
  const radians = (degrees * Math.PI) / 180;
  return [Math.sin(radians) * length, -Math.cos(radians) * length];
};

test('각도는 위가 0도이고 시계 방향으로 커진다', () => {
  assert.equal(angleFromVector(0, -1), 0);
  assert.equal(angleFromVector(1, 0), 90);
  assert.equal(angleFromVector(0, 1), 180);
  assert.equal(angleFromVector(-1, 0), 270);
});

test('시선 16방향의 중심과 경계', () => {
  for (let index = 0; index < 16; index += 1) {
    const center = index * 22.5;
    assert.equal(sectorFromAngle(center, 16), index);
    assert.equal(sectorFromAngle(center + 11.249, 16), index, `${center}도 칸의 끝 직전`);
    assert.equal(sectorFromAngle(center + 11.25, 16), (index + 1) % 16, `${center}도 칸을 넘는 경계`);
    assert.equal(sectorFromAngle(center - 11.25, 16), index, `${center}도 칸의 시작 경계`);
    assert.deepEqual(gazeFromPointer(...vector(center), 10), { kind: 'direction', index });
  }
});

test('337.5도 다음은 0도로 이어진다', () => {
  assert.equal(sectorFromAngle(348.749, 16), 15);
  assert.equal(sectorFromAngle(348.75, 16), 0);
  assert.equal(sectorFromAngle(359.999, 16), 0);
  assert.equal(sectorFromAngle(360, 16), 0);
  assert.equal(sectorFromAngle(-22.5, 16), 15);
});

test('중심 근처에서는 중립이고 반지름을 넘으면 방향을 본다', () => {
  assert.deepEqual(gazeFromPointer(0, 0, 0), { kind: 'neutral' });
  assert.deepEqual(gazeFromPointer(30, 0, 30), { kind: 'neutral' });
  assert.deepEqual(gazeFromPointer(30.01, 0, 30), { kind: 'direction', index: 4 });
  assert.deepEqual(gazeFromPointer(0, -30.01, 30), { kind: 'direction', index: 0 });
});

test('드래그 8방향이 규격의 이동 동작과 이어진다', () => {
  const expected = ['up', 'up-right', 'running-right', 'down-right', 'down', 'down-left', 'running-left', 'up-left'];
  expected.forEach((action, i) => {
    const heading = nextHeading(...vector(i * 45), null);
    assert.equal(heading, i * 45);
    assert.equal(v3.headings.get(heading!), action);
  });
});

test('드래그 8방향의 경계', () => {
  for (let i = 0; i < 8; i += 1) {
    assert.equal(nextHeading(...vector(i * 45 + 22.4), null), i * 45);
    assert.equal(nextHeading(...vector(i * 45 + 22.6), null), ((i + 1) % 8) * 45);
  }
});

test('4px보다 적게 움직이면 방향을 새로 정하지 않는다', () => {
  assert.equal(nextHeading(3.9, 3.9, null), null);
  assert.equal(nextHeading(-3.9, 0, 90), 90);
  assert.equal(nextHeading(4, 0, null), 90);
  assert.equal(nextHeading(0, -4, 180), 0);
});

test('지금 방향에서 25도까지는 유지하고 넘으면 바꾼다', () => {
  assert.equal(nextHeading(...vector(114.9), 90), 90);
  assert.equal(nextHeading(...vector(115.1), 90), 135);
  assert.equal(nextHeading(...vector(335.1), 0), 0, '0도를 가로질러도 가까운 쪽으로 잰다');
  assert.equal(nextHeading(...vector(334.9), 0), 315);
});
