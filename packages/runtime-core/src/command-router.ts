import type { ShellRunResult } from "./shell.js";
import type { PythonRunResult } from "./python.js";

/** Check if a full command string contains any python or pip invocation */
function commandContainsPython(cmd: string): boolean {
  return /(?:^|&&|;|\|)\s*(?:python[3]?|pip)\s/m.test(cmd) ||
    /(?:^|&&|;|\|)\s*(?:python[3]?|pip)$/m.test(cmd);
}

/** Check if a command is a pip invocation */
function isPipCommand(cmd: string): boolean {
  const trimmed = cmd.trim();
  return (
    trimmed.startsWith("pip ") ||
    trimmed === "pip" ||
    trimmed.startsWith("python3 -m pip ") ||
    trimmed.startsWith("python -m pip ")
  );
}

/** Parse pip install arguments. Returns package names or null if not an install command. */
function parsePipInstall(cmd: string): string[] | null {
  const trimmed = cmd.trim();
  let args: string;

  if (trimmed.startsWith("pip ")) {
    args = trimmed.slice(4).trim();
  } else if (trimmed.startsWith("python3 -m pip ") || trimmed.startsWith("python -m pip ")) {
    const idx = trimmed.indexOf("-m pip ") + 7;
    args = trimmed.slice(idx).trim();
  } else {
    return null;
  }

  if (!args.startsWith("install ")) return null;
  const packages = args.slice(8).trim().split(/\s+/).filter(p => !p.startsWith("-"));
  return packages.length > 0 ? packages : null;
}

/** Check if a command segment is a python or pip invocation */
function isPythonCommand(cmd: string): boolean {
  const trimmed = cmd.trim();
  return (
    trimmed.startsWith("python3 ") ||
    trimmed.startsWith("python ") ||
    trimmed === "python3" ||
    trimmed === "python" ||
    isPipCommand(trimmed)
  );
}

/** Parse python3 command arguments into mode + details */
export interface PythonInvocation {
  mode: "inline" | "file" | "stdin";
  code?: string;
  filePath?: string;
  argv: string[];
}

export function parsePythonCommand(cmd: string): PythonInvocation {
  const trimmed = cmd.trim();
  const tokens = tokenize(trimmed);
  const args = tokens.slice(1);

  if (args.length === 0) {
    return { mode: "stdin", argv: [tokens[0]] };
  }

  if (args[0] === "-c") {
    const code = args[1] || "";
    const extraArgs = args.slice(2);
    return {
      mode: "inline",
      code,
      argv: [tokens[0], "-c", ...extraArgs],
    };
  }

  if (args[0] === "-") {
    return { mode: "stdin", argv: [tokens[0], "-", ...args.slice(1)] };
  }

  if (args[0] === "-m") {
    const moduleName = args[1] || "";
    return {
      mode: "inline",
      code: `import runpy; runpy.run_module("${moduleName}", run_name="__main__")`,
      argv: [tokens[0], ...args],
    };
  }

  return {
    mode: "file",
    filePath: args[0],
    argv: [tokens[0], ...args],
  };
}

function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let escape = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (escape) {
      current += ch;
      escape = false;
      continue;
    }

    if (ch === "\\" && !inSingle) {
      escape = true;
      continue;
    }

    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      continue;
    }

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }

    if (ch === " " && !inSingle && !inDouble) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    current += ch;
  }

  if (current.length > 0) {
    tokens.push(current);
  }

  return tokens;
}

export interface CommandSegment {
  command: string;
  separator: "&&" | ";" | "";
}

export function splitCompoundCommand(cmd: string): CommandSegment[] {
  const segments: CommandSegment[] = [];
  let remaining = cmd;

  while (remaining.length > 0) {
    let splitIdx = -1;
    let splitLen = 0;
    let sep: "&&" | ";" = "&&";
    let inSingle = false;
    let inDouble = false;

    for (let i = 0; i < remaining.length; i++) {
      const ch = remaining[i];
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      if (ch === '"' && !inSingle) inDouble = !inDouble;
      if (inSingle || inDouble) continue;

      if (remaining[i] === "&" && remaining[i + 1] === "&") {
        splitIdx = i;
        splitLen = 2;
        sep = "&&";
        break;
      }
      if (remaining[i] === ";") {
        splitIdx = i;
        splitLen = 1;
        sep = ";";
        break;
      }
    }

    if (splitIdx === -1) {
      segments.push({ command: remaining.trim(), separator: "" });
      break;
    }

    segments.push({
      command: remaining.substring(0, splitIdx).trim(),
      separator: sep,
    });
    remaining = remaining.substring(splitIdx + splitLen);
  }

  return segments;
}

