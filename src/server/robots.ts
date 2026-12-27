/** Whether `path` fits a rule, where "*" stands for anything and "$" for the end. */
function fits(rule: string, path: string): boolean {
  const isToEnd = rule.endsWith('$');
  const [first = '', ...rest] = (isToEnd ? rule.slice(0, -1) : rule).split('*');
  if (!path.startsWith(first)) return false;
  let at = first.length;
  const last = isToEnd ? rest.pop() : undefined;
  for (const part of rest) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  if (last !== undefined) return path.length - last.length >= at && path.endsWith(last);
  return !isToEnd || path.length === at;
}

/** Whether the robots.txt of a site lets `robot` open `path`, as RFC 9309 says. */
export function mayOpen(robotsText: string, robot: string, path: string): boolean {
  const groups: { robots: string[]; rules: { allows: boolean; path: string }[] }[] = [];
  let isNaming = false;
  for (const line of robotsText.split(/\r\n|\r|\n/)) {
    const found = /^\s*(user-agent|allow|disallow)\s*:([^#]*)/i.exec(line);
    if (!found) continue;
    const key = (found[1] ?? '').toLowerCase();
    const value = (found[2] ?? '').trim();
    if (key === 'user-agent') {
      if (!isNaming) groups.push({ robots: [], rules: [] });
      groups.at(-1)?.robots.push(value.toLowerCase());
    } else if (value !== '') groups.at(-1)?.rules.push({ allows: key === 'allow', path: value });
    isNaming = key === 'user-agent';
  }
  const own = groups.filter(({ robots }) => robots.includes(robot.toLowerCase()));
  const used = own.length > 0 ? own : groups.filter(({ robots }) => robots.includes('*'));
  // The longest rule that fits wins, and permission wins between two of the same length.
  const [best] = used
    .flatMap(({ rules }) => rules)
    .filter((rule) => fits(rule.path, path))
    .sort((a, b) => b.path.length - a.path.length || +b.allows - +a.allows);
  return best?.allows ?? true;
}
