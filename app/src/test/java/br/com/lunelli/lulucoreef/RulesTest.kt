package br.com.lunelli.lulucoreef

import br.com.lunelli.lulucoreef.data.ParamRange
import br.com.lunelli.lulucoreef.data.Product
import br.com.lunelli.lulucoreef.data.Routine
import br.com.lunelli.lulucoreef.data.RoutineLog
import br.com.lunelli.lulucoreef.data.Settings
import br.com.lunelli.lulucoreef.data.WaterChange
import br.com.lunelli.lulucoreef.data.WaterTest
import br.com.lunelli.lulucoreef.domain.DAY_MS
import br.com.lunelli.lulucoreef.domain.HOUR_MS
import br.com.lunelli.lulucoreef.domain.OccState
import br.com.lunelli.lulucoreef.domain.Occurrence
import br.com.lunelli.lulucoreef.domain.Status
import br.com.lunelli.lulucoreef.domain.compliance
import br.com.lunelli.lulucoreef.domain.doseFor
import br.com.lunelli.lulucoreef.domain.foiAdiada
import br.com.lunelli.lulucoreef.domain.formatDose
import br.com.lunelli.lulucoreef.domain.khSwing
import br.com.lunelli.lulucoreef.domain.nextAnchor
import br.com.lunelli.lulucoreef.domain.nextDueAfter
import br.com.lunelli.lulucoreef.domain.occurrencesOn
import br.com.lunelli.lulucoreef.domain.paramAlerts
import br.com.lunelli.lulucoreef.domain.parseNum
import br.com.lunelli.lulucoreef.domain.reminderText
import br.com.lunelli.lulucoreef.domain.statusOf
import br.com.lunelli.lulucoreef.domain.tpaAlert
import br.com.lunelli.lulucoreef.domain.trendOf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneId

class RulesTest {
    private val zone = ZoneId.of("America/Sao_Paulo")
    private fun ms(date: String, time: String = "12:00") = java.time.LocalDateTime.parse("${date}T$time").atZone(zone).toInstant().toEpochMilli()
    private val kh = ParamRange("kh", 7.5, 9.0, 7.0, 10.0, "dKH")
    private fun test(p: String, v: Double, at: Long) = WaterTest(at, p, v, "x")

    @Test fun statusPorFaixa() {
        assertEquals(Status.IDEAL, statusOf(8.0, kh))
        assertEquals(Status.IDEAL, statusOf(7.5, kh))
        assertEquals(Status.ATENCAO, statusOf(7.2, kh))
        assertEquals(Status.ATENCAO, statusOf(9.5, kh))
        assertEquals(Status.CRITICO, statusOf(6.9, kh))
        assertEquals(Status.CRITICO, statusOf(10.1, kh))
    }

    @Test fun casasExtrasSoQuandoPrecisa() {
        assertEquals("1,025", br.com.lunelli.lulucoreef.domain.Params.format("salinidade", 1.025))
        assertEquals("1,0225", br.com.lunelli.lulucoreef.domain.Params.format("salinidade", 1.0225))
        assertEquals("7,85", br.com.lunelli.lulucoreef.domain.Params.format("kh", 7.85))
        assertEquals("7,7", br.com.lunelli.lulucoreef.domain.Params.format("kh", 7.7))
        assertEquals("500", br.com.lunelli.lulucoreef.domain.Params.format("ca", 500.0))
    }

    @Test fun leituraDeBaixaConfiancaFicaForaDasRegras() {
        val now = ms("2026-11-16")
        val ranges = mapOf("kh" to kh)
        val ruim = test("kh", 6.0, now).copy(baixaConfianca = true)
        val boa = test("kh", 8.0, now - DAY_MS)
        val alerts = br.com.lunelli.lulucoreef.domain.allAlerts(listOf(ruim, boa), ranges, listOf(WaterChange(now, 10.0)), emptyList(), emptyList(), emptyList(), now)
        assertFalse(alerts.any { it.key == "range_kh" || it.key == "kh_swing" })
        // projecao ignora a leitura vazada
        val serie = listOf(test("kh", 8.4, now - 4 * DAY_MS), test("kh", 8.2, now - 2 * DAY_MS), test("kh", 8.0, now), test("kh", 12.0, now - DAY_MS).copy(baixaConfianca = true))
        assertEquals(-0.1, trendOf(serie, "kh", kh, now)!!.slopePerDay, 1e-6)
    }

    @Test fun salinidadeAbreviada() {
        val f = { t: String -> br.com.lunelli.lulucoreef.domain.parseParam("salinidade", t)!! }
        assertEquals(1.025, f("25"), 1e-9)
        assertEquals(1.026, f("26"), 1e-9)
        assertEquals(1.025, f("1025"), 1e-9)
        assertEquals(1.025, f("1,025"), 1e-9)
        assertEquals(1.0225, f("10225"), 1e-9)
        assertEquals(1.0225, f("225"), 1e-9)
        assertEquals(8.2, br.com.lunelli.lulucoreef.domain.parseParam("kh", "8,2")!!, 1e-9)
    }

    @Test fun numeroComVirgula() {
        assertEquals(1.025, parseNum("1,025")!!, 1e-9)
        assertEquals(8.2, parseNum(" 8.2 ")!!, 1e-9)
        assertNull(parseNum("abc"))
    }

    @Test fun projecaoCaindoSaiDaFaixa() {
        val now = ms("2026-11-16")
        // cai 0,1 dKH por dia: 8,4 / 8,2 / 8,0 hoje -> chega a 7,5 em ~5 dias
        val tests = listOf(test("kh", 8.4, now - 4 * DAY_MS), test("kh", 8.2, now - 2 * DAY_MS), test("kh", 8.0, now))
        val t = trendOf(tests, "kh", kh, now)!!
        assertEquals(-0.1, t.slopePerDay, 1e-6)
        assertEquals(5.0, t.daysToExit!!, 0.01)
    }

    @Test fun projecaoExigeTresMedicoesEHorizonteDe14Dias() {
        val now = ms("2026-11-16")
        assertNull(trendOf(listOf(test("kh", 8.4, now - DAY_MS), test("kh", 8.0, now)), "kh", kh, now))
        val lento = listOf(test("kh", 8.02, now - 4 * DAY_MS), test("kh", 8.01, now - 2 * DAY_MS), test("kh", 8.0, now))
        assertNull(trendOf(lento, "kh", kh, now)!!.daysToExit)
    }

    @Test fun variacaoDeKhUsaTempoReal() {
        val now = ms("2026-11-16")
        assertNotNull(khSwing(listOf(test("kh", 8.0, now - 12 * HOUR_MS), test("kh", 9.2, now))))
        // 1,2 dKH em 3 dias = 0,4 por 24 h: sem alerta
        assertNull(khSwing(listOf(test("kh", 8.0, now - 3 * DAY_MS), test("kh", 9.2, now))))
        // reteste 10 min depois nao conta
        assertNull(khSwing(listOf(test("kh", 8.0, now - 600_000), test("kh", 9.5, now))))
    }

    @Test fun alertasNuncaSugeremSuplementoSeparado() {
        val now = ms("2026-11-16")
        val ranges = mapOf("kh" to kh, "ca" to ParamRange("ca", 400.0, 450.0, 380.0, 480.0, "ppm"), "mg" to ParamRange("mg", 1250.0, 1400.0, 1200.0, 1450.0, "ppm"))
        val alerts = paramAlerts(listOf(test("kh", 6.5, now), test("ca", 370.0, now), test("mg", 1100.0, now)), ranges, now)
        assertEquals(3, alerts.count { it.severity == Status.CRITICO })
        assertTrue(alerts.any { it.key == "stale_salinidade" })
        val proibido = Regex("(?i)buffer|tamponador|cloreto|bicarbonato|suplemento de (ca|kh|mg|cálcio|magnésio)|balling|kalk")
        alerts.forEach { assertFalse(it.acao, proibido.containsMatchIn(it.acao)) }
    }

