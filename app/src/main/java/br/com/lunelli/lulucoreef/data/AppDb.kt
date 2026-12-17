package br.com.lunelli.lulucoreef.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverter
import androidx.room.TypeConverters
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.serialization.KSerializer

class Converters {
    @TypeConverter fun intsToString(v: List<Int>?): String? = v?.joinToString(",")
    @TypeConverter fun stringToInts(v: String?): List<Int>? =
        v?.split(",")?.mapNotNull { it.trim().toIntOrNull() }
}

@Database(
    entities = [TankConfig::class, ParamRange::class, Product::class, Equipment::class, WaterTest::class, WaterChange::class, Dosing::class, Routine::class, RoutineLog::class, Livestock::class, HealthCase::class, HealthEntry::class, Event::class, SpeciesInfo::class, AiAnalysis::class, FinanceEntry::class, ShoppingItem::class, Alarm::class, TimerRow::class],
    version = 10,
    exportSchema = false,
)
@TypeConverters(Converters::class)
abstract class AppDb : RoomDatabase() {
    abstract fun tankConfig(): TankConfigDao
    abstract fun paramRanges(): ParamRangeDao
    abstract fun products(): ProductDao
    abstract fun equipment(): EquipmentDao
    abstract fun waterTests(): WaterTestDao
    abstract fun waterChanges(): WaterChangeDao
    abstract fun dosings(): DosingDao
    abstract fun routines(): RoutineDao
    abstract fun routineLogs(): RoutineLogDao
    abstract fun livestock(): LivestockDao
    abstract fun healthCases(): HealthCaseDao
    abstract fun healthEntries(): HealthEntryDao
    abstract fun events(): EventDao
    abstract fun speciesInfo(): SpeciesInfoDao
    abstract fun aiAnalyses(): AiAnalysisDao
    abstract fun finance(): FinanceEntryDao
    abstract fun shopping(): ShoppingItemDao
    abstract fun alarms(): AlarmDao
    abstract fun timers(): TimerDao

    /** Tabelas na ordem de envio (respeita chaves estrangeiras). */
    fun syncTables(): List<SyncTable<*>> = listOf(
        SyncTable("tank_config", tankConfig(), TankConfig.serializer()),
        SyncTable("param_ranges", paramRanges(), ParamRange.serializer()),
        SyncTable("products", products(), Product.serializer()),
        SyncTable("equipment", equipment(), Equipment.serializer()),
        SyncTable("water_tests", waterTests(), WaterTest.serializer()),
        SyncTable("water_changes", waterChanges(), WaterChange.serializer()),
        SyncTable("dosings", dosings(), Dosing.serializer()),
        SyncTable("routines", routines(), Routine.serializer()),
        SyncTable("routine_logs", routineLogs(), RoutineLog.serializer()),
        SyncTable("livestock", livestock(), Livestock.serializer()),
        SyncTable("health_cases", healthCases(), HealthCase.serializer()),
        SyncTable("health_entries", healthEntries(), HealthEntry.serializer()),
        SyncTable("events", events(), Event.serializer()),
        SyncTable("species_info", speciesInfo(), SpeciesInfo.serializer()),
        SyncTable("ai_analyses", aiAnalyses(), AiAnalysis.serializer()),
        SyncTable("shopping_items", shopping(), ShoppingItem.serializer()),
        SyncTable("finance_entries", finance(), FinanceEntry.serializer()),
        SyncTable("alarms", alarms(), Alarm.serializer()),
        SyncTable("timers", timers(), TimerRow.serializer()),
    )

    /** O que o iPhone controla e precisa chegar rapido (inclusive o "parar o toque", no tank_config). */
    fun syncRapido(): List<SyncTable<*>> = syncTables().filter { it.name == "alarms" || it.name == "timers" || it.name == "tank_config" }

