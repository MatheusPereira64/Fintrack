package com.fintrackapp.notification;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Package names dos apps bancários conhecidos.
 * Deve permanecer alinhado com BankRegistry.ts e &lt;queries&gt; no AndroidManifest.
 */
public final class BankPackages {

    private BankPackages() {}

    public static final Set<String> ALL = Collections.unmodifiableSet(new LinkedHashSet<>(Arrays.asList(
        // Nubank
        "com.nu.production",
        "com.nubank.nubank",
        // Banco Inter
        "br.com.intermedium",
        "com.bancointer.banking",
        // Itaú
        "com.itau",
        "com.itau.pf.android",
        "com.itau.empresas",
        "br.com.itau",
        "br.com.itau.personnalite",
        // Bradesco
        "com.bradesco",
        "com.bradesco.prime",
        "br.com.bradesco",
        // Banco do Brasil
        "br.com.bb.android",
        "com.bb.android",
        // Santander
        "com.santander.app",
        "com.santander.way",
        // C6 Bank
        "com.c6bank.app",
        "br.com.c6bank.app",
        // Caixa Econômica
        "br.com.gabba.Caixa",
        "br.gov.caixa.internet.smartphones",
        "br.gov.caixa.internet",
        // Caixa Tem
        "br.gov.caixa.tem",
        // Mercado Pago
        "com.mercadopago.wallet",
        // PicPay
        "com.picpay",
        // Next
        "br.com.bradesco.next",
        // PagBank
        "br.com.uol.ps.myaccount",
        // Neon
        "br.com.neon",
        // Sicoob
        "br.com.sicoobnet",
        // Sicredi
        "br.com.sicredimobi.smart",
        "br.com.sicredi.app",
        // BTG Pactual
        "com.btg.pactual.banking",
        // XP
        "br.com.xp.carteira",
        // Méliuz
        "br.com.meliuz",
        // Banco Original
        "br.com.original.bank",
        // Will Bank
        "com.willbank",
        "br.com.willbank"
    )));
}
