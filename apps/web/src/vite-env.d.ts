interface ImportMetaEnv {
  /** Endereço da API, quando ela não está na mesma origem. */
  readonly VITE_API_URL?: string;
  /** Servidor das imagens do mapa, com {z}, {x} e {y}. */
  readonly VITE_TILE_URL?: string;
}
