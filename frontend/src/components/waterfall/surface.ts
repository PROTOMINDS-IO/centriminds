// Geometry for the waterfall surface and exact pointer picking on it.
import * as THREE from 'three';

import { HALF_Z, rowAt, spectrumBetween, type WaterfallData, type WaterfallModel } from './model';

/** The readings the surface is made of: the measured spectra, and between two
 *  of them as many filled in (spectrumBetween) as an even surface takes. */
export interface SurfaceGrid {
  nRows: number;
  nBins: number;
  /** Speed of each row (rpm), ascending. */
  rpm: Float64Array;
  /** World z of each row, descending. */
  rowZ: Float64Array;
  /** Amplitude (mm/s), row-major (row = speed, column = frequency). */
  amps: Float32Array;
}

/** The surface as drawn: its layout, its readings and its vertices. */
export interface DrawnSurface {
  model: WaterfallModel;
  grid: SurfaceGrid;
  positions: Float32Array;
}

/** The grid for the data, with about so many rows over the whole depth of the
 *  box. */
export function surfaceGrid(data: WaterfallData, rows: number): SurfaceGrid {
  const { nBins, freq, rowZ } = data;
  const places: number[] = [];
  for (let r = 0; r < data.nRows; r++) {
    places.push(r);
    if (r === data.nRows - 1) break;
    const depth = (rowZ[r] - rowZ[r + 1]) / (2 * HALF_Z);
    const steps = Math.max(1, Math.round(depth * rows));
    for (let k = 1; k < steps; k++) places.push(r + k / steps);
  }
  // A line of a rotating part is often no wider than one bin, and moves on by
  // a part of one from speed to speed. So that its ridge runs through level
  // instead of in teeth, every line is drawn a bin wider on both sides.
  const wide = { ...data, rows: data.rows.map(widened) };
  const amps = new Float32Array(places.length * nBins);
  places.forEach((place, r) => {
    const at = spectrumBetween(wide, place);
    for (let b = 0; b < nBins; b++) amps[r * nBins + b] = at(freq[b]);
  });
  const between = (values: ArrayLike<number>) =>
    Float64Array.from(places, (place) => {
      const lower = Math.floor(place);
      const share = place - lower;
      return share > 0 ? values[lower] * (1 - share) + values[lower + 1] * share : values[lower];
    });
  return {
    nRows: places.length,
    nBins,
    rpm: between(data.rpm),
    rowZ: between(rowZ),
    amps,
  };
}

/** Each value, or a higher one beside it. */
const widened = (row: number[]) => row.map((v, b) => Math.max(v, row[b - 1] ?? 0, row[b + 1] ?? 0));

/** Vertex positions: xyz per vertex, in the order of the grid. Redone when
 *  the model changes (data, scale or height). */
export function surfacePositions(model: WaterfallModel, grid: SurfaceGrid): Float32Array {
  const { nRows, nBins, rowZ, amps } = grid;
  const positions = new Float32Array(nRows * nBins * 3);
  // Columns sit at even steps, matching `heightAt`/`pickSurface`; the
  // frequency axis is evenly spaced, so this equals xOfFreq(freq[b]).
  const xs = model.freq.map((_, b) => model.xOfBin(b));
  for (let r = 0; r < nRows; r++) {
    const z = rowZ[r];
    for (let b = 0; b < nBins; b++) {
      const v = r * nBins + b;
      positions[v * 3] = xs[b];
      positions[v * 3 + 1] = model.yOfAmp(amps[v]);
      positions[v * 3 + 2] = z;
    }
  }
  return positions;
}

/** Triangle indices for an nRows × nBins grid. Depends only on the shape,
 *  so the surface keeps it while the shape stays (SurfaceMesh.tsx). Two
 *  triangles per cell, wound so their front faces point down (-y): the
 *  surface material draws both sides. */
export function buildGridIndex(nRows: number, nBins: number): THREE.BufferAttribute {
  const quads = Math.max(0, nRows - 1) * Math.max(0, nBins - 1);
  const index = new Uint32Array(quads * 6);
  let k = 0;
  for (let r = 0; r < nRows - 1; r++) {
    for (let b = 0; b < nBins - 1; b++) {
      const a = r * nBins + b;
      const c = a + nBins;
      index[k++] = a;
      index[k++] = c;
      index[k++] = a + 1;
      index[k++] = a + 1;
      index[k++] = c;
      index[k++] = c + 1;
    }
  }
  return new THREE.BufferAttribute(index, 1);
}

