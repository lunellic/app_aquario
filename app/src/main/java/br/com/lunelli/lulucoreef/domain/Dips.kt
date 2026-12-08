package br.com.lunelli.lulucoreef.domain

/**
 * Banhos (dips) de coral: quanto produto por volume de agua, pelos rotulos.
 * Seachem Reef Dip: 5 mL por 4 L (dose normal) e 10 mL por 4 L em casos severos; 15 a 30 min.
 * Two Little Fishies ReVive: 40 mL por 3,8 L; alguns minutos, menos de 15; descartar depois de 1 h.
 * O PWA tem a mesma tabela (pwa/calc.js).
 */
data class Dip(
    val id: String, val nome: String, val mlBase: Double, val litrosBase: Double,
    /** fator da dose "alta" sobre a normal; null quando o rotulo nao preve */
    val fatorAlto: Double?, val tempo: String, val base: String,
    /** gotas por mL do conta-gotas do frasco, quando o fabricante informa */
    val gotasPorMl: Double?,
)

object Dips {
    val REEF_DIP = Dip("reefdip", "Seachem Reef Dip", 5.0, 4.0, 2.0, "15 a 30 min", "iodo", 20.0)
    val REVIVE = Dip("revive", "Two Little Fishies ReVive", 40.0, 3.8, null, "alguns minutos, menos de 15 (descartar a mistura depois de 1 h)", "extratos de plantas", null)
    val TODOS = listOf(REEF_DIP, REVIVE)

    /** mL do produto para `aguaMl` de agua, na fracao `fator` da dose normal (0,5 = metade, 2 = alta). */
    fun ml(d: Dip, aguaMl: Double, fator: Double): Double = d.mlBase * (aguaMl / 1000.0) / d.litrosBase * fator
}
