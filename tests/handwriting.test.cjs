// Run offline with node --test tests/handwriting.test.cjs.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');
const source = name => readFileSync(join(__dirname, '../src', name), 'utf8');
const html = source('app.template.html');
const strokes = JSON.parse(html.match(/^const STROKES = (.*);$/m)[1]);
const pointCount = Number(html.match(/const N_PTS=(\d+);/)[1]);
const resampler = html.match(/^function resample\(pts,n\)\{[\s\S]*?^\}/m)[0];
const models = new Map();
const {resample, compareStrokes} = vm.runInThisContext(
  '((tplPts,t,tn,N_PTS,S)=>{\n"use strict";\n' + resampler + '\n' + source('handwriting.js') +
  '\nreturn {resample,compareStrokes};})'
)(ch => models.get(ch), (key, args) => ({key, ...args}), (_, n) => n, pointCount, {set:{}});

// The app uses SVG getPointAtLength. Approximate the same paths in Node by
// flattening the relative cubic Béziers first, then sampling by arc length.
function flatten(path) {
  assert.match(path, /^M[-.,\d c]+$/);
  const [x, y, ...d] = path.match(/-?\d+(?:\.\d+)?/g).map(Number);
  assert.equal(d.length % 6, 0);
  const points = [[x,y]];
  for (let i = 0; i < d.length; i += 6) {
    const [u,v] = points.at(-1);
    for (let k = 1; k <= 32; k++) {
      const t = k/32, a = 3*(1-t)**2*t, b = 3*(1-t)*t*t;
      points.push([u + a*d[i] + b*d[i+2] + t**3*d[i+4],
                   v + a*d[i+1] + b*d[i+3] + t**3*d[i+5]]);
    }
  }
  return points;
}
for (const [ch, model] of Object.entries(strokes)) {
  models.set(ch, model.p.map(path => resample(flatten(path), pointCount)));
}
const modes = ['gentle', 'standard', 'strict'];

for (const mode of modes) {
  test(mode + ' accepts the entire kana set scaled and translated', () => {
    assert.equal(models.size, 142);
    for (const [ch, model] of models) {
      const input = model.map(s => s.map(([x,y]) => [.75*x+7,.75*y+12]));
      const result = compareStrokes(input, ch, mode);
      assert.equal(result.pass, true, ch);
      assert.deepEqual(result.marks, model.map(() => true), ch);
      assert.equal(result.msg.key, model.length === 1 ? 'cmp.oneright' : 'cmp.allright', ch);
    }
  });

  test(mode + ' identifies every individual reversal, tap and pairwise swap', () => {
    for (const [ch, model] of models) {
      for (const [i, stroke] of model.entries()) {
        const single = model.slice();
        const marks = model.map((_, k) => k !== i);
        single[i] = stroke.slice().reverse();
        assert.deepEqual(compareStrokes(single, ch, mode),
          {pass:false, marks, msg:{key:'cmp.dir', n:i+1}}, ch + ' reversed ' + i);
        single[i] = [stroke[0]];
        assert.deepEqual(compareStrokes(single, ch, mode),
          {pass:false, marks, msg:{key:'cmp.off', n:i+1}}, ch + ' tap ' + i);
        for (let j = i+1; j < model.length; j++) {
          const swapped = model.slice();
          [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
          assert.deepEqual(compareStrokes(swapped, ch, mode), {
            pass:false, marks:model.map((_, k) => k !== i && k !== j),
            msg:{key:'cmp.order', n:i+1, m:j+1}
          }, ch + ' swapped ' + i + ' and ' + j);
        }
      }
    }
  });
}

test('the default tolerates wobble and uneven proportions without altering the ink', () => {
  for (const [ch, model] of models) {
    const shaky = model.map(s => s.map(([x,y],k) => [.7*x + Math.sin(k*18)*1.5, y + Math.cos(k*2)*1.5]));
    const before = structuredClone(shaky);
    assert.equal(compareStrokes(shaky, ch).pass, true, ch);
    assert.deepEqual(shaky, before);
  }
});

test('uneven hand samples pass, and tighter settings distinguish narrower writing', () => {
  const hand = [
    [[21,30],[23,35],[23,48],[26,62],[31,71],[36,76],[39,76],[45,65]],
    [[73,37],[79,42],[85,50],[88,58],[89,64]]
  ];
  assert.ok(compareStrokes(hand, 'い').pass);
  assert.ok(compareStrokes([[[64,12],[37,51],[65,93]]], 'く').pass);
  assert.ok(compareStrokes([[[30,26],[71,25]],[[27,70],[29,75],[35,83],[80,83]]], 'こ').pass);
  function passingModes(width) {
    const narrow = models.get('が').map(s => s.map(([x,y]) => [x*width,y]));
    return modes.filter(mode => compareStrokes(narrow, 'が', mode).pass);
  }
  assert.deepEqual(passingModes(.6), ['gentle']);
  assert.deepEqual(passingModes(.7), ['gentle','standard']);
  assert.deepEqual(passingModes(1), modes);
});

test('missing and extra strokes prompt for the right count, malformed ink gets a stroke mark', () => {
  const [a,b] = models.get('い');
  for (const input of [[], [a], [a,b,b]]) {
    const msg = input.length ? {key:'cmp.count', strokes:2, n:input.length} : {key:'cmp.model', strokes:2};
    assert.deepEqual(compareStrokes(input, 'い'), {pass:false, marks:null, msg});
  }
  for (const dot of [[], [[16,40]], [[30,25],[30.1,25.2]], [[12,10],[NaN,10]]]) {
    assert.deepEqual(compareStrokes([a,dot], 'い'), {
      pass:false, marks:[true,false], msg:{key:'cmp.off', n:2}
    });
  }
});

test('handakuten allow different starting points but require one loop', () => {
  for (const ch of 'ぱぴぷぺぽパピプペポ') {
    const input = models.get(ch).slice();
    const ring = input.pop().slice(0,-1);
    const shifted = ring.slice(11).concat(ring.slice(0,12));
    for (const mode of modes) {
      assert.ok(compareStrokes([...input,shifted], ch, mode).pass, ch);
      assert.equal(compareStrokes([...input,shifted.concat(shifted)], ch, mode).pass, false, ch);
    }
  }
});

test('gentle still rejects straight shortcuts, repeated scribbles and confusable kana', () => {
  assert.equal(compareStrokes([[[50,10],[50,90]]], 'く').pass, false);
  assert.equal(compareStrokes([[[10,36],[90,70]]], 'へ').pass, false);
  for (const ch of 'くのシが') {
    const input = models.get(ch).slice();
    const s = input[0];
    input[0] = s.concat(s.slice().reverse(), s);
    assert.equal(compareStrokes(input, ch).pass, false, ch);
  }
  for (const [target, written] of ['ツシ','シツ','ソン','ンソ','エミ']) {
    assert.equal(compareStrokes(models.get(written), target).pass, false, target);
  }
});
