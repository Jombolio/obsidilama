import { App, Notice } from 'obsidian';
import { Message, chatWithOllama } from './ollamaClient';
import { listMarkdownFiles, readNoteContent, searchVault, writeNote } from './vaultApi';

export async function runAgenticLoop(app: App, messages: Message[], onProgress: (msg: string) => void): Promise<string> {
    let loopCount = 0;
    const MAX_LOOPS = 5; // prevent infinite loops

    while (loopCount < MAX_LOOPS) {
        loopCount++;
        onProgress(`Thinking... (Step ${loopCount})`);
        
        try {
            const responseMessage = await chatWithOllama(messages);
            messages.push(responseMessage);

            if (responseMessage.tool_calls && responseMessage.tool_calls.length > 0) {
                // Execute tools
                for (const toolCall of responseMessage.tool_calls) {
                    const functionName = toolCall.function.name;
                    const rawArgs = toolCall.function.arguments;
                    const args = typeof rawArgs === 'string' ? JSON.parse(rawArgs || '{}') : (rawArgs || {});
                    
                    onProgress(`Using tool: ${functionName}`);
                    
                    let toolResultStr = "";
                    try {
                        if (functionName === 'list_markdown_files') {
                            const files = await listMarkdownFiles(app, args.folderPath || '');
                            toolResultStr = JSON.stringify(files);
                        } else if (functionName === 'read_note_content') {
                            const content = await readNoteContent(app, args.filePath);
                            toolResultStr = content ? content.substring(0, 4000) : "File not found."; // Truncate to prevent context overflow
                        } else if (functionName === 'search_vault') {
                            const results = await searchVault(app, args.query);
                            toolResultStr = JSON.stringify(results);
                        } else if (functionName === 'write_note') {
                            const result = await writeNote(app, args.filename, args.content, args.mode);
                            toolResultStr = result;
                        } else {
                            toolResultStr = `Error: unknown tool ${functionName}`;
                        }
                    } catch (e: unknown) {
                        toolResultStr = `Error executing tool: ${(e as Error).message || String(e)}`;
                    }

                    messages.push({
                        role: 'tool',
                        name: functionName,
                        content: toolResultStr
                    });
                }
            } else {
                // The agent provided a final response without calling a tool
                return responseMessage.content;
            }
        } catch (error: unknown) {
            console.error(error);
            new Notice(`Ollama Error: ${(error as Error).message || String(error)}`);
            return `An error occurred while communicating with Ollama:\n\n${(error as Error).message || String(error)}\n\nPlease check the Obsidian developer console (Ctrl+Shift+I) for more details.`;
        }
    }

    return "Reached maximum number of agent steps without a final answer.";
}
