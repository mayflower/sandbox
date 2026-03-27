import type { ShellRuntime } from "./shell.js";
import type { PythonRuntime } from "./python.js";

/**
 * Sync all files and directories under /workspace from wasmsh VFS → Pyodide FS.
 * Used before running Python commands so Pyodide sees shell-written files.
 */
export async function syncShellToPython(
  shell: ShellRuntime,
  python: PythonRuntime,
): Promise<void> {
  const { files, dirs } = shell.walkTree("/workspace");

  // Create directories first
  const py = await python.ensureReady();
  const sortedDirs = [...dirs].sort();
  for (const dir of sortedDirs) {
    try {
      py.FS.mkdirTree(dir);
    } catch {
      // already exists
    }
  }

  // Sync files
  for (const [path, content] of files) {
    await python.syncFileFromShell(path, content);
  }
}

/**
 * Sync all files and directories under /workspace from Pyodide FS → wasmsh VFS.
 * Used after running Python commands so shell sees Python-written files.
 */
export async function syncPythonToShell(
  python: PythonRuntime,
  shell: ShellRuntime,
): Promise<void> {
  const { files, dirs } = await python.walkTree("/workspace");

  // Create directories first via shell mkdir
  const sortedDirs = [...dirs].sort();
  for (const dir of sortedDirs) {
    shell.run(`mkdir -p '${dir}'`);
  }

  // Sync files
  for (const [path, content] of files) {
    shell.writeFile(path, content);
  }
}
