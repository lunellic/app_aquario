package br.com.lunelli.lulucoreef

import android.content.pm.ActivityInfo
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.click
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import br.com.lunelli.lulucoreef.data.Alarm
import br.com.lunelli.lulucoreef.data.Api
import br.com.lunelli.lulucoreef.data.Event
import br.com.lunelli.lulucoreef.data.FinanceEntry
import br.com.lunelli.lulucoreef.data.Livestock
import br.com.lunelli.lulucoreef.data.ParamRange
import br.com.lunelli.lulucoreef.data.Product
import br.com.lunelli.lulucoreef.data.Routine
import br.com.lunelli.lulucoreef.data.RoutineLog
import br.com.lunelli.lulucoreef.data.TankConfig
import br.com.lunelli.lulucoreef.data.WaterChange
import br.com.lunelli.lulucoreef.data.WaterTest
import br.com.lunelli.lulucoreef.domain.occurrencesOn
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.time.LocalDate
import java.time.ZoneId

/**
 * So para o ultimo post do LinkedIn: telas da build 216 em PNG, resolucao cheia, com dados de
 * demonstracao. O codigo do app nao muda e este ramo nao volta para o main.
 */
@RunWith(AndroidJUnit4::class)
class Prints216Test {
    @get:Rule val compose = createEmptyComposeRule()
    private val inst get() = InstrumentationRegistry.getInstrumentation()
    private val app get() = inst.targetContext.applicationContext as App

    @Before fun clean() {
        Api.offlineForTests = true
        app.graph.session.clear()
        app.graph.db.clearAllTables()
    }

    @After fun restore() { Api.offlineForTests = false }

    private fun step(nome: String, b: () -> Unit) { runCatching(b).onFailure { android.util.Log.w("LULUCO_SHOT", "passo falhou ($nome): ${it.message?.take(300)}") } }

    private fun shell(cmd: String) {
        val fd = inst.uiAutomation.executeShellCommand(cmd)
        android.os.ParcelFileDescriptor.AutoCloseInputStream(fd).use { it.readBytes() }
    }

    private fun png(nome: String) {
        compose.waitForIdle()
        Thread.sleep(1500)
        shell("screencap -p /sdcard/prints/$nome.png")
        android.util.Log.i("LULUCO_SHOT", "print $nome")
    }

    private fun menu(label: String) {
        compose.onNodeWithContentDescription("Menu").performScrollTo().performClick()
        compose.onNodeWithTag("menu_$label").performScrollTo().performClick()
        compose.waitForIdle()
    }

