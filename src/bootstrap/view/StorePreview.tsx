import {WIDGET_ID, type PreviewWidgetConfig} from "../config/Config.ts";
import {useTranslationState} from "../../state/Translation/useTranslationState.ts";

export function StorePreview({config}: {config: PreviewWidgetConfig}) {
    const {t} = useTranslationState();
    const title = t("Find a store");

    return (
        <section className={`reactedge-${WIDGET_ID}`} aria-label={title}>
            <h2>{title}</h2>
            <ul>
                {config.data.stores.map(store => (
                    <li key={`${store.name}-${store.lat}-${store.lng}`}>
                        <strong>{store.name}</strong> {store.hours}
                    </li>
                ))}
            </ul>
        </section>
    );
}
