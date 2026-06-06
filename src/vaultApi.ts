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
