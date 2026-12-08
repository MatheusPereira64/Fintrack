/**
 * Chave estável para comparar descrições de transações vindas de bancos:
 * "UBER *TRIP 8821", "Uber Trip 1234" e "uber trip" viram "uber trip".
 * Usada para aprender categorias e para reconhecer assinaturas.
 */
const MAX_WORDS = 3;

export function descriptionKey(description: string): string {
  return description
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    // Números (valores, códigos, datas) mudam a cada cobrança.
    .replace(/[0-9]+/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 1)
    .slice(0, MAX_WORDS)
    .join(' ');
}
