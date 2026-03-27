/** Minimal Pyodide interface used by PythonRuntime */
export interface PyodideLike {
  runPython(code: string, options?: any): any;
  runPythonAsync?(code: string, options?: any): Promise<any>;
  loadPackage?(names: string | string[]): Promise<any>;
  setStdout(options: { batched: (msg: string) => void }): void;
  setStderr(options: { batched: (msg: string) => void }): void;
  FS: {
    mkdir(path: string): void;
    mkdirTree(path: string): void;
    readFile(path: string, opts?: any): any;
    writeFile(path: string, data: any): void;
    readdir(path: string): string[];
    stat(path: string): { mode: number };
  };
}

export type PyodideLoader = () => Promise<PyodideLike>;

export interface PythonRunResult {
  output: string;
  exitCode: number;
}

export class PythonRuntime {
  private pyodide: PyodideLike | null = null;
  private bootPromise: Promise<void> | null = null;
  private loader: PyodideLoader;

  constructor(loader?: PyodideLoader) {
    this.loader = loader ?? defaultLoader;
  }

  async ensureReady(): Promise<PyodideLike> {
    if (this.pyodide) return this.pyodide;
    if (!this.bootPromise) {
      this.bootPromise = this.boot();
    }
    await this.bootPromise;
    return this.pyodide!;
  }

  private async boot(): Promise<void> {
    this.pyodide = await this.loader();
    // Create /workspace in Pyodide's FS
    try {
      this.pyodide.FS.mkdir("/workspace");
    } catch {
      // already exists
    }
  }

  /**
   * Run Python code with stdout/stderr capture.
   */
  async runCode(code: string, argv?: string[]): Promise<PythonRunResult> {
    const py = await this.ensureReady();
    const stdout: string[] = [];
    const stderr: string[] = [];

    py.setStdout({ batched: (msg: string) => stdout.push(msg) });
    py.setStderr({ batched: (msg: string) => stderr.push(msg) });

    // Set sys.argv if provided
    if (argv) {
      py.runPython(
        `import sys; sys.argv = ${JSON.stringify(argv)}`,
      );
    }

    let exitCode = 0;
    try {
      py.runPython(code);
    } catch (err: any) {
      // Pyodide wraps Python exceptions — extract the traceback
      const errMsg = err?.message ?? String(err);
      stderr.push(errMsg);
      exitCode = 1;
    }

    const output = [...stdout, ...stderr].join("\n");
    return { output, exitCode };
  }

  /**
   * Run a Python file from the Pyodide FS.
   */
  async runFile(
    filePath: string,
    argv?: string[],
  ): Promise<PythonRunResult> {
    const py = await this.ensureReady();
    // Read the file content from Pyodide FS
    let code: string;
    try {
      const data = py.FS.readFile(filePath, { encoding: "utf8" });
      code = data as string;
    } catch {
      return {
        output: `python3: can't open file '${filePath}': [Errno 2] No such file or directory\n`,
        exitCode: 2,
      };
    }
    return this.runCode(code, argv ?? ["python3", filePath]);
  }

  /**
   * Sync a file from wasmsh VFS bytes into Pyodide FS.
   */
  async syncFileFromShell(
    path: string,
    content: Uint8Array,
  ): Promise<void> {
    const py = await this.ensureReady();
    // Ensure parent directory exists
    const dir = path.substring(0, path.lastIndexOf("/"));
    if (dir) {
      try {
        py.FS.mkdirTree(dir);
      } catch {
        // already exists
      }
    }
    py.FS.writeFile(path, content);
  }

  /**
   * Install a Python package via micropip (Pyodide's package manager).
   * Returns success/failure message and exit code.
   */
  async installPackage(packages: string[]): Promise<PythonRunResult> {
    const py = await this.ensureReady();
    const stdout: string[] = [];
    const stderr: string[] = [];

    py.setStdout({ batched: (msg: string) => stdout.push(msg) });
    py.setStderr({ batched: (msg: string) => stderr.push(msg) });

    let exitCode = 0;
    try {
      // First try loadPackage for built-in Pyodide packages
      if (py.loadPackage) {
        try {
          await py.loadPackage(packages);
          stdout.push(`Successfully installed ${packages.join(" ")}\n`);
          return { output: stdout.join("\n"), exitCode: 0 };
        } catch {
          // Not a built-in package, try micropip
        }
      }

      // Use micropip for pure Python wheels
      if (py.runPythonAsync) {
        // Ensure micropip is loaded
        if (py.loadPackage) {
          await py.loadPackage("micropip");
        }
        const pkgList = JSON.stringify(packages);
        await py.runPythonAsync(`
import micropip
await micropip.install(${pkgList})
`);
        stdout.push(`Successfully installed ${packages.join(" ")}\n`);
      } else {
        stderr.push("pip: async package installation not available in this environment\n");
        exitCode = 1;
      }
    } catch (err: any) {
      const errMsg = err?.message ?? String(err);
      stderr.push(errMsg + "\n");
      exitCode = 1;
    }

    const output = [...stdout, ...stderr].join("\n");
    return { output, exitCode };
  }

  /**
   * Walk the Pyodide FS recursively under a root path.
   * Returns { files: Map<path, Uint8Array>, dirs: Set<path> }
   */
  async walkTree(root: string): Promise<{ files: Map<string, Uint8Array>; dirs: Set<string> }> {
    const py = await this.ensureReady();
    const files = new Map<string, Uint8Array>();
    const dirs = new Set<string>();
    const queue = [root];

    while (queue.length > 0) {
      const dir = queue.shift()!;
      dirs.add(dir);
      let entries: string[];
      try {
        entries = py.FS.readdir(dir).filter((e: string) => e !== "." && e !== "..");
      } catch {
        continue;
      }

      for (const entry of entries) {
        const fullPath = dir === "/" ? `/${entry}` : `${dir}/${entry}`;
        try {
          const stat = py.FS.stat(fullPath);
          // Check if directory (mode & 0o40000)
          if (stat.mode & 0o40000) {
            queue.push(fullPath);
          } else {
            const content = py.FS.readFile(fullPath);
            files.set(fullPath, content);
          }
        } catch {
          // skip inaccessible entries
        }
      }
    }

    return { files, dirs };
  }

  destroy(): void {
    this.pyodide = null;
    this.bootPromise = null;
  }
}

async function defaultLoader(): Promise<PyodideLike> {
  const { loadPyodide } = await import("pyodide");
  return loadPyodide() as Promise<PyodideLike>;
}
