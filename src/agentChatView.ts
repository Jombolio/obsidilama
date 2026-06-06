import { ItemView, WorkspaceLeaf, setIcon, Menu, MarkdownRenderer, TFile } from 'obsidian';
import { runAgenticLoop } from './agent';
import { Message } from './ollamaClient';

export const AGENT_VIEW_TYPE = 'ollama-agent-view';

const SYSTEM_PROMPT = `You are an intelligent Obsidian Vault assistant. You have access to tools that let you search and read notes in the user's vault. 
Use these tools to gather context before answering the user's questions. Only answer once you have sufficient information.`;

export class AgentChatView extends ItemView {
    query: string = '';
    messagesContainer!: HTMLElement;
    emptyStateContainer!: HTMLElement;
    inputArea!: HTMLTextAreaElement;
    conversationHistory: Message[] = [];
    
    // Mention state
    mentionSuggestionsEl!: HTMLElement;
    isMentioning: boolean = false;
    mentionQuery: string = '';
    mentionStartIndex: number = -1;
    mentionFiles: TFile[] = [];
    selectedMentionIndex: number = 0;
    
    // Chat Logging
    chatLogFile: TFile | null = null;

    constructor(leaf: WorkspaceLeaf) {
        super(leaf);
    }

    getViewType() {
        return AGENT_VIEW_TYPE;
    }

    getDisplayText() {
        return 'Ollama Agent';
    }
    
    getIcon() {
        return 'bot';
    }

