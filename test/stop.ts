import type { ChildProcess } from "node:child_process";

/**
 * Kills a child and waits for it to be gone. `kill()` only sends the signal, and
 * a process that is still exiting holds its cwd open — on Windows that fails the
 * fixture's removal with `EBUSY`.
 */
export async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise<void>((resolve) =>
    child.once("exit", () => resolve()),
  );
  child.kill();
  await exited;
}
