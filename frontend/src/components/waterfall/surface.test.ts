import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { buildModel, type WaterfallModel } from './model';
import { coastDown, surfaceOf } from './testData';
import { buildGridIndex, pickSurface, snapToPeak, surfaceGrid, surfacePositions } from './surface';

/** A ray from a camera to a measured reading. */
function rayAt(from: THREE.Vector3, model: WaterfallModel, row: number, bin: number) {
  const target = new THREE.Vector3(
    model.xOfBin(bin),
    model.yOfAmp(model.rows[row][bin]),
    model.rowZ[row],
  );
  return new THREE.Ray(from.clone(), target.sub(from).normalize());
}

/** The vertices of a model's surface at the measured speeds. */
function measured(model: WaterfallModel) {
  const grid = surfaceGrid(model, 400);
  const rowOf = Array.from(model.rowZ, (z) => grid.rowZ.indexOf(z));
  return { grid, vertex: (row: number, bin: number) => rowOf[row] * model.nBins + bin };
}

/** What is drawn of a reading: every line a bin wider on both sides. */
const drawn = (row: number[], bin: number) => Math.max(...row.slice(Math.max(0, bin - 1), bin + 2));

describe('surfaceGrid', () => {
  it('holds the measured spectra, and fills in the speeds between them evenly', () => {
    const model = buildModel(coastDown(5, 16), { scale: 'linear', height: 1, rpmFilter: null });
    const { grid, vertex } = measured(model);
    expect(grid.nRows).toBeGreaterThan(390);
    expect(grid.nRows).toBeLessThan(410);
    for (let r = 0; r < model.nRows; r++) {
      expect(grid.amps.slice(vertex(r, 0), vertex(r, 16))).toEqual(new Float32Array(model.rows[r]));
      expect(grid.rpm[vertex(r, 0) / 16]).toBe(model.rpm[r]);
    }
    const steps = Array.from(grid.rowZ.slice(1), (z, i) => grid.rowZ[i] - z);
    expect(Math.max(...steps)).toBeCloseTo(Math.min(...steps));
  });

  it('draws a line that moves by less than its width with a level ridge', () => {
    // One bin wide, and at the next speed one bin further on.
    const spec = coastDown(12, 32);
    spec.z_matrix = spec.ref_speeds.map((_, r) => spec.freq_axis.map((_, b) => +(b === 20 - r)));
    const { grid } = surfaceOf(spec);
    for (let r = 0; r < grid.nRows; r++) {
      expect(Math.max(...grid.amps.slice(r * 32, (r + 1) * 32))).toBeGreaterThan(0.95);
    }
  });

  it('keeps the ridge of a line that moves on with the speed', () => {
    // Silent but for one narrow line at the fourth order, 200 Hz at 3000 rpm.
    const spec = coastDown(4, 241);
    spec.freq_axis = spec.freq_axis.map((_, hz) => hz);
    spec.z_matrix = spec.ref_speeds.map((rpm) =>
      spec.freq_axis.map((hz) => 5 * Math.max(0, 1 - Math.abs(hz - rpm / 15) / 3)),
    );
    const model = buildModel(spec, { scale: 'linear', height: 1, rpmFilter: null });
    const grid = surfaceGrid(model, 400);
    // As high between two measured speeds as at them, where the order is then.
    for (let r = 0; r < grid.nRows; r++) {
      const speed = model.rpmMin + ((1 - grid.rowZ[r]) / 2) * (model.rpmMax - model.rpmMin);
      expect(grid.amps[r * grid.nBins + Math.round(speed / 15)]).toBeGreaterThan(3.5);
    }
  });
});

describe('pickSurface', () => {
  const surface = surfaceOf(coastDown(12, 16));
  const { model } = surface;

  it.each([
    ['perspective view', new THREE.Vector3(2.6, 2.0, 2.6)],
    ['top view', new THREE.Vector3(0, 3.15, 0.0001)],
    ['view from the left', new THREE.Vector3(-2.8, 1.5, 0.4)],
  ])('returns the cell the pointer is on (%s)', (_name, camera) => {
    for (const [row, bin] of [
      [0, 0],
      [11, 15],
      [3, 12],
      [8, 2],
      [6, 7],
    ] as const) {
      expect(pickSurface(surface, rayAt(camera, model, row, bin))).toEqual({ row, bin });
    }
  });

  it('reads the row the pointer moved to, not its mirror image', () => {
    const camera = new THREE.Vector3(2.6, 2.0, 2.6);
    const front = pickSurface(surface, rayAt(camera, model, 1, 8))!;
    const back = pickSurface(surface, rayAt(camera, model, 10, 8))!;
    // Front of the surface = slow speeds, back = fast speeds.
    expect(model.rpm[front.row]).toBeLessThan(model.rpm[back.row]);
  });

  it('lets a tall peak hide what is behind it', () => {
    const surface = surfaceOf(coastDown(12, 16, { row: 6, bin: 8, amp: 50 }));
    const tall = surface.model;
    // The peak sits at file row 6 (1500 rpm); find its row in the model.
    const peakRow = tall.rpm.indexOf(1500);
    const camera = new THREE.Vector3(0, 0.4, 3); // low, in front
    // Aim at the far edge behind the peak: the ray must stop on the peak (its
    // front slope spans the row before it), never reach the cell behind.
    const hit = pickSurface(surface, rayAt(camera, tall, tall.nRows - 1, 8))!;
    expect(hit.bin).toBe(8);
    expect([peakRow - 1, peakRow]).toContain(hit.row);
  });

  it('returns null when the pointer misses the surface', () => {
    const ray = new THREE.Ray(new THREE.Vector3(5, 5, 5), new THREE.Vector3(1, 0, 0));
    expect(pickSurface(surface, ray)).toBeNull();
  });
});

describe('snapToPeak', () => {
  const quiet = Array.from({ length: 256 }, () => 0.1);
  const rows = [quiet.map((v, b) => (b === 100 ? 4 : b === 103 ? 0.15 : v))];

  it('reads the line next to the pointer', () => {
    expect(snapToPeak({ rows, nBins: 256 }, { row: 0, bin: 98 })).toEqual({ row: 0, bin: 100 });
  });

  it('stays where nothing stands out, or the line is further off', () => {
    expect(snapToPeak({ rows, nBins: 256 }, { row: 0, bin: 104 })).toEqual({ row: 0, bin: 104 });
    expect(snapToPeak({ rows, nBins: 256 }, { row: 0, bin: 95 })).toEqual({ row: 0, bin: 95 });
  });
});

describe('surfacePositions', () => {
  it('places every vertex where the model puts its reading', () => {
    const model = buildModel(coastDown(6, 8, { row: 2, bin: 3, amp: 9 }), {
      scale: 'log',
      height: 1.5,
      rpmFilter: null,
    });
    const { grid, vertex } = measured(model);
    const positions = surfacePositions(model, grid);
    for (let r = 0; r < model.nRows; r++) {
      for (let b = 0; b < model.nBins; b++) {
        const i = vertex(r, b) * 3;
        expect(positions[i]).toBeCloseTo(model.xOfFreq(model.freq[b]), 6);
        expect(positions[i + 1]).toBeCloseTo(model.yOfAmp(drawn(model.rows[r], b)), 6);
        expect(positions[i + 2]).toBeCloseTo(model.rowZ[r], 6);
      }
    }
  });
});

describe('buildGridIndex', () => {
  it('covers every cell with two triangles', () => {
    const index = buildGridIndex(3, 4);
    expect(index.count).toBe(2 * 3 * 6);
    expect(Math.max(...(index.array as Uint32Array))).toBe(3 * 4 - 1);
  });
});