export function extractHeredoc(cmd: string): { command: string; heredocContent: string } | null {
  const lines = cmd.split("\n");
  if (lines.length < 2) return null;

  const firstLine = lines[0];
  const match = firstLine.match(/<<['"]?(\w+)['"]?\s*$/);
  if (!match) return null;

  const delimiter = match[1];
  const commandPart = firstLine.substring(0, match.index!).trim();

  const bodyLines: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === delimiter) break;
    bodyLines.push(lines[i]);
  }

  return {
    command: commandPart,
    heredocContent: bodyLines.join("\n"),
  };
}

export interface CommandRouterDeps {
  shellRun: (command: string) => ShellRunResult;
  pythonRunCode: (code: string, argv?: string[]) => Promise<PythonRunResult>;
  pythonRunFile: (path: string, argv?: string[]) => Promise<PythonRunResult>;
  pythonInstallPackages: (packages: string[]) => Promise<PythonRunResult>;
  syncShellToPython: () => Promise<void>;
  syncPythonToShell: () => Promise<void>;
  hasPython: boolean;
}

export interface RouteResult {
  output: string;
  exitCode: number;
}

export async function routeCommand(
  fullCommand: string,
  deps: CommandRouterDeps,
): Promise<RouteResult> {
  // Check for heredoc pattern
  const heredoc = extractHeredoc(fullCommand);
  if (heredoc && isPythonCommand(heredoc.command)) {
    const invocation = parsePythonCommand(heredoc.command);
    if (deps.hasPython) {
      await deps.syncShellToPython();
      const result = await deps.pythonRunCode(heredoc.heredocContent, invocation.argv);
      await deps.syncPythonToShell();
      return result;
    }
    return { output: "python3: Python runtime not available\n", exitCode: 127 };
  }

  // Quick check: does the command contain any python invocation?
  // If not, pass the entire command to shell without splitting
  // (splitting breaks for/while loops that use ; and &&)
  if (!commandContainsPython(fullCommand)) {
    return deps.shellRun(fullCommand);
  }

  // Split compound commands (only when python is involved)
  const segments = splitCompoundCommand(fullCommand);

  // Single pure python command
  if (segments.length === 1 && isPythonCommand(segments[0].command)) {
    if (!deps.hasPython) {
      return { output: "python3: Python runtime not available\n", exitCode: 127 };
    }
    await deps.syncShellToPython();
    const result = await runPythonSegment(segments[0].command, deps);
    await deps.syncPythonToShell();
    return result;
  }

  // Compound command — run segments sequentially with sync at boundaries
  let combinedOutput = "";
  let lastExitCode = 0;
  let lastWasPython = false;

  for (const segment of segments) {
    const thisPython = isPythonCommand(segment.command);

    if (thisPython && !deps.hasPython) {
      combinedOutput += "python3: Python runtime not available\n";
      lastExitCode = 127;
    } else if (thisPython) {
      // Sync shell→python before python runs
      await deps.syncShellToPython();
      const result = await runPythonSegment(segment.command, deps);
      combinedOutput += result.output;
      lastExitCode = result.exitCode;
      lastWasPython = true;
    } else {
      // Sync python→shell before shell runs (if python was used)
      if (lastWasPython) {
        await deps.syncPythonToShell();
        lastWasPython = false;
      }
      const result = deps.shellRun(segment.command);
      combinedOutput += result.output;
      lastExitCode = result.exitCode;
    }

    // Handle && semantics
    if (lastExitCode !== 0 && segment.separator === "&&") {
      break;
    }
  }

  // Final sync: if last segment was python, push changes to shell
  if (lastWasPython) {
    await deps.syncPythonToShell();
  }

  return { output: combinedOutput, exitCode: lastExitCode };
}

async function runPythonSegment(
  command: string,
  deps: CommandRouterDeps,
): Promise<RouteResult> {
  // Check for pip commands first
  const pipPackages = parsePipInstall(command);
  if (pipPackages) {
    return deps.pythonInstallPackages(pipPackages);
  }

  if (isPipCommand(command)) {
    // pip command but not "install" — unsupported subcommand
    return {
      output: "pip: only 'pip install <package>' is supported in this environment\n",
      exitCode: 1,
    };
  }

  const invocation = parsePythonCommand(command);

  switch (invocation.mode) {
    case "inline":
      return deps.pythonRunCode(invocation.code!, invocation.argv);
    case "file":
      return deps.pythonRunFile(invocation.filePath!, invocation.argv);
    case "stdin":
      return { output: "", exitCode: 0 };
  }
}
