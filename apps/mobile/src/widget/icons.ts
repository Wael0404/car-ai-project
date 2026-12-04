/**
 * The form's icons for the phone widget, as SVG (the widget cannot use
 * the app's icon font): drawn like the app's Ionicons, in the given color.
 */

export type WidgetIcon = "speedometer" | "cash" | "water" | "waterFill" | "close" | "check" | "tag";

export function iconSvg(name: WidgetIcon, color: string, inside = "#FFFFFF"): string {
  const svg = (body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  switch (name) {
    case "speedometer":
      return svg(
        `<path d="M5.64 18.36A9 9 0 1 1 18.36 18.36"/><path d="M12 5.6v1.4M6.9 7.9l1 1M17.1 7.9l-1 1M4.8 13h1.4M17.8 13h1.4"/><path d="M12 13.5l3.6-3.8"/><circle cx="12" cy="13.5" r="1.4" fill="${color}"/>`,
      );
    case "cash":
      return svg(`<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>`);
    case "water":
      return svg(`<path d="M12 3.5C9 7.5 6 11 6 14.4a6 6 0 0 0 12 0C18 11 15 7.5 12 3.5z"/>`);
    case "waterFill":
      return svg(`<path d="M12 3.5C9 7.5 6 11 6 14.4a6 6 0 0 0 12 0C18 11 15 7.5 12 3.5z" fill="${color}"/>`);
    case "close":
      return svg(`<circle cx="12" cy="12" r="9"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6"/>`);
    case "check":
      return svg(`<circle cx="12" cy="12" r="10" fill="${color}" stroke="none"/><path d="M7.6 12.4l3 3 5.8-6.2" stroke="${inside}" stroke-width="2.4"/>`);
    case "tag":
      return svg(`<path d="M3.5 4.5v6.3l9.7 9.7 7.3-7.3-9.7-9.7H4.5a1 1 0 0 0-1 1z"/><circle cx="8" cy="8" r="1.4" fill="${color}"/>`);
  }
}
