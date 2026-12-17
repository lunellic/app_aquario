package br.com.lunelli.lulucoreef

import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.click
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.onRoot
import android.content.pm.ActivityInfo
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import br.com.lunelli.lulucoreef.data.Api
import br.com.lunelli.lulucoreef.data.Livestock
import br.com.lunelli.lulucoreef.data.ParamRange
import br.com.lunelli.lulucoreef.data.Product
import br.com.lunelli.lulucoreef.data.Routine
import br.com.lunelli.lulucoreef.data.TankConfig
import br.com.lunelli.lulucoreef.net.TrustedHttp
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Roda no emulador API 22 do CI (mesmo Android do Fire HD 8). */
@RunWith(AndroidJUnit4::class)
class SmokeTest {
    @get:Rule val compose = createEmptyComposeRule()

    private val app get() = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as App

    @Before fun clean() {
        Api.offlineForTests = true
        app.graph.session.clear()
        app.graph.db.clearAllTables()
    }

    /** Abre o menu lateral e escolhe um item. */
    private fun menu(label: String) {
        compose.onNodeWithContentDescription("Menu").performClick()
        compose.onNodeWithTag("menu_$label").performScrollTo().performClick()
    }

    @After fun restore() {
        Api.offlineForTests = false
    }

    /** O ponto mais arriscado do projeto: TLS com o Supabase a partir das raizes do Android 5.1 + embutidas. */
    @Test fun tlsComSupabaseValidaCertificado() {
        val req = Request.Builder().url(BuildConfig.SUPABASE_URL + "/auth/v1/health").header("apikey", BuildConfig.SUPABASE_KEY).build()
        TrustedHttp.client(app).newCall(req).execute().use { r ->
            assertEquals(200, r.code)
            assertEquals("TLSv1.2", r.handshake!!.tlsVersion.javaName)
        }
        // Registro do comportamento sem as raizes embutidas (no API 22 espera-se falha de certificado).
        val plain = try {
            OkHttpClient().newCall(req).execute().use { "HTTP ${it.code}" }
        } catch (e: Exception) {
            e.javaClass.simpleName
        }
        println("LULUCO sem raizes embutidas: $plain; raizes do sistema: ${TrustedHttp.systemRootCount}")
    }

    @Test fun semSessaoMostraLogin() {
        ActivityScenario.launch(MainActivity::class.java).use {
            compose.onNodeWithText("Entrar", ignoreCase = true).assertIsDisplayed()
            compose.onNodeWithText("E-mail", ignoreCase = true).assertIsDisplayed()
        }
    }

