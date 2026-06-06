import { Plugin, WorkspaceLeaf } from 'obsidian';
import { AgentChatView, AGENT_VIEW_TYPE } from './agentChatView';

export default class OllamaAgentPlugin extends Plugin {
	async onload() {
		this.registerView(
			AGENT_VIEW_TYPE,
			(leaf) => new AgentChatView(leaf)
		);

        // Register the ribbon icon
        this.addRibbonIcon('bot', 'Open ollama agent', () => {
            void this.activateView();
        });

        // Add a command to open the view
        this.addCommand({
            id: 'open-agent-chat',
            name: 'Open chat view',
            callback: () => {
                void this.activateView();
            }
        });
	}

	async activateView() {
		const { workspace } = this.app;

		let leaf: WorkspaceLeaf | null | undefined = null;
		const leaves = workspace.getLeavesOfType(AGENT_VIEW_TYPE);

		if (leaves.length > 0) {
			leaf = leaves[0];
		} else {
			leaf = workspace.getRightLeaf(false);
			await leaf?.setViewState({ type: AGENT_VIEW_TYPE, active: true });
		}

		if (leaf) {
			void workspace.revealLeaf(leaf);
		}
	}

	onunload() {}
}
