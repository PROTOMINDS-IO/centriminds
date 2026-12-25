// The surface's colours, worked out at every pixel from its height there, so
// that the flank of a ridge runs through the colour scheme from its foot to
// its crest, as the legend has it. Colours given per vertex would be mixed
// across the flank instead, into shades the scheme has not got.
import * as THREE from 'three';

import { ZONES } from '../../lib/severity';

/** Zone colours for the alarm/shutdown highlight and planes: the fixed status
 *  palette, the same in both themes. */
export const ALARM_HEX = ZONES.alarm.hex;
export const SHUTDOWN_HEX = ZONES.shutdown.hex;

export interface HeightColouring {
  /** The scheme's colours from no vibration to the maximum: sRGB, rgba. */
  colours: Uint8Array;
  /** The height (world y) of the maximum. */
  height: number;
  /** How far down the scheme reaches, in dB below the maximum; null when it
   *  follows the height in proportion. */
  rangeDb: number | null;
  /** The heights, as shares of the maximum's, from which on the surface is
   *  tinted in the colour of a zone: above 1 where the data does not reach it. */
  highlight: { alarm: number; shutdown: number } | null;
}

/** A height the surface does not reach. */
const NEVER = 2;

/** Colours any material by height: `apply` is for its onBeforeCompile, and
 *  `set` changes the colouring of all the materials it was given to. */
export function heightColours() {
  const uniforms = {
    colours: { value: null as THREE.DataTexture | null },
    fullHeight: { value: 1 },
    rangeDb: { value: 0 },
    alarm: { value: NEVER },
    shutdown: { value: NEVER },
    alarmColour: { value: new THREE.Color(ALARM_HEX) },
    shutdownColour: { value: new THREE.Color(SHUTDOWN_HEX) },
  };
  return {
    set({ colours, height, rangeDb, highlight }: HeightColouring) {
      if (uniforms.colours.value?.image.data !== colours) {
        uniforms.colours.value?.dispose();
        uniforms.colours.value = colourTexture(colours);
      }
      uniforms.fullHeight.value = height;
      uniforms.rangeDb.value = rangeDb ?? 0;
      uniforms.alarm.value = highlight?.alarm ?? NEVER;
      uniforms.shutdown.value = highlight?.shutdown ?? NEVER;
    },
    apply(shader: Pick<THREE.WebGLProgramParametersWithUniforms, ShaderParts>) {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', VERTEX_HEAD)
        .replace('#include <begin_vertex>', VERTEX_LEVEL);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', FRAGMENT_HEAD)
        .replace('#include <color_fragment>', FRAGMENT_COLOUR);
    },
    dispose() {
      uniforms.colours.value?.dispose();
    },
  };
}

type ShaderParts = 'uniforms' | 'vertexShader' | 'fragmentShader';

// What is added to three.js's own shaders, after or in place of a part of them.
const VERTEX_HEAD = `#include <common>
uniform float fullHeight;
varying float vLevel;`;
const VERTEX_LEVEL = `#include <begin_vertex>
vLevel = position.y / fullHeight;`;
const FRAGMENT_HEAD = `#include <common>
uniform sampler2D colours;
uniform float rangeDb, alarm, shutdown;
uniform vec3 alarmColour, shutdownColour;
varying float vLevel;`;
/** The scale is the one of ampScale (model.ts): `colourUnit` of the height. */
const FRAGMENT_COLOUR = `
float place = rangeDb > 0.0
  ? 1.0 + 20.0 * log2(max(vLevel, 1e-6)) / log2(10.0) / rangeDb
  : vLevel;
diffuseColor.rgb = texture2D(colours, vec2(place, 0.5)).rgb;
if (vLevel >= shutdown) diffuseColor.rgb = mix(diffuseColor.rgb, shutdownColour, 0.85);
else if (vLevel >= alarm) diffuseColor.rgb = mix(diffuseColor.rgb, alarmColour, 0.65);`;

/** The colours as a texture one pixel high, decoded to linear light when read:
 *  three.js calculates in it and encodes to sRGB on output. */
function colourTexture(colours: Uint8Array): THREE.DataTexture {
  const texture = new THREE.DataTexture(colours, colours.length / 4, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
