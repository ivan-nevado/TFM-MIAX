// The 97 inputs in the reader's language: label, unit and what it measures, by category.
export type Unit = "pct" | "x" | "days" | "usd" | "num";
export interface Variable { id: string; label: string; unit: Unit; help: string; cat: string }

export const CATEGORY: Record<string, { label: string; help: string }> = {
  Profitability: { label: "Rentabilidad", help: "Cuánto gana la empresa con lo que vende y con lo que tiene invertido." },
  Growth: { label: "Crecimiento", help: "Cómo han cambiado ventas, activos e inversión en un año." },
  "Financial soundness": { label: "Solidez financiera", help: "Capacidad de generar caja y atender sus compromisos." },
  Efficiency: { label: "Eficiencia", help: "Cuánto vende por cada dólar de activos, existencias o clientes." },
  Liquidity: { label: "Liquidez", help: "Recursos a corto plazo frente a lo que debe pagar pronto." },
  Solvency: { label: "Solvencia", help: "Peso de la deuda y holgura para pagar intereses." },
  Capitalization: { label: "Estructura de capital", help: "Reparto de la financiación entre deuda y fondos propios." },
  Size: { label: "Tamaño", help: "Activos, patrimonio, deuda y ventas en dólares." },
  Industry: { label: "Sector", help: "Sector Fama-French (49 grupos)." },
  Payout: { label: "Dividendos", help: "Parte del beneficio que reparte." },
  CAPMbeta: { label: "Riesgo de mercado", help: "Sensibilidad de la acción a los movimientos del mercado." },
};

