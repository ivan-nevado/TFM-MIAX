// The model's 95 accounting inputs computed from a company's accounts. Port of
// relval/features/accounting.py and panel/book_equity.py with the panel's definition switches;
// checked against Python in test/. Amounts in USD millions; NaN = not reported.

export const BALANCE = ["at", "act", "lct", "lt", "che", "invt", "rect", "ap", "ppent", "dltt", "dlc", "pstk", "ceq", "txditc", "mib"] as const;
export const FLOW = ["sale", "cogs", "xsga", "xrd", "xint", "ebit", "dp", "pi", "txt", "ib", "prefdiv", "ibadj", "ocf", "capx", "dv", "mii", "nopi", "spi", "oibdp"] as const;
export const ITEMS = [...BALANCE, ...FLOW];
export type Item = (typeof ITEMS)[number];
export type Accounts = Partial<Record<Item, number>>;
type Rec = Record<string, number>;

const nz = (x: number) => (Number.isNaN(x) ? 0 : x);
const div = (a: number, b: number) => { const v = Math.abs(b) > 1e-9 ? a / b : NaN; return Number.isFinite(v) ? v : NaN; };
const sum = (...a: number[]) => { const k = a.filter((v) => !Number.isNaN(v)); return k.length ? k.reduce((s, v) => s + v, 0) : NaN; };
const when = (v: number, ok: boolean) => (ok ? v : NaN);

/** In typed or downloaded accounts a blank here means "none reported", as in the panel. */
export function fillBlanks(a: Accounts): Accounts {
  const out = { ...a };
  for (const k of ["dltt", "dlc", "pstk", "invt", "dv"] as Item[]) if (out[k] === undefined || Number.isNaN(out[k])) out[k] = 0;
  return out;
}

function derive(a: Accounts | null): Rec {
  const g: Rec = {};
  for (const k of ITEMS) {
    g[k] = a?.[k] ?? NaN;
  }
  g.seq = Number.isNaN(g.ceq) ? g.at - g.lt - nz(g.mib) : g.ceq + nz(g.pstk);
  g.be = g.seq + nz(g.txditc) - nz(g.pstk);
  const e = g.ebit + g.dp;
  g.ebitda = Number.isNaN(e) ? g.oibdp : e;
  g.icapt = g.ceq + nz(g.dltt) + nz(g.pstk) + nz(g.mib);
  g.earnat = g.ppent + g.act;
  g.noa = g.ppent + g.act - g.lct;
  g.ibcom = Number.isNaN(g.ibadj) ? g.ib - nz(g.prefdiv) : g.ibadj;
  return g;
}

/** Book equity, assets, sales and debt: what turns a multiple into a value. */
export function scales(a: Accounts) {
  const g = derive(a);
  return { B: g.be, A: g.at, S: g.sale, D: g.dltt + g.dlc };
}

