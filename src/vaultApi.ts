import { App, TFile } from 'obsidian';

export async function listMarkdownFiles(app: App, folderPath: string = ''): Promise<string[]> {
    const files = app.vault.getMarkdownFiles();
    return files
        .filter(f => f.path.startsWith(folderPath))
        .map(f => f.path);
}

export async function readNoteContent(app: App, filePath: string): Promise<string | null> {
    const file = app.vault.getAbstractFileByPath(filePath);
    if (file instanceof TFile) {
        return await app.vault.cachedRead(file);
    }
    return null;
}

export async function searchVault(app: App, query: string): Promise<{ path: string, match: string }[]> {
    const files = app.vault.getMarkdownFiles();
    const results: { path: string, match: string }[] = [];
    
    // Very basic regex-based search
    const regex = new RegExp(query, 'gi');
    
    for (const file of files) {
        const content = await app.vault.cachedRead(file);
        if (regex.test(content) || regex.test(file.basename)) {
            // Find a snippet
            const matchIndex = content.search(regex);
            let snippet = '';
            if (matchIndex !== -1) {
                const start = Math.max(0, matchIndex - 50);
                const end = Math.min(content.length, matchIndex + query.length + 50);
                snippet = content.substring(start, end).replace(/\n/g, ' ') + '...';
            } else {
                snippet = 'Matched in title.';
            }
            results.push({ path: file.path, match: snippet });
            
            // Limit results to avoid massive payloads
            if (results.length >= 10) break;
        }
    }
    
    return results;
}

export async function writeNote(app: App, filename: string, content: string, mode: 'create' | 'overwrite' | 'append' = 'create'): Promise<string> {
    const safeFilename = filename.replace(/\\/g, '/').split('/').pop() || 'untitled.md';
    const folderPath = '.ollama';
    const filePath = `${folderPath}/${safeFilename}`;

    const folder = app.vault.getAbstractFileByPath(folderPath);
    if (!folder) {
        await app.vault.createFolder(folderPath);
    }

    const file = app.vault.getAbstractFileByPath(filePath);
    
    if (file instanceof TFile) {
        if (mode === 'create') {
            return `Error: The file "${safeFilename}" already exists. Please consult the user on whether they want to 'overwrite' it, 'append' to it, or create a different filename.`;
        } else if (mode === 'overwrite') {
            await app.vault.modify(file, content);
            return `Successfully overwritten ${filePath}`;
        } else if (mode === 'append') {
            const oldContent = await app.vault.read(file);
            await app.vault.modify(file, oldContent + '\n' + content);
            return `Successfully appended to ${filePath}`;
        }
    }

    await app.vault.create(filePath, content);
    return `Successfully created ${filePath}`;
}

