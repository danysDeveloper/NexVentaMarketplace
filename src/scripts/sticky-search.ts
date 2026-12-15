const root = document.documentElement;
const container = document.querySelector<HTMLElement>('[data-sticky-search]');
const form = container?.querySelector<HTMLFormElement>('form');
const input = container?.querySelector<HTMLInputElement>('input[name="q"]');
const primaryForm = document.querySelector<HTMLFormElement>('#contenido form[role="search"]');
const primaryInput =
  primaryForm?.querySelector<HTMLInputElement>('input[name="q"]') ?? null;

if (container && form && input) {
  const setVisible = (visible: boolean): void => {
    const next = String(visible);
    if (container.dataset['visible'] === next) {
      return;
    }
    container.dataset['visible'] = next;
    root.classList.toggle('sticky-search-visible', visible);
  };

  const urlQuery = new URLSearchParams(window.location.search).get('q');
  input.value = urlQuery ?? primaryInput?.value ?? '';

  if (primaryInput) {
    primaryInput.addEventListener('input', () => {
      input.value = primaryInput.value;
    });

    input.addEventListener('input', () => {
      if (primaryInput.value === input.value) {
        return;
      }
      primaryInput.value = input.value;
      primaryInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  const trigger = primaryForm ?? document.querySelector<HTMLElement>('.site-header');

  if (trigger && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) {
          return;
        }
        const passed = !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
        setVisible(passed);
      },
      { threshold: 0 },
    );

    observer.observe(trigger);
  }
}
