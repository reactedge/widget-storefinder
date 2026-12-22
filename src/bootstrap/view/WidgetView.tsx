import {readPreviewConfig} from "../config/Config.ts";
import {TranslationStateProvider} from "../../state/Translation/TranslationStateProvider.tsx";
import {StorePreview} from "./StorePreview.tsx";

export function WidgetView({contract}: {contract: unknown}) {
    const config = readPreviewConfig(contract);
    return (
        <TranslationStateProvider translations={config.translations}>
            <StorePreview config={config} />
        </TranslationStateProvider>
    );
}
