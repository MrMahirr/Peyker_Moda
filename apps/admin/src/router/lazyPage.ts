import { lazy, ComponentType } from 'react';

export function lazyPage<M, K extends keyof M>(
    loader: () => Promise<M>,
    name: K
) {
    type ComponentProps = M[K] extends ComponentType<infer P> ? P : Record<string, unknown>;
    return lazy(() =>
        loader().then((m) => ({
            default: m[name] as unknown as ComponentType<ComponentProps>,
        }))
    );
}
