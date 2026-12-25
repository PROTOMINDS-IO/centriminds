// How this browser draws in 3D. Without a graphics card it can use, as on some
// remote desktops and virtual machines, it draws in software, or not at all
// (Chrome on macOS and Linux).
type Drawing = 'card' | 'software' | 'none';

/** What the drawing software of browsers and systems calls itself. */
const SOFTWARE = /swiftshader|basic render driver|llvmpipe|softpipe/i;

let known: Drawing | undefined;

function drawing(): Drawing {
  known ??= ask();
  return known;
}

function ask(): Drawing {
  const context = document.createElement('canvas').getContext('webgl2');
  if (!context) return 'none';
  const info = context.getExtension('WEBGL_debug_renderer_info');
  const name = context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER);
  // Browsers keep only a few contexts; this one has done its work.
  context.getExtension('WEBGL_lose_context')?.loseContext();
  return SOFTWARE.test(String(name)) ? 'software' : 'card';
}

/** Whether it can draw in 3D at all. */
export const hasWebGL = () => drawing() !== 'none';

/** Whether a graphics card does it. Software takes a tenth of a second for a
 *  frame, so what is shown then is kept simple. */
export const hasGraphicsCard = () => drawing() === 'card';
