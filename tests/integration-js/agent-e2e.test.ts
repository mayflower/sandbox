import { describe, it, expect } from "vitest";
import { FakeListChatModel } from "@langchain/core/utils/testing";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { MemorySaver } from "@langchain/langgraph-checkpoint";
import { createDeepAgent } from "deepagents";
import { WasmSandbox } from "@wasm-sandbox/deepagents-sandbox-js";
import { RuntimeCore } from "@wasm-sandbox/runtime-core";
import { ShellRuntime } from "@wasm-sandbox/runtime-core/shell";
import { WasmShell } from "wasmsh-browser";

function createSandbox(): WasmSandbox {
  const shellFactory = () => new WasmShell();
  const shell = new ShellRuntime(shellFactory(), shellFactory);
  const core = new RuntimeCore({ hostMode: "node", shell });
  return new WasmSandbox(core);
}

describe("JS agent E2E with deterministic model", () => {
  it("agent writes a file via write_file tool, artifact exists in sandbox", async () => {
    const sandbox = createSandbox();
    const callId = `call_${Date.now()}`;

    const model = new FakeListChatModel({
      responses: [
        new AIMessage({
          content: "",
          tool_calls: [
            {
              id: callId,
              name: "write_file",
              args: {
                file_path: "/workspace/agent-created.txt",
                content: "Created by deep agent via write_file tool",
              },
            },
          ],
        }) as unknown as string,
        "I wrote the file at /workspace/agent-created.txt.",
        "Done",
      ],
    });

    const agent = createDeepAgent({
      model,
      backend: sandbox,
      checkpointer: new MemorySaver(),
      name: "wasm-e2e",
    });

    const result = await agent.invoke(
      { messages: [new HumanMessage("Create a text file")] },
      {
        configurable: { thread_id: `e2e-${Date.now()}` },
        recursionLimit: 50,
      },
    );

    // Verify the write_file tool was called and succeeded
    const toolMessages = result.messages.filter(
      (m: any) => m._getType?.() === "tool",
    );
    expect(toolMessages.length).toBeGreaterThanOrEqual(1);
    expect((toolMessages[0].content as string)).toContain("Successfully wrote");

    // Verify the artifact actually exists in the sandbox
    const readResult = await sandbox.read("/workspace/agent-created.txt");
    expect(readResult).toContain("Created by deep agent");

    // Verify via execute too
    const execResult = await sandbox.execute("cat /workspace/agent-created.txt");
    expect(execResult.output).toContain("Created by deep agent");
    expect(execResult.exitCode).toBe(0);

    await sandbox.close();
  });

  it("agent executes a shell command, output captured correctly", async () => {
    const sandbox = createSandbox();

    // Pre-seed a file
    await sandbox.write("/workspace/data.txt", "line1\nline2\nline3");

    const callId = `call_${Date.now()}`;

    const model = new FakeListChatModel({
      responses: [
        new AIMessage({
          content: "",
          tool_calls: [
            {
              id: callId,
              name: "execute",
              args: {
                command: "cat /workspace/data.txt | grep line2",
              },
            },
          ],
        }) as unknown as string,
        "The grep found 'line2' in the file.",
        "Done",
      ],
    });

    const agent = createDeepAgent({
      model,
      backend: sandbox,
      checkpointer: new MemorySaver(),
      name: "wasm-e2e-exec",
    });

    const result = await agent.invoke(
      { messages: [new HumanMessage("Find line2 in data.txt")] },
      {
        configurable: { thread_id: `e2e-exec-${Date.now()}` },
        recursionLimit: 50,
      },
    );

    // Verify execute tool result contains the grep output
    const toolMessages = result.messages.filter(
      (m: any) => m._getType?.() === "tool",
    );
    expect(toolMessages.length).toBe(1);
    expect((toolMessages[0].content as string)).toContain("line2");

    // Verify final answer
    const lastMsg = result.messages[result.messages.length - 1];
    expect((lastMsg.content as string)).toContain("line2");

    await sandbox.close();
  });
});
