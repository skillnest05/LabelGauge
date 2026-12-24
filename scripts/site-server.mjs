import { spawn } from 'node:child_process';

/** Starts the built site for a script, and waits until it answers. */
export async function startSite(port) {
  const address = `http://localhost:${port}`;
  const server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-p', `${port}`],
    { stdio: 'ignore', env: { ...process.env, BETTER_AUTH_URL: address } },
  );
  const isReady = () =>
    fetch(address).then(
      ({ ok }) => ok,
      () => false,
    );
  for (let tries = 0; !(await isReady()); tries++) {
    if (tries > 60) {
      server.kill();
      throw new Error('The site did not start. Run "npm run build" first.');
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  return { address, stop: () => server.kill() };
}
