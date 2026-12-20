import type { PreviewProps } from "../../../api/types/ssr.js";
import { WIDGET_ID } from "../config/Config.ts";
import { parseConfig } from "../config/ConfigSchema.ts";

export function WidgetComponent({ contract }: PreviewProps) {
    const { data, translations } = parseConfig(contract);
    const title = translations?.["Find a store"] ?? "Find a store";

    return (
        <section className={`reactedge-${WIDGET_ID}`} aria-label={title}>
            <h2>{title}</h2>
            <ul>
                {data.stores.map(store => (
                    <li key={`${store.name}-${store.lat}-${store.lng}`}>
                        <strong>{store.name}</strong> {store.hours}
                    </li>
                ))}
            </ul>
        </section>
    );
}
