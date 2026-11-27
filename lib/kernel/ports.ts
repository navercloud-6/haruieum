export interface LimitPort {
  consume(key: string, maximum: number): Promise<boolean>;
}
export interface IdentityPort {
  id(): string;
  now(): number;
  token(): string;
  digest(token: string): string;
}
export type Capabilities = {
  clova: boolean;
  voice: boolean;
  translate: boolean;
  ocr: boolean;
};
export interface LanguagePort {
  capabilities(): Capabilities;
  translate(text: string, target: string): Promise<string>;
  voice(text: string, speaker?: string): Promise<Uint8Array>;
}
