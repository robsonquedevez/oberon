import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from './content-security-policy.js';

describe('contentSecurityPolicy', () => {
  const policy = contentSecurityPolicy({
    apiUrl: 'https://api.exemplo.com/base',
    tileUrl: 'https://{s}.mapa.com/{z}/{x}/{y}.png?chave=1',
  });
  it('só executa scripts do próprio app', () => {
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("default-src 'none';");
  });
  it('libera só a API e o servidor de mapas configurados', () => {
    expect(policy).toContain("connect-src 'self' https://api.exemplo.com;");
    expect(policy).toContain("img-src 'self' data: https://*.mapa.com;");
  });
  it('sem API separada, só fala com a própria origem', () => {
    expect(contentSecurityPolicy({ apiUrl: '', tileUrl: 'https://a.com/{z}' })).toContain(
      "connect-src 'self';",
    );
  });
});
