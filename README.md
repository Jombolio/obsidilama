# Obsidian Ollama Agent

**An autonomous, privacy-first AI helper for Obsidian, powered by local Ollama models.**

Obsidian Ollama Agent bridges Obsidian's internal Vault APIs with a local Ollama model capable of function calling. It avoids the strict context window limitations of standard LLMs by allowing the model to autonomously search, read, and aggregate vault data dynamically in a continuous reasoning loop.

---

## ✨ Features

- **🔒 100% Local & Private:** No API keys, no subscriptions, no cloud telemetry. Everything runs entirely locally on your machine via Ollama.
- **🛠️ Agentic Tool Calling:** The model doesn't just guess your notes. It actively uses tools to:
  - List files in directories.
  - Search your vault for keywords.
  - Read full note contents into its context window.
- **🧠 Context Persistence:** The chat interface maintains memory throughout the session, allowing you to ask follow-up questions about the data it has retrieved.
- **🎨 Modern UI:** A sleek, fully integrated Obsidian right-sidebar tab (`ItemView`) with a beautiful empty state and quick-action example pills.
- **⚡ Hot-Reload Ready:** Fully compatible with Obsidian's developer tools for immediate UI updates during development.

---

## 🚀 Prerequisites

1. **Obsidian:** Ensure you have the latest version of the Obsidian desktop app.
2. **Ollama:** You must have [Ollama](https://ollama.ai/) installed and running locally on your machine.
3. **Model:** The plugin defaults to using `qwen2.5:14b`, which is highly capable of tool calling. Run the following command in your terminal before using the agent:
   ```bash
   ollama run qwen2.5:14b
   ```

---

## 📦 Installation

Since this plugin is actively being developed and not yet in the community store, you must install it manually:

1. Open your terminal and clone this repository.
2. Run `npm install` to install the dependencies.
3. Run `npm run build` to compile the plugin.
4. Open your Obsidian vault folder and navigate to the hidden `.obsidian/plugins` directory.
5. Create a folder named `obsidian-ollama-agent`.
6. Copy `main.js`, `manifest.json`, and `styles.css` into that newly created folder.
7. Open Obsidian, go to **Settings > Community plugins**, turn off **Safe Mode**, and enable **Ollama Agent**.

*(Tip: For development, create a directory junction/symlink from your vault's plugins folder to this project directory so `npm run dev` instantly hot-reloads your changes!)*

---

## 💻 Usage

1. **Start the Agent:** Click the **Bot icon** (`🤖`) in the left ribbon menu, or trigger the `Open Ollama Agent Chat` command from the Command Palette (`Ctrl/Cmd + P`).
2. **The Interface:** The agent will open natively in your right sidebar. 
3. **Initialize Context:** Click the **Initialize Vault Context** button to instruct the agent to quickly scan your root directory and summarize what your vault is about.
4. **Chat:** Ask it anything! Try queries like:
   - *"Find all my notes tagged with #important"*
   - *"Read my 'Meeting Notes Oct 12' and summarize the action items."*
5. **Clear Chat:** Click the hamburger menu at the top right of the agent panel and select **Clear chat** to wipe its memory and start a fresh session.

---

## 🛠️ Architecture

The core of the agent is a `while` loop that acts as an autonomous controller. 

When you ask a question, the plugin formats it as an Obsidian message along with a strict JSON schema of available Vault API tools. It sends this to `http://127.0.0.1:11434/api/chat` using Obsidian's internal `requestUrl` (to perfectly bypass Chromium CORS enforcement).

If the LLM decides it needs more context, it returns a `tool_calls` array instead of text. The plugin executes the local TypeScript functions (e.g., regex search or `cachedRead`), appends the findings to the context, and automatically pings Ollama again until a final, synthesized answer is reached.

---

## 📜 License

This project is open-source and licensed under the [0-BSD License](LICENSE).
