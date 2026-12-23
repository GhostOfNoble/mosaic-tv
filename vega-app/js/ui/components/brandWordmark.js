// Mosaic has one wordmark, whatever the theme.
const BRAND_WORDMARK_ASSET = "assets/brand/app_logo_wordmark.png";

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function getBrandWordmarkAsset() {
  return BRAND_WORDMARK_ASSET;
}

export function syncBrandWordmarks() {
  if (typeof document === "undefined") return;
  const src = getBrandWordmarkAsset();
  document.querySelectorAll("[data-theme-brand-wordmark]").forEach((image) => {
    if (image.getAttribute("src") !== src) {
      image.setAttribute("src", src);
    }
  });
}

export function renderBrandWordmarkImage({ className = "", alt = "Mosaic" } = {}) {
  const safeClassName = className ? ` ${escapeHtml(className)}` : "";
  return `<img src="${getBrandWordmarkAsset()}" class="theme-brand-wordmark${safeClassName}" data-theme-brand-wordmark alt="${escapeHtml(alt)}" />`;
}