const T: [string, string, Unit, string, string][] = [
  ["aftret_eq_wr", "Rentabilidad para el accionista común", "pct", "Beneficio para accionistas ordinarios ÷ capital ordinario", "Profitability"],
  ["aftret_equity_wr", "Rentabilidad sobre fondos propios", "pct", "Beneficio ÷ fondos propios totales", "Profitability"],
  ["aftret_invcapx_wr", "Rentabilidad del capital invertido", "pct", "Beneficio más intereses ÷ capital invertido del año anterior", "Profitability"],
  ["cfm_wr", "Margen de caja", "pct", "Beneficio más amortización ÷ ventas", "Profitability"],
  ["ebitda2revenue_an", "Margen EBITDA", "pct", "EBITDA ÷ ventas", "Profitability"],
  ["efftax_wr", "Tipo impositivo efectivo", "pct", "Impuestos ÷ beneficio antes de impuestos", "Profitability"],
  ["gpm_wr", "Margen bruto", "pct", "Ventas menos coste de ventas ÷ ventas", "Profitability"],
  ["gprof_wr", "Beneficio bruto sobre activos", "pct", "Beneficio bruto ÷ activos", "Profitability"],
  ["grossmargin_an", "Margen bruto", "pct", "Ventas menos coste de ventas ÷ ventas", "Profitability"],
  ["grossprofit_an", "Beneficio bruto sobre activos", "pct", "Beneficio bruto ÷ activos", "Profitability"],
  ["marginch_an", "Cambio del margen neto", "pct", "Margen neto de este año menos el del anterior", "Profitability"],
  ["npm_wr", "Margen neto", "pct", "Beneficio ÷ ventas", "Profitability"],
  ["opmad_wr", "Margen operativo (EBIT)", "pct", "EBIT ÷ ventas", "Profitability"],
  ["opmbd_wr", "Margen EBITDA", "pct", "EBITDA ÷ ventas", "Profitability"],
  ["pretret_earnat_wr", "EBITDA sobre activos productivos", "pct", "EBITDA ÷ inmovilizado más activo corriente", "Profitability"],
  ["pretret_noa_wr", "EBIT sobre activos netos operativos", "pct", "EBIT ÷ activos operativos netos de pasivo corriente", "Profitability"],
  ["profitability_an", "Beneficio operativo sobre patrimonio", "pct", "EBITDA menos intereses ÷ patrimonio contable", "Profitability"],
  ["ptpm_wr", "Margen antes de impuestos", "pct", "Beneficio antes de impuestos ÷ ventas", "Profitability"],
  ["roa_wr", "Rentabilidad de los activos (ROA)", "pct", "EBITDA ÷ activos", "Profitability"],
  ["roce_wr", "Rentabilidad del capital empleado", "pct", "EBIT ÷ deuda más fondos propios", "Profitability"],
  ["roe_wr", "Rentabilidad del patrimonio (ROE)", "pct", "Beneficio ÷ patrimonio contable", "Profitability"],
  ["roic_an", "Retorno sobre capital invertido (ROIC)", "pct", "EBIT ÷ capital invertido sin caja", "Profitability"],
  ["assetgrowth_an", "Crecimiento de los activos", "pct", "Variación anual de los activos", "Growth"],
  ["bookequitygrowth_an", "Crecimiento del patrimonio", "pct", "Variación anual del patrimonio contable", "Growth"],
  ["capexgrowth_an", "Crecimiento de la inversión", "pct", "Variación anual del capex", "Growth"],
  ["chbe_an", "Aumento de patrimonio sobre activos", "pct", "Cambio del patrimonio ÷ activos del año anterior", "Growth"],
  ["chca_an", "Aumento del activo corriente sin caja", "pct", "Cambio ÷ activos del año anterior", "Growth"],
  ["chceq_an", "Crecimiento del capital ordinario", "pct", "Variación anual del capital ordinario", "Growth"],
  ["chcl_an", "Aumento del pasivo corriente sin deuda", "pct", "Cambio ÷ activos del año anterior", "Growth"],
  ["chfnl_an", "Aumento de la deuda financiera", "pct", "Cambio de la deuda ÷ activos del año anterior", "Growth"],
  ["chlt_an", "Crecimiento del pasivo", "pct", "Variación anual del pasivo total", "Growth"],
  ["chnccl_an", "Aumento del pasivo operativo a largo plazo", "pct", "Cambio ÷ activos del año anterior", "Growth"],
  ["deprn_an", "Tasa de amortización", "pct", "Amortización ÷ inmovilizado", "Growth"],
  ["inventorychange_an", "Aumento de existencias sobre activos", "pct", "Cambio de existencias ÷ activos medios", "Growth"],
  ["inventorygrowth_an", "Crecimiento de las existencias", "pct", "Variación anual de las existencias", "Growth"],
  ["investment_an", "Inversión del año", "pct", "Aumento de los activos ÷ activos", "Growth"],
  ["pchdeprn_an", "Cambio de la tasa de amortización", "pct", "Variación anual de la tasa", "Growth"],
  ["rd_sale_wr", "I+D sobre ventas", "pct", "Gasto en I+D ÷ ventas", "Growth"],
  ["salesgrowth_an", "Crecimiento de las ventas", "pct", "Variación anual de las ventas", "Growth"],
  ["Accrual_wr", "Calidad del beneficio", "pct", "Caja operativa menos beneficio ÷ activos", "Financial soundness"],
  ["cash_debt_wr", "Caja generada sobre pasivo", "pct", "Caja operativa ÷ pasivo total", "Financial soundness"],
  ["cash_lt_wr", "Caja disponible sobre pasivo", "pct", "Caja ÷ pasivo total", "Financial soundness"],
  ["curr_debt_wr", "Pasivo a corto plazo", "pct", "Pasivo corriente ÷ pasivo total", "Financial soundness"],
  ["debt_ebitda_wr", "Deuda sobre EBITDA", "x", "Años de EBITDA para pagar la deuda", "Financial soundness"],
  ["dltt_be_wr", "Deuda a largo sobre patrimonio", "x", "Deuda a largo plazo ÷ patrimonio contable", "Financial soundness"],
  ["fcf_ocf_wr", "Caja libre sobre caja operativa", "pct", "Lo que queda tras invertir", "Financial soundness"],
  ["int_debt_wr", "Intereses sobre deuda a largo", "pct", "Gasto financiero ÷ deuda a largo plazo", "Financial soundness"],
  ["int_totdebt_wr", "Coste medio de la deuda", "pct", "Gasto financiero ÷ deuda total", "Financial soundness"],
  ["invt_act_wr", "Peso de las existencias", "pct", "Existencias ÷ activo corriente", "Financial soundness"],
  ["lt_debt_wr", "Peso de la deuda a largo", "pct", "Deuda a largo ÷ pasivo total", "Financial soundness"],
  ["lt_ppent_wr", "Pasivo sobre inmovilizado", "x", "Pasivo total ÷ inmovilizado material", "Financial soundness"],
  ["ocf_lct_wr", "Caja operativa sobre pasivo corriente", "x", "Caja generada ÷ lo que vence a corto", "Financial soundness"],
  ["profit_lct_wr", "EBITDA sobre pasivo corriente", "x", "EBITDA ÷ lo que vence a corto", "Financial soundness"],
  ["rect_act_wr", "Peso de los clientes", "pct", "Cuentas por cobrar ÷ activo corriente", "Financial soundness"],
  ["short_debt_wr", "Deuda que vence a corto", "pct", "Deuda a corto ÷ deuda total", "Financial soundness"],
  ["assetturnover2_an", "Rotación de activos medios", "x", "Ventas ÷ media de activos de dos años", "Efficiency"],
  ["assetturnover_an", "Rotación de activos", "x", "Ventas ÷ activos", "Efficiency"],
  ["at_turn_wr", "Rotación de activos", "x", "Ventas ÷ activos", "Efficiency"],
  ["invturn_wr", "Rotación de existencias", "x", "Coste de ventas ÷ existencias medias", "Efficiency"],
  ["opleverage_an", "Costes operativos sobre activos", "x", "Coste operativo ÷ activos", "Efficiency"],
  ["pay_turn_wr", "Rotación de proveedores", "x", "Compras ÷ proveedores medios", "Efficiency"],
  ["pchgm2pchsale_an", "Beneficio bruto frente a ventas", "pct", "Crecimiento del beneficio bruto menos el de las ventas", "Efficiency"],
  ["pchsale2pchinvt_an", "Ventas frente a existencias", "pct", "Crecimiento de ventas menos el de existencias", "Efficiency"],
  ["pchsale2pchrect_an", "Ventas frente a clientes", "pct", "Crecimiento de ventas menos el de cuentas por cobrar", "Efficiency"],
  ["pchsale2pchxsga_an", "Ventas frente a gastos generales", "pct", "Crecimiento de ventas menos el de gastos generales", "Efficiency"],
  ["pchsales2inv_an", "Cambio de ventas por existencias", "pct", "Variación anual de ventas ÷ existencias", "Efficiency"],
  ["rect_turn_wr", "Rotación de clientes", "x", "Ventas ÷ cuentas por cobrar medias", "Efficiency"],
  ["sales2cash_an", "Ventas sobre caja", "x", "Ventas ÷ caja", "Efficiency"],
  ["sales2inv_an", "Ventas sobre existencias", "x", "Ventas ÷ existencias", "Efficiency"],
  ["sales2rec_an", "Ventas sobre clientes", "x", "Ventas ÷ cuentas por cobrar", "Efficiency"],
  ["cash2assets_an", "Caja sobre activos", "pct", "Caja ÷ activos", "Liquidity"],
  ["cash_conversion_wr", "Ciclo de conversión de caja", "days", "Días entre pagar a proveedores y cobrar de clientes", "Liquidity"],
  ["cash_ratio_wr", "Caja sobre pasivo corriente", "x", "Caja ÷ pasivo corriente", "Liquidity"],
  ["chcurrentratio_an", "Cambio de la liquidez corriente", "pct", "Variación anual del ratio corriente", "Liquidity"],
  ["curr_ratio_wr", "Ratio corriente", "x", "Activo corriente ÷ pasivo corriente", "Liquidity"],
  ["liquid2assets_an", "Liquidez de los activos", "pct", "Activos ponderados por facilidad de venta ÷ activos", "Liquidity"],
  ["pchquickratio_an", "Cambio de la prueba ácida", "pct", "Variación anual de la prueba ácida", "Liquidity"],
  ["quick_ratio_wr", "Prueba ácida", "x", "Activo corriente sin existencias ÷ pasivo corriente", "Liquidity"],
  ["cf2debt_an", "Flujo de caja sobre pasivo", "pct", "Beneficio más amortización ÷ pasivo medio", "Solvency"],
  ["de_ratio_wr", "Pasivo sobre fondos propios", "x", "Pasivo total ÷ fondos propios", "Solvency"],
  ["debt2tang_an", "Activos tangibles que respaldan deuda", "pct", "Valor de garantía de los activos ÷ activos", "Solvency"],
  ["debt_assets_wr", "Pasivo sobre activos", "pct", "Pasivo total ÷ activos", "Solvency"],
  ["debt_at_wr", "Deuda financiera sobre activos", "pct", "Deuda total ÷ activos", "Solvency"],
  ["debt_capital_wr", "Deuda y proveedores sobre capital", "pct", "Deuda más proveedores ÷ capital total", "Solvency"],
  ["intcov_ratio_wr", "Cobertura de intereses", "x", "EBIT ÷ intereses", "Solvency"],
  ["intcov_wr", "Cobertura de intereses tras impuestos", "x", "Beneficio más intereses ÷ intereses", "Solvency"],
  ["capital_ratio_wr", "Deuda a largo sobre capital", "pct", "Deuda a largo ÷ deuda a largo más fondos propios", "Capitalization"],
  ["debt_invcap_wr", "Deuda a largo sobre capital invertido", "pct", "Deuda a largo ÷ capital invertido", "Capitalization"],
  ["equity_invcap_wr", "Fondos propios sobre capital invertido", "pct", "Capital ordinario ÷ capital invertido", "Capitalization"],
  ["totdebt_invcap_wr", "Deuda total sobre capital invertido", "pct", "Deuda total ÷ capital invertido", "Capitalization"],
  ["assets", "Activos", "usd", "Activos totales", "Size"],
  ["book", "Patrimonio contable", "usd", "Fondos propios contables", "Size"],
  ["debt_book_value", "Deuda", "usd", "Deuda a corto y largo más preferentes", "Size"],
  ["sale_ac", "Ventas", "usd", "Ventas del año", "Size"],
  ["industry", "Sector", "num", "Sector Fama-French (49 grupos)", "Industry"],
  ["dpr_wr", "Reparto de dividendos", "pct", "Dividendos ÷ beneficio", "Payout"],
  ["CAPMbeta", "Beta", "x", "Beta frente al mercado con 60 meses de rentabilidades", "CAPMbeta"],
];
export const VARIABLES: Record<string, Variable> = Object.fromEntries(
  T.map(([id, label, unit, help, cat]) => [id, { id, label, unit, help, cat }]),
);

