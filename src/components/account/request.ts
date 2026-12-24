/** Sends a request to our own server and gives the answer, or a message to show. */
export async function send<T = undefined>(
  method: 'POST' | 'DELETE',
  path: string,
  body?: object,
): Promise<{ status: number; data?: T; message?: string }> {
  try {
    const response = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    const text = await response.text();
    const answer = (text ? JSON.parse(text) : undefined) as
      { error?: { message?: string }; message?: string } | undefined;
    if (response.ok) return { status: response.status, data: answer as T };
    return {
      status: response.status,
      message: answer?.error?.message ?? answer?.message ?? 'That did not work. Try again.',
    };
  } catch {
    return { status: 0, message: 'There is no connection. Check your internet and try again.' };
  }
}
