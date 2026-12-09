import { useEffect, useRef, useState, type FormEvent } from "react";
import { useChat } from "../hooks/useChat";
import { chatInputSchema } from "../validators/chat";

// Questions proposées quand la conversation est vide : ce que le tableau de bord ne montre pas
// (lecture des logs, synthèse de plusieurs sources, raisonnement sur les chiffres)
const SUGGESTIONS = [
    "Fais un bilan de santé du serveur et dis-moi ce qui mérite mon attention",
    "Y a-t-il des erreurs dans les derniers logs du backend ?",
    "Résume les derniers logs d'Ollama et signale les anomalies",
];

export function Chat() {
    const { messages, loading, error, send, reset } = useChat();
    const [input, setInput] = useState("");
    const [inputError, setInputError] = useState<string | null>(null);
    const messagesRef = useRef<HTMLUListElement>(null);

    // Suit la conversation : défile jusqu'au dernier message à chaque nouveau message
    useEffect(() => {
        const list = messagesRef.current;
        if (list) list.scrollTop = list.scrollHeight;
    }, [messages, loading]);

    function ask(question: string) {
        const parsed = chatInputSchema.safeParse(question);
        if (!parsed.success) {
            setInputError(parsed.error.issues[0]?.message ?? "Message invalide");
            return;
        }
        setInputError(null);
        setInput("");
        void send(parsed.data);
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        ask(input);
    }

    return (
        <section className="panel chat" aria-label="Chat avec l'agent">
            <div className="chat-header">
                <h2>Agent</h2>
                <button type="button" className="link-button" onClick={reset} disabled={loading || messages.length === 0}>
                    Nouvelle conversation
                </button>
            </div>
            <ul className="messages" ref={messagesRef}>
                {messages.length === 0 && !loading && (
                    <li className="empty">
                        <p className="muted">Pose une question sur l'état du serveur. L'agent interroge ses outils en lecture seule avant de répondre.</p>
                        <div className="suggestions">
                            {SUGGESTIONS.map((suggestion) => (
                                <button key={suggestion} type="button" className="chip" onClick={() => ask(suggestion)}>
                                    {suggestion}
                                </button>
                            ))}
                        </div>
                    </li>
                )}
                {messages.map((message, index) => (
                    <li key={index} className={`message message-${message.role}`}>
                        {message.content}
                        {message.toolsUsed && message.toolsUsed.length > 0 && (
                            <span className="tools-used">
                                {message.toolsUsed.map((tool) => (
                                    <code key={tool}>{tool}</code>
                                ))}
                            </span>
                        )}
                    </li>
                ))}
                {loading && <li className="message message-assistant pending">L'agent interroge le serveur…</li>}
            </ul>
            {error && <p className="error">{error}</p>}
            <form className="chat-form" onSubmit={handleSubmit}>
                <input
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder="Pose une question à l'agent"
                    disabled={loading}
                    aria-label="Question"
                />
                <button type="submit" className="button button-primary" disabled={loading}>
                    Envoyer
                </button>
            </form>
            {inputError && <p className="error">{inputError}</p>}
        </section>
    );
}