/** Same formula twice in the paper's list: shown, explained and moved as one. */
export const TWIN: Record<string, string> = { grossmargin_an: "gpm_wr", grossprofit_an: "gprof_wr", opmbd_wr: "ebitda2revenue_an", at_turn_wr: "assetturnover_an" };
export const twinsOf = (id: string) => [id, ...Object.keys(TWIN).filter((k) => TWIN[k] === id)];

const EV = "El valor de empresa (EV) es la capitalización más la deuda financiera y las acciones preferentes; en este estudio no se resta la caja.";
export const MULTIPLES = [
  { key: "lnm2b", name: "P/B", long: "Precio sobre valor contable", scale: "B", of: "patrimonio contable", help: "Price-to-Book, precio sobre valor contable: capitalización bursátil entre patrimonio contable. 2,00x es pagar 2 $ por cada dólar de patrimonio." },
  { key: "lnv2a", name: "EV/Assets", long: "Valor de empresa sobre activos", scale: "A", of: "activos", help: `Enterprise Value-to-Assets, valor de empresa sobre activos: EV entre activos totales. ${EV}` },
  { key: "lnv2s", name: "EV/Sales", long: "Valor de empresa sobre ventas", scale: "S", of: "ventas", help: `Enterprise Value-to-Sales, valor de empresa sobre ventas: EV entre ventas anuales. ${EV}` },
] as const;
export const MULTIPLES_HELP = `P/B: precio sobre valor contable. EV/Assets: valor de empresa sobre activos. EV/Sales: valor de empresa sobre ventas. ${EV}`;

