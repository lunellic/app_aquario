package br.com.lunelli.lulucoreef.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.lunelli.lulucoreef.domain.BUFFERS
import br.com.lunelli.lulucoreef.domain.Params
import br.com.lunelli.lulucoreef.domain.normalizeSalinity
import br.com.lunelli.lulucoreef.domain.numShort
import br.com.lunelli.lulucoreef.domain.parseNum
import kotlin.math.roundToInt

private fun num(s: String): Double? = s.replace(',', '.').trim().toDoubleOrNull()
private fun sal(s: String): Double? = num(s)?.let { normalizeSalinity(it) }

/** Mistura de sal: preparar agua nova e corrigir um balde ja pronto. Linear em (densidade - 1). */
@Composable
fun CalculadorasScreen(vm: MainViewModel) {
    val settings by vm.settings.collectAsStateWithLifecycle()
    var gpl by remember { mutableStateOf(numShort(settings.salGramasPorLitro.toDouble())) }
    var litros by remember { mutableStateOf("15") }
    var alvo by remember { mutableStateOf("1,025") }
    var balde by remember { mutableStateOf("15") }
    var medido by remember { mutableStateOf("") }
    var alvo2 by remember { mutableStateOf("1,025") }
    val g = num(gpl)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenHeader("Calculadoras")
        SectionTitle("Mistura de sal")
        Panel(Modifier.fillMaxWidth()) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                NumInput("Seu sal para 1,025", gpl, Modifier.weight(1f), suffix = "g/L") { v ->
                    gpl = v; num(v)?.let { n -> if (n in 20.0..50.0) vm.updateSettings { it.copy(salGramasPorLitro = n.toFloat()) } }
                }
                Spacer(Modifier.weight(1f))
            }
            Muted("Fica salvo. Para o seu sal, 35 a 39 g por litro de água de osmose.")
        }

        Panel(Modifier.fillMaxWidth()) {
            Eyebrow("Preparar água nova")
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                NumInput("Água de osmose", litros, Modifier.weight(1f), suffix = "L") { litros = it }
                NumInput("Salinidade alvo", alvo, Modifier.weight(1f)) { alvo = it }
            }
            val l = num(litros); val t = sal(alvo)
            if (g != null && l != null && t != null && t > 1.0) {
                val gramas = l * g * (t - 1) / 0.025
                Spacer(Modifier.height(10.dp))
                Result("${gramas.roundToInt()} g de sal", "${numShort(l)} L a ${numShort(g)} g/L para ${"%.3f".format(t).replace('.', ',')}")
            }
        }

        Panel(Modifier.fillMaxWidth()) {
            Eyebrow("Corrigir balde pronto")
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                NumInput("Volume no balde", balde, Modifier.weight(1f), suffix = "L") { balde = it }
                NumInput("Mediu", medido, Modifier.weight(1f)) { medido = it }
                NumInput("Quer", alvo2, Modifier.weight(1f)) { alvo2 = it }
            }
            Muted("Pode digitar só o final: 22 vira 1,022.")
            val l = num(balde); val m = sal(medido); val t = sal(alvo2)
            if (g != null && l != null && m != null && t != null && m > 1.0 && t > 1.0) {
                Spacer(Modifier.height(10.dp))
                when {
                    kotlin.math.abs(m - t) < 0.0005 -> Result("Já está no ponto", "Diferença menor que 0,0005.")
                    m < t -> Result("Adicione ${(l * g * (t - m) / 0.025).roundToInt()} g de sal", "Misture bem e meça de novo depois de uns 30 min.")
                    else -> Result("Adicione ${numShort(l * ((m - 1) / (t - 1) - 1))} L de água de osmose", "O balde vai ficar com ${numShort(l * (m - 1) / (t - 1))} L.")
                }
            }
        }

        SectionTitle("Referência do sal")
        ReferenciaDoSal(vm)

        SectionTitle("Correção de KH, Ca e Mg")
        Correcao(vm)

        SectionTitle("All-For-Reef: quanto sobe")
        AllForReef(vm)

        SectionTitle("Dip de corais")
        DipDeCorais()
        Spacer(Modifier.height(12.dp))
    }
}