    @Test fun fluxoPrincipalOffline() {
        val goni = Product("Goni Supreme", marca = "Shask", doseQuantidade = 1.0, doseUnidade = "colher", doseBaseLitros = 400.0, pending = false)
        runBlocking {
            val db = app.graph.db
            db.tankConfig().upsert(TankConfig())
            listOf(
                ParamRange("kh", 7.5, 9.0, 7.0, 10.0, "dKH"), ParamRange("ca", 400.0, 450.0, 380.0, 480.0, "ppm"),
                ParamRange("mg", 1250.0, 1400.0, 1200.0, 1450.0, "ppm"), ParamRange("salinidade", 1.024, 1.026, 1.023, 1.027, "SG"),
                ParamRange("no3", 2.0, 10.0, 1.0, 20.0, "ppm"), ParamRange("po4", 0.03, 0.10, 0.01, 0.25, "ppm"),
            ).forEach { db.paramRanges().upsert(it) }
            db.products().upsert(goni)
            db.routines().upsert(Routine("Goni Supreme", tipo = "dosagem", productId = goni.id, recorrencia = "diaria", horario = "00:01:00"))
            db.livestock().upsert(Livestock("Duncan", tipo = "coral", categoria = "LPS", revisar = true))
            db.livestock().upsert(Livestock("Palhaço", tipo = "peixe", quantidade = 2, revisar = true))
        }
        app.graph.session.save(JSONObject("""{"access_token":"x","refresh_token":"y","expires_in":999999,"user":{"id":"00000000-0000-0000-0000-000000000001","email":"teste@example.com"}}"""))

        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { it.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE }
            compose.waitForIdle()

            // Painel: rotina do dia com a dose para 100 L
            compose.onAllNodesWithText("Hoje", ignoreCase = true).onFirst().assertIsDisplayed()
            compose.onNodeWithText("1/4 de colher", ignoreCase = true).performScrollTo().assertIsDisplayed()
            compose.onNodeWithText("Revise o inventário", ignoreCase = true).performScrollTo().assertIsDisplayed()

            // Feito gera a dose no historico
            compose.onNodeWithText("Feito", ignoreCase = true).performScrollTo().performClick()
            compose.waitUntil(10_000) { runBlocking { app.graph.db.dosings().all().first().size == 1 } }
            runBlocking {
                val doses = app.graph.db.dosings().all().first()
                assertEquals(1, doses.size)
                assertEquals(0.25, doses[0].quantidade!!, 1e-9)
                assertTrue(doses[0].pending)
            }

            // Desfazer do aviso tira o registro e a dose, e o botao Feito volta
            compose.onNodeWithTag("aviso").assertIsDisplayed()
            shot("aviso_desfazer")
            compose.onNodeWithText("Desfazer", ignoreCase = true).performClick()
            compose.waitUntil(10_000) { runBlocking { app.graph.db.dosings().all().first().none { it.deletedAt == null } } }
            compose.waitUntil(10_000) { compose.onAllNodesWithText("Feito", ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }
            compose.onNodeWithText("Feito", ignoreCase = true).performScrollTo().performClick()
            compose.waitUntil(10_000) { runBlocking { app.graph.db.dosings().all().first().count { it.deletedAt == null } == 1 } }
            // o aviso sai sozinho, e so entao se toca no que estava embaixo dele
            compose.waitUntil(15_000) { compose.onAllNodesWithTag("aviso").fetchSemanticsNodes().isEmpty() }

            // Registrar teste de KH
            compose.onNodeWithText("Nova medição", ignoreCase = true).performScrollTo().performClick()
            // roleta: girar o KH marca o parametro como medido
            compose.onNodeWithTag("roleta_kh").performTouchInput { swipeUp(startY = centerY + 40f, endY = centerY - 40f) }
            compose.waitForIdle()
            Thread.sleep(800)
            shot("teste_agua")
            compose.onNodeWithText("Salvar", ignoreCase = true).performScrollTo().performClick()
            compose.waitUntil(10_000) { runBlocking { app.graph.db.waterTests().all().first().size == 1 } }
            val kh = runBlocking { app.graph.db.waterTests().all().first().first() }
            assertEquals("kh", kh.parametro)

            // Jornal
            menu("Jornal")
            compose.onNodeWithText("KH: " + br.com.lunelli.lulucoreef.domain.Params.format("kh", kh.valor) + " dKH", ignoreCase = true).assertIsDisplayed()
            compose.onNodeWithText("Goni Supreme: 1/4 de colher", ignoreCase = true).assertIsDisplayed()

            // Meu Aquario
            menu("Meu Aquário")
            compose.onAllNodesWithText("2x Palhaço", ignoreCase = true).onFirst().assertExists()
            compose.onAllNodesWithText("CONFIRMAR", ignoreCase = true).onFirst().assertIsDisplayed()
            compose.onNodeWithText("Duncan", ignoreCase = true).performClick()
            compose.onNodeWithText("Editar", ignoreCase = true).assertIsDisplayed()
            compose.onNodeWithText("Gerar ficha (IA)", ignoreCase = true).performScrollTo().assertIsDisplayed()
            compose.onNodeWithText("Voltar", ignoreCase = true).performScrollTo().performClick()

            // Graficos
            menu("Gráficos")
            compose.onNodeWithText("Parâmetros", ignoreCase = true).assertIsDisplayed()
            compose.onNodeWithText("KH (dKH)", ignoreCase = true).assertIsDisplayed()

            // Saude: abre caso e cai na ficha do caso
            menu("Saúde e quarentena")
            compose.onNodeWithText("Nova observação ou tratamento", ignoreCase = true).performClick()
            compose.onNodeWithText("Título (ex.: Duncan fechado)", ignoreCase = true).performTextInput("Duncan fechado")
            // O teclado fica aberto depois de digitar o titulo e cobre o Salvar: o toque simulado caia
            // no teclado e o formulario ficava parado (print falha_caso do build 121). O clique vai
            // pela acao de acessibilidade, que nao depende de onde o botao esta desenhado.
            compose.onNodeWithText("Salvar", ignoreCase = true).performScrollTo().performSemanticsAction(SemanticsActions.OnClick)
            try {
                compose.waitUntil(20_000) { compose.onAllNodesWithText("Nova entrada", ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }
            } catch (e: Throwable) {
                shot("falha_caso") // o que estava na tela quando a ficha do caso nao apareceu
                throw e
            }
            compose.onNodeWithText("Nova entrada", ignoreCase = true).performScrollTo().assertIsDisplayed()
            compose.onNodeWithText("Voltar", ignoreCase = true).performScrollTo().performClick()
            compose.onNodeWithText("Casos abertos (1)", ignoreCase = true).assertIsDisplayed()

            // Rotinas, Equipamentos e Ajustes abrem sem quebrar
            menu("Rotinas")
            compose.onNodeWithText("Nova rotina", ignoreCase = true).assertIsDisplayed()
            menu("Equipamentos e produtos")
            compose.onNodeWithText("Nenhum equipamento cadastrado.", ignoreCase = true).assertIsDisplayed()
            menu("Ajustes")
            compose.onNodeWithText("Configurações", ignoreCase = true).assertIsDisplayed()
            compose.onNodeWithText("teste@example.com", ignoreCase = true).performScrollTo().assertIsDisplayed()

            // Sem rede a sessao continua valida (nao volta para o login)
            assertTrue(app.graph.session.loggedIn.value)
        }
    }

    /** Quem ja tem o app instalado (banco v1) atualiza sem perder dados: v1 -> v2 cria water_tests.baixaConfianca. */
    /** Editar um alarme abre no horario dele e salvar nao troca a hora (abria sempre em 07:00). */
    @Test fun editarAlarmeMantemOHorario() {
        val a = br.com.lunelli.lulucoreef.data.Alarm(titulo = "Comida", hora = 8, minuto = 20, recorrencia = "diaria")
        runBlocking {
            app.graph.db.tankConfig().upsert(TankConfig())
            app.graph.db.alarms().upsert(a)
        }
        app.graph.session.save(JSONObject("""{"access_token":"x","refresh_token":"y","expires_in":999999,"user":{"id":"00000000-0000-0000-0000-000000000001","email":"teste@example.com"}}"""))
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { it.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE }
            compose.waitForIdle()
            // o bloco de alarmes do Painel leva para a lista
            compose.onNodeWithTag("bloco_alarmes").performScrollTo().performClick()
            compose.waitForIdle()
            compose.onNodeWithText("08:20").performClick()
            compose.waitForIdle()
            Thread.sleep(1500) // deixa as roletas assentarem, que era quando a hora virava 07:00
            compose.onNodeWithText("Salvar").performScrollTo().performClick()
            compose.waitForIdle()
            runBlocking {
                val salvo = app.graph.db.alarms().get(a.id)!!
                assertEquals(8, salvo.hora)
                assertEquals(20, salvo.minuto)
                assertTrue(!salvo.avisarIphone)
            }
        }
    }

