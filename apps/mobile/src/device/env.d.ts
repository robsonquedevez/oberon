declare namespace NodeJS {
  interface ProcessEnv {
    /** O Expo só troca pelo valor quando a variável é escrita com ponto. */
    EXPO_PUBLIC_API_URL?: string;
    EAS_BUILD?: string;
  }
}