    @Test fun no3SoContaComMedicaoRecente() {
        val now = ms("2026-11-16")
        val ranges = mapOf("no3" to ParamRange("no3", 2.0, 10.0, 0.5, 25.0, "ppm"))
        assertTrue(paramAlerts(listOf(test("no3", 40.0, now - 2 * DAY_MS)), ranges, now).any { it.key == "range_no3" })
        assertFalse(paramAlerts(listOf(test("no3", 40.0, now - 20 * DAY_MS)), ranges, now).any { it.key == "range_no3" })
    }

    @Test fun tpaAtrasadaDepoisDe9Dias() {
        val now = ms("2026-11-16")
        assertNull(tpaAlert(listOf(WaterChange(now - 8 * DAY_MS, 10.0)), now))
        assertNotNull(tpaAlert(listOf(WaterChange(now - 10 * DAY_MS, 10.0)), now))
    }

    private val goni = Product("Goni Supreme", doseQuantidade = 1.0, doseUnidade = "colher", doseBaseLitros = 400.0)
    private val amino = Product("Amino Coral", doseQuantidade = 2.0, doseUnidade = "gotas", doseBaseLitros = 100.0)
    private val multivit = Product("Multivit Coral", doseQuantidade = 1.0, doseUnidade = "g", doseBaseLitros = 200.0)
    private val iodine = Product("Iodine", doseQuantidade = 1.0, doseUnidade = "gotas")

    @Test fun dosesPara100Litros() {
        assertEquals("1/4 de colher", formatDose(doseFor(goni, 100.0), goni.doseUnidade))
        assertEquals("2 gotas", formatDose(doseFor(amino, 100.0), amino.doseUnidade))
        assertEquals("0,5 g", formatDose(doseFor(multivit, 100.0), multivit.doseUnidade))
        assertEquals("1 gota", formatDose(doseFor(iodine, 100.0), iodine.doseUnidade))
        assertEquals("2 colheres", formatDose(2.0, "colher"))
        // volume muda -> dose recalcula
        assertEquals("1/2 de colher", formatDose(doseFor(goni, 200.0), "colher"))
        // 125 L (volume atual do Lucas): arredondamento pratico
        assertEquals("~1/3 de colher", formatDose(doseFor(goni, 125.0), "colher"))
        assertEquals("2,5 gotas", formatDose(doseFor(amino, 125.0), "gotas"))
        assertEquals("~0,6 g", formatDose(doseFor(multivit, 125.0), "g"))
        assertEquals("2,5 colheres", formatDose(2.5, "colher"))
        assertEquals("2,5 g", formatDose(2.5, "g"))
        assertEquals("1 gota", formatDose(doseFor(iodine, 125.0), "gotas"))
        assertEquals(0.3125, doseFor(goni, 125.0)!!, 1e-9) // o valor gravado continua exato
        assertEquals("dose a definir", formatDose(null, "ml"))
    }

    private val rGoni = Routine("Goni Supreme", tipo = "dosagem", productId = goni.id, recorrencia = "diaria", horario = "20:00:00")
    private val rAmino = Routine("Amino Coral", tipo = "dosagem", productId = amino.id, recorrencia = "dias_da_semana", diasSemana = listOf(1, 3, 5), horario = "20:00:00")
    private val rTpa = Routine("TPA", tipo = "tpa", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "19:00")

    @Test fun rotinasDoDiaEAvisoAgrupado() {
        val seg = LocalDate.parse("2026-11-16") // segunda
        val ter = seg.plusDays(1)
        val qua = seg.plusDays(2)
        assertEquals(listOf("Amino Coral", "Goni Supreme"), occurrencesOn(listOf(rGoni, rAmino, rTpa), emptyList(), seg, zone).map { it.routine.titulo })
        assertEquals(listOf("Goni Supreme"), occurrencesOn(listOf(rGoni, rAmino, rTpa), emptyList(), ter, zone).map { it.routine.titulo })
        assertEquals("TPA", occurrencesOn(listOf(rGoni, rAmino, rTpa), emptyList(), qua, zone).first().routine.titulo)
        val occ = occurrencesOn(listOf(rGoni, rAmino), emptyList(), seg, zone)
        val text = reminderText(occ, mapOf(goni.id to goni, amino.id to amino), 100.0, zone)
        assertEquals("20h: Amino Coral 2 gotas, Goni Supreme 1/4 de colher", text)
    }

    @Test fun estadoDaOcorrenciaEAdiamento() {
        val seg = LocalDate.parse("2026-11-16")
        val due = ms("2026-11-16", "20:00")
        val adiado = RoutineLog(rGoni.id, due, "adiado", updatedAt = due + 5 * 60_000)
        val o = occurrencesOn(listOf(rGoni), listOf(adiado), seg, zone).single()
        assertEquals(OccState.ADIADO, o.state)
        assertFalse(o.isDue(due + 20 * 60_000))
        assertTrue(o.isDue(due + 36 * 60_000))
        val feito = occurrencesOn(listOf(rGoni), listOf(RoutineLog(rGoni.id, due, "feito")), seg, zone).single()
        assertEquals(OccState.FEITO, feito.state)
        assertFalse(feito.isDue(due + DAY_MS))
        assertTrue(Occurrence(rGoni, due, null).isLate(due + 3 * HOUR_MS, 2 * HOUR_MS))
    }

    @Test fun proximoAlarme() {
        val now = ms("2026-11-16", "21:00") // segunda, depois das 20h
        assertEquals(ms("2026-11-17", "20:00"), nextDueAfter(rGoni, now, zone))
        assertEquals(ms("2026-11-18", "20:00"), nextDueAfter(rAmino, now, zone))
        assertEquals(ms("2026-11-18", "19:00"), nextDueAfter(rTpa, now, zone))
        assertNull(nextDueAfter(rGoni.copy(ativa = false), now, zone))
    }

    @Test fun rotinaPorIntervaloFicaAtrasadaAteSerFeita() {
        val carvao = Routine("Carvão", recorrencia = "a_cada_n_semanas", intervaloN = 4, horario = "19:00")
        val hoje = LocalDate.parse("2026-11-16")
        assertTrue(occurrencesOn(listOf(carvao), emptyList(), hoje, zone).isEmpty()) // sem ancora nao agenda
        val vencida = carvao.copy(proximaEm = ms("2026-11-10", "19:00"))
        assertEquals(ms("2026-11-10", "19:00"), occurrencesOn(listOf(vencida), emptyList(), hoje, zone).single().dueAt)
        val now = ms("2026-11-16", "10:00")
        assertEquals(ms("2026-12-14", "19:00"), nextAnchor(vencida, done = true, now = now, zone = zone))
        assertEquals(ms("2026-12-08", "19:00"), nextAnchor(vencida, done = false, now = now, zone = zone))
    }

