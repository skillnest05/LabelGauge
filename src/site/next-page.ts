/** Where to go after signing in. Only our own private pages, so a link cannot lead elsewhere. */
export function nextPage(wanted: unknown): string {
  const isOurs =
    typeof wanted === 'string' &&
    /^\/(?:saved|inspections|dashboard|team|join)(?:\/[\w-]+)*$/.test(wanted);
  return isOurs ? wanted : '/saved';
}
