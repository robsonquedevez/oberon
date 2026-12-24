/** Mesmo que algo consiga injetar HTML na página, o navegador não executa scripts de fora. */
export function contentSecurityPolicy(options: { apiUrl: string; tileUrl: string }): string {
  const api = options.apiUrl && ` ${new URL(options.apiUrl).origin}`;
  const tiles = options.tileUrl.replace('{s}', '*').split('/').slice(0, 3).join('/');
  return [
    "default-src 'none'",
    "script-src 'self'",
    // O MUI e o Leaflet criam estilos em tempo de execução.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src 'self' data: ${tiles}`,
    `connect-src 'self'${api}`,
    "form-action 'self'",
    "base-uri 'none'",
  ]
    .map((directive) => `${directive};`)
    .join(' ');
}
