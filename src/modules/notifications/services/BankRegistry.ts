import { BankConfig } from '../../../models/types';
import { NubankParser }    from '../parsers/NubankParser';
import { InterParser }     from '../parsers/InterParser';
import { ItauParser }      from '../parsers/ItauParser';
import { BradescoParser }  from '../parsers/BradescoParser';
import { BBParser }        from '../parsers/BBParser';
import { SantanderParser } from '../parsers/SantanderParser';
import { C6Parser }        from '../parsers/C6Parser';
import { PicPayParser }    from '../parsers/PicPayParser';
import { MercadoPagoParser } from '../parsers/MercadoPagoParser';
import { GenericBankParser } from '../parsers/GenericBankParser';

/**
 * Bancos lidos pelo app. O primeiro pacote é o publicado na Play Store; os
 * demais são versões antigas. Original e Will Bank saíram da loja e ficam só
 * para quem ainda tem o app instalado.
 * Deve permanecer alinhado com BankPackages.java e <queries> no AndroidManifest
 * (o teste bankPackages.test.ts confere).
 */
const BANK_CONFIGS: BankConfig[] = [
  {
    name: 'Nubank',
    packageNames: ['com.nu.production', 'com.nubank.nubank'],
    parser: NubankParser,
    primaryColor: '#820AD1',
  },
  {
    name: 'Banco Inter',
    packageNames: ['br.com.intermedium', 'com.bancointer.banking'],
    parser: InterParser,
    primaryColor: '#FF6B00',
  },
  {
    name: 'Itaú',
    packageNames: ['com.itau', 'com.itau.pf.android', 'com.itau.empresas', 'br.com.itau', 'br.com.itau.personnalite'],
    parser: ItauParser,
    primaryColor: '#EC7000',
  },
  {
    name: 'Bradesco',
    packageNames: ['com.bradesco', 'com.bradesco.prime', 'br.com.bradesco'],
    parser: BradescoParser,
    primaryColor: '#CC0000',
  },
  {
    name: 'Banco do Brasil',
    packageNames: ['br.com.bb.android', 'com.bb.android'],
    parser: BBParser,
    primaryColor: '#FFD700',
  },
  {
    name: 'Santander',
    packageNames: ['com.santander.app', 'com.santander.way'],
    parser: SantanderParser,
    primaryColor: '#EC0000',
  },
  {
    name: 'C6 Bank',
    packageNames: ['com.c6bank.app', 'br.com.c6bank.app'],
    parser: C6Parser,
    primaryColor: '#1C1C1C',
  },
  {
    name: 'Caixa Econômica',
    packageNames: ['br.com.gabba.Caixa', 'br.gov.caixa.internet.smartphones', 'br.gov.caixa.internet'],
    parser: GenericBankParser,
    primaryColor: '#006FB4',
  },
  {
    name: 'Caixa Tem',
    packageNames: ['br.gov.caixa.tem'],
    parser: GenericBankParser,
    primaryColor: '#006FB4',
  },
  {
    name: 'Mercado Pago',
    packageNames: ['com.mercadopago.wallet'],
    parser: MercadoPagoParser,
    primaryColor: '#009EE3',
  },
  {
    name: 'PicPay',
    packageNames: ['com.picpay'],
    parser: PicPayParser,
    primaryColor: '#21C25E',
  },
  {
    name: 'Next',
    packageNames: ['br.com.bradesco.next'],
    parser: GenericBankParser,
    primaryColor: '#00E5B4',
  },
  {
    name: 'PagBank',
    packageNames: ['br.com.uol.ps.myaccount'],
    parser: GenericBankParser,
    primaryColor: '#03C759',
  },
  {
    name: 'Neon',
    packageNames: ['br.com.neon'],
    parser: GenericBankParser,
    primaryColor: '#00CFBD',
  },
  {
    name: 'Sicoob',
    packageNames: ['br.com.sicoobnet'],
    parser: GenericBankParser,
    primaryColor: '#00A859',
  },
  {
    name: 'Sicredi',
    packageNames: ['br.com.sicredimobi.smart', 'br.com.sicredi.app'],
    parser: GenericBankParser,
    primaryColor: '#339966',
  },
  {
    name: 'BTG Pactual',
    packageNames: ['com.btg.pactual.banking'],
    parser: GenericBankParser,
    primaryColor: '#0B2545',
  },
  {
    name: 'XP',
    packageNames: ['br.com.xp.carteira'],
    parser: GenericBankParser,
    primaryColor: '#000000',
  },
  {
    name: 'Méliuz',
    packageNames: ['br.com.meliuz'],
    parser: GenericBankParser,
    primaryColor: '#FF6A00',
  },
  {
    name: 'Banco Original',
    packageNames: ['br.com.original.bank'],
    parser: GenericBankParser,
    primaryColor: '#00A13A',
  },
  {
    name: 'Will Bank',
    packageNames: ['com.willbank', 'br.com.willbank'],
    parser: GenericBankParser,
    primaryColor: '#F9DD16',
  },
];

// Mapeamento de packageName → configuração do banco
export const BANK_REGISTRY: Record<string, BankConfig> = Object.fromEntries(
  BANK_CONFIGS.flatMap(config => config.packageNames.map(pkg => [pkg, config])),
);

export function getBankConfig(packageName: string): BankConfig | null {
  return BANK_REGISTRY[packageName] ?? null;
}

export function isKnownBank(packageName: string): boolean {
  return packageName in BANK_REGISTRY;
}

export const KNOWN_PACKAGE_NAMES = new Set(Object.keys(BANK_REGISTRY));

export interface UniqueBank {
  name:         string;
  primaryColor: string;
  packageNames: string[];
}

/** Lista de bancos únicos (sem duplicar Inter, Itaú etc.) */
export function getUniqueBanks(): UniqueBank[] {
  const map = new Map<string, UniqueBank>();
  for (const config of Object.values(BANK_REGISTRY)) {
    if (!map.has(config.name)) {
      map.set(config.name, {
        name:         config.name,
        primaryColor: config.primaryColor,
        packageNames: config.packageNames,
      });
    }
  }
  return Array.from(map.values());
}

/** Normaliza nome de banco para comparação */
export function normalizeBankName(name: string): string {
  return name.toLowerCase().replace(/banco\s+/g, '').trim();
}