    @Test fun migracaoDoBancoLocalPreservaDados() {
        val name = "migracao_teste.db"
        app.deleteDatabase(name)
        fun open() = androidx.room.Room.databaseBuilder(app, br.com.lunelli.lulucoreef.data.AppDb::class.java, name)
            .addMigrations(
                br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_1_2, br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_2_3,
                br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_3_4, br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_4_5,
                br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_5_6, br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_6_7, br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_7_8,
                br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_8_9, br.com.lunelli.lulucoreef.data.AppDb.MIGRATION_9_10,
            ).build()
        open().apply { openHelper.writableDatabase; close() }

        // volta o arquivo ao formato v1: water_tests sem a coluna nova, com uma medicao gravada
        val raw = android.database.sqlite.SQLiteDatabase.openDatabase(app.getDatabasePath(name).path, null, android.database.sqlite.SQLiteDatabase.OPEN_READWRITE)
        val sql = raw.rawQuery("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'water_tests'", null).use { it.moveToFirst(); it.getString(0) }
        val v1 = sql.replace("`baixaConfianca` INTEGER NOT NULL DEFAULT 0, ", "")
        assertTrue("coluna nova nao encontrada em: $sql", v1 != sql)
        raw.execSQL("DROP TABLE water_tests")
        raw.execSQL("DROP TABLE finance_entries")
        raw.execSQL("DROP TABLE shopping_items")
        raw.execSQL("DROP TABLE IF EXISTS alarms")
        raw.execSQL("DROP TABLE IF EXISTS timers")
        // tank_config volta sem a coluna da v8 (pararToqueEm), que a migracao 7->8 acrescenta
        val tsql = raw.rawQuery("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'tank_config'", null).use { it.moveToFirst(); it.getString(0) }
        // e sem as da v9 (referencia do sal), que a migracao 8->9 acrescenta
        val tv7 = listOf("`pararToqueEm` INTEGER", "`salRefKh` REAL", "`salRefCa` REAL", "`salRefMg` REAL", "`salRefEm` TEXT")
            .fold(tsql) { acc, col -> acc.replace(", $col", "").replace("$col, ", "") }
        assertTrue("pararToqueEm nao encontrada em: $tsql", tv7 != tsql)
        assertTrue("colunas da referencia do sal ainda em: $tv7", !tv7.contains("salRef"))
        // livestock volta sem a coluna da v9 (valorPago)
        val lsql = raw.rawQuery("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'livestock'", null).use { it.moveToFirst(); it.getString(0) }
        val lv8 = lsql.replace(", `valorPago` REAL", "").replace("`valorPago` REAL, ", "")
        assertTrue("valorPago nao encontrada em: $lsql", lv8 != lsql)
        raw.execSQL("DROP TABLE livestock")
        raw.execSQL(lv8)
        raw.execSQL("INSERT INTO livestock (nomePopular, id, tipo, quantidade, status, revisar, createdAt, updatedAt, pending) VALUES ('Torch', 'l1', 'coral', 2, 'ativo', 0, 1000, 1000, 0)")
        raw.execSQL("DROP TABLE tank_config")
        raw.execSQL(tv7)
        // routines volta sem a coluna da v6 (comHorario), que a migracao 5->6 acrescenta
        val rsql = raw.rawQuery("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'routines'", null).use { it.moveToFirst(); it.getString(0) }
        val rv5 = rsql.replace(", `comHorario` INTEGER NOT NULL", "").replace("`comHorario` INTEGER NOT NULL, ", "")
            // e sem a da v10 (juntoDaTpa), que a migracao 9->10 acrescenta
            .replace(", `juntoDaTpa` INTEGER NOT NULL", "").replace("`juntoDaTpa` INTEGER NOT NULL, ", "")
        assertTrue("comHorario ou juntoDaTpa nao encontrada em: $rsql", rv5 != rsql && !rv5.contains("juntoDaTpa"))
        raw.execSQL("DROP TABLE routines")
        raw.execSQL(rv5)
        raw.execSQL("INSERT INTO routines (titulo, id, tipo, recorrencia, horario, ativa, createdAt, updatedAt, pending) VALUES ('TPA', 'r1', 'tpa', 'diaria', '19:00', 1, 1000, 1000, 0)")
        raw.execSQL("INSERT INTO routines (titulo, id, tipo, recorrencia, intervaloN, horario, ativa, createdAt, updatedAt, pending) VALUES ('Carvao', '898798ab-58c0-4e3e-aab3-095c4bf7b691', 'manutencao', 'a_cada_n_semanas', 4, '19:00', 1, 1000, 1000, 0)")
        raw.execSQL(v1)
        raw.execSQL("INSERT INTO water_tests (medidoEm, parametro, valor, unidade, id, createdAt, updatedAt, pending) VALUES (1000, 'kh', 8.2, 'dKH', 'abc', 1000, 1000, 1)")
        raw.version = 1
        raw.close()

        val db = open()
        runBlocking {
            val t = db.waterTests().all().first().single()
            assertEquals(8.2, t.valor, 1e-9)
            assertEquals(false, t.baixaConfianca)
            assertTrue(t.pending)
            db.waterTests().upsert(t.copy(baixaConfianca = true))
            assertTrue(db.waterTests().get("abc")!!.baixaConfianca)
            // v5: parcela paga e a tabela de alarmes (local)
            val e = br.com.lunelli.lulucoreef.data.FinanceEntry(valor = 10.0, forma = "cartao")
            db.finance().upsert(e)
            assertEquals(false, db.finance().get(e.id)!!.pago)
            db.finance().upsert(e.copy(pago = true))
            assertTrue(db.finance().get(e.id)!!.pago)
            // v6: rotina antiga continua com horario
            assertTrue(db.routines().all().first().single { it.id == "r1" }.comHorario)
            // v10: rotina antiga nao e junto com a TPA, a do carvao e
            assertEquals(false, db.routines().all().first().single { it.id == "r1" }.juntoDaTpa)
            assertTrue(db.routines().all().first().single { it.titulo == "Carvao" }.juntoDaTpa)
            val a = br.com.lunelli.lulucoreef.data.Alarm(titulo = "Religar a bomba", hora = 21, minuto = 30)
            db.alarms().upsert(a)
            assertEquals("Religar a bomba", db.alarms().get(a.id)!!.titulo)
            // v8: timers no banco
            val t8 = br.com.lunelli.lulucoreef.data.TimerRow(label = "Bomba", terminaEm = 5000, pending = true)
            db.timers().upsert(t8)
            assertEquals(1, db.timers().ativos().size)
        }
        db.close()
        app.deleteDatabase(name)
    }