    /**
     * Defeito real relatado em 21/11: a TPA e a troca do perlon (rotinas por dias da semana) nao
     * foram feitas na sexta e desapareceram no sabado, enquanto o carvao (por intervalo) continuou
     * cobrando. Agora a pendencia por dias da semana e arrastada para os dias seguintes.
     */
    @Test fun pendenciaPorDiasDaSemanaArrastaParaOsDiasSeguintes() {
        val tpa = rTpa.copy(diasSemana = listOf(5)) // sexta
        val sexta = LocalDate.parse("2026-11-20")
        val sabado = sexta.plusDays(1)
        val domingo = sexta.plusDays(2)
        val vencimento = ms("2026-11-20", "19:00")
        val agoraSabado = ms("2026-11-21", "10:00")

        // sem o `now` o comportamento antigo se mantem: nao aparece fora do dia marcado
        assertTrue(occurrencesOn(listOf(tpa), emptyList(), sabado, zone).isEmpty())

        // na sexta aparece normalmente
        assertEquals(vencimento, occurrencesOn(listOf(tpa), emptyList(), sexta, zone, agoraSabado).single().dueAt)

        // sabado e domingo: continua cobrando, com o vencimento original e marcada como arrastada
        val noSabado = occurrencesOn(listOf(tpa), emptyList(), sabado, zone, agoraSabado).single()
        assertEquals(vencimento, noSabado.dueAt)
        assertTrue(noSabado.carried)
        assertTrue(noSabado.isDue(agoraSabado))
        assertEquals(vencimento, occurrencesOn(listOf(tpa), emptyList(), domingo, zone, agoraSabado).single().dueAt)

        // feita (ainda que no sabado): para de cobrar nos dias seguintes
        val feita = listOf(RoutineLog(tpa.id, vencimento, "feito", feitoEm = agoraSabado))
        assertTrue(occurrencesOn(listOf(tpa), feita, domingo, zone, agoraSabado).isEmpty())
        // pulada tambem encerra
        val pulada = listOf(RoutineLog(tpa.id, vencimento, "pulado"))
        assertTrue(occurrencesOn(listOf(tpa), pulada, domingo, zone, agoraSabado).isEmpty())
    }

    @Test fun arrastaNaoDuplicaNemEmpilha() {
        val tpa = rTpa.copy(diasSemana = listOf(5))
        val agora = ms("2026-11-27", "10:00")
        // sexta seguinte: vence de novo hoje, entao a de hoje representa o servico (uma linha, nao duas)
        val naSextaSeguinte = occurrencesOn(listOf(tpa), emptyList(), LocalDate.parse("2026-11-27"), zone, agora)
        assertEquals(1, naSextaSeguinte.size)
        assertFalse(naSextaSeguinte.single().carried)
        assertEquals(ms("2026-11-27", "19:00"), naSextaSeguinte.single().dueAt)

        // tres sextas perdidas: arrasta so a mais recente, para fazer uma TPA por em dia
        val sabado = LocalDate.parse("2026-11-28")
        val arrastada = occurrencesOn(listOf(tpa), emptyList(), sabado, zone, ms("2026-11-28", "10:00")).single()
        assertEquals(ms("2026-11-27", "19:00"), arrastada.dueAt)

        // a mais recente feita encerra o assunto: sextas anteriores sem registro nao voltam a cobrar
        val feitaNa27 = listOf(RoutineLog(tpa.id, ms("2026-11-27", "19:00"), "feito"))
        assertTrue(occurrencesOn(listOf(tpa), feitaNa27, sabado, zone, ms("2026-11-28", "10:00")).isEmpty())

        // rotina diaria nao arrasta: a ocorrencia de hoje ja substitui a de ontem
        val hoje = LocalDate.parse("2026-11-21")
        assertEquals(1, occurrencesOn(listOf(rGoni), emptyList(), hoje, zone, ms("2026-11-21", "10:00")).size)

        // dosagem por dias da semana tambem nao arrasta: dose tem janela e dobrar faz mal
        val sabado21 = LocalDate.parse("2026-11-21")
        assertTrue(occurrencesOn(listOf(rAmino.copy(diasSemana = listOf(5))), emptyList(), sabado21, zone, ms("2026-11-21", "10:00")).isEmpty())

        // dia passado nunca recebe arrasto
        assertTrue(occurrencesOn(listOf(tpa), emptyList(), LocalDate.parse("2026-11-21"), zone, ms("2026-11-28", "10:00")).isEmpty())
    }

    @Test fun cumprimentoDaSemana() {
        val now = ms("2026-11-16", "21:00")
        val logs = listOf(
            RoutineLog(rGoni.id, ms("2026-11-16", "20:00"), "feito"),
            RoutineLog(rGoni.id, ms("2026-11-15", "20:00"), "feito"),
            RoutineLog(rGoni.id, ms("2026-11-14", "20:00"), "pulado"),
        )
        assertEquals(2 to 7, compliance(listOf(rGoni), logs, now, zone))
    }

    @Test fun modoNoite() {
        assertTrue(Settings.isNight(0, 0, 7))
        assertTrue(Settings.isNight(6, 0, 7))
        assertFalse(Settings.isNight(7, 0, 7))
        assertTrue(Settings.isNight(23, 22, 6))
        assertTrue(Settings.isNight(3, 22, 6))
        assertFalse(Settings.isNight(12, 22, 6))
    }
}

class HealthScoreTest {
    private val zone = ZoneId.of("America/Sao_Paulo")
    private val now = java.time.LocalDateTime.parse("2026-11-16T12:00").atZone(zone).toInstant().toEpochMilli()
    private val ranges = mapOf(
        "kh" to ParamRange("kh", 7.5, 9.0, 7.0, 10.0, "dKH"),
        "ca" to ParamRange("ca", 400.0, 450.0, 380.0, 480.0, "ppm"),
        "mg" to ParamRange("mg", 1250.0, 1400.0, 1200.0, 1450.0, "ppm"),
        "salinidade" to ParamRange("salinidade", 1.024, 1.026, 1.023, 1.027, "SG"),
        "no3" to ParamRange("no3", 2.0, 10.0, 0.5, 25.0, "ppm"),
    )
    private fun t(p: String, v: Double, daysAgo: Int = 1) = WaterTest(now - daysAgo * DAY_MS, p, v, "x")
    private fun score(tests: List<WaterTest>, tpaDaysAgo: Int? = 2, openCases: Int = 0) = br.com.lunelli.lulucoreef.domain.healthScore(
        tests, ranges, listOfNotNull(tpaDaysAgo?.let { WaterChange(now - it * DAY_MS, 10.0) }), emptyList(), emptyList(),
        List(openCases) { br.com.lunelli.lulucoreef.data.HealthCase("caso", abertoEm = now) }, now, zone,
    )
    private val bons = listOf(t("kh", 8.0), t("ca", 420.0), t("mg", 1300.0), t("salinidade", 1.025))

    @Test fun tudoIdealDa100() = assertEquals(100, score(bons).score)

    @Test fun descontosDaSpec() {
        // KH atencao (-8), Ca critico (-15), Mg velho (-5), TPA ha 12 dias (-10), 4 casos (-15, teto), NO3 critico pela metade (-7,5)
        val tests = listOf(t("kh", 7.2), t("ca", 370.0), t("mg", 1300.0, daysAgo = 9), t("salinidade", 1.025), t("no3", 40.0))
        val h = score(tests, tpaDaysAgo = 12, openCases = 4)
        assertEquals(39, h.score) // descontos inteiros: 8 + 15 + 5 + 10 + 15 + 8 (7,5 arredondado)
        assertEquals(6, h.items.size)
    }

    @Test fun semDadosMostraOQueFalta() {
        val h = score(listOf(t("kh", 8.0)), tpaDaysAgo = null)
        assertNull(h.score)
        assertEquals(listOf("medir Cálcio", "medir Magnésio", "medir Salinidade", "registrar uma TPA"), h.missing)
    }

    @Test fun tpaMuitoAtrasada() = assertEquals(80, score(bons, tpaDaysAgo = 17).score)
}

class ReportAndUpcomingTest {
    private val zone = ZoneId.of("America/Sao_Paulo")
    private fun ms(date: String, time: String = "12:00") = java.time.LocalDateTime.parse("${date}T$time").atZone(zone).toInstant().toEpochMilli()
    private val now = ms("2026-11-16", "22:00") // segunda

