import { useState } from "react";
import type { ChatMessage } from "../interfaces/chat";

// Le backend est sans état : l'historique vit ici et part avec chaque question
const MAX_HISTORY_MESSAGES = 20;

// sendMessages : la fonction d'api.ts qui joint l'agent voulu (local ou Hermes)
export function useChat(sendMessages: (messages: ChatMessage[]) => Promise<ChatMessage>) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function send(content: string) {
        const history = [...messages, { role: "user" as const, content }].slice(-MAX_HISTORY_MESSAGES);
        setMessages(history);
        setLoading(true);
        setError(null);
        try {
            const reply = await sendMessages(history);
            setMessages([...history, reply]);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setLoading(false);
        }
    }

    function reset() {
        setMessages([]);
        setError(null);
    }

    return { messages, loading, error, send, reset };
}
