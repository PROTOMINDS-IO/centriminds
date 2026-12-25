import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { colourTable } from '../../lib/colormaps';
import { heightColours } from './heightColours';

const COLOURING = {
  colours: colourTable('viridis', 'light'),
  height: 1.5,
  rangeDb: 60,
  highlight: null,
};

/** The shader of one of three.js's materials, coloured by height. */
function shaderOf(name: 'lambert' | 'basic') {
  const colours = heightColours();
  const { vertexShader, fragmentShader } = THREE.ShaderLib[name];
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader };
  colours.apply(shader);
  return { colours, shader };
}

describe('heightColours', () => {
  // A part of three.js's shaders that is renamed would leave the surface white.
  it.each(['lambert', 'basic'] as const)('finds its places in the %s material', (name) => {
    const { shader } = shaderOf(name);
    expect(shader.vertexShader).toContain('uniform float fullHeight;');
    expect(shader.vertexShader).toContain('vLevel = position.y / fullHeight;');
    expect(shader.fragmentShader).toContain('uniform sampler2D colours;');
    expect(shader.fragmentShader).toContain('texture2D(colours, vec2(place, 0.5))');
    expect(shader.fragmentShader).not.toContain('#include <color_fragment>');
  });

  it('changes the colours of materials that are in use', () => {
    const { colours, shader } = shaderOf('lambert');
    const value = (name: string) => shader.uniforms[name].value;
    colours.set(COLOURING);
    expect(value('fullHeight')).toBe(1.5);
    expect(value('rangeDb')).toBe(60);
    // Decoded to linear light when read, as three.js calculates in it.
    expect(value('colours').colorSpace).toBe(THREE.SRGBColorSpace);
    expect(value('colours').image).toMatchObject({ width: 256, height: 1 });

    colours.set({ ...COLOURING, rangeDb: null, highlight: { alarm: 0.5, shutdown: 0.8 } });
    expect([value('rangeDb'), value('alarm'), value('shutdown')]).toEqual([0, 0.5, 0.8]);
    // Without the highlight, no height reaches a level.
    colours.set(COLOURING);
    expect(Math.min(value('alarm'), value('shutdown'))).toBeGreaterThan(1);
  });

  it('keeps the texture while only the height changes', () => {
    const { colours, shader } = shaderOf('basic');
    colours.set(COLOURING);
    const texture = shader.uniforms.colours.value;
    colours.set({ ...COLOURING, height: 2 });
    expect(shader.uniforms.colours.value).toBe(texture);
    colours.set({ ...COLOURING, colours: colourTable('magma', 'dark') });
    expect(shader.uniforms.colours.value).not.toBe(texture);
  });
});