/** Correcao de KH, Ca e Mg: produto, valor atual, alvo e volume real; mostra a dose total e como dividir pelos dias. */
@Composable
private fun Correcao(vm: MainViewModel) {
    val tests by vm.tests.collectAsStateWithLifecycle()
    var param by remember { mutableStateOf("mg") }
    val opts = BUFFERS.filter { it.param == param }
    var prodId by remember(param) { mutableStateOf(opts.firstOrNull { it.marca == "Aquaforest" }?.id ?: opts.first().id) }
    val prod = opts.firstOrNull { it.id == prodId } ?: opts.first()
    val ultimo = remember(tests, param) { tests.filter { it.parametro == param && !it.baixaConfianca }.maxByOrNull { it.medidoEm }?.valor }
    var atual by remember(param, ultimo) { mutableStateOf(ultimo?.let { Params.format(param, it) } ?: "") }
    var alvo by remember(param) { mutableStateOf(when (param) { "kh" -> "8"; "ca" -> "430"; else -> "1350" }) }
    var litros by remember { mutableStateOf(numShort(vm.volume)) }

    Panel(Modifier.fillMaxWidth()) {
        ChipRow(listOf("mg" to "Magnésio", "ca" to "Cálcio", "kh" to "KH"), param) { param = it }
        Spacer(Modifier.height(8.dp))
        ChipRow(opts.map { it.id to "${it.marca} · ${it.nome}" }, prodId) { prodId = it }
        Spacer(Modifier.height(8.dp))
        Muted("Rótulo: ${numShort(prod.quantidade)} ${prod.unidade} em ${numShort(prod.litros)} L sobe ${Params.format(param, prod.sobe)} ${Params.unit(param)}" +
            (prod.maxDia?.let { " · máximo ${Params.format(param, it)} ${Params.unit(param)} por dia" } ?: ""))
        prod.nota?.let { Muted(it) }
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            NumInput("Valor atual", atual, Modifier.weight(1f), suffix = Params.unit(param)) { atual = it }
            NumInput("Alvo", alvo, Modifier.weight(1f), suffix = Params.unit(param)) { alvo = it }
            NumInput("Litragem real", litros, Modifier.weight(1f), suffix = "L") { litros = it }
        }
        Muted("Use a litragem real: desconte rochas, areia e equipamentos.")
        val a = num(atual); val t = num(alvo); val v = num(litros)
        if (a != null && t != null && v != null && v > 0) {
            Spacer(Modifier.height(10.dp))
            val delta = t - a
            if (delta <= 0) Result("Já está no alvo ou acima", "Não precisa corrigir. Para baixar, só com TPA ou esperando o consumo.")
            else {
                val total = prod.doseFor(delta, v)
                val dias = prod.maxDia?.let { kotlin.math.ceil(delta / it).toInt().coerceAtLeast(1) } ?: 1
                Result("${fmtQty(total)} ${prod.unidade} no total", "Para subir ${Params.format(param, delta)} ${Params.unit(param)} em ${numShort(v)} L.")
                if (dias > 1) Muted("Divida em $dias dias: ${fmtQty(total / dias)} ${prod.unidade} por dia (sobe ~${Params.format(param, delta / dias)} ${Params.unit(param)} por dia).")
                Muted("Ordem: magnésio primeiro, depois cálcio e por último KH. Nunca misture no mesmo copo e espere 15 a 30 min entre um e outro, num ponto de boa circulação.")
            }
        }
    }
}

private fun fmtQty(x: Double): String = if (x >= 10) x.roundToInt().toString() else numShort(Math.round(x * 10) / 10.0)

@Composable
private fun Result(title: String, sub: String) {
    Text(title, fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 28.sp, letterSpacing = (-0.6).sp, color = Luluco.PoolText)
    Muted(sub)
}

/**
 * Referencia do sal: KH, calcio e magnesio de uma amostra da agua nova, medidos por ele a 1,025.
 * Fica no cadastro do aquario (sincroniza com o celular) e e editavel aqui: lote novo de sal, valores
 * novos. Em 1,026 a agua leva cerca de 4% mais de tudo (a conta e linear em densidade - 1).
 * Os numeros abaixo valem so enquanto o cadastro nao tiver os dele.
 */
