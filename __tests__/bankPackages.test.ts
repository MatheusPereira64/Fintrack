/** O mesmo pacote precisa estar no app, no serviço Android e no manifesto. */
import { BANKS } from '../src/constants/banks';
import { BANK_REGISTRY } from '../src/modules/notifications/services/BankRegistry';

declare const process: { getBuiltinModule(name: string): any; cwd(): string };
const read = (path: string): string =>
  process.getBuiltinModule('node:fs').readFileSync(`${process.cwd()}/android/app/src/main/${path}`, 'utf8');
const matches = (text: string, re: RegExp) => [...text.matchAll(re)].map(m => m[1]).sort();

const registry = Object.keys(BANK_REGISTRY).sort();

test('BankPackages.java tem os mesmos pacotes', () => {
  const java = read('java/com/fintrackapp/notification/BankPackages.java');
  expect(matches(java, /^\s+"([\w.]+)",?$/gm)).toEqual(registry);
});

test('AndroidManifest declara os mesmos pacotes', () => {
  expect(matches(read('AndroidManifest.xml'), /<package android:name="([\w.]+)"/g)).toEqual(registry);
});

test('todo banco oferecido ao usuário é lido pelo app', () => {
  for (const bank of BANKS) for (const pkg of bank.packageNames) expect(registry).toContain(pkg);
  for (const pkg of ['br.com.neon', 'br.com.sicoobnet', 'br.com.sicredimobi.smart', 'br.com.xp.carteira', 'com.btg.pactual.banking', 'br.gov.caixa.tem']) {
    expect(registry).toContain(pkg);
  }
});
