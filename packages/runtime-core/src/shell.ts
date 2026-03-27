/** Interface matching the WasmShell API from both nodejs and web builds */
export interface WasmShellLike {
  init(step_budget: bigint): string;
  exec(input: string): string;
  read_file(path: string): string;
  write_file(path: string, data: Uint8Array): string;
  list_dir(path: string): string;
  free(): void;
}

// wasmsh event types
interface StdoutEvent {
  Stdout: number[];
}
interface StderrEvent {
  Stderr: number[];
}
interface ExitEvent {
  Exit: number;
}
type ShellEvent = StdoutEvent | StderrEvent | ExitEvent | Record<string, unknown>;

function parseEvents(json: string): ShellEvent[] {
  return JSON.parse(json);
}

function collectOutput(events: ShellEvent[]): string {
  const bytes: number[] = [];
  for (const evt of events) {
    if ("Stdout" in evt) bytes.push(...(evt as StdoutEvent).Stdout);
    if ("Stderr" in evt) bytes.push(...(evt as StderrEvent).Stderr);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function collectStdout(events: ShellEvent[]): string {
  const bytes: number[] = [];
  for (const evt of events) {
    if ("Stdout" in evt) bytes.push(...(evt as StdoutEvent).Stdout);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function getExitCode(events: ShellEvent[]): number {
  for (const evt of events) {
    if ("Exit" in evt) return (evt as ExitEvent).Exit;
  }
  return -1;
}

export interface ShellRunResult {
  output: string;
  exitCode: number;
}

export class ShellRuntime {
  private shell: WasmShellLike;
  private shellFactory?: () => WasmShellLike;
  private exited = false;

  constructor(shell: WasmShellLike, factory?: () => WasmShellLike) {
    this.shell = shell;
    this.shellFactory = factory;
    this.shell.init(BigInt(0));
    this.shell.exec("mkdir -p /workspace");
    this.shell.exec("cd /workspace");
    this.shell.exec("alias sh=source");
    this.shell.exec("alias bash=source");
  }

  private resetShell(): void {
    if (!this.shellFactory) return;
    this.shell.free();
    this.shell = this.shellFactory();
    this.shell.init(BigInt(0));
    this.shell.exec("mkdir -p /workspace");
    this.shell.exec("cd /workspace");
    this.shell.exec("alias sh=source");
    this.shell.exec("alias bash=source");
    this.exited = false;
  }

  run(command: string): ShellRunResult {
    // If shell was killed by exit, reset before running
    if (this.exited) {
      this.resetShell();
    }

    const eventsJson = this.shell.exec(command);
    const events = parseEvents(eventsJson);
    const exitCode = getExitCode(events);

    // Detect if this command was an exit — shell is now dead
    const trimmed = command.trim();
    if (trimmed === "exit" || trimmed.startsWith("exit ")) {
      this.exited = true;
    }

    return {
      output: collectOutput(events),
      exitCode,
    };
  }

  readFileBytes(path: string): Uint8Array | null {
    try {
      const eventsJson = this.shell.read_file(path);
      const events = parseEvents(eventsJson);
      const bytes: number[] = [];
      for (const evt of events) {
        if ("Stdout" in evt) bytes.push(...(evt as StdoutEvent).Stdout);
      }
      return new Uint8Array(bytes);
    } catch {
      return null;
    }
  }

  writeFile(path: string, data: Uint8Array): void {
    this.shell.write_file(path, data);
  }

  listDir(path: string): string[] | null {
    try {
      const eventsJson = this.shell.list_dir(path);
      const events = parseEvents(eventsJson);
      const output = collectStdout(events);
      if (!output.trim()) return [];
      return output.trim().split("\n").filter(Boolean);
    } catch {
      return null;
    }
  }

  isDirectory(path: string): boolean {
    const result = this.run(`test -d '${path}'`);
    return result.exitCode === 0;
  }

  fileExists(path: string): boolean {
    const result = this.run(`test -f '${path}'`);
    return result.exitCode === 0;
  }

  pathExists(path: string): boolean {
    const result = this.run(`test -e '${path}'`);
    return result.exitCode === 0;
  }

  walkTree(root: string): { files: Map<string, Uint8Array>; dirs: Set<string> } {
    const files = new Map<string, Uint8Array>();
    const dirs = new Set<string>();
    const queue = [root];

    while (queue.length > 0) {
      const dir = queue.shift()!;
      dirs.add(dir);
      const entries = this.listDir(dir);
      if (!entries) continue;

      for (const entry of entries) {
        if (entry === "." || entry === "..") continue;
        const fullPath = dir === "/" ? `/${entry}` : `${dir}/${entry}`;
        if (this.isDirectory(fullPath)) {
          queue.push(fullPath);
        } else {
          const content = this.readFileBytes(fullPath);
          if (content) {
            files.set(fullPath, content);
          }
        }
      }
    }

    return { files, dirs };
  }

  destroy(): void {
    this.shell.free();
  }
}