export const SECTOR_ES: Record<string, string> = {
  "Academic & Educational Services": "Educación", "Basic Materials": "Materiales básicos", "Consumer Cyclicals": "Consumo cíclico",
  "Consumer Non-Cyclicals": "Consumo básico", Energy: "Energía", Financials: "Finanzas", Healthcare: "Salud", Industrials: "Industria",
  "Real Estate": "Inmobiliario", Technology: "Tecnología", Utilities: "Servicios públicos", "Sin clasificar": "Sin clasificar",
};
export const FF49_ES = ["", "Agricultura", "Alimentación", "Refrescos y dulces", "Cerveza y licores", "Tabaco", "Juguetes y ocio", "Entretenimiento", "Editorial", "Bienes de consumo", "Ropa", "Servicios sanitarios", "Equipos médicos", "Farmacia y biotecnología", "Química", "Caucho y plásticos", "Textil", "Materiales de construcción", "Construcción", "Siderurgia", "Productos metálicos", "Maquinaria", "Equipo eléctrico", "Automóvil", "Aeronáutica", "Naval y ferroviario", "Defensa", "Metales preciosos", "Minería", "Carbón", "Petróleo y gas", "Electricidad, gas y agua", "Telecomunicaciones", "Servicios personales", "Servicios a empresas", "Ordenadores", "Software", "Chips y electrónica", "Equipos de medida", "Papel", "Envases", "Transporte", "Mayoristas", "Minoristas", "Restaurantes y hoteles", "Bancos", "Seguros", "Inmobiliarias", "Gestión y bolsa", "Otros"];