    @Test fun proximosPassosSemDosagens() {
        val goni = Routine("Goni Supreme", tipo = "dosagem", recorrencia = "diaria", horario = "20:00")
        val tpa = Routine("TPA", tipo = "tpa", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "19:00")
        val vidro = Routine("Limpeza do vidro", tipo = "manutencao", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "19:00")
        val carvao = Routine("Troca do carvão ativado", tipo = "manutencao", recorrencia = "a_cada_n_semanas", intervaloN = 4, horario = "19:00", proximaEm = ms("2026-12-11", "19:00"))
        val semData = Routine("Outra", tipo = "manutencao", recorrencia = "a_cada_n_dias", intervaloN = 10, horario = "19:00")
        val items = br.com.lunelli.lulucoreef.domain.upcoming(listOf(goni, tpa, vidro, carvao, semData), emptyList(), now, zone)
        assertEquals(listOf("Limpeza do vidro", "TPA", "Limpeza do vidro", "TPA", "Troca do carvão ativado"), items.map { it.routine.titulo })
        val w = { t: Long -> br.com.lunelli.lulucoreef.domain.whenText(t, now, zone) }
        assertEquals("Quarta, 19h", w(items[0].dueAt))
        assertEquals("11/12 (em 25 dias)", w(items[4].dueAt))
        assertEquals("Amanhã, 18h30", w(ms("2026-11-17", "18:30")))
        assertEquals("Hoje, 23h", w(ms("2026-11-16", "23:00")))
        assertEquals("Hoje, 19h (atrasada)", w(ms("2026-11-16", "19:00")))
        assertEquals("Atrasada desde 10/11", w(ms("2026-11-10", "19:00")))
    }

    @Test fun atividadeDeUmaVezSo() {
        val muda = Routine("Muda de coral", tipo = "outro", recorrencia = "unica", horario = "19:00", proximaEm = ms("2026-11-19", "19:00"))
        val d = { s: String -> java.time.LocalDate.parse(s) }
        assertTrue(occurrencesOn(listOf(muda), emptyList(), d("2026-11-18"), zone).isEmpty())
        assertEquals(ms("2026-11-19", "19:00"), occurrencesOn(listOf(muda), emptyList(), d("2026-11-19"), zone).single().dueAt)
        assertEquals(1, occurrencesOn(listOf(muda), emptyList(), d("2026-11-21"), zone).size) // nao feita: continua atrasada
        val feito = listOf(RoutineLog(muda.id, muda.proximaEm!!, "feito", feitoEm = ms("2026-11-20", "10:00")))
        assertEquals(OccState.FEITO, occurrencesOn(listOf(muda), feito, d("2026-11-20"), zone).single().state)
        assertTrue(occurrencesOn(listOf(muda), feito, d("2026-11-21"), zone).isEmpty())
        // proximos passos e calendario
        assertEquals("Quinta, 19h", br.com.lunelli.lulucoreef.domain.whenText(br.com.lunelli.lulucoreef.domain.upcoming(listOf(muda), emptyList(), now, zone).single().dueAt, now, zone))
        assertTrue(br.com.lunelli.lulucoreef.domain.upcoming(listOf(muda), feito, now, zone).isEmpty())
        assertEquals(1, br.com.lunelli.lulucoreef.domain.agendaOn(listOf(muda), emptyList(), d("2026-11-19"), zone).size)
        assertTrue(br.com.lunelli.lulucoreef.domain.agendaOn(listOf(muda), emptyList(), d("2026-11-21"), zone).isEmpty())
        assertEquals(ms("2026-11-19", "19:00"), nextDueAfter(muda, now, zone))
    }

    @Test fun relatorioDoPeriodo() {
        val amino = Product("Amino Coral", doseUnidade = "gotas")
        val carvao = Routine("Troca do carvão ativado", tipo = "manutencao", recorrencia = "a_cada_n_semanas", intervaloN = 4, horario = "19:00")
        val data = br.com.lunelli.lulucoreef.domain.ReportData(
            tank = br.com.lunelli.lulucoreef.data.TankConfig(volumeDosagemL = 125.0, salAtual = "Blue Treasure Reef Salt"),
            tests = listOf(
                WaterTest(ms("2026-11-07", "11:53"), "kh", 7.7, "dKH", observacao = "1ª virada"),
                WaterTest(ms("2026-11-06", "22:37"), "kh", 8.2, "dKH", baixaConfianca = true),
                WaterTest(ms("2026-11-11", "22:34"), "kh", 7.85, "dKH"),
                WaterTest(ms("2026-10-01"), "kh", 9.9, "dKH"), // fora do periodo
            ),
            changes = listOf(WaterChange(ms("2026-11-03", "22:30"), 14.5, sal = "Blue Treasure Reef Salt")),
            dosings = listOf(br.com.lunelli.lulucoreef.data.Dosing(ms("2026-11-10", "20:00"), amino.id, quantidade = 2.5, unidade = "gotas"), br.com.lunelli.lulucoreef.data.Dosing(ms("2026-11-12", "20:00"), amino.id, quantidade = 2.5, unidade = "gotas")),
            products = listOf(amino), routines = listOf(carvao),
            logs = listOf(RoutineLog(carvao.id, ms("2026-11-08", "19:00"), "feito", feitoEm = ms("2026-11-08", "19:20"))),
            events = listOf(br.com.lunelli.lulucoreef.data.Event(ms("2026-11-07", "11:00"), texto = "Método do KH mudou")), cases = emptyList(),
        )
        val r = br.com.lunelli.lulucoreef.domain.buildReport(data, ms("2026-11-01", "00:00"), now, now, zone)
        fun has(s: String) = assertTrue("faltou: $s\n$r", r.contains(s))
        has("Período: 01/11/2026 a 16/11/2026")
        has("Última TPA: 03/11 22:30, 14,5 L (há 12 dias)")
        has("KH (dKH): 3 medições, mín. 7,7, máx. 7,85, média 7,7")
        has("06/11 22:37  8,2  (baixa confiança)")
        has("07/11 11:53  7,7  - 1ª virada")
        has("KH: de 7,7 para 7,85 em 4,4 dias (+0,034 por dia, +0,24 por semana)")
        has("Amino Coral: 2 vezes, total 5 gotas, última em 12/11 20:00")
        has("08/11 19:20  Troca do carvão ativado")
        has("07/11 11:00  Método do KH mudou")
        assertFalse(r.contains("9,9"))
        // so as secoes pedidas
        val so = br.com.lunelli.lulucoreef.domain.buildReport(data, ms("2026-11-01", "00:00"), now, now, zone, setOf(br.com.lunelli.lulucoreef.domain.ReportSection.TPAS))
        assertTrue(so.contains("TPAS") && !so.contains("PRODUTOS USADOS") && !so.contains("RESUMO"))
    }
}

/** Leituras por faixa: conta leitura, nao tempo, porque a medicao aqui e esparsa. */
class FaixasTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun ms(date: String) = java.time.LocalDate.parse(date).atTime(19, 0).atZone(zone).toInstant().toEpochMilli()
    private val kh = br.com.lunelli.lulucoreef.data.ParamRange(parametro = "kh", idealMin = 7.5, idealMax = 9.0, alertaMin = 6.5, alertaMax = 10.0, unidade = "dKH")

    private fun teste(dia: String, v: Double, duvida: Boolean = false) =
        br.com.lunelli.lulucoreef.data.WaterTest(medidoEm = ms(dia), parametro = "kh", valor = v, unidade = "dKH", baixaConfianca = duvida)

    @org.junit.Test fun contaPorZona() {
        val lista = listOf(
            teste("2026-11-02", 8.1), teste("2026-11-04", 8.3),   // ideal
            teste("2026-11-06", 9.4),                              // atencao (acima do ideal, dentro do alerta)
            teste("2026-11-08", 10.4),                             // critico (acima do alerta)
            teste("2026-11-10", 7.2),                              // atencao (abaixo do ideal)
            teste("2026-11-12", 8.0),                              // ideal
        )
        val f = br.com.lunelli.lulucoreef.domain.faixasDe(lista, "kh", kh, ms("2026-11-01"), ms("2026-11-30"))
        assertEquals(3, f.ideal)
        assertEquals(2, f.atencao)
        assertEquals(1, f.critico)
        assertEquals(6, f.total)
        assertEquals(50, f.pct(f.ideal))
    }

    @org.junit.Test fun leituraDuvidosaFicaDeFora() {
        val lista = listOf(teste("2026-11-02", 8.1), teste("2026-11-04", 20.0, duvida = true))
        val f = br.com.lunelli.lulucoreef.domain.faixasDe(lista, "kh", kh, ms("2026-11-01"), ms("2026-11-30"))
        assertEquals(1, f.total)
        assertEquals(0, f.critico)
    }

    @org.junit.Test fun foraDoPeriodoNaoConta() {
        val lista = listOf(teste("2026-10-02", 8.1), teste("2026-11-04", 8.3))
        assertEquals(1, br.com.lunelli.lulucoreef.domain.faixasDe(lista, "kh", kh, ms("2026-11-01"), ms("2026-11-30")).total)
    }

    @org.junit.Test fun semFaixaNaoInventa() {
        assertEquals(0, br.com.lunelli.lulucoreef.domain.faixasDe(listOf(teste("2026-11-02", 8.1)), "kh", null, 0, Long.MAX_VALUE).total)
    }
}

