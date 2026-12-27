const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Vector3, Matrix4, OrthographicCamera } = require('three');
const { buildSpecimen, frameSpecimen, clampProgress } = require('./botanical-specimen.ts');

const types = ['rose', 'sunflower', 'lotus', 'sakura'];

function sampleVertices(root, visit) {
  const point = new Vector3();
  const target = new Vector3();
  const matrix = new Matrix4();
  const morph = { morphTargetInfluences: [0] };
  root.updateMatrixWorld(true);
  root.traverseVisible((mesh) => {
    if (!mesh.isMesh) return;
    const position = mesh.geometry.attributes.position;
    const open = mesh.geometry.morphAttributes.position?.[0];
    for (let instance = 0; instance < (mesh.isInstancedMesh ? mesh.count : 1); instance++) {
      let t = 0;
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(instance, matrix);
        if (open) {
          morph.morphTargetInfluences = [0];
          mesh.getMorphAt(instance, morph);
          t = morph.morphTargetInfluences[0];
        }
      } else matrix.identity();
      for (let i = 0; i < position.count; i += 3) {
        point.fromBufferAttribute(position, i);
        if (open) point.lerp(target.fromBufferAttribute(open, i), t);
        visit(point.applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld));
      }
    }
  });
}

function width(specimen, progress) {
  specimen.pose(progress);
  const points = [];
  sampleVertices(specimen.root, (point) => { if (point.y > 2.3) points.push(point.x); });
  return Math.max(...points) - Math.min(...points);
}

test('each species has a visible, narrower bud and deterministic mature geometry', () => {
  for (const type of types) {
    const specimen = buildSpecimen(type, 'default');
    const duplicate = buildSpecimen(type, 'default');
    const bud = width(specimen, 0);
    const flower = width(specimen, 0.66);
    assert.ok(bud > 0.2 && flower > bud * 1.22, `${type}: ${bud} to ${flower}`);
    assert.equal(width(duplicate, 0.66), flower);
    assert.equal(width(specimen, 0), bud, `${type} scrubs back to its original bud`);
    specimen.dispose();
    duplicate.dispose();
  }
});

test('the whole specimen stays on camera across portrait, square, and wide stages', () => {
  for (const type of types) {
    const specimen = buildSpecimen(type, 'default');
    const camera = new OrthographicCamera();
    for (const aspect of [0.5, 0.8, 1, 1.8, 3]) {
      for (const p of [0, 0.2, 0.38, 0.5, 0.66, 0.84, 1]) {
        specimen.pose(p);
        frameSpecimen(camera, type, aspect, p);
        camera.updateMatrixWorld(true);
        let edge = 0;
        sampleVertices(specimen.root, (point) => {
          point.project(camera);
          edge = Math.max(edge, Math.abs(point.x), Math.abs(point.y));
        });
        assert.ok(edge > 0.24 && edge < 0.94, `${type} at ${aspect}: ${p} (${edge})`);
      }
    }
    specimen.dispose();
  }
});

test('the seven cherry blossoms each have five petals, with GPU morph resources released on teardown', () => {
  const specimen = buildSpecimen('sakura', 'default');
  specimen.pose(0.66);
  const blossoms = [];
  const released = new Set();
  specimen.root.traverse((mesh) => {
    if (mesh.name !== 'sakura petals') return;
    assert.equal(mesh.count, 5);
    blossoms.push(mesh);
    mesh.morphTexture.addEventListener('dispose', () => released.add(mesh));
  });
  assert.equal(blossoms.length, 7);
  specimen.dispose();
  assert.equal(released.size, blossoms.length);
});

test('invalid or out-of-range progress cannot poison a scene pose', () => {
  assert.equal(clampProgress(NaN), 0);
  assert.equal(clampProgress(-0.1), 0);
  assert.equal(clampProgress(0.66), 0.66);
  assert.equal(clampProgress(1.1), 1);
});
