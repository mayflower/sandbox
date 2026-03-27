"""Deterministic Python deep-agent E2E tests using a fake model and real sidecar."""

import pytest
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage

from deepagents import create_deep_agent
from deepagents_wasm_sandbox import WasmSandbox


class FixedFakeChatModel(GenericFakeChatModel):
    """GenericFakeChatModel that returns self from bind_tools."""

    def bind_tools(self, tools, *, tool_choice=None, **kwargs):
        return self


@pytest.fixture(scope="module")
def sandbox():
    sb = WasmSandbox()
    sb.start()
    yield sb
    sb.stop()


class TestAgentE2E:
    def test_agent_writes_file_via_write_file_tool(self, sandbox: WasmSandbox):
        """Agent uses write_file tool, artifact exists in sandbox."""
        import time
        unique_path = f"/workspace/agent-py-{int(time.time())}.txt"

        model = FixedFakeChatModel(
            messages=iter([
                AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "name": "write_file",
                            "args": {
                                "file_path": unique_path,
                                "content": "Written by Python deep agent",
                            },
                            "id": "call_write_1",
                            "type": "tool_call",
                        }
                    ],
                ),
                AIMessage(content="I wrote the file successfully."),
            ]),
        )

        agent = create_deep_agent(model=model, backend=sandbox)
        result = agent.invoke(
            {"messages": [HumanMessage(content="Create a text file")]},
        )

        # Verify tool was called
        tool_msgs = [m for m in result["messages"] if m.type == "tool"]
        assert len(tool_msgs) >= 1
        assert unique_path in tool_msgs[0].content

        # Verify artifact exists in the real sandbox
        read_result = sandbox.read(unique_path)
        assert "Written by Python deep agent" in read_result

    def test_agent_executes_command_via_execute_tool(self, sandbox: WasmSandbox):
        """Agent uses execute tool, output captured correctly."""
        # Pre-seed a file
        sandbox.write("/workspace/agent-data.txt", "agent-line1\nagent-line2")

        model = FixedFakeChatModel(
            messages=iter([
                AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "name": "execute",
                            "args": {
                                "command": "cat /workspace/agent-data.txt | grep line2",
                            },
                            "id": "call_exec_1",
                            "type": "tool_call",
                        }
                    ],
                ),
                AIMessage(content="Found 'agent-line2' in the file."),
            ]),
        )

        agent = create_deep_agent(model=model, backend=sandbox)
        result = agent.invoke(
            {"messages": [HumanMessage(content="Find line2 in the data file")]},
        )

        # Verify execute tool result
        tool_msgs = [m for m in result["messages"] if m.type == "tool"]
        assert len(tool_msgs) >= 1
        assert "agent-line2" in tool_msgs[0].content

        # Verify final answer
        ai_msgs = [m for m in result["messages"] if m.type == "ai"]
        assert any("line2" in m.content for m in ai_msgs)