/** Surface height (world y) at world (x, z), bilinear between grid vertices. */
export function heightAt(
  { nRows, nBins, rowZ }: Pick<SurfaceGrid, 'nRows' | 'nBins' | 'rowZ'>,
  positions: Float32Array,
  halfX: number,
  x: number,
  z: number,
): number {
  const bf = ((x + halfX) / (2 * halfX)) * (nBins - 1);
  const b0 = Math.max(0, Math.min(nBins - 1, Math.floor(bf)));
  const b1 = Math.min(nBins - 1, b0 + 1);
  const fb = Math.max(0, Math.min(1, bf - b0));
  const rf = rowAt(rowZ, z);
  const r0 = Math.floor(rf);
  const r1 = Math.min(nRows - 1, r0 + 1);
  const fr = rf - r0;
  const y = (r: number, b: number) => positions[(r * nBins + b) * 3 + 1];
  const h0 = y(r0, b0) + (y(r0, b1) - y(r0, b0)) * fb;
  const h1 = y(r1, b0) + (y(r1, b1) - y(r1, b0)) * fb;
  return h0 + (h1 - h0) * fr;
}

/**
 * The reading where `ray` first meets the surface: the row of the measured
 * speed next to it, and its bin.
 *
 * Marches the ray through the surface's bounding box in steps finer than one
 * grid cell and bisects the first crossing. Exact for a height field, and
 * ~1k cheap samples instead of a triangle-by-triangle raycast (200k+).
 */
export function pickSurface(
  { model, grid, positions }: DrawnSurface,
  ray: THREE.Ray,
): { row: number; bin: number } | null {
  if (model.nRows < 2 || model.nBins < 2) return null;
  const { halfX } = model;
  // Slightly larger than the surface, so that its edges and tips lie inside.
  const top = model.height * 1.001 + 1e-4;
  const [x, z] = [halfX + 1e-6, HALF_Z + 1e-6];
  const span = slab(ray, [-x, 0, -z], [x, top, z]);
  if (!span) return null;
  const [t0, t1] = span;

  const cell = Math.min((2 * halfX) / grid.nBins, (2 * HALF_Z) / grid.nRows);
  const steps = Math.min(6000, Math.max(8, Math.ceil((t1 - t0) / (cell * 0.5))));
  const o = ray.origin;
  const d = ray.direction;
  const below = (t: number) => {
    const x = o.x + d.x * t;
    const z = o.z + d.z * t;
    return o.y + d.y * t <= heightAt(grid, positions, halfX, x, z);
  };

  let prev = t0;
  for (let i = 1; i <= steps; i++) {
    const t = t0 + ((t1 - t0) * i) / steps;
    if (below(t)) {
      let lo = prev;
      let hi = t;
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2;
        if (below(mid)) hi = mid;
        else lo = mid;
      }
      const x = o.x + d.x * hi;
      const z = o.z + d.z * hi;
      const bin = Math.round(((x + halfX) / (2 * halfX)) * (model.nBins - 1));
      return {
        bin: Math.max(0, Math.min(model.nBins - 1, bin)),
        row: Math.max(0, Math.min(model.nRows - 1, Math.round(model.rowAtZ(z)))),
      };
    }
    prev = t;
  }
  return null;
}

/** How far a reading is drawn to a peak beside it, as a share of the axis,
 *  and how much higher than the reading the peak has to be. */
const PEAK_REACH = 0.008;
const PEAK_RISE = 2;

/** The peak a reading was meant for: a line is a few pixels wide, and the one
 *  between two speeds stands beside the measured one. The highest bin close
 *  by, if it stands out; else the reading itself. */
export function snapToPeak(
  { rows, nBins }: Pick<WaterfallData, 'rows' | 'nBins'>,
  { row, bin }: { row: number; bin: number },
): { row: number; bin: number } {
  const values = rows[row];
  const reach = Math.round(PEAK_REACH * nBins);
  let best = bin;
  for (let b = Math.max(0, bin - reach); b <= Math.min(nBins - 1, bin + reach); b++) {
    if (values[b] > values[best]) best = b;
  }
  return { row, bin: values[best] >= PEAK_RISE * values[bin] ? best : bin };
}

/** Ray/axis-aligned-box intersection interval, clipped to t ≥ 0. */
function slab(ray: THREE.Ray, min: number[], max: number[]): [number, number] | null {
  let t0 = 0;
  let t1 = Infinity;
  const o = [ray.origin.x, ray.origin.y, ray.origin.z];
  const d = [ray.direction.x, ray.direction.y, ray.direction.z];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) {
      if (o[k] < min[k] || o[k] > max[k]) return null;
      continue;
    }
    let a = (min[k] - o[k]) / d[k];
    let b = (max[k] - o[k]) / d[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}
