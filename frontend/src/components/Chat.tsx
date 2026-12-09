import { useState, type FormEvent } from "react";
import { useChat } from "../hooks/useChat";
import { chatInputSchema } from "../validators/chat";

export function Chat() {
    const { messages, loading, error, send } = useChat();
    const [input, setInput] = useState("");
    const [inputError, setInputError] = useState<string | null>(null);

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const parsed = chatInputSchema.safeParse(input);
        if (!parsed.success) {
            setInputError(parsed.error.issues[0]?.message ?? "Message invalide");
            return;
        }
        setInputError(null);
        setInput("");
        void send(parsed.data);
    }

    return (
        <section className="card">
            <h2>Chat avec l'agent</h2>
            <ul className="messages">
                {messages.map((message, index) => (
                    <li key={index} className={`message message-${message.role}`}>
                        {message.content}
                        {message.toolsUsed && message.toolsUsed.length > 0 && (
                            <span className="tools-used">Outils : {message.toolsUsed.join(", ")}</span>
                        )}
                    </li>
                ))}
                {loading && <li className="message message-assistant pending">L'agent réfléchit…</li>}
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
                <button type="submit" disabled={loading}>
                    Envoyer
                </button>
            </form>
            {inputError && <p className="error">{inputError}</p>}
        </section>
    );
}
