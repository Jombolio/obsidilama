const toolsSchema = [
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
    }
];

const messages = [
    { role: 'user', content: 'List all markdown files' }
];

fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        model: 'qwen2.5:14b',
        messages,
        tools: toolsSchema,
        stream: false
    })
}).then(res => res.text()).then(console.log).catch(console.error);