private val SAL_REF_PADRAO = listOf("kh" to 7.6, "ca" to 365.0, "mg" to 1260.0)

@Composable
private fun ReferenciaDoSal(vm: MainViewModel) {
    val tank by vm.tank.collectAsStateWithLifecycle()
    var editar by remember { mutableStateOf(false) }
    val t = tank
    val ref = listOf("kh" to (t?.salRefKh ?: SAL_REF_PADRAO[0].second), "ca" to (t?.salRefCa ?: SAL_REF_PADRAO[1].second), "mg" to (t?.salRefMg ?: SAL_REF_PADRAO[2].second))
    if (editar && t != null) EditarSalRef(vm, t, ref) { editar = false }
    Panel(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(t?.salAtual?.takeIf { it.isNotBlank() } ?: "Sal em uso", Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
            if (t != null) TextButton(onClick = { editar = true }, modifier = Modifier.testTag("editar_sal_ref")) { Text("Editar") }
        }
        Muted("Amostra da água nova testada${t?.salRefEm?.let { " em " + fmtIsoDay(it) } ?: ""}, a 1,025. É o que a TPA leva para o aquário.")
        Spacer(Modifier.height(8.dp))
        listOf(1.025, 1.026).forEach { d ->
            val f = (d - 1) / 0.025
            Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                Text(String.format(java.util.Locale("pt", "BR"), "%.3f", d), Modifier.width(80.dp), fontWeight = FontWeight.Medium)
                ref.forEach { (p, v) ->
                    Text("${Params.label(p)} ${Params.format(p, v * f)}", Modifier.weight(1f))
                }
            }
        }
        Muted("Se o aquário está acima disso, a TPA puxa para baixo; abaixo, puxa para cima.")
    }
}

@Composable
private fun EditarSalRef(vm: MainViewModel, t: br.com.lunelli.lulucoreef.data.TankConfig, ref: List<Pair<String, Double>>, close: () -> Unit) {
    var kh by remember { mutableStateOf(Params.format("kh", ref[0].second)) }
    var ca by remember { mutableStateOf(Params.format("ca", ref[1].second)) }
    var mg by remember { mutableStateOf(Params.format("mg", ref[2].second)) }
    var dia by remember { mutableStateOf<String?>(java.time.LocalDate.now().toString()) }
    val v = listOf(parseNum(kh), parseNum(ca), parseNum(mg))
    val ok = v.all { it != null && it > 0 }
    AlertDialog(
        onDismissRequest = close,
        title = { Text("Referência do sal") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Muted("Resultado do teste da água nova, com o sal batido a 1,025. Não entra como teste do aquário.")
                NumInput("KH (dKH)", kh, Modifier.fillMaxWidth()) { kh = it }
                NumInput("Cálcio (ppm)", ca, Modifier.fillMaxWidth()) { ca = it }
                NumInput("Magnésio (ppm)", mg, Modifier.fillMaxWidth()) { mg = it }
                DateField("Testado em", dia) { dia = it }
            }
        },
        confirmButton = { TextButton(enabled = ok, onClick = { vm.save(t.copy(salRefKh = v[0], salRefCa = v[1], salRefMg = v[2], salRefEm = dia)); close() }) { Text("Salvar") } },
        dismissButton = { TextButton(onClick = close) { Text("Cancelar") } },
    )
}

/**
 * Tropic Marin, rotulo: 500 mL contem 2.800 dKH, 20.000 mg de calcio e 950 mg de magnesio. Por mL:
 * 5,6 dKH em 1 L (0,056 dKH em 100 L), 40 mg de Ca (0,4 ppm em 100 L) e 1,9 mg de Mg (0,019 ppm).
 * O KH aparece aos poucos: o calcio vem em sal organico e as bacterias liberam o carbonato.
 */
private const val AFR_KH_POR_ML_L = 5.6
private const val AFR_CA_MG_POR_ML = 40.0
private const val AFR_MG_MG_POR_ML = 1.9

