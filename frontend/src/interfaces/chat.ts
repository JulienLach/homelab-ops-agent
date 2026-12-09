export interface ChatMessage {
    role: "user" | "assistant";
    content: string;
    toolsUsed?: string[]; // outils appelés par l'agent pour répondre (réponses uniquement)
}
