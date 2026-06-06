import { requestUrl } from 'obsidian';

export interface Message {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string;
    tool_calls?: any[];
    name?: string; // used for tool responses
}

export const toolsSchema = [
    {
        type: 'function',
        function: {
            name: 'list_markdown_files',
            description: 'List all markdown files in a specific folder. Use an empty string for the root folder.',
            parameters: {
                type: 'object',
                properties: {
                    folderPath: { type: 'string', description: 'The folder path to list files from' }
                },
                required: ['folderPath']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'read_note_content',
            description: 'Read the full content of a specific markdown file.',
            parameters: {
                type: 'object',
                properties: {
                    filePath: { type: 'string', description: 'The exact path of the markdown file to read' }
                },
                required: ['filePath']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'search_vault',
            description: 'Search note titles and contents for a keyword or regex pattern.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string', description: 'The search term or pattern' }
                },
                required: ['query']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'write_note',
            description: 'Write a new markdown file. Files are strictly saved in the .ollama folder. If the file already exists and mode is "create", an error will be returned prompting you to ask the user for permission to overwrite or append.',
            parameters: {
                type: 'object',
                properties: {
                    filename: { type: 'string', description: 'The name of the file to create, e.g. "meeting_notes.md"' },
                    content: { type: 'string', description: 'The markdown content to write to the file' },
                    mode: { type: 'string', enum: ['create', 'overwrite', 'append'], description: 'How to handle existing files. Default is create.' }
                },
                required: ['filename', 'content']
            }
        }
    }
];

export async function chatWithOllama(messages: Message[], model: string = 'qwen2.5:14b'): Promise<Message> {
    try {
        const response = await requestUrl({
            url: 'http://127.0.0.1:11434/api/chat',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model,
                messages,
                tools: toolsSchema,
                stream: false
            })
        });

        if (response.status !== 200) {
            throw new Error(`HTTP ${response.status}: ${response.text}`);
        }
        
        let data = response.json;
        if (!data) {
            try {
                data = JSON.parse(response.text);
            } catch (_e) {
                throw new Error(`Failed to parse Ollama JSON response: ${response.text}`);
            }
        }

        if (!data || !data.message) {
            throw new Error(`Invalid response format from Ollama: ${JSON.stringify(data)}`);
        }

        return data.message;
    } catch (error: unknown) {
        console.error("Error communicating with Ollama:", error);
        throw new Error((error as Error).message || String(error));
    }
}