/** Cor do anel: a nota e um total, mas parametro critico nunca pode aparecer em verde. */
class CorDaNotaTest {
    @org.junit.Test fun criticoNaoFicaVerde() {
        // 85 e verde pela regra do numero
        assertEquals(br.com.lunelli.lulucoreef.ui.Luluco.Ok, br.com.lunelli.lulucoreef.ui.scoreColor(85))
        // com parametro critico, a mesma nota 85 fica laranja
        assertEquals(br.com.lunelli.lulucoreef.ui.Luluco.CoralText, br.com.lunelli.lulucoreef.ui.scoreColor(85, critico = true))
        // nota baixa com critico segue vermelha
        assertEquals(br.com.lunelli.lulucoreef.ui.Luluco.Critical, br.com.lunelli.lulucoreef.ui.scoreColor(50, critico = true))
        // sem nota, neutro
        assertEquals(br.com.lunelli.lulucoreef.ui.Luluco.Neutral, br.com.lunelli.lulucoreef.ui.scoreColor(null, critico = true))
    }
}

/** Alarmes do tablet: quando o proximo toque cai. */
class AlarmTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun ms(date: String, time: String = "12:00") = java.time.LocalDateTime.parse("${date}T$time").atZone(zone).toInstant().toEpochMilli()
    private val base = br.com.lunelli.lulucoreef.data.Alarm(hora = 21, minuto = 30)

    @org.junit.Test fun diaria() {
        val a = base.copy(recorrencia = "diaria")
        // 20/11 as 10h -> toca hoje as 21:30
        assertEquals(ms("2026-11-20", "21:30"), br.com.lunelli.lulucoreef.domain.nextRing(a, ms("2026-11-20", "10:00"), zone))
        // depois do horario -> amanha
        assertEquals(ms("2026-11-21", "21:30"), br.com.lunelli.lulucoreef.domain.nextRing(a, ms("2026-11-20", "22:00"), zone))
    }

    @org.junit.Test fun diasDaSemana() {
        // quarta (3) e sexta (5)
        val a = base.copy(recorrencia = "dias_da_semana", diasSemana = listOf(3, 5))
        // segunda 16/11 -> proxima quarta 18/11
        assertEquals(ms("2026-11-18", "21:30"), br.com.lunelli.lulucoreef.domain.nextRing(a, ms("2026-11-16", "10:00"), zone))
        // quarta depois da hora -> sexta
        assertEquals(ms("2026-11-20", "21:30"), br.com.lunelli.lulucoreef.domain.nextRing(a, ms("2026-11-18", "22:00"), zone))
        // sem nenhum dia marcado nao toca
        assertNull(br.com.lunelli.lulucoreef.domain.nextRing(a.copy(diasSemana = emptyList()), ms("2026-11-16"), zone))
    }

    @org.junit.Test fun umaVezSoEDesligado() {
        val a = base.copy(recorrencia = "unica", diaUnico = ms("2026-11-21", "00:00"))
        assertEquals(ms("2026-11-21", "21:30"), br.com.lunelli.lulucoreef.domain.nextRing(a, ms("2026-11-20", "10:00"), zone))
        // passou do dia marcado: nao toca mais
        assertNull(br.com.lunelli.lulucoreef.domain.nextRing(a, ms("2026-11-22", "10:00"), zone))
        // desativado nao toca
        assertNull(br.com.lunelli.lulucoreef.domain.nextRing(a.copy(ativo = false), ms("2026-11-20", "10:00"), zone))
    }
}

class VariacaoDaSaudeTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun ms(date: String) = java.time.LocalDate.parse(date).atTime(19, 0).atZone(zone).toInstant().toEpochMilli()
    private fun faixa(p: String, a: Double, b: Double, c: Double, d: Double) =
        br.com.lunelli.lulucoreef.data.ParamRange(parametro = p, idealMin = b, idealMax = c, alertaMin = a, alertaMax = d, unidade = "")
    private val ranges = mapOf(
        "kh" to faixa("kh", 6.5, 7.5, 9.0, 10.0),
        "ca" to faixa("ca", 380.0, 400.0, 450.0, 480.0),
        "mg" to faixa("mg", 1200.0, 1250.0, 1400.0, 1450.0),
        "salinidade" to faixa("salinidade", 1.022, 1.024, 1.026, 1.028),
    )
    private fun t(dia: String, p: String, v: Double) =
        br.com.lunelli.lulucoreef.data.WaterTest(medidoEm = ms(dia), parametro = p, valor = v, unidade = "")
    private val tpa = listOf(br.com.lunelli.lulucoreef.data.WaterChange(feitaEm = ms("2026-11-20"), litros = 10.0))

    @org.junit.Test fun calcioQueSaiuDaFaixaDerrubaANota() {
        // ha sete dias tudo na faixa; hoje o calcio passou para atencao
        val base = listOf(t("2026-11-16", "kh", 8.0), t("2026-11-16", "mg", 1300.0), t("2026-11-16", "salinidade", 1.025))
        val testes = base + t("2026-11-16", "ca", 420.0) + t("2026-11-25", "ca", 470.0) +
            listOf(t("2026-11-25", "kh", 8.0), t("2026-11-25", "mg", 1300.0), t("2026-11-25", "salinidade", 1.025))
        val d = br.com.lunelli.lulucoreef.domain.healthDelta(ms("2026-11-25"), 7, testes, ranges,
            tpa + br.com.lunelli.lulucoreef.data.WaterChange(feitaEm = ms("2026-11-14"), litros = 10.0),
            emptyList(), emptyList(), emptyList(), zone)
        assertEquals(-8, d)
    }

    @org.junit.Test fun medicaoPosteriorNaoEntraNaNotaAntiga() {
        // a nota de 7 dias atras nao pode enxergar a medicao de hoje
        val testes = listOf("kh" to 8.0, "ca" to 420.0, "mg" to 1300.0, "salinidade" to 1.025)
            .flatMap { (p, v) -> listOf(t("2026-11-17", p, v), t("2026-11-25", p, v)) } + t("2026-11-25", "ca", 500.0)
        val antes = br.com.lunelli.lulucoreef.domain.healthScoreAt(ms("2026-11-18"), testes, ranges,
            listOf(br.com.lunelli.lulucoreef.data.WaterChange(feitaEm = ms("2026-11-15"), litros = 10.0)),
            emptyList(), emptyList(), emptyList(), zone)
        assertEquals(100, antes.score)
    }

    @org.junit.Test fun semNotaNumaDasPontasNaoTemVariacao() {
        // sete dias atras ainda nao havia TPA registrada: sem nota, sem seta
        val testes = listOf("kh" to 8.0, "ca" to 420.0, "mg" to 1300.0, "salinidade" to 1.025).map { (p, v) -> t("2026-11-17", p, v) }
        val d = br.com.lunelli.lulucoreef.domain.healthDelta(ms("2026-11-25"), 7, testes, ranges, tpa,
            emptyList(), emptyList(), emptyList(), zone)
        assertEquals(null, d)
    }
}

class ViradaDoDiaTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun em(dataHora: String) = java.time.LocalDateTime.parse(dataHora).atZone(zone).toInstant().toEpochMilli()

    @org.junit.Test fun madrugadaAindaEODiaAnterior() {
        // quinta, 3h43: a lista ainda e a de quarta
        assertEquals(java.time.LocalDate.parse("2026-11-25"), br.com.lunelli.lulucoreef.domain.diaDaAgenda(em("2026-11-26T03:43"), zone))
        assertEquals("Ainda quarta", br.com.lunelli.lulucoreef.domain.rotuloHoje(em("2026-11-26T03:43"), zone))
    }

    @org.junit.Test fun seisDaManhaViraODia() {
        assertEquals(java.time.LocalDate.parse("2026-11-25"), br.com.lunelli.lulucoreef.domain.diaDaAgenda(em("2026-11-26T05:59"), zone))
        assertEquals(java.time.LocalDate.parse("2026-11-26"), br.com.lunelli.lulucoreef.domain.diaDaAgenda(em("2026-11-26T06:00"), zone))
        assertEquals("Hoje", br.com.lunelli.lulucoreef.domain.rotuloHoje(em("2026-11-26T06:00"), zone))
    }

    @org.junit.Test fun doseDeQuartaAparecePendenteAsDuasDeQuinta() {
        val dose = br.com.lunelli.lulucoreef.data.Routine("Amino Coral", tipo = "dosagem", recorrencia = "diaria", horario = "22:30")
        val agora = em("2026-11-26T02:10")
        val lista = br.com.lunelli.lulucoreef.domain.occurrencesOn(listOf(dose), emptyList(),
            br.com.lunelli.lulucoreef.domain.diaDaAgenda(agora, zone), zone, agora)
        assertEquals(1, lista.size)
        assertEquals(em("2026-11-25T22:30"), lista.first().dueAt)
        assertTrue(lista.first().open)
    }
}

class SemHorarioTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun em(dataHora: String) = java.time.LocalDateTime.parse(dataHora).atZone(zone).toInstant().toEpochMilli()
    private val tpa = br.com.lunelli.lulucoreef.data.Routine("TPA", tipo = "tpa", recorrencia = "dias_da_semana", diasSemana = listOf(4), horario = "19:00", comHorario = false)

    private fun naLista(agora: Long) = br.com.lunelli.lulucoreef.domain.occurrencesOn(listOf(tpa), emptyList(),
        br.com.lunelli.lulucoreef.domain.diaDaAgenda(agora, zone), zone, agora).single()

    @org.junit.Test fun semHorarioNaoAtrasaNoProprioDia() {
        // quinta, 23h50: ainda e o dia dela
        assertFalse(naLista(em("2026-12-03T23:50")).isDue(em("2026-12-03T23:50")))
    }

    @org.junit.Test fun semHorarioAtrasaDepoisDaMeiaNoite() {
        // sexta, 0h10: a lista ainda e a de quinta (vira as 6h), mas a tarefa ja conta como atrasada
        val agora = em("2026-12-04T00:10")
        assertTrue(naLista(agora).isDue(agora))
        // e continua cobrando no sabado, arrastada
        val sabado = em("2026-12-05T10:00")
        val o = naLista(sabado)
        assertTrue(o.carried && o.isDue(sabado))
    }

    @org.junit.Test fun semHorarioNaoTemAlarme() {
        assertEquals(null, br.com.lunelli.lulucoreef.domain.nextDueAfter(tpa, em("2026-12-01T10:00"), zone))
        assertTrue(br.com.lunelli.lulucoreef.domain.nextDueAfter(tpa.copy(comHorario = true), em("2026-12-01T10:00"), zone) != null)
    }

    @org.junit.Test fun resumoDaNoiteListaOQueFalta() {
        val agora = em("2026-12-03T23:30")
        val lista = br.com.lunelli.lulucoreef.domain.occurrencesOn(listOf(tpa), emptyList(), java.time.LocalDate.parse("2026-12-03"), zone, agora)
        assertEquals("Falta 1 tarefa de hoje: TPA", br.com.lunelli.lulucoreef.domain.resumoDaNoite(lista, emptyMap(), 125.0))
        assertEquals(null, br.com.lunelli.lulucoreef.domain.resumoDaNoite(emptyList(), emptyMap(), 125.0))
    }
}

class MudancaDeHorarioTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun em(dataHora: String) = java.time.LocalDateTime.parse(dataHora).atZone(zone).toInstant().toEpochMilli()
    private val testes = br.com.lunelli.lulucoreef.data.Routine("Testes", id = "x", tipo = "teste", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "15:00")
    // feito na quarta 25/11, quando a rotina era as 18h
    private val logs = listOf(br.com.lunelli.lulucoreef.data.RoutineLog("x", em("2026-11-25T18:00"), "feito", feitoEm = em("2026-11-25T16:54")))
    private fun naData(r: br.com.lunelli.lulucoreef.data.Routine, d: String) =
        br.com.lunelli.lulucoreef.domain.occurrencesOn(listOf(r), logs, java.time.LocalDate.parse(d), zone).single()

    @org.junit.Test fun novoHorarioNoMesmoDiaContinuaFeito() = assertFalse(naData(testes, "2026-11-25").open)

    @org.junit.Test fun novoDiaNaMesmaSemanaContinuaFeito() {
        val quinta = testes.copy(diasSemana = listOf(4))
        assertFalse(naData(quinta, "2026-11-26").open)
        assertTrue(naData(quinta, "2026-12-03").open)
        // e nao arrasta para a sexta
        val sexta = em("2026-11-27T10:00")
        assertTrue(br.com.lunelli.lulucoreef.domain.occurrencesOn(listOf(quinta), logs, java.time.LocalDate.parse("2026-11-27"), zone, sexta).isEmpty())
    }

    @org.junit.Test fun diariaNaoAproveitaOFeitoDeOntem() {
        val dose = testes.copy(tipo = "dosagem", recorrencia = "diaria", diasSemana = null)
        assertTrue(naData(dose, "2026-11-26").open)
        assertFalse(naData(dose, "2026-11-25").open)
    }
}

class AquarioOrdemTest {
    private fun l(nome: String, cat: String?, data: String?, q: Int = 1, tipo: String = "coral") =
        br.com.lunelli.lulucoreef.data.Livestock(nome, tipo = tipo, categoria = cat, adicionadoEm = data, quantidade = q)
    private val lista = listOf(l("Zoa verde", "zoa", "2026-10-01", 12), l("Ácropora", "SPS", null), l("Cogumelo", "mole", "2026-11-20", 3),
        l("Torch", "LPS", "2026-09-05", 2), l("Palhaço", null, "2026-11-01", 2, "peixe"))
    private fun nomes(x: List<br.com.lunelli.lulucoreef.data.Livestock>) = x.map { it.nomePopular }

    @org.junit.Test fun softIncluiZoaEZoaSoZoa() {
        assertEquals(listOf("Zoa verde", "Cogumelo"), nomes(lista.filter { br.com.lunelli.lulucoreef.ui.filtroDoAquario(it, "mole") }))
        assertEquals(listOf("Zoa verde"), nomes(lista.filter { br.com.lunelli.lulucoreef.ui.filtroDoAquario(it, "zoa") }))
    }

    @org.junit.Test fun ordens() {
        assertEquals(listOf("Ácropora", "Cogumelo", "Palhaço", "Torch", "Zoa verde"), nomes(br.com.lunelli.lulucoreef.ui.ordenarAquario(lista, "nome")))
        assertEquals(listOf("Cogumelo", "Palhaço", "Zoa verde", "Torch", "Ácropora"), nomes(br.com.lunelli.lulucoreef.ui.ordenarAquario(lista, "novos")))
        assertEquals(listOf("Torch", "Zoa verde", "Palhaço", "Cogumelo", "Ácropora"), nomes(br.com.lunelli.lulucoreef.ui.ordenarAquario(lista, "antigos")))
        assertEquals("Zoa verde", nomes(br.com.lunelli.lulucoreef.ui.ordenarAquario(lista, "quantidade")).first())
    }
}

