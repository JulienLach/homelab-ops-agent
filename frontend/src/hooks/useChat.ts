import { useState } from "react";
import type { ChatMessage } from "../interfaces/chat";
import { sendChat } from "../services/api";

// Le backend est sans état : l'historique vit ici et part avec chaque question
const MAX_HISTORY_MESSAGES = 20;

export function useChat() {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function send(content: string) {
        const history = [...messages, { role: "user" as const, content }].slice(-MAX_HISTORY_MESSAGES);
        setMessages(history);
        setLoading(true);
        setError(null);
        try {
            const reply = await sendChat(history);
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