    async onOpen() {
        this.resetConversation();

        const container = this.contentEl;
        container.empty();
        container.setCssStyles({ padding: '0' });
        container.setCssStyles({ overflow: 'hidden' });

        const viewContainer = container.createDiv({ cls: 'agent-view-container' });

        // Header
        const header = viewContainer.createDiv({ cls: 'agent-header' });
        header.createSpan({ text: `Agent Session ${new Date().toISOString().split('T')[0]}` });
        const menuBtn = header.createDiv({ cls: 'agent-header-menu' });
        setIcon(menuBtn, 'menu');
        
        menuBtn.onclick = (event) => {
            const menu = new Menu();
            menu.addItem((item) =>
                item
                    .setTitle('Clear chat')
                    .setIcon('trash')
                    .onClick(() => {
                        this.messagesContainer.empty();
                        this.emptyStateContainer.setCssStyles({ display: 'flex' });
                        this.resetConversation();
                    })
            );
            menu.showAtMouseEvent(event);
        };

        // Scroll Area
        const scrollArea = viewContainer.createDiv({ cls: 'agent-scroll-area' });

        // Empty State
        this.emptyStateContainer = scrollArea.createDiv({ cls: 'agent-empty-state' });
        
        const mainIcon = this.emptyStateContainer.createDiv({ cls: 'agent-empty-icon' });
        setIcon(mainIcon, 'sparkles');

        this.emptyStateContainer.createEl('h2', { text: 'Start a conversation' });
        this.emptyStateContainer.createEl('p', { text: 'Your AI assistant that can actively work with your vault.' });

        // Capabilities Card
        const capCard = this.emptyStateContainer.createDiv({ cls: 'agent-capabilities-card' });
        capCard.createEl('h3', { text: 'What can the agent do?' });
        const capList = capCard.createEl('ul');
        
        const caps = [
            { icon: 'search', text: 'Search and read files in your vault' },
            { icon: 'file-text', text: 'Create, modify, and organize notes' },
            { icon: 'globe', text: 'Search the web and fetch information' },
            { icon: 'git-commit', text: 'Execute multi-step tasks autonomously' }
        ];

        caps.forEach(cap => {
            const li = capList.createEl('li');
            const iconEl = li.createSpan({ cls: 'cap-icon' });
            setIcon(iconEl, cap.icon);
            li.createSpan({ text: cap.text });
        });

        const learnMore = capCard.createDiv({ cls: 'agent-learn-more' });
        const lmIcon = learnMore.createSpan();
        setIcon(lmIcon, 'monitor-play');
        learnMore.createSpan({ text: 'Learn more about Agent Mode' });

        // Init Button
        const initBtn = this.emptyStateContainer.createEl('button', { cls: 'agent-init-btn' });
        const initIcon = initBtn.createDiv({ cls: 'agent-init-icon' });
        setIcon(initIcon, 'sparkles');
        initIcon.setCssStyles({ color: 'white' });
        
        const initText = initBtn.createDiv({ cls: 'agent-init-text' });
        initText.createEl('strong', { text: 'Initialize vault context' });
        initText.createEl('span', { text: 'Help me understand your vault structure and organization' });
        
        initBtn.onclick = () => {
            this.inputArea.value = "List all markdown files in the root directory and summarize what this vault is mainly about.";
            void this.handleQuery();
        };

        // Examples Section
        const exSection = this.emptyStateContainer.createDiv({ cls: 'agent-examples-section' });
        exSection.createDiv({ cls: 'examples-title', text: 'TRY THESE EXAMPLES:' });

        const examples = [
            { icon: 'search', text: 'Find all notes tagged with #important' },
            { icon: 'file-text', text: 'Create a weekly summary of my meeting notes' },
            { icon: 'globe', text: 'Research productivity methods and create notes' },
            { icon: 'git-commit', text: 'Organize my research notes by topic' }
        ];

        examples.forEach(ex => {
            const btn = exSection.createEl('button', { cls: 'example-btn' });
            const iconEl = btn.createSpan({ cls: 'ex-icon' });
            setIcon(iconEl, ex.icon);
            btn.createSpan({ text: ex.text });
            
            btn.onclick = () => {
                this.inputArea.value = ex.text;
                void this.handleQuery();
            };
        });

        // Messages Container
        this.messagesContainer = scrollArea.createDiv({ cls: 'agent-messages-container' });

        // Input Area
        const inputAreaContainer = viewContainer.createDiv({ cls: 'agent-input-area' });
        inputAreaContainer.setCssStyles({ position: 'relative' });
        
        this.mentionSuggestionsEl = inputAreaContainer.createDiv({ cls: 'mention-suggestions' });
        
        const inputWrapper = inputAreaContainer.createDiv({ cls: 'agent-input-wrapper' });
        
        this.inputArea = inputWrapper.createEl('textarea');
        this.inputArea.placeholder = 'Message the agent... (@ to mention files)';
        this.inputArea.rows = 1;
        
        // Auto-resize textarea
        this.inputArea.addEventListener('input', () => {
            this.inputArea.setCssStyles({ height: 'auto' });
            this.inputArea.setCssStyles({ height: Math.min(this.inputArea.scrollHeight, 150) + 'px' });
            this.handleInputForMentions();
        });

        this.inputArea.addEventListener('keydown', (e) => {
            if (this.isMentioning) {
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    this.selectedMentionIndex = (this.selectedMentionIndex + 1) % this.mentionFiles.length;
                    this.renderMentionSuggestions();
                    return;
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    this.selectedMentionIndex = (this.selectedMentionIndex - 1 + this.mentionFiles.length) % this.mentionFiles.length;
                    this.renderMentionSuggestions();
                    return;
                } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const selectedFile = this.mentionFiles[this.selectedMentionIndex];
                    if (selectedFile) this.insertMention(selectedFile);
                    return;
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    this.closeMentions();
                    return;
                }
            }

            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void this.handleQuery();
            }
        });

        const sendBtn = inputWrapper.createEl('button', { cls: 'agent-send-btn' });
        setIcon(sendBtn, 'play');
        sendBtn.onclick = () => void this.handleQuery();
    }

    resetConversation() {
        this.conversationHistory = [
            { role: 'system', content: SYSTEM_PROMPT }
        ];
        this.chatLogFile = null;
    }

    handleInputForMentions() {
        const val = this.inputArea.value;
        const cursor = this.inputArea.selectionStart ?? val.length;
        
        const textBeforeCursor = val.substring(0, cursor);
        const match = textBeforeCursor.match(/@([^\s]*)$/);
        
        if (match) {
            this.isMentioning = true;
            this.mentionQuery = (match[1] || '').toLowerCase();
            this.mentionStartIndex = match.index!;
            this.updateMentionSuggestions();
        } else {
            this.closeMentions();
        }
    }

    updateMentionSuggestions() {
        const allFiles = this.app.vault.getMarkdownFiles();
        this.mentionFiles = allFiles
            .filter(f => f.path.toLowerCase().includes(this.mentionQuery))
            .slice(0, 10);
            
        if (this.mentionFiles.length > 0) {
            this.selectedMentionIndex = 0;
            this.renderMentionSuggestions();
            this.mentionSuggestionsEl.setCssStyles({ display: 'block' });
        } else {
            this.closeMentions();
        }
    }

    renderMentionSuggestions() {
        this.mentionSuggestionsEl.empty();
        this.mentionFiles.forEach((file, index) => {
            const item = this.mentionSuggestionsEl.createDiv({ cls: 'mention-item' });
            if (index === this.selectedMentionIndex) {
                item.addClass('is-selected');
            }
            item.setText(file.path);
            item.onclick = () => {
                this.insertMention(file);
            };
        });
    }

    mentionedFilesMap: Map<string, string> = new Map();

    insertMention(file: TFile) {
        if (!file) return;
        const val = this.inputArea.value;
        const cursorEnd = this.inputArea.selectionStart ?? val.length;
        const before = val.substring(0, this.mentionStartIndex);
        const after = val.substring(cursorEnd);
        
        const insertion = `@[${file.name}] `;
        this.inputArea.value = before + insertion + after;
        
        // Track the mapping to pass the full path to the LLM later
        this.mentionedFilesMap.set(`@[${file.name}]`, file.path);
        
        this.inputArea.selectionStart = this.inputArea.selectionEnd = before.length + insertion.length;
        
        this.closeMentions();
        this.inputArea.focus();
    }

    closeMentions() {
        this.isMentioning = false;
        this.mentionSuggestionsEl.setCssStyles({ display: 'none' });
        this.mentionSuggestionsEl.empty();
    }

    async handleQuery() {
        const userQuery = this.inputArea.value.trim();
        if (!userQuery) return;
        
        // Hide empty state if it's the first message
        this.emptyStateContainer.setCssStyles({ display: 'none' });

        // Initialize chat log file if it doesn't exist
        if (!this.chatLogFile) {
            const now = new Date();
            const dateStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0') + '_' + String(now.getHours()).padStart(2, '0') + '-' + String(now.getMinutes()).padStart(2, '0');
            const logPath = `.ollama/.chatlogs/Chat_${dateStr}.md`;
            
            let ollamaFolder = this.app.vault.getAbstractFileByPath('.ollama');
            if (!ollamaFolder) {
                await this.app.vault.createFolder('.ollama');
            }
            
            let chatlogsFolder = this.app.vault.getAbstractFileByPath('.ollama/.chatlogs');
            if (!chatlogsFolder) {
                await this.app.vault.createFolder('.ollama/.chatlogs');
            }
            
            this.chatLogFile = await this.app.vault.create(logPath, `# Agent Chat Session - ${now.toLocaleString()}\n\n`);
        }

        // Clear input
        this.inputArea.value = '';
        this.inputArea.setCssStyles({ height: 'auto' });

        // Append user query visually
        const userMsgEl = this.messagesContainer.createDiv({ cls: 'agent-msg user-msg' });
        userMsgEl.setText(userQuery);
        
        // Build the backend query with full paths
        let backendQuery = userQuery;
        let metadataLines: string[] = [];
        this.mentionedFilesMap.forEach((path, mentionKey) => {
            if (userQuery.includes(mentionKey)) {
                metadataLines.push(`${mentionKey} is a [File] with exact path: ${path}`);
            }
        });

        if (metadataLines.length > 0) {
            backendQuery += `\n\n<ADDITIONAL_METADATA>\nThe user has mentioned some items. Here is the extra information:\n${metadataLines.join('\n')}\n</ADDITIONAL_METADATA>`;
        }
        
        this.conversationHistory.push({ role: 'user', content: backendQuery });
        
        if (this.chatLogFile) {
            await this.app.vault.process(this.chatLogFile, (data) => data + `**User:**\n${userQuery}\n\n`);
        }
        
        // Append Agent placeholder
        const agentMsgEl = this.messagesContainer.createDiv({ cls: 'agent-msg assistant-msg' });
        const statusSpan = agentMsgEl.createSpan({ text: 'Agent is starting...' });
        statusSpan.setCssStyles({ color: 'var(--text-muted)' });
        statusSpan.setCssStyles({ fontStyle: 'italic' });
        
        const contentSpan = agentMsgEl.createDiv();
        contentSpan.setCssStyles({ whiteSpace: 'pre-wrap' });
        contentSpan.setCssStyles({ marginTop: '8px' });

        // Scroll to bottom
        this.scrollToBottom();

        const result = await runAgenticLoop(this.app, this.conversationHistory, (progressMsg: string) => {
            statusSpan.setText(progressMsg);
            this.scrollToBottom();
        });

        this.conversationHistory.push({ role: 'assistant', content: result });

        if (this.chatLogFile) {
            await this.app.vault.process(this.chatLogFile, (data) => data + `**Agent:**\n${result}\n\n---\n\n`);
        }

        statusSpan.setCssStyles({ display: 'none' });
        contentSpan.empty();
        await MarkdownRenderer.render(this.app, result, contentSpan, '', this);
        this.scrollToBottom();
    }

    scrollToBottom() {
        const scrollArea = this.contentEl.querySelector('.agent-scroll-area');
        if (scrollArea) {
            scrollArea.scrollTop = scrollArea.scrollHeight;
        }
    }

    async onClose() {
        // Cleanup if necessary
    }
}