class UnicaConcluidaTest {
    @org.junit.Test fun soUnicaFeitaOuPuladaSaiDasLigadas() {
        val feita = br.com.lunelli.lulucoreef.data.Routine("Arrumar móvel", id = "a", recorrencia = "unica")
        val pendente = br.com.lunelli.lulucoreef.data.Routine("Limpar pedra", id = "b", recorrencia = "unica")
        val diaria = br.com.lunelli.lulucoreef.data.Routine("Goni", id = "c", recorrencia = "diaria")
        val logs = listOf(
            br.com.lunelli.lulucoreef.data.RoutineLog("a", 1000, "feito", feitoEm = 2000),
            br.com.lunelli.lulucoreef.data.RoutineLog("b", 1000, "adiado"),
            br.com.lunelli.lulucoreef.data.RoutineLog("c", 1000, "feito", feitoEm = 2000),
        )
        assertEquals(setOf("a"), br.com.lunelli.lulucoreef.ui.unicasConcluidas(listOf(feita, pendente, diaria), logs).keys)
    }
}

class TestKitsTest {
    private val k = br.com.lunelli.lulucoreef.domain.TestKits

    @org.junit.Test fun tabelasBatemComAsDaCaixa() {
        assertEquals(8.4, k.KH.valor(0.40)!!, 1e-9)
        assertEquals(8.0, k.KH.valor(0.42)!!, 1e-9)
        assertEquals(14.0, k.KH.valor(0.0)!!, 1e-9)
        assertEquals(385.0, k.CA.valor(0.23)!!, 1e-9)
        assertEquals(460.0, k.CA.valor(0.08)!!, 1e-9)
        assertEquals(280.0, k.CA.valor(0.44)!!, 1e-9)
        assertEquals(1170.0, k.MG.valor(0.22)!!, 1e-9)
        assertEquals(1220.0, k.MG.valor(0.19)!!, 1e-9)
        assertEquals(1310.0, k.MG.valor(0.13)!!, 1e-9)
        assertEquals(1500.0, k.MG.valor(0.0)!!, 1e-9)
        assertEquals(51, k.KH.tabela.size)
        assertEquals(1530.0, k.MG.valor(0.98, recarregou = true)!!, 1e-9)
        assertEquals(16.0, k.KH.valor(0.86, recarregou = true)!!, 1e-9)
    }

    @org.junit.Test fun leituraEntreLinhasInterpola() {
        assertEquals(8.2, k.KH.valor(0.41)!!, 1e-9)
        assertEquals(null, k.KH.valor(1.2))
    }

    @org.junit.Test fun gotasDeAMgPeloCalcio() {
        assertEquals(5, k.gotasAMg(460.0))
        assertEquals(6, k.gotasAMg(475.0))
        assertEquals(6, k.gotasAMg(500.0))
        assertEquals(7, k.gotasAMg(540.0))
        assertEquals(4, k.gotasAMg(300.0))
    }
}

class AdiarTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun em(dia: String, hora: String) = java.time.LocalDate.parse(dia).atTime(java.time.LocalTime.parse(hora)).atZone(zone).toInstant().toEpochMilli()
    private fun ocorrencias(rs: List<Routine>, ls: List<RoutineLog>, dia: String, agora: Long) =
        occurrencesOn(rs, ls, java.time.LocalDate.parse(dia), zone, agora)

    @Test fun dosagemPorDiaDaSemanaViraAtividadeNaDataEscolhidaENaoFicaAtrasada() {
        // quinta 03/12/2026: magnesio de seg e qui as 20h, adiado para sabado 05/12 as 10h
        val mg = Routine("Magnesium", tipo = "dosagem", productId = "p1", recorrencia = "dias_da_semana", diasSemana = listOf(1, 4), horario = "20:00", instrucao = "36 g")
        val agora = em("2026-12-03", "21:00")
        val o = ocorrencias(listOf(mg), emptyList(), "2026-12-03", agora).single()
        val a = br.com.lunelli.lulucoreef.domain.adiar(o, em("2026-12-05", "10:00"), zone)
        assertEquals(null, a.rotina)
        assertEquals("pulado", a.log!!.status)
        assertEquals("Adiada para 05/12 10:00", a.log!!.observacao)
        assertTrue(a.log!!.foiAdiada())
        val n = a.nova!!
        assertEquals(listOf("unica", "dosagem", "p1", "10:00"), listOf(n.recorrencia, n.tipo, n.productId, n.horario))
        assertEquals(em("2026-12-05", "10:00"), n.proximaEm)
        assertEquals("36 g\nAdiada de 03/12.", n.instrucao)
        val rs = listOf(mg, n); val ls = listOf(a.log!!)
        // hoje a original esta resolvida; a nova nao aparece antes da data
        assertEquals(listOf(false), ocorrencias(rs, ls, "2026-12-03", agora).map { it.open })
        assertTrue(ocorrencias(rs, ls, "2026-12-04", em("2026-12-04", "12:00")).isEmpty())
        // no sabado aparece a adiada, aberta, com o produto (feito gera a dose como qualquer dosagem)
        val sab = ocorrencias(rs, ls, "2026-12-05", em("2026-12-05", "09:00")).single()
        assertEquals(listOf<Any?>("Magnesium", true, "p1", em("2026-12-05", "10:00")), listOf(sab.routine.titulo, sab.open, sab.routine.productId, sab.dueAt))
        // e a rotina normal segue: segunda 07/12 tem a dose de sempre
        assertEquals(listOf("dias_da_semana"), ocorrencias(rs, ls, "2026-12-07", em("2026-12-07", "09:00")).filter { it.open && it.routine.id == mg.id }.map { it.routine.recorrencia })
    }

    @Test fun rotinaPorIntervaloEDeUmaVezSoMudamDeData() {
        val carvao = Routine("Carvão", tipo = "manutencao", recorrencia = "a_cada_n_semanas", intervaloN = 4, horario = "19:00", proximaEm = em("2026-12-03", "19:00"), comHorario = false)
        val agora = em("2026-12-03", "21:00")
        val o = ocorrencias(listOf(carvao), emptyList(), "2026-12-03", agora).single()
        val a = br.com.lunelli.lulucoreef.domain.adiar(o, em("2026-12-06", "08:15"), zone)
        assertEquals(null, a.log); assertEquals(null, a.nova)
        // sem horario: muda so o dia, a hora interna da rotina continua
        assertEquals(listOf<Any?>(em("2026-12-06", "19:00"), "19:00", false), listOf(a.rotina!!.proximaEm, a.rotina!!.horario, a.rotina!!.comHorario))
        assertTrue(ocorrencias(listOf(a.rotina!!), emptyList(), "2026-12-04", em("2026-12-04", "12:00")).isEmpty())
        assertEquals(1, ocorrencias(listOf(a.rotina!!), emptyList(), "2026-12-06", em("2026-12-06", "12:00")).size)

        val unica = Routine("Refazer o teste de cálcio", recorrencia = "unica", horario = "19:00", proximaEm = em("2026-12-10", "19:00"))
        val ou = ocorrencias(listOf(unica), emptyList(), "2026-12-10", em("2026-12-10", "20:00")).single()
        val au = br.com.lunelli.lulucoreef.domain.adiar(ou, em("2026-12-11", "21:30"), zone)
        assertEquals(listOf<Any?>(em("2026-12-11", "21:30"), "21:30"), listOf(au.rotina!!.proximaEm, au.rotina!!.horario))
    }

    @Test fun juntoComATpaAdiadaViraAtividadeAvulsa() {
        // o banco refaz proximaEm em toda gravacao: mudar so a data nao adiava nada
        val carvao = Routine("Carvão", tipo = "manutencao", recorrencia = "a_cada_n_semanas", intervaloN = 4, horario = "19:00", proximaEm = em("2027-01-13", "19:00"), comHorario = false, juntoDaTpa = true)
        val agora = em("2027-01-13", "20:00")
        val o = ocorrencias(listOf(carvao), emptyList(), "2027-01-13", agora).single()
        val a = br.com.lunelli.lulucoreef.domain.adiar(o, em("2027-01-15", "19:00"), zone)
        assertEquals(null, a.rotina)
        assertEquals("pulado", a.log!!.status)
        assertEquals(listOf<Any?>("unica", em("2027-01-15", "19:00"), false), listOf(a.nova!!.recorrencia, a.nova!!.proximaEm, a.nova!!.juntoDaTpa))
        assertTrue(ocorrencias(listOf(carvao, a.nova!!), listOf(a.log!!), "2027-01-13", agora).none { it.open })
        assertEquals("junto com a TPA, a cada 4 TPAs, sem horário", br.com.lunelli.lulucoreef.domain.recurrenceText(carvao))
    }

    @Test fun tpaArrastadaAdiadaParaDeCobrar() {
        // TPA de quarta nao feita, vista na sexta (arrastada) e adiada para domingo
        val tpa = Routine("TPA", tipo = "tpa", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "19:00", comHorario = false)
        val sexta = em("2026-12-04", "12:00")
        val o = ocorrencias(listOf(tpa), emptyList(), "2026-12-04", sexta).single()
        assertEquals(em("2026-12-02", "19:00"), o.dueAt)
        val a = br.com.lunelli.lulucoreef.domain.adiar(o, em("2026-12-06", "00:30"), zone)
        assertEquals("Adiada para 06/12", a.log!!.observacao)
        val rs = listOf(tpa, a.nova!!); val ls = listOf(a.log!!)
        assertTrue(ocorrencias(rs, ls, "2026-12-04", sexta).none { it.open })
        assertTrue(ocorrencias(rs, ls, "2026-12-05", em("2026-12-05", "12:00")).none { it.open })
        assertEquals(listOf("TPA"), ocorrencias(rs, ls, "2026-12-06", em("2026-12-06", "12:00")).filter { it.open }.map { it.routine.titulo })
    }
}

