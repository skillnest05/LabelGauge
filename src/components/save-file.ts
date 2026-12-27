/** Gives the user a file that was made on this device. */
export function saveFile(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Some browsers start reading the file a moment later.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