    /** Tira uma captura da tela e a escreve no logcat (base64) para conferencia visual a partir do log do CI. */
    private fun shot(name: String) {
        compose.waitForIdle()
        Thread.sleep(1200) // deixa as animacoes de entrada terminarem
        val full = InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot() ?: return
        val w = 800
        val bmp = android.graphics.Bitmap.createScaledBitmap(full, w, full.height * w / full.width, true)
        val out = java.io.ByteArrayOutputStream()
        bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 72, out)
        val b64 = android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
        b64.chunked(3000).forEachIndexed { i, part -> android.util.Log.i("LULUCO_SHOT", "$name ${i.toString().padStart(3, '0')} $part") }
        android.util.Log.i("LULUCO_SHOT", "$name FIM")
    }

    /** Dados parecidos com os reais do Lucas, para ver as telas como elas vao aparecer no tablet. */
    private fun step(b: () -> Unit) { runCatching(b).onFailure { android.util.Log.w("LULUCO_SHOT", "passo falhou: ${it.message?.take(80)}") } }

    @Test fun capturasDeTela() {
        val now = System.currentTimeMillis()
        val day = 86_400_000L
        runBlocking {
            val db = app.graph.db
            db.tankConfig().upsert(TankConfig(volumeDosagemL = 125.0, salAtual = "Blue Treasure Reef Salt"))
            listOf(
                ParamRange("kh", 7.5, 9.0, 7.0, 10.0, "dKH"), ParamRange("ca", 400.0, 450.0, 380.0, 480.0, "ppm"),
                ParamRange("mg", 1250.0, 1400.0, 1200.0, 1450.0, "ppm"), ParamRange("salinidade", 1.024, 1.026, 1.023, 1.027, "SG"),
            ).forEach { db.paramRanges().upsert(it) }
            val goni = Product("Goni Supreme", marca = "Shask", doseQuantidade = 1.0, doseUnidade = "colher", doseBaseLitros = 400.0)
            val amino = Product("Amino Coral", marca = "Shask", doseQuantidade = 2.0, doseUnidade = "gotas", doseBaseLitros = 100.0)
            db.products().upsert(goni); db.products().upsert(amino)
            db.routines().upsert(Routine("Goni Supreme", tipo = "dosagem", productId = goni.id, recorrencia = "diaria", horario = "00:01:00"))
            db.routines().upsert(Routine("Amino Coral", tipo = "dosagem", productId = amino.id, recorrencia = "diaria", horario = "23:58:00"))
            db.routines().upsert(Routine("TPA", tipo = "tpa", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "19:00", instrucao = "10 a 12 L"))
            db.routines().upsert(Routine("Testes KH, Ca, Mg e salinidade", tipo = "teste", recorrencia = "dias_da_semana", diasSemana = listOf(3), horario = "18:00"))
            db.routines().upsert(Routine("Troca do carvão ativado", tipo = "manutencao", recorrencia = "a_cada_n_semanas", intervaloN = 4, horario = "19:00", proximaEm = now + 9 * day))
            fun t(p: String, v: Double, d: Double, low: Boolean = false) = br.com.lunelli.lulucoreef.data.WaterTest((now - d * day).toLong(), p, v, "x", baixaConfianca = low)
            listOf(t("kh", 7.8, 21.0), t("kh", 7.9, 17.0), t("kh", 8.4, 12.0, true), t("kh", 8.2, 10.0, true), t("kh", 7.7, 9.0), t("kh", 7.7, 7.0), t("kh", 7.6, 6.0), t("kh", 7.85, 0.5),
                t("ca", 550.0, 17.0), t("ca", 500.0, 12.0), t("ca", 440.0, 0.5), t("mg", 1140.0, 21.0), t("mg", 1200.0, 12.0), t("mg", 1290.0, 0.5),
                t("salinidade", 1.0225, 17.0), t("salinidade", 1.025, 16.0), t("salinidade", 1.026, 12.0), t("salinidade", 1.025, 0.5),
                // NO3 e PO4 com uma medicao so e PO4 critico: os seis parametros, o "grafico a partir da 2a" e os avisos na direita
                t("no3", 7.1, 0.8), t("po4", 0.93, 0.8),
            ).forEach { db.waterTests().upsert(it) }
            db.waterChanges().upsert(br.com.lunelli.lulucoreef.data.WaterChange(now - 3 * day, 14.5, sal = "Blue Treasure Reef Salt"))
            listOf("Torch Holy Grail" to "LPS", "Hammer Gold" to "LPS", "Duncan" to "LPS", "Zoanthus Rasta" to "zoa", "Montipora setosa" to "SPS").forEach { (n, c) ->
                db.livestock().upsert(Livestock(n, tipo = "coral", categoria = c, quantidade = if (n == "Hammer Gold") 4 else 1))
            }
            db.livestock().upsert(Livestock("Ocellaris Chocolate", tipo = "peixe", nomeCientifico = "Amphiprion ocellaris"))
            listOf(Triple("Torch Holy Grail", "corais_peixes", 380.0), Triple("Blue Treasure 6,7 kg", "sal_suplementos", 260.0), Triple("Ração Fauna Marin", "alimentacao", 70.0)).forEachIndexed { i, (d, c, v) ->
                db.finance().upsert(br.com.lunelli.lulucoreef.data.FinanceEntry(lancadoEm = now - (i * 3 + 1) * day, categoria = c, descricao = d, valor = v))
            }
            db.finance().upsert(br.com.lunelli.lulucoreef.data.FinanceEntry(lancadoEm = now - 2 * day, tipo = "receita", categoria = "venda_corais", descricao = "3 mudas de zoa", valor = 150.0))
            db.finance().upsert(br.com.lunelli.lulucoreef.data.FinanceEntry(lancadoEm = now - 35 * day, categoria = "equipamentos", descricao = "Bomba de circulação", valor = 420.0))
            db.shopping().upsert(br.com.lunelli.lulucoreef.data.ShoppingItem("Magnésio Buffer Aquaforest", "sal_suplementos", 95.0, "alta"))
            db.shopping().upsert(br.com.lunelli.lulucoreef.data.ShoppingItem("Ração para betta", "alimentacao", 25.0, "media", aquario = "doce"))
            db.shopping().upsert(br.com.lunelli.lulucoreef.data.ShoppingItem("Refil de carvão ativado", "manutencao", 60.0, "baixa"))
        }
        // vitrine em 1 min; modo noite desligado (inicio = fim) para a captura nao depender da hora do emulador
        app.graph.settings.update { it.copy(vitrineMinutes = 1, nightStartHour = 0, nightEndHour = 0, shownParams = setOf("kh", "ca", "mg", "salinidade", "no3", "po4")) }
        app.graph.session.save(JSONObject("""{"access_token":"x","refresh_token":"y","expires_in":999999,"user":{"id":"00000000-0000-0000-0000-000000000001","email":"teste@example.com"}}"""))

        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { it.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE }
            // Espera a tela de abertura SAIR. Esperar o Painel montar nao basta: ele ja esta
            // montado embaixo enquanto a logo ainda cobre tudo, e o print saia com a logomarca.
            compose.waitUntil(30_000) {
                compose.onAllNodesWithTag("splash").fetchSemanticsNodes().isEmpty() &&
                    compose.onAllNodesWithText("Métricas principais", ignoreCase = true).fetchSemanticsNodes().isNotEmpty()
            }
            shot("painel")
            // adiar a primeira pendencia para amanha: a vez original fica resolvida como adiada e
            // nasce uma atividade de uma vez so (aqui tem que funcionar de verdade, nao so abrir)
            compose.onAllNodesWithText("Adiar").onFirst().performScrollTo().performClick()
            compose.waitForIdle()
            shot("adiar")
            compose.onNodeWithText("Amanhã").performClick()
            compose.onNodeWithTag("adiar_confirmar").performClick()
            compose.waitUntil(10_000) {
                runBlocking {
                    val adiada = app.graph.db.routineLogs().all().first().any { it.status == "pulado" && it.observacao?.startsWith("Adiada para") == true }
                    val nova = app.graph.db.routines().all().first().any { it.recorrencia == "unica" && it.instrucao?.contains("Adiada de") == true && (it.proximaEm ?: 0) > System.currentTimeMillis() }
                    adiada && nova
                }
            }
            compose.waitForIdle()
            shot("painel_adiada")
            // teste de um parametro so (toque no card do Calcio): roleta alta e historico ao lado
            step {
                compose.onNodeWithTag("card_ca").performScrollTo().performClick()
                shot("teste_um")
                compose.onNodeWithText("Voltar").performClick()
                compose.waitForIdle()
            }
            // calendario do Painel: toca num dia e ve a lista
            step { compose.onNodeWithText("Adicionar atividade neste dia", ignoreCase = true).performScrollTo() }
            shot("calendario")
            step { compose.onNodeWithContentDescription("Menu").performScrollTo().performClick() }
            shot("menu")
            step { compose.onNodeWithTag("menu_Gráficos").performScrollTo().performClick() }
            shot("graficos")
            step { menu("Meu Aquário") }
            shot("aquario")
            step { menu("Painel") }
            step { compose.onNodeWithText("Nova medição", ignoreCase = true).performScrollTo().performClick() }
            shot("teste")
            step { compose.onNodeWithText("Voltar", ignoreCase = true).performScrollTo().performClick() }
            // vitrine entra sozinha depois de 1 minuto sem toque
            // (no teste o relogio das corrotinas e virtual: espera o tempo real e depois avanca o relogio para o app notar)
            Thread.sleep(63_000)
            compose.mainClock.advanceTimeBy(11_000)
            shot("vitrine")
            // toque acorda o Painel; relatorios
            step { compose.onNodeWithText("Próximos passos", ignoreCase = true).performClick() }
            // atividade de uma vez so, criada a partir do calendario
            step { compose.onNodeWithText("Adicionar atividade neste dia", ignoreCase = true).performScrollTo().performClick() }
            step { compose.onNodeWithText("Título", ignoreCase = true).performTextInput("Muda de coral") }
            step { compose.onNodeWithText("Salvar", ignoreCase = true).performScrollTo().performClick() }
            step { compose.waitUntil(10_000) { runBlocking { app.graph.db.routines().all().first().any { it.recorrencia == "unica" && it.proximaEm != null } } } }
            step { compose.onAllNodesWithText("Muda de coral", ignoreCase = true).onFirst().performScrollTo().assertIsDisplayed() }
            step { menu("Relatórios") }
            step { compose.onNodeWithText("Enviar para meu e-mail", ignoreCase = true).assertIsDisplayed() }
            shot("relatorios")
            app.graph.settings.update { it.copy(vitrineMinutes = 0) }
            step { compose.onRoot().performTouchInput { click(center) } }
            Thread.sleep(800)
            step { menu("Finanças") }
            shot("financas")
            step { compose.onNodeWithText("Lista de compras", ignoreCase = true).performClick() }
            shot("compras")
            step { menu("Calculadoras") }
            shot("calculadoras")
            step { menu("Timer e alarmes") }
            shot("timers")
            step { compose.onNodeWithText("Novo alarme", ignoreCase = true).performClick() }
            shot("alarme")
            step { compose.onNodeWithText("Voltar", ignoreCase = true).performClick() }
            step { menu("Calendário") }
            shot("calendario_tela")
            step { menu("Saúde e quarentena") }
            shot("saude")
            step { compose.onNodeWithText("Cobre (Cupramine) + Prazipro", ignoreCase = true).performClick() }
            shot("quarentena")
            step { compose.onNodeWithText("Voltar", ignoreCase = true).performClick() }
            step { menu("Equipamentos e produtos") }
            step { compose.onNodeWithText("Produtos", ignoreCase = true).performClick() }
            shot("produtos")
            step { menu("Registrar") }
            step { compose.onNodeWithText("Nova medição", ignoreCase = true).performClick() }
            shot("roletas")
            // modo noite: liga para qualquer hora e espera 1 minuto sem toque
            app.graph.settings.update { it.copy(nightStartHour = 0, nightEndHour = 0, vitrineMinutes = 0) }
            step { menu("Painel") }
            val h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
            app.graph.settings.update { it.copy(nightStartHour = h, nightEndHour = (h + 2) % 24) }
            Thread.sleep(63_000)
            compose.mainClock.advanceTimeBy(11_000)
            shot("noite")
            // descanso com timer, pelas previas de Ajustes (timer de mentira: um de verdade iria
            // para a conta e tocaria no tablet e no celular dele)
            app.graph.settings.update { it.copy(vitrineMinutes = 0, nightStartHour = 0, nightEndHour = 0) }
            step { compose.onRoot().performTouchInput { click(center) } }
            Thread.sleep(800)
            step { menu("Ajustes") }
            step { compose.onNodeWithText("Standby com timer", ignoreCase = true).performScrollTo().performClick() }
            compose.mainClock.advanceTimeBy(1_500)
            step { compose.onNodeWithTag("timer_descanso").assertIsDisplayed() }
            shot("timer_descanso")
            step { compose.onRoot().performTouchInput { click(center) } }
            Thread.sleep(600)
            step { compose.onNodeWithText("Noite com timer", ignoreCase = true).performScrollTo().performClick() }
            compose.mainClock.advanceTimeBy(1_500)
            step { compose.onNodeWithTag("timer_noite").assertIsDisplayed() }
            shot("timer_noite")
            step { compose.onRoot().performTouchInput { click(center) } }
            Thread.sleep(600)
        }
        app.graph.settings.update { it.copy(vitrineMinutes = 2, nightStartHour = 0, nightEndHour = 7) }
    }
}
