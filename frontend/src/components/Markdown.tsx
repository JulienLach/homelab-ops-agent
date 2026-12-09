import type { ReactNode } from "react";

// Rendu Markdown minimal des réponses des agents : titres, listes, blocs de code, `code`, **gras**, liens.
// Construit des éléments React (jamais de HTML injecté) : le texte reste échappé par React, pas de XSS
type Block =
    | { type: "paragraph" | "heading" | "code"; text: string }
    | { type: "list"; ordered: boolean; items: string[] };

const FENCE = /^\s*```/;
const HEADING = /^#{1,6}\s+(.*)$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
// `code` | **gras** | [texte](http...) : seuls les liens http(s) deviennent cliquables
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function parseBlocks(text: string): Block[] {
    const blocks: Block[] = [];
    const lines = text.split("\n");
    let paragraph: string[] = [];
    const flushParagraph = () => {
        if (paragraph.length > 0) blocks.push({ type: "paragraph", text: paragraph.join("\n") });
        paragraph = [];
    };

    for (let index = 0; index < lines.length; index++) {
        const line = lines[index] ?? "";
        if (FENCE.test(line)) {
            flushParagraph();
            const code: string[] = [];
            while (++index < lines.length && !FENCE.test(lines[index] ?? "")) code.push(lines[index] ?? "");
            blocks.push({ type: "code", text: code.join("\n") });
        } else if (HEADING.test(line)) {
            flushParagraph();
            blocks.push({ type: "heading", text: line.replace(HEADING, "$1") });
        } else if (BULLET.test(line) || NUMBERED.test(line)) {
            flushParagraph();
            addListItem(blocks, line);
        } else if (line.trim() === "") {
            flushParagraph();
        } else {
            paragraph.push(line);
        }
    }
    flushParagraph();
    return blocks;
}

// Un élément de liste rejoint la liste précédente si elle est du même type, sinon en ouvre une
function addListItem(blocks: Block[], line: string): void {
    const ordered = NUMBERED.test(line);
    const item = line.replace(ordered ? NUMBERED : BULLET, "$1");
    const last = blocks.at(-1);
    if (last?.type === "list" && last.ordered === ordered) last.items.push(item);
    else blocks.push({ type: "list", ordered, items: [item] });
}

function renderInline(text: string): ReactNode[] {
    const nodes: ReactNode[] = [];
    let cursor = 0;
    for (const match of text.matchAll(INLINE)) {
        nodes.push(text.slice(cursor, match.index));
        const [, code, bold, label, url] = match;
        if (code !== undefined) nodes.push(<code key={match.index}>{code}</code>);
        else if (bold !== undefined) nodes.push(<strong key={match.index}>{renderInline(bold)}</strong>);
        else nodes.push(<a key={match.index} href={url} target="_blank" rel="noreferrer">{label}</a>);
        cursor = match.index + match[0].length;
    }
    nodes.push(text.slice(cursor));
    return nodes;
}

function renderBlock(block: Block, key: number): ReactNode {
    if (block.type !== "list") {
        if (block.type === "code") return <pre key={key}><code>{block.text}</code></pre>;
        return <p key={key} className={block.type === "heading" ? "md-heading" : undefined}>{renderInline(block.text)}</p>;
    }
    const items = block.items.map((item, index) => <li key={index}>{renderInline(item)}</li>);
    return block.ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>;
}

export function Markdown({ text }: { text: string }) {
    return <div className="markdown">{parseBlocks(text).map(renderBlock)}</div>;
}
