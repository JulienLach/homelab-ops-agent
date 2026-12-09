// Mini-courbe SVG (0 à 100 %) : pas besoin d'une librairie de graphiques pour une seule ligne
const WIDTH = 100;
const HEIGHT = 28;

export function Sparkline({ values, label }: { values: number[]; label: string }) {
    if (values.length < 2) return null;
    const step = WIDTH / (values.length - 1);
    const points = values.map((value, index) => `${(index * step).toFixed(1)},${(HEIGHT - (value / 100) * HEIGHT).toFixed(1)}`);
    return (
        <svg className="sparkline" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={label}>
            <polygon className="sparkline-area" points={`0,${HEIGHT} ${points.join(" ")} ${WIDTH},${HEIGHT}`} />
            <polyline className="sparkline-line" points={points.join(" ")} />
        </svg>
    );
}
