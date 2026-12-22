import ExcelJS from "exceljs";

export const campos = [
  "Nome",
  "Sobrenome",
  "Empresa",
  "Cargo",
  "Endereço",
  "Telefone",
  "Email",
] as const;
export type Campo = (typeof campos)[number];
const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const nomesColunas: Record<Campo, string[]> = {
  Nome: ["nome", "firstname", "primeironome"],
  Sobrenome: ["sobrenome", "lastname"],
  Empresa: ["empresa", "company", "companyname"],
  Cargo: ["cargo", "role", "jobtitle", "roleincompany"],
  Endereço: ["endereco", "address"],
  Telefone: ["telefone", "phone", "phonenumber", "numerodetelefone"],
  Email: ["email", "emailaddress"],
};

export async function lerPlanilha(arquivo: string) {
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.readFile(arquivo);
  const aba = livro.worksheets[0];
  if (!aba) throw Error("Planilha sem abas");
  const colunas = new Map<Campo, number>();
  aba.getRow(1).eachCell((celula, indice) => {
    const campo = campos.find((c) =>
      nomesColunas[c].includes(normalizar(celula.text)),
    );
    if (campo && colunas.has(campo)) throw Error("Coluna repetida " + campo);
    if (campo) colunas.set(campo, indice);
  });
  for (const c of campos)
    if (!colunas.has(c))
      throw Error("Confira o cabeçalho de " + c + " em planilha.ts");
  const linhas: { numero: number; dados: Record<Campo, string> }[] = [];
  aba.eachRow((linha, numero) => {
    if (numero === 1) return;
    const dados = {} as Record<Campo, string>;
    for (const c of campos) dados[c] = linha.getCell(colunas.get(c)!).text;
    if (Object.values(dados).some((v) => v.trim()))
      linhas.push({ numero, dados });
  });
  if (!linhas.length) throw Error("Nenhum registro");
  return linhas;
}
