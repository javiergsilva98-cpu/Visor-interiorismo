/** Marca, igual que en la landing. */
export default function Brand() {
  return (
    <a className="brand" href="/" aria-label="Visor de interiorismo, inicio">
      <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="6" width="26" height="20" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M16 6v20" stroke="currentColor" strokeWidth="2" /><circle cx="16" cy="16" r="3.2" fill="var(--acc)" /></svg>
      <span>Visor <em>de interiorismo</em></span>
    </a>
  );
}