export function ratios(now: Accounts, before: Accounts | null, isFinancial: boolean): Rec {
  const c = derive(now), l = derive(before);
  const debt = c.dltt + c.dlc, ceqPstk = sum(c.ceq, c.pstk);
  const gross = c.sale - c.cogs, lGross = l.sale - l.cogs;
  const growth = div(c.sale - l.sale, l.sale), opcost = c.sale - c.ebitda;
  const chg = (k: string) => c[k] - l[k];
  const den = sum(l.icapt, l.txditc, -l.mib);
  const avgInvt = (c.invt + l.invt) / 2, avgAp = (c.ap + l.ap) / 2, avgRect = (c.rect + l.rect) / 2;
  const lDeprn = div(l.dp, l.ppent), lS2i = div(l.sale, l.invt), lCr = div(l.act, l.lct), lQr = div(l.act - l.invt, l.lct);
  const debtAp = c.ap + sum(c.dlc, c.dltt), dpr = div(c.dv, c.ibadj);
  return {
    aftret_eq_wr: div(c.ibcom, c.ceq), aftret_equity_wr: div(c.ib, c.seq),
    aftret_invcapx_wr: when(div(sum(c.ib + c.xint, c.mii), den), den > 0),
    cfm_wr: div(c.ib + c.dp, c.sale), ebitda2revenue_an: div(c.ebitda, c.sale),
    efftax_wr: when(div(c.txt, c.pi), c.pi > 0), gpm_wr: div(gross, c.sale), gprof_wr: div(gross, c.at),
    grossmargin_an: div(gross, c.sale), grossprofit_an: div(gross, c.at),
    marginch_an: div(c.ib, c.sale) - div(l.ib, l.sale), npm_wr: div(c.ib, c.sale), opmad_wr: div(c.ebit, c.sale),
    opmbd_wr: div(c.ebitda, c.sale), pretret_earnat_wr: div(c.ebitda, c.earnat), pretret_noa_wr: div(c.ebit, c.noa),
    profitability_an: div(c.sale - opcost - nz(c.xint), c.be),
    ptpm_wr: div(c.ebit - nz(c.xint) + nz(c.spi) + nz(c.nopi), c.sale), roa_wr: div(c.ebitda, c.at),
    roce_wr: div(c.ebit, c.dltt + c.pstk + c.dlc + c.ceq), roe_wr: when(div(c.ib, c.be), c.be > 0),
    roic_an: div(c.ebit - nz(c.nopi), c.ceq + c.lt - c.che),
    assetgrowth_an: div(chg("at"), l.at), bookequitygrowth_an: div(c.be, l.be) - 1, capexgrowth_an: div(chg("capx"), l.capx),
    chbe_an: div(c.be - l.be, l.at), chca_an: div(chg("act") - chg("che"), l.at), chceq_an: div(c.ceq - l.ceq, l.ceq),
    chcl_an: div(chg("lct") - nz(chg("dlc")), l.at),
    chfnl_an: div(nz(chg("dltt")) + nz(chg("dlc")) + nz(chg("pstk")), l.at), chlt_an: div(c.lt, l.lt) - 1,
    chnccl_an: div(chg("lt") - chg("lct") - nz(chg("dltt")), l.at), deprn_an: div(c.dp, c.ppent),
    inventorychange_an: div(chg("invt"), 0.5 * l.at + 0.5 * c.at), inventorygrowth_an: div(chg("invt"), l.invt),
    investment_an: div(chg("at"), c.at), pchdeprn_an: div(div(c.dp, c.ppent) - lDeprn, lDeprn),
    rd_sale_wr: Math.max(0, div(nz(c.xrd), c.sale)), salesgrowth_an: div(c.sale, l.sale) - 1,
    Accrual_wr: div(c.ocf - c.ib, c.at), cash_debt_wr: div(c.ocf, c.lt), cash_lt_wr: div(c.che, c.lt),
    curr_debt_wr: div(c.lct, c.lt), debt_ebitda_wr: div(debt, c.ebitda), dltt_be_wr: when(div(c.dltt, c.be), c.be > 0),
    fcf_ocf_wr: when(div(c.ocf - c.capx, c.ocf), c.ocf > 0), int_debt_wr: div(c.xint, c.dltt), int_totdebt_wr: div(c.xint, debt),
    invt_act_wr: div(c.invt, c.act), lt_debt_wr: div(c.dltt, c.lt), lt_ppent_wr: div(c.lt, c.ppent), ocf_lct_wr: div(c.ocf, c.lct),
    profit_lct_wr: div(c.ebitda, c.lct), rect_act_wr: div(c.rect, c.act), short_debt_wr: div(c.dlc, debt),
    assetturnover2_an: div(c.sale, (c.at + l.at) / 2), assetturnover_an: div(c.sale, c.at), at_turn_wr: div(c.sale, c.at),
    invturn_wr: when(div(c.cogs, avgInvt), avgInvt > 0), opleverage_an: div(opcost, c.at),
    pay_turn_wr: when(div(c.cogs + nz(chg("invt")), avgAp), avgAp > 0), pchgm2pchsale_an: div(gross - lGross, lGross) - growth,
    pchsale2pchinvt_an: growth - div(c.invt - l.invt, l.invt), pchsale2pchrect_an: growth - div(c.rect - l.rect, l.rect),
    pchsale2pchxsga_an: growth - div(c.xsga - l.xsga, l.xsga), pchsales2inv_an: div(div(c.sale, c.invt) - lS2i, lS2i),
    rect_turn_wr: div(c.sale, avgRect), sales2cash_an: div(c.sale, c.che), sales2inv_an: div(c.sale, c.invt), sales2rec_an: div(c.sale, c.rect),
    cash2assets_an: isFinancial ? NaN : div(c.che, c.at),
    cash_conversion_wr: div(avgInvt, c.cogs / 365) + div(avgRect, c.sale / 365) - div(avgAp, c.cogs / 365),
    cash_ratio_wr: when(div(c.che, c.lct), c.lct > 0), chcurrentratio_an: div(div(c.act, c.lct) - lCr, lCr), curr_ratio_wr: div(c.act, c.lct),
    liquid2assets_an: div(c.che + 0.75 * (c.act - c.che) + 0.5 * (c.at - c.act), l.at),
    pchquickratio_an: div(div(c.act - c.invt, c.lct) - lQr, lQr), quick_ratio_wr: when(div(c.act - c.invt, c.lct), c.lct > 0),
    cf2debt_an: div(c.ib + c.dp, (c.lt + l.lt) / 2), de_ratio_wr: div(c.lt, ceqPstk),
    debt2tang_an: div(c.che + c.rect * 0.715 + c.invt * 0.547 + c.ppent * 0.535, c.at), debt_assets_wr: div(c.lt, c.at), debt_at_wr: div(debt, c.at),
    debt_capital_wr: div(debtAp, debtAp + ceqPstk), intcov_ratio_wr: div(c.ebit, c.xint), intcov_wr: div(c.xint + c.ib, c.xint),
    capital_ratio_wr: div(c.dltt, c.dltt + ceqPstk), debt_invcap_wr: when(div(c.dltt, c.icapt), c.icapt > 0),
    equity_invcap_wr: when(div(c.ceq, c.icapt), c.icapt > 0), totdebt_invcap_wr: when(div(debt, c.icapt), c.icapt > 0),
    assets: c.at, book: c.be, debt_book_value: nz(c.dltt) + nz(c.dlc) + nz(c.pstk), sale_ac: c.sale, dpr_wr: when(dpr, c.ibadj > 0),
  };
}