class DipsTest {
    @Test fun dosesPara450ml() {
        val d = br.com.lunelli.lulucoreef.domain.Dips
        assertEquals(0.5625, d.ml(d.REEF_DIP, 450.0, 1.0), 1e-9)
        assertEquals(1.125, d.ml(d.REEF_DIP, 450.0, 2.0), 1e-9)
        assertEquals(4.7368, d.ml(d.REVIVE, 450.0, 1.0), 1e-3)
        assertEquals(2.3684, d.ml(d.REVIVE, 450.0, 0.5), 1e-3)
        // rotulo da Seachem: 1 L leva 1,25 mL (25 gotas)
        assertEquals(25.0, d.ml(d.REEF_DIP, 1000.0, 1.0) * d.REEF_DIP.gotasPorMl!!, 1e-9)
    }
}

class KitSemanalTest {
    @Test fun pedidosPeloTitulo() {
        val p = br.com.lunelli.lulucoreef.domain.Params
        assertEquals(listOf("kh", "ca", "mg", "salinidade", "no3", "po4"), p.pedidosPeloTeste("Testes: KH, Ca, Mg, salinidade, NO3 e PO4"))
        assertEquals(listOf("kh", "ca", "mg", "salinidade"), p.pedidosPeloTeste("Testes KH, Ca, Mg e salinidade"))
        assertEquals(listOf("no3", "po4"), p.pedidosPeloTeste("Nitrato e fosfato"))
        assertEquals(listOf("kh", "ca", "mg"), p.pedidosPeloTeste("Testes da semana"))
        assertEquals("NYOS", p.kit("po4"))
    }
}

class UltimoRegistroTest {
    private val zone = java.time.ZoneId.of("America/Sao_Paulo")
    private fun em(dia: String, hora: String) = java.time.LocalDate.parse(dia).atTime(java.time.LocalTime.parse(hora)).atZone(zone).toInstant().toEpochMilli()

    @Test fun ultimoTesteTpaEDoses() {
        val d = br.com.lunelli.lulucoreef.domain.ReportData(
            tank = null,
            tests = listOf(
                br.com.lunelli.lulucoreef.data.WaterTest(medidoEm = em("2026-12-09", "17:48"), parametro = "kh", valor = 9.2, unidade = "dKH"),
                br.com.lunelli.lulucoreef.data.WaterTest(medidoEm = em("2026-12-10", "16:32"), parametro = "kh", valor = 8.7, unidade = "dKH"),
                br.com.lunelli.lulucoreef.data.WaterTest(medidoEm = em("2026-12-10", "16:58"), parametro = "no3", valor = 8.0, unidade = "ppm"),
                br.com.lunelli.lulucoreef.data.WaterTest(medidoEm = em("2026-12-10", "02:05"), parametro = "po4", valor = 0.5, unidade = "ppm"),
                br.com.lunelli.lulucoreef.data.WaterTest(medidoEm = em("2026-12-08", "20:00"), parametro = "salinidade", valor = 1.026, unidade = ""),
            ),
            changes = listOf(br.com.lunelli.lulucoreef.data.WaterChange(feitaEm = em("2026-12-09", "19:10"), litros = 12.0, salinidadeNovaAgua = 1.025)),
            dosings = listOf(
                br.com.lunelli.lulucoreef.data.Dosing(dosadoEm = em("2026-12-09", "08:00"), productId = "p1", quantidade = 1.5, unidade = "ml"),
                br.com.lunelli.lulucoreef.data.Dosing(dosadoEm = em("2026-12-10", "08:05"), productId = "p1", quantidade = 1.5, unidade = "ml"),
            ),
            products = listOf(br.com.lunelli.lulucoreef.data.Product(id = "p1", nome = "All-For-Reef")),
            routines = emptyList(), logs = emptyList(), events = emptyList(), cases = emptyList(),
        )
        val t = br.com.lunelli.lulucoreef.domain.buildUltimoRegistro(d, em("2026-12-10", "17:00"), zone, setOf(br.com.lunelli.lulucoreef.domain.ReportSection.TESTES, br.com.lunelli.lulucoreef.domain.ReportSection.TPAS, br.com.lunelli.lulucoreef.domain.ReportSection.PRODUTOS))
        assertTrue(t, t.contains("*Último teste* · 10/12 (qui)"))
        assertTrue(t, t.contains("• KH: *8,7 dKH* · 16:32"))
        assertTrue(t, t.contains("• NO3: *8,0 ppm* · 16:58"))
        assertTrue(t, t.contains("• Salinidade: *1,026* · medido em 08/12 às 20:00"))
        assertTrue(t, t.contains("*Última TPA*\n• 09/12 (qua) às 19:10 · 12 L · água nova a 1,025"))
        assertTrue(t, t.contains("*Últimas doses*\n• All-For-Reef: 1,5 ml · 10/12 (qui) às 08:05"))
        assertTrue(!br.com.lunelli.lulucoreef.domain.buildUltimoRegistro(d, em("2026-12-10", "17:00"), zone, setOf(br.com.lunelli.lulucoreef.domain.ReportSection.TESTES)).contains("TPA"))
    }
}

class EntreCoresTest {
    @Test fun meioEQuartos() {
        val k = br.com.lunelli.lulucoreef.domain.TestKits
        assertEquals(7.5, k.entreCores(5.0, 10.0, 0.5), 1e-9)
        assertEquals(6.25, k.entreCores(5.0, 10.0, 0.25), 1e-9)
        assertEquals(0.075, k.entreCores(0.05, 0.1, 0.5), 1e-9)
        assertTrue(k.de("no3")!!.porCor && k.de("po4")!!.porCor && !k.de("kh")!!.porCor)
    }
}
