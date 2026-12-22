import { mkdirSync, appendFileSync } from "node:fs";

export const pastaExecucao =
  "execucoes/" + new Date().toISOString().replace(/[:.]/g, "-");
mkdirSync(pastaExecucao, { recursive: true });

export function log(mensagem: string) {
  const linha = new Date().toISOString() + " " + mensagem;
  console.log(linha);
  appendFileSync(pastaExecucao + "/processamento.log", linha + "\n");
}
