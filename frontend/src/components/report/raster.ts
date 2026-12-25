// The picture of all spectra in the report's map: the vibration velocity at
// each of its pixels.
import { spectrumBetween, type WaterfallData } from '../waterfall/model';

/** The vibration velocity at each pixel of a map, `width` × `height`, from 0
 *  to `freqMax` across and from the highest speed at the top to the lowest. */
export function rasterOf(
  data: WaterfallData,
  width: number,
  height: number,
  freqMax: number,
): Float32Array {
  const { rpmMin, rpmMax } = data;
  const out = new Float32Array(width * height);
  for (let py = 0; py < height; py++) {
    const speed = rpmMax - (py / (height - 1)) * (rpmMax - rpmMin);
    const at = spectrumBetween(data, data.rowAtZ(data.zOfRpm(speed)));
    for (let px = 0; px < width; px++) out[py * width + px] = at((px / (width - 1)) * freqMax);
  }
  return out;
}