    @Test fun capturas() {
        val zone = ZoneId.systemDefault()
        val now = System.currentTimeMillis()
        val hoje = LocalDate.now(zone)
        fun em(dias: Long, h: Int, m: Int = 0) = hoje.minusDays(dias).atTime(h, m).atZone(zone).toInstant().toEpochMilli()
        runBlocking {
            val db = app.graph.db
            db.tankConfig().upsert(TankConfig(volumeDosagemL = 125.0, salAtual = "Blue Treasure Reef Salt", salRefKh = 7.6, salRefCa = 400.0, salRefMg = 1260.0, salRefEm = "2026-12-03"))
            listOf(
                ParamRange("kh", 7.5, 9.0, 7.0, 10.0, "dKH"), ParamRange("ca", 400.0, 450.0, 380.0, 480.0, "ppm"),
                ParamRange("mg", 1250.0, 1400.0, 1200.0, 1450.0, "ppm"), ParamRange("salinidade", 1.024, 1.026, 1.023, 1.027, "SG"),
                ParamRange("no3", 2.0, 10.0, 1.0, 20.0, "ppm"), ParamRange("po4", 0.03, 0.10, 0.01, 0.25, "ppm"),
            ).forEach { db.paramRanges().upsert(it) }
            val goni = Product("Supreme Goni", marca = "Shask", doseQuantidade = 1.0, doseUnidade = "colher", doseBaseLitros = 400.0)
            val afr = Product("All-For-Reef", marca = "Tropic Marin", doseQuantidade = 1.6, doseUnidade = "ml", doseBaseLitros = 125.0)
            db.products().upsert(goni); db.products().upsert(afr)
            val rotinas = listOf(
                Routine("All-For-Reef", tipo = "dosagem", productId = afr.id, recorrencia = "diaria", horario = "12:00", comHorario = false),
                Routine("Supreme Goni", tipo = "dosagem", productId = goni.id, recorrencia = "dias_da_semana", diasSemana = listOf(2, 4), horario = "13:00", comHorario = false),
                Routine("Limpar o vidro", tipo = "manutencao", recorrencia = "dias_da_semana", diasSemana = listOf(2, 5), horario = "14:00", comHorario = false),
                Routine("Troca do perlon", tipo = "manutencao", recorrencia = "dias_da_semana", diasSemana = listOf(2, 6), horario = "15:00", comHorario = false),
                Routine("TPA", tipo = "tpa", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "19:00", comHorario = false, instrucao = "10 a 12 L"),
                Routine("Testes: KH, Ca, Mg, salinidade, NO3 e PO4", tipo = "teste", recorrencia = "dias_da_semana", diasSemana = listOf(4), horario = "15:00", comHorario = true),
                Routine("Troca do carvão ativado", tipo = "manutencao", recorrencia = "a_cada_n_semanas", intervaloN = 3, horario = "19:00", proximaEm = em(-8, 19), comHorario = false),
            )
            rotinas.forEach { db.routines().upsert(it) }
            // tres semanas de rotina em dia, com uma falha para nao ficar perfeito demais
            val logs = mutableListOf<RoutineLog>()
            for (d in 24L downTo 1L) {
                occurrencesOn(rotinas, logs, hoje.minusDays(d), zone).filter { it.open }.forEach { o ->
                    val falhou = d == 4L && o.routine.titulo == "Limpar o vidro"
                    logs += RoutineLog(o.routine.id, o.dueAt, if (falhou) "pulado" else "feito", feitoEm = if (falhou) null else o.dueAt + 40 * 60_000L)
                }
            }
            occurrencesOn(rotinas, logs, hoje, zone).filter { it.open && it.routine.titulo in setOf("All-For-Reef") }
                .forEach { o -> logs += RoutineLog(o.routine.id, o.dueAt, "feito", feitoEm = em(0, 12, 20)) }
            logs.forEach { db.routineLogs().upsert(it) }

            fun t(p: String, v: Double, d: Long, un: String, baixa: Boolean = false) = WaterTest(em(d, 15, 20), p, v, un, baixaConfianca = baixa)
            listOf(
                t("kh", 7.7, 33, "dKH"), t("kh", 8.6, 28, "dKH", true), t("kh", 7.6, 26, "dKH"), t("kh", 7.9, 19, "dKH"), t("kh", 8.1, 12, "dKH"), t("kh", 8.2, 5, "dKH"),
                t("ca", 465.0, 33, "ppm"), t("ca", 450.0, 26, "ppm"), t("ca", 435.0, 19, "ppm"), t("ca", 430.0, 12, "ppm"), t("ca", 440.0, 5, "ppm"),
                t("mg", 1190.0, 33, "ppm"), t("mg", 1230.0, 26, "ppm"), t("mg", 1270.0, 19, "ppm"), t("mg", 1300.0, 12, "ppm"), t("mg", 1310.0, 5, "ppm"),
                t("salinidade", 1.023, 33, "SG"), t("salinidade", 1.026, 26, "SG"), t("salinidade", 1.025, 19, "SG"), t("salinidade", 1.025, 12, "SG"), t("salinidade", 1.025, 5, "SG"),
                t("no3", 12.0, 26, "ppm"), t("no3", 9.0, 19, "ppm"), t("no3", 7.0, 12, "ppm"), t("no3", 6.0, 5, "ppm"),
                t("po4", 0.2, 26, "ppm"), t("po4", 0.15, 19, "ppm"), t("po4", 0.1, 12, "ppm"), t("po4", 0.08, 5, "ppm"),
            ).forEach { db.waterTests().upsert(it) }
            listOf(6L, 13L, 20L, 27L).forEach { db.waterChanges().upsert(WaterChange(em(it, 19), 12.0, sal = "Blue Treasure Reef Salt")) }
            db.events().upsert(Event(ocorridoEm = em(0, 12, 32), texto = "Alimentei: Vitalis grãos", tipo = "alimentacao"))
            db.events().upsert(Event(ocorridoEm = em(1, 18, 10), texto = "Alimentei: Artêmia", tipo = "alimentacao"))
            listOf("Torch Holy Grail" to "LPS", "Hammer Gold" to "LPS", "Duncan" to "LPS", "Zoanthus Rasta" to "zoa", "Montipora setosa" to "SPS").forEach { (n, c) ->
                db.livestock().upsert(Livestock(n, tipo = "coral", categoria = c, quantidade = if (n == "Hammer Gold") 4 else 1))
            }
            db.livestock().upsert(Livestock("Ocellaris Chocolate", tipo = "peixe", nomeCientifico = "Amphiprion ocellaris", quantidade = 2))
            db.alarms().upsert(Alarm(titulo = "Religar o skimmer", hora = 21, minuto = 30, recorrencia = "diaria", avisarIphone = true))
            db.finance().upsert(FinanceEntry(lancadoEm = now - 86_400_000L, categoria = "corais_peixes", descricao = "Torch Holy Grail", valor = 380.0))
        }
        app.graph.settings.update { it.copy(vitrineMinutes = 0, nightStartHour = 0, nightEndHour = 0, inventoryNoticeSeen = true, shownParams = setOf("kh", "ca", "mg", "salinidade", "no3", "po4")) }
        app.graph.session.save(JSONObject("""{"access_token":"x","refresh_token":"y","expires_in":999999,"user":{"id":"00000000-0000-0000-0000-000000000001","email":"teste@example.com"}}"""))

        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { it.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE }
            compose.waitUntil(40_000) {
                compose.onAllNodesWithTag("splash").fetchSemanticsNodes().isEmpty() &&
                    compose.onAllNodesWithText("Métricas principais", ignoreCase = true).fetchSemanticsNodes().isNotEmpty()
            }
            Thread.sleep(2500)
            png("painel")
            step("teste_ca") { compose.onNodeWithTag("card_ca").performScrollTo().performClick(); png("teste_ca") }
            step("guia") { compose.onNodeWithText("Voltar").performClick(); compose.waitForIdle() }
            step("menu") { compose.onNodeWithContentDescription("Menu").performScrollTo().performClick(); png("menu") }
            step("graficos") { compose.onNodeWithTag("menu_Gráficos").performScrollTo().performClick(); png("graficos") }
            step("calendario") { menu("Calendário"); png("calendario") }
            step("painel2") { menu("Painel") }
            app.graph.settings.update { it.copy(vitrineMinutes = 1) }
            Thread.sleep(63_000)
            compose.mainClock.advanceTimeBy(11_000)
            png("standby")
            app.graph.settings.update { it.copy(vitrineMinutes = 0) }
            step("acorda") { compose.onRoot().performTouchInput { click(Offset(center.x, center.y)) } }
            Thread.sleep(1000)
            step("ajustes") { menu("Ajustes") }
            step("timer") {
                compose.onNodeWithText("Standby com timer", ignoreCase = true).performScrollTo().performClick()
                compose.mainClock.advanceTimeBy(1_500)
                png("standby_timer")
            }
            step("acorda2") { compose.onRoot().performTouchInput { click(center) } }
            Thread.sleep(1000)
            step("painel3") { menu("Painel") }
            val h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
            app.graph.settings.update { it.copy(nightStartHour = h, nightEndHour = (h + 2) % 24) }
            Thread.sleep(63_000)
            compose.mainClock.advanceTimeBy(11_000)
            png("noite")
        }
        app.graph.settings.update { it.copy(vitrineMinutes = 2, nightStartHour = 0, nightEndHour = 7) }
    }
}