    companion object {
        fun build(context: Context): AppDb =
            Room.databaseBuilder(context, AppDb::class.java, "luluco.db").addMigrations(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5, MIGRATION_5_6, MIGRATION_6_7, MIGRATION_7_8, MIGRATION_8_9, MIGRATION_9_10).build()

        /** v2: water_tests.baixaConfianca. */
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE water_tests ADD COLUMN baixaConfianca INTEGER NOT NULL DEFAULT 0")
            }
        }

        /** v4: forma de pagamento e parcelas. */
        val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE finance_entries ADD COLUMN `forma` TEXT NOT NULL DEFAULT 'pix'")
                db.execSQL("ALTER TABLE finance_entries ADD COLUMN `parcela` INTEGER")
                db.execSQL("ALTER TABLE finance_entries ADD COLUMN `parcelas` INTEGER")
                db.execSQL("ALTER TABLE finance_entries ADD COLUMN `grupo` TEXT")
            }
        }

        /** v5: parcela do cartao marcada como paga e alarmes do tablet (locais, nao sincronizam). */
        val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE finance_entries ADD COLUMN `pago` INTEGER NOT NULL DEFAULT 0")
                db.execSQL("CREATE TABLE IF NOT EXISTS `alarms` (`id` TEXT NOT NULL, `titulo` TEXT NOT NULL, `hora` INTEGER NOT NULL, `minuto` INTEGER NOT NULL, `recorrencia` TEXT NOT NULL, `diasSemana` TEXT, `alto` INTEGER NOT NULL, `ativo` INTEGER NOT NULL, `diaUnico` INTEGER, PRIMARY KEY(`id`))")
            }
        }

        /** v6: rotina sem horario. */
        /** v8: alarmes passam a sincronizar (iPhone) e timers saem das preferencias para o banco. */
    /** v9: referencia do sal no aquario (ja com a amostra de 03/12) e valor pago no habitante. */
    val MIGRATION_8_9 = object : Migration(8, 9) { override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE tank_config ADD COLUMN `salRefKh` REAL")
        db.execSQL("ALTER TABLE tank_config ADD COLUMN `salRefCa` REAL")
        db.execSQL("ALTER TABLE tank_config ADD COLUMN `salRefMg` REAL")
        db.execSQL("ALTER TABLE tank_config ADD COLUMN `salRefEm` TEXT")
        // mesmos valores que a migration do servidor grava: se o tablet enviar o aquario antes de
        // puxar, nao apaga a referencia la
        db.execSQL("UPDATE tank_config SET salRefKh = 7.6, salRefCa = 365, salRefMg = 1260, salRefEm = '2026-12-03'")
        db.execSQL("ALTER TABLE livestock ADD COLUMN `valorPago` REAL")
    } }
    /** v10: rotina junto com a TPA. */
    val MIGRATION_9_10 = object : Migration(9, 10) { override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE routines ADD COLUMN `juntoDaTpa` INTEGER NOT NULL DEFAULT 0")
        // as duas que ja sao assim no servidor (carvao e midias): se o tablet enviar uma delas antes de
        // puxar, nao desliga a regra la
        db.execSQL("UPDATE routines SET juntoDaTpa = 1 WHERE id IN ('898798ab-58c0-4e3e-aab3-095c4bf7b691', '76626f31-1808-42d7-8f31-8e0bcae54abc')")
    } }
    val MIGRATION_7_8 = object : Migration(7, 8) { override fun migrate(db: SupportSQLiteDatabase) {
        // alarmes que ja existiam vao para o servidor no primeiro envio (pending = 1)
        db.execSQL("ALTER TABLE alarms ADD COLUMN `createdAt` INTEGER NOT NULL DEFAULT 0")
        db.execSQL("ALTER TABLE alarms ADD COLUMN `updatedAt` INTEGER NOT NULL DEFAULT 0")
        db.execSQL("ALTER TABLE alarms ADD COLUMN `deletedAt` INTEGER")
        db.execSQL("ALTER TABLE alarms ADD COLUMN `pending` INTEGER NOT NULL DEFAULT 1")
        val agora = System.currentTimeMillis()
        db.execSQL("UPDATE alarms SET createdAt = $agora, updatedAt = $agora")
        db.execSQL("ALTER TABLE tank_config ADD COLUMN `pararToqueEm` INTEGER")
        db.execSQL("CREATE TABLE IF NOT EXISTS `timers` (`label` TEXT NOT NULL, `terminaEm` INTEGER NOT NULL, `iphone` INTEGER NOT NULL, `encerradoEm` INTEGER, `id` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, `deletedAt` INTEGER, `pending` INTEGER NOT NULL, PRIMARY KEY(`id`))")
    } }
    val MIGRATION_6_7 = object : Migration(6, 7) { override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE alarms ADD COLUMN `avisarIphone` INTEGER NOT NULL DEFAULT 0") } }
    val MIGRATION_5_6 = object : Migration(5, 6) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE routines ADD COLUMN `comHorario` INTEGER NOT NULL DEFAULT 1")
            }
        }

        /** v3: financas e lista de compras. */
        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `finance_entries` (`lancadoEm` INTEGER NOT NULL, `tipo` TEXT NOT NULL, `categoria` TEXT NOT NULL, `descricao` TEXT NOT NULL, `valor` REAL NOT NULL, `aquario` TEXT NOT NULL, `shoppingItemId` TEXT, `observacao` TEXT, `id` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, `deletedAt` INTEGER, `pending` INTEGER NOT NULL, PRIMARY KEY(`id`))")
                db.execSQL("CREATE TABLE IF NOT EXISTS `shopping_items` (`nome` TEXT NOT NULL, `categoria` TEXT NOT NULL, `valorMedio` REAL, `prioridade` TEXT NOT NULL, `aquario` TEXT NOT NULL, `observacao` TEXT, `compradoEm` INTEGER, `valorPago` REAL, `id` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, `deletedAt` INTEGER, `pending` INTEGER NOT NULL, PRIMARY KEY(`id`))")
            }
        }
    }
}

class SyncTable<T : Syncable>(val name: String, val dao: SyncDao<T>, val serializer: KSerializer<T>)
