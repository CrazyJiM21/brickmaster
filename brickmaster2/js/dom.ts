export function byId(id: 'builds'): HTMLDialogElement;
export function byId(id: 'build-row'): HTMLTemplateElement;
export function byId(id: string): HTMLElement;
export function byId(id: string) {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing #${id}`);
    return element;
}
