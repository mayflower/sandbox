import type {
  FileInfo,
  WriteResult,
  EditResult,
  GrepMatch,
} from "@wasm-sandbox/runtime-contract";
import type { ShellRuntime } from "./shell.js";

export class FileOps {
  constructor(private shell: ShellRuntime) {}

  lsInfo(path: string): FileInfo[] {
    const entries = this.shell.listDir(path);
    if (!entries) return [];

    const items: FileInfo[] = [];
    for (const entry of entries) {
      if (entry === "." || entry === "..") continue;
      const fullPath = path.endsWith("/")
        ? `${path}${entry}`
        : `${path}/${entry}`;
      const isDir = this.shell.isDirectory(fullPath);
      const item: FileInfo = { path: fullPath, isDir };
      if (!isDir) {
        const content = this.shell.readFileBytes(fullPath);
        if (content) item.size = content.length;
      }
      items.push(item);
    }

    return items.sort((a, b) => a.path.localeCompare(b.path));
  }

  read(filePath: string, offset = 0, limit = 2000): string {
    if (!this.shell.fileExists(filePath)) {
      return `Error: File '${filePath}' not found`;
    }
    const content = this.shell.readFileBytes(filePath) ?? new Uint8Array(0);

    const text = new TextDecoder().decode(content);
    const lines = text.split("\n");
    // Remove trailing empty line from trailing newline
    if (lines.length > 0 && lines[lines.length - 1] === "") {
      lines.pop();
    }

    const sliced = lines.slice(offset, offset + limit);
    return sliced
      .map((line, i) => `${offset + i + 1}: ${line}`)
      .join("\n");
  }

  write(filePath: string, content: string): WriteResult {
    if (this.shell.fileExists(filePath)) {
      return { path: filePath, error: `File '${filePath}' already exists` };
    }

    // Ensure parent directory exists
    const dir = filePath.substring(0, filePath.lastIndexOf("/"));
    if (dir) {
      this.shell.run(`mkdir -p '${dir}'`);
    }

    const data = new TextEncoder().encode(content);
    this.shell.writeFile(filePath, data);
    return { path: filePath };
  }

  edit(
    filePath: string,
    oldString: string,
    newString: string,
    replaceAll = false,
  ): EditResult {
    if (!this.shell.fileExists(filePath)) {
      return { path: filePath, error: `Error: File '${filePath}' not found` };
    }

    const content = this.shell.readFileBytes(filePath);
    const text = new TextDecoder().decode(content!);

    // Count occurrences
    let count = 0;
    let idx = 0;
    while (true) {
      idx = text.indexOf(oldString, idx);
      if (idx === -1) break;
      count++;
      idx += oldString.length;
    }

    if (count === 0) {
      return {
        path: filePath,
        error: `Error: String not found in file: '${oldString}'`,
      };
    }

    if (count > 1 && !replaceAll) {
      return {
        path: filePath,
        error: `Error: String '${oldString}' appears multiple times. Use replaceAll=true to replace all occurrences.`,
      };
    }

    let newText: string;
    if (replaceAll) {
      newText = text.split(oldString).join(newString);
    } else {
      newText = text.replace(oldString, newString);
    }

    const data = new TextEncoder().encode(newText);
    this.shell.writeFile(filePath, data);
    return { path: filePath, occurrences: count };
  }

  globInfo(pattern: string, basePath = "/workspace"): FileInfo[] {
    const allFiles = this.collectAllPaths(basePath);
    const matched: FileInfo[] = [];

    for (const { path, isDir } of allFiles) {
      // Get relative path from basePath for matching
      const relPath = path.startsWith(basePath + "/")
        ? path.slice(basePath.length + 1)
        : path.slice(basePath.length);

      if (globMatch(relPath, pattern)) {
        matched.push({ path: relPath, isDir });
      }
    }

    return matched.sort((a, b) => a.path.localeCompare(b.path));
  }

  grepRaw(
    pattern: string,
    path = "/workspace",
    glob?: string,
  ): GrepMatch[] | string {
    // If path is a file, search just that file
    let allFiles: Array<{ path: string; isDir: boolean }>;
    if (this.shell.fileExists(path)) {
      allFiles = [{ path, isDir: false }];
    } else if (this.shell.isDirectory(path)) {
      allFiles = this.collectAllPaths(path);
    } else {
      return `Error: Path '${path}' not found`;
    }
    const matches: GrepMatch[] = [];

    for (const { path: filePath, isDir } of allFiles) {
      if (isDir) continue;
      if (glob && !globMatch(filePath.split("/").pop()!, glob)) continue;

      const content = this.shell.readFileBytes(filePath);
      if (!content) continue;

      const text = new TextDecoder().decode(content);
      const lines = text.split("\n");

      // Use literal string matching (like grep -F)
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(pattern)) {
          matches.push({
            path: filePath,
            line: i + 1,
            text: lines[i],
          });
        }
      }
    }

    return matches;
  }

  private collectAllPaths(
    basePath: string,
  ): Array<{ path: string; isDir: boolean }> {
    const result: Array<{ path: string; isDir: boolean }> = [];
    const queue = [basePath];

    while (queue.length > 0) {
      const dir = queue.shift()!;
      const entries = this.shell.listDir(dir);
      if (!entries) continue;

      for (const entry of entries) {
        if (entry === "." || entry === "..") continue;
        const fullPath = dir.endsWith("/")
          ? `${dir}${entry}`
          : `${dir}/${entry}`;
        const isDir = this.shell.isDirectory(fullPath);
        result.push({ path: fullPath, isDir });
        if (isDir) {
          queue.push(fullPath);
        }
      }
    }

    return result;
  }
}

/** Simple glob matcher supporting *, **, and ? */
function globMatch(path: string, pattern: string): boolean {
  // Convert glob to regex
  let regex = "^";
  let i = 0;
  while (i < pattern.length) {
    if (pattern[i] === "*" && pattern[i + 1] === "*") {
      if (pattern[i + 2] === "/") {
        regex += "(?:.*/)?";
        i += 3;
      } else {
        regex += ".*";
        i += 2;
      }
    } else if (pattern[i] === "*") {
      regex += "[^/]*";
      i++;
    } else if (pattern[i] === "?") {
      regex += "[^/]";
      i++;
    } else if (pattern[i] === ".") {
      regex += "\\.";
      i++;
    } else {
      regex += pattern[i];
      i++;
    }
  }
  regex += "$";

  return new RegExp(regex).test(path);
}
