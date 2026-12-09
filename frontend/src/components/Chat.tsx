import { useEffect, useRef, useState, type FormEvent } from "react";
import { useChat } from "../hooks/useChat";
import { Markdown } from "./Markdown";
import { sendChat, sendHermesChat } from "../services/api";
import { chatInputSchema } from "../validators/chat";

type AgentId = "local" | "hermes";

interface AgentProfile {
    tab: string;
    intro: string;
    pending: string;
    placeholder: string;
    suggestions: string[]; // questions proposées quand la conversation est vide
}

const AGENTS: Record<AgentId, AgentProfile> = {
    local: {
        tab: "Agent local",
        intro: "Pose une question sur l'état du serveur. L'agent interroge ses outils en lecture seule avant de répondre.",
        pending: "L'agent interroge le serveur…",
        placeholder: "Pose une question à l'agent",
        // Ce que le tableau de bord ne montre pas : lecture des logs, synthèse de plusieurs sources
        suggestions: [
            "Fais un bilan de santé du serveur et dis-moi ce qui mérite mon attention",
            "Y a-t-il des erreurs dans les derniers logs du backend ?",
            "Résume les derniers logs d'Ollama et signale les anomalies",
        ],
    },
    hermes: {
        tab: "Hermès",
        intro: "Hermès, ton agent personnel (LLM cloud), avec toutes ses capacités : terminal, web, mémoire, tâches planifiées.",
        pending: "Hermès travaille…",
        placeholder: "Demande ce que tu veux à Hermès",
        suggestions: [
            "Que sais-tu faire sur ce serveur ?",
            "Quels paquets peuvent être mis à jour sur le serveur ?",
            "Quelles sont tes tâches planifiées ?",
        ],
    },
};

// Un historique par agent : changer d'onglet ne perd pas la conversation en cours
export function Chat({ hermesEnabled }: { hermesEnabled: boolean }) {
    const [agentId, setAgentId] = useState<AgentId>("local");
    const local = useChat(sendChat);
    const hermes = useChat(sendHermesChat);
    const { messages, loading, error, send, reset } = agentId === "hermes" ? hermes : local;
    const agent = AGENTS[agentId];
    const [input, setInput] = useState("");
    const [inputError, setInputError] = useState<string | null>(null);
    const messagesRef = useRef<HTMLUListElement>(null);

    // Suit la conversation : défile jusqu'au dernier message à chaque nouveau message
    useEffect(() => {
        const list = messagesRef.current;
        if (list) list.scrollTop = list.scrollHeight;
    }, [messages, loading]);

    function switchAgent(id: AgentId) {
        setAgentId(id);
        setInputError(null);
    }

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
                {hermesEnabled ? (
                    <div className="tabs" role="tablist" aria-label="Agent">
                        {(Object.keys(AGENTS) as AgentId[]).map((id) => (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={agentId === id}
                                className="tab"
                                onClick={() => switchAgent(id)}
                            >
                                {AGENTS[id].tab}
                            </button>
                        ))}
                    </div>
                ) : (
                    <h2>Agent</h2>
                )}
                <button type="button" className="link-button" onClick={reset} disabled={loading || messages.length === 0}>
                    Nouvelle conversation
                </button>
            </div>
            <ul className="messages" ref={messagesRef}>
                {messages.length === 0 && !loading && (
                    <li className="empty">
                        <p className="muted">{agent.intro}</p>
                        <div className="suggestions">
                            {agent.suggestions.map((suggestion) => (
                                <button key={suggestion} type="button" className="chip" onClick={() => ask(suggestion)}>
                                    {suggestion}
                                </button>
                            ))}
                        </div>
                    </li>
                )}
                {messages.map((message, index) => (
                    <li key={index} className={`message message-${message.role}`}>
                        {message.role === "assistant" ? <Markdown text={message.content} /> : message.content}
                        {message.toolsUsed && message.toolsUsed.length > 0 && (
                            <span className="tools-used">
                                {message.toolsUsed.map((tool) => (
                                    <code key={tool}>{tool}</code>
                                ))}
                            </span>
                        )}
                    </li>
                ))}
                {loading && <li className="message message-assistant pending">{agent.pending}</li>}
            </ul>
            {error && <p className="error">{error}</p>}
            <form className="chat-form" onSubmit={handleSubmit}>
                <input
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder={agent.placeholder}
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
