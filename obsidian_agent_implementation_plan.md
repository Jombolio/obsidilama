# Obsidian Local Agent Implementation Plan
**Architecting an autonomous, privacy-first AI helper using Ollama and the Obsidian API.**

> **Executive Summary**
> This document outlines the end-to-end implementation for building an Obsidian extension that acts as an agentic helper. By bridging Obsidian's internal Vault APIs with a local Ollama model capable of function calling, this architecture avoids the strict context window limitations of standard LLMs, allowing the model to autonomously search, read, and aggregate vault data dynamically.

---

## Phase 1: Development Environment Setup
The foundation of any Obsidian plugin is a Node.js-based TypeScript project. The plugin will run inside the Electron environment provided by Obsidian.

1. **Bootstrap the repository:** Clone the official `obsidian-sample-plugin` to act as your boilerplate.
2. **Dependencies:** Run `npm install`. You will likely only need default Obsidian API types, though you may optionally include a lightweight HTTP client if you prefer it over native `fetch`.
3. **Manifest configuration:** Update `manifest.json` with the appropriate ID (e.g., `obsidian-ollama-agent`), name, and minimum Obsidian version requirements.
4. **Hot Reloading:** Ensure you configure your build script to output the compiled `main.js` directly into your test vault's `.obsidian/plugins/` directory for rapid iteration.

---

## Phase 2: The Eyes & Hands (Vault API Integration)
The plugin must expose safe, encapsulated methods to interact with the user's file system. These methods will later be bound to the LLM's tools.

### 1. Listing and Finding Files
To give the agent a map of the vault, implement a file resolution method. You cannot send the whole map at once; instead, return files based on directories or extensions.

```typescript
async function listMarkdownFiles(app: App, folderPath: string): Promise<string[]> {
    const files = app.vault.getMarkdownFiles();
    // Filter by specific path if requested
    return files
        .filter(f => f.path.startsWith(folderPath))
        .map(f => f.path);
}
```

### 2. Reading Content
When the model identifies a file of interest, it needs to read its content. Use `cachedRead` for speed, falling back to `read` if bypassing cache is necessary.

```typescript
async function readNoteContent(app: App, filePath: string): Promise<string | null> {
    const file = app.vault.getAbstractFileByPath(filePath);
    if (file instanceof TFile) {
        return await app.vault.cachedRead(file);
    }
    return null;
}
```

### 3. Keyword Search Implementation
Since standard local LLMs don't natively understand vector search without an external database, implementing a fast substring or regex search via Obsidian's API allows the agent to find needles in the haystack.

---

## Phase 3: The Brain (Ollama API Connection)
Your plugin will communicate with the locally hosted Ollama server via standard REST requests to `http://localhost:11434/api/chat`. Crucially, you must use a model trained for tool calling, such as `llama3.1`, `llama3.2`, or `qwen2.5`.

Your payload to Ollama will include the message history and a strict JSON Schema definition of available tools.

```javascript
const ollamaPayload = {
    model: "llama3.2",
    messages: conversationHistory,
    tools: [
        {
            type: "function",
            function: {
                name: "search_vault",
                description: "Search note titles and contents for a keyword.",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string", description: "The search term" }
                    },
                    required: ["query"]
                }
            }
        },
        // Additional tools: read_note, list_folder
    ]
};
```

---

## Phase 4: Architecture & The Agentic Loop
The core of an agent is not a single prompt-response, but a continuous loop (a `while` loop in your plugin's logic) that only terminates when the LLM signals it has enough information to answer the user's initial query.

### Architecture Diagram

```mermaid
sequenceDiagram
    participant U as User
    participant P as Obsidian Plugin (Controller)
    participant V as Vault API & Files
    participant O as Ollama API (Local LLM)
    
    U->>P: 1. Query ("Summarize project X")
    loop Agentic Loop
        P->>O: 2. Send Query & Tool Schema
        O-->>P: 3. Request Tool Call (e.g. search_vault)
        P->>V: 4. Execute Search
        V-->>P: 5. Search Results
        Note over P,O: 6. Inject Context and Repeat Loop
    end
    O-->>P: Generate Final Output
    P-->>U: 7. Final Reply
```

### Step-by-Step Loop Execution Logic
1. **Initialization:** The user types a prompt. The plugin grabs this text, formats it as an Obsidian message, and appends the system prompt defining its "personality" and tools.
2. **Inference Request:** The message array is sent to Ollama via HTTP POST.
3. **Tool Request Evaluation:** Ollama responds. The plugin checks the response payload. If `message.tool_calls` is present, the LLM has elected to use a tool rather than generate a final text answer.
4. **Local Execution:** The plugin maps the tool name (e.g., `search_vault`) to the TypeScript function built in Phase 2. It executes the function using the arguments parsed from the LLM's response.
5. **Context Injection:** The output from the Vault API (the search results or file content) is formatted into a new message of type `tool`. This message is pushed onto the `conversationHistory` array.
6. **Re-Prompting:** The plugin immediately calls the Ollama API again, passing the newly updated conversation array. The LLM processes the new information and decides whether to output a final answer or call another tool.

---

## Phase 5: Technical Considerations & Next Steps
Building this agent locally introduces specific challenges regarding context management and system performance:

* **Context Window Management:** Vaults can be massive. When a tool reads a note, the plugin should probably truncate the note to a maximum character limit before passing it to Ollama to prevent exceeding the model's context window (typically 8k or 128k tokens for recent Llama models).
* **Handling Hallucinations:** Smaller models (like 7B or 8B parameter variants) may occasionally invent tool parameters or hallucinate tool names. Ensure your plugin logic utilizes strict `try/catch` blocks when parsing the `tool_calls` payload. If an invalid call occurs, automatically inject a tool response back to the model stating "Error: Invalid tool or parameters used. Please try again."
* **UX Feedback:** Because local inference can be slow, the plugin UI must show exactly what the agent is doing in real-time. Render a loading spinner with text updates such as *"Agent is reading 'Meeting Notes Oct 12.md'..."* based on the active tool calls.
