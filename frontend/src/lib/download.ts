/** Offers `content` to the browser as a download named `<name>.<extension>`,
 *  without the characters that file systems do not take. */
export function download(content: Blob, name: string, extension: string) {
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'centriminds'}.${extension}`;
  a.click();
  URL.revokeObjectURL(url);
}