@Composable
private fun AllForReef(vm: MainViewModel) {
    var ml by remember { mutableStateOf("1,5") }
    var dias by remember { mutableStateOf("1") }
    var litros by remember { mutableStateOf(numShort(vm.volume)) }
    Panel(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            NumInput("Dose por dia", ml, Modifier.weight(1f), suffix = "mL") { ml = it }
            NumInput("Dias", dias, Modifier.weight(1f)) { dias = it }
            NumInput("Litragem real", litros, Modifier.weight(1f), suffix = "L") { litros = it }
        }
        val m = num(ml); val d = num(dias); val v = num(litros)
        if (m != null && d != null && v != null && v > 0 && m >= 0 && d > 0) {
            val total = m * d
            Spacer(Modifier.height(10.dp))
            Result("KH +${numShort(Math.round(total * AFR_KH_POR_ML_L / v * 100) / 100.0)} dKH",
                "Ca +${numShort(Math.round(total * AFR_CA_MG_POR_ML / v * 10) / 10.0)} ppm · Mg +${numShort(Math.round(total * AFR_MG_MG_POR_ML / v * 100) / 100.0)} ppm · ${numShort(total)} mL em ${numShort(v)} L")
            Muted("Sem contar o consumo dos corais: é o máximo que a dose consegue subir. Se o KH subiu mais que isso, a causa é outra.")
            Muted("Para subir 0,1 dKH em ${numShort(v)} L: ${numShort(Math.round(0.1 * v / AFR_KH_POR_ML_L * 10) / 10.0)} mL.")
        }
        Muted("Fonte: rótulo da Tropic Marin (500 mL = 2.800 dKH, 20.000 mg Ca, 950 mg Mg). Máximo do fabricante: 25 mL por 100 L por dia.")
    }
}

/**
 * Dip de corais: volume de agua do pote e, para cada produto, a forca da dose (pelos rotulos,
 * domain/Dips.kt). Da para combinar os dois; nesse caso aparece o aviso de que nenhum fabricante
 * preve a mistura.
 */
@Composable
private fun DipDeCorais() {
    var agua by remember { mutableStateOf("450") }
    val forca = remember { androidx.compose.runtime.mutableStateMapOf("reefdip" to "1", "revive" to "0") }
    Panel(Modifier.fillMaxWidth()) {
        NumInput("Água do pote", agua, Modifier.fillMaxWidth(0.5f), suffix = "mL") { agua = it }
        val a = num(agua)
        br.com.lunelli.lulucoreef.domain.Dips.TODOS.forEach { d ->
            Spacer(Modifier.height(12.dp))
            Text(d.nome, fontWeight = FontWeight.SemiBold)
            val opcoes = listOfNotNull("0" to "Não usar", "0.5" to "Metade", "1" to "Dose normal", d.fatorAlto?.let { it.toString() to "Dose alta (caso severo)" })
            ChipRow(opcoes, forca[d.id]) { forca[d.id] = it }
            val f = forca[d.id]?.toDoubleOrNull() ?: 0.0
            if (a != null && a > 0 && f > 0) {
                val ml = br.com.lunelli.lulucoreef.domain.Dips.ml(d, a, f)
                val gotas = d.gotasPorMl?.let { " · cerca de ${Math.round(ml * it)} gotas" }.orEmpty()
                Result("${numShort(Math.round(ml * 100) / 100.0)} mL$gotas", "Tempo do rótulo: ${d.tempo}. Base: ${d.base}.")
            }
            Muted("Rótulo: ${numShort(d.mlBase)} mL para ${numShort(d.litrosBase)} L de água do aquário" + (d.fatorAlto?.let { ", até ${numShort(d.mlBase * it)} mL em caso severo" } ?: "") + ".")
        }
        if ((forca["reefdip"]?.toDoubleOrNull() ?: 0.0) > 0 && (forca["revive"]?.toDoubleOrNull() ?: 0.0) > 0) {
            Spacer(Modifier.height(10.dp))
            Muted("Os dois juntos: nenhum fabricante prevê a mistura. Faça curto (5 a 10 min), mexendo a água, e tire antes se o coral recolher muito ou soltar muco. Mais seguro: um depois do outro, em potes separados.")
        }
        Muted("Use água do próprio aquário, num pote separado. No fim, enxágue o coral em água limpa do aquário e jogue a mistura fora: nunca no aquário.")
    }
}