/** What we ask for when the user types a company's accounts, most useful first. */
export interface Field { id: string; label: string; help: string; need?: boolean }
export const FORM: { title: string; fields: Field[] }[] = [
  { title: "Lo imprescindible", fields: [
    { id: "sale", label: "Ventas", help: "Cifra de negocios del año", need: true }, { id: "ebit", label: "Resultado operativo (EBIT)", help: "Antes de intereses e impuestos", need: true },
    { id: "ib", label: "Beneficio neto", help: "Resultado del ejercicio", need: true }, { id: "at", label: "Activos totales", help: "Total del balance", need: true },
    { id: "ceq", label: "Fondos propios", help: "Patrimonio de los accionistas", need: true }, { id: "lt", label: "Pasivo total", help: "Todo lo que debe la empresa", need: true },
    { id: "dltt", label: "Deuda a largo plazo", help: "Préstamos y bonos a más de un año" }, { id: "dlc", label: "Deuda a corto plazo", help: "Lo que vence en un año" } ] },
  { title: "Cuenta de resultados", fields: [
    { id: "cogs", label: "Coste de ventas", help: "Aprovisionamientos y producción" }, { id: "xsga", label: "Gastos generales y de venta", help: "Comerciales y administrativos" },
    { id: "xrd", label: "I+D", help: "Gasto en investigación" }, { id: "dp", label: "Amortización", help: "Amortización y depreciación" },
    { id: "xint", label: "Intereses", help: "Gasto financiero" }, { id: "pi", label: "Beneficio antes de impuestos", help: "Resultado antes de impuestos" }, { id: "txt", label: "Impuestos", help: "Sobre beneficios" } ] },
  { title: "Balance", fields: [
    { id: "che", label: "Caja e inversiones a corto", help: "Efectivo y equivalentes" }, { id: "act", label: "Activo corriente", help: "Lo que se convierte en dinero en un año" },
    { id: "rect", label: "Clientes", help: "Cuentas por cobrar" }, { id: "invt", label: "Existencias", help: "Inventario" }, { id: "ppent", label: "Inmovilizado material", help: "Neto de amortización" },
    { id: "lct", label: "Pasivo corriente", help: "Lo que vence en un año" }, { id: "ap", label: "Proveedores", help: "Cuentas por pagar" } ] },
  { title: "Flujos y dividendos", fields: [
    { id: "ocf", label: "Caja de las operaciones", help: "Flujo de caja operativo" }, { id: "capx", label: "Inversión (capex)", help: "Compras de inmovilizado" }, { id: "dv", label: "Dividendos", help: "Pagados en el año" } ] },
];
export const ITEM_LABEL: Record<string, string> = {
  ...Object.fromEntries(FORM.flatMap((g) => g.fields.map((f) => [f.id, f.label]))),
  pstk: "Acciones preferentes", txditc: "Impuestos diferidos", mib: "Socios minoritarios", prefdiv: "Dividendo preferente",
  ibadj: "Beneficio para accionistas ordinarios", mii: "Resultado de minoritarios", nopi: "Otros resultados", spi: "Partidas extraordinarias", oibdp: "EBITDA declarado",
};
