/**
 * Returns clean HTML for the logo in print/PDF views.
 * Renders the custom uploaded company logo when enabled and provided; otherwise returns empty string.
 */
export function getPrintLogoHtml(
  showLogo: boolean = true,
  _logoSource: 'static' | 'custom' = 'custom',
  customUrl?: string | null,
  height: number = 44,
  maxWidth: number = 160
): string {
  if (!showLogo || !customUrl || !customUrl.trim()) {
    return '';
  }

  return `<div style="height: ${height}px; max-width: ${maxWidth}px; display: flex; align-items: center; justify-content: flex-start; overflow: hidden;">
    <img src="${customUrl}" alt="Corporate Logo" style="height: ${height}px; max-width: ${maxWidth}px; object-fit: contain;" onerror="this.parentElement.style.display='none';" />
  </div>`;
}
