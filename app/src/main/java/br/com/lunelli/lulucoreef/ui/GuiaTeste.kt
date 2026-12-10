package br.com.lunelli.lulucoreef.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.lunelli.lulucoreef.domain.KitDeTeste
import br.com.lunelli.lulucoreef.domain.Params
import br.com.lunelli.lulucoreef.domain.TestKits

/**
 * Guia do kit no formulario de teste: a leitura da seringa vira o valor (com o "recarreguei" da
 * bula para acima da escala) e "Usar" joga o valor na roleta. Passo a passo, cores e a tabela
 * inteira ficam recolhidos em "Como fazer". Para o Mg, mostra quantas gotas de A-Mg pelo calcio.
 */
@Composable
fun GuiaDoKit(kit: KitDeTeste, calcio: Double?, onUsar: (Double) -> Unit) {
    var leitura by remember(kit.param) { mutableStateOf("") }
    var recarregou by remember(kit.param) { mutableStateOf(false) }
    var aberto by remember(kit.param) { mutableStateOf(false) }
    var tabela by remember(kit.param) { mutableStateOf(false) }
    val un = Params.unit(kit.param)
    Panel(Modifier.fillMaxWidth().testTag("guia_${kit.param}"), padding = 14.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(kit.nome, fontWeight = FontWeight.SemiBold)
                Muted(if (kit.porCor) "Amostra de ${kit.amostraMl.toInt()} mL em cada vidro · leitura pela cartela" else "Amostra de ${kit.amostraMl.toInt()} mL · fim: ${kit.cores.last().rotulo.substringBefore(" (")}")
            }
            Cores(kit)
        }
        if (kit.param == "mg") {
            Spacer(Modifier.height(6.dp))
            Text(
                if (calcio != null) "Cálcio ${Params.format("ca", calcio)}: ${TestKits.gotasAMg(calcio)} gotas de A-Mg"
                else "Meça o cálcio antes: as gotas de A-Mg dependem dele",
                color = Luluco.PoolText, fontWeight = FontWeight.Medium,
            )
        }
        Spacer(Modifier.height(8.dp))
        if (kit.porCor) EntreCores(kit, un, onUsar)
        else {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                NumInput("Leitura da seringa", leitura, Modifier.width(190.dp).testTag("leitura_${kit.param}"), suffix = "mL") { leitura = it }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { recarregou = !recarregou }) {
                    Checkbox(recarregou, { recarregou = it })
                    Text("Recarreguei a seringa (+${Params.format(kit.param, kit.maximo)})", fontSize = 14.sp)
                }
            }
            val r = leitura.replace(',', '.').trim().toDoubleOrNull()
            val v = r?.let { kit.valor(it, recarregou) }
            // A leitura ja vale: o valor vai sozinho para a roleta e o Salvar grava. Antes era
            // preciso tocar em "Usar", e quem digitava a leitura e salvava nao gravava nada.
            LaunchedEffect(v) { v?.let(onUsar) }
            if (r != null) {
                if (v == null) Muted("A seringa vai de 1,00 a 0,00 mL.")
                else Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text("${Params.format(kit.param, v)} $un", fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 28.sp, color = Luluco.PoolText)
                    Column(Modifier.weight(1f)) {
                        Text("já está na roleta: é só salvar", color = Luluco.Ok, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        kit.vizinhas(r)?.let { (a, b) ->
                            val s = if (recarregou) kit.maximo else 0.0
                            Muted("pode variar entre ${Params.format(kit.param, minOf(a, b) + s)} e ${Params.format(kit.param, maxOf(a, b) + s)}")
                        }
                    }
                }
            }
        }
        TextButton(onClick = { aberto = !aberto }) { Text(if (aberto) "Esconder o passo a passo" else if (kit.porCor) "Como fazer o teste (passo a passo e dicas de leitura)" else "Como fazer o teste (passo a passo, cores e tabela)") }
        if (aberto) {
            kit.passos.forEachIndexed { i, p ->
                Row(Modifier.padding(vertical = 3.dp)) {
                    Text("${i + 1}.", Modifier.width(26.dp), color = Luluco.PoolText, fontWeight = FontWeight.SemiBold)
                    Text(p, Modifier.weight(1f))
                }
            }
            if (kit.param == "mg") {
                Spacer(Modifier.height(6.dp))
                Eyebrow("Gotas de A-Mg pelo cálcio (mg/L)")
                TestKits.GOTAS_AMG.forEach { (faixa, g) -> Muted("$faixa: $g gota${if (g > 1) "s" else ""}") }
            }
            if (kit.dicas.isNotEmpty()) {
                Spacer(Modifier.height(6.dp))
                Eyebrow("Como ler a cor")
                kit.dicas.forEach { Muted("· $it") }
            }
            Spacer(Modifier.height(6.dp))
            Eyebrow(if (kit.porCor) "Acima da cartela" else "Acima da tabela")
            Muted(kit.acimaDoMaximo)
            Muted(kit.tolerancia)
            if (!kit.porCor) {
                TextButton(onClick = { tabela = !tabela }) { Text(if (tabela) "Esconder a tabela" else "Ver a tabela da caixa") }
                if (tabela) TabelaDoKit(kit)
            }
        }
    }
}

@Composable
private fun Cores(kit: KitDeTeste) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        kit.cores.forEachIndexed { i, c ->
            if (i > 0) Text(" › ", color = Luluco.TextFaint)
            Box(Modifier.size(if (i == kit.cores.lastIndex) 26.dp else 20.dp).clip(CircleShape).background(Color(c.argb)))
        }
    }
}

/** A tabela da caixa em colunas: leitura da seringa e valor. */
@Composable
private fun TabelaDoKit(kit: KitDeTeste) {
    val linhas = kit.tabela.sortedByDescending { it.first }
    val colunas = 4
    val porColuna = (linhas.size + colunas - 1) / colunas
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        linhas.chunked(porColuna).forEach { col ->
            Column(Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).background(Color.White.copy(alpha = 0.04f)).padding(6.dp)) {
                col.forEach { (r, v) ->
                    Row {
                        Text(String.format(java.util.Locale("pt", "BR"), "%.2f", r), Modifier.weight(1f), color = Luluco.TextSoft, fontSize = 13.sp)
                        Text(Params.format(kit.param, v), fontSize = 13.sp, fontWeight = FontWeight.Medium)
                    }
                }
            }
        }
    }
}

/**
 * Kit de comparar cor: quando a cor cai entre duas da cartela, ele informa os dois valores e para
 * que lado puxa, e o app faz a conta (em vez de chutar). O resultado vai sozinho para a roleta.
 */
@Composable
private fun EntreCores(kit: KitDeTeste, un: String, onUsar: (Double) -> Unit) {
    var baixo by remember(kit.param) { mutableStateOf("") }
    var cima by remember(kit.param) { mutableStateOf("") }
    var pos by remember(kit.param) { mutableStateOf("0.5") }
    Text("Ficou entre duas cores da cartela?", fontWeight = FontWeight.Medium)
    Spacer(Modifier.height(6.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        NumInput("Cor de baixo", baixo, Modifier.weight(1f).testTag("cor_baixo_${kit.param}"), suffix = un) { baixo = it }
        NumInput("Cor de cima", cima, Modifier.weight(1f).testTag("cor_cima_${kit.param}"), suffix = un) { cima = it }
    }
    ChipRow(listOf("0.25" to "Mais perto da de baixo", "0.5" to "No meio", "0.75" to "Mais perto da de cima"), pos) { pos = it }
    val a = baixo.replace(',', '.').trim().toDoubleOrNull()
    val b = cima.replace(',', '.').trim().toDoubleOrNull()
    val v = if (a != null && b != null && b > a && a >= 0) TestKits.entreCores(a, b, pos.toDouble()) else null
    LaunchedEffect(v) { v?.let(onUsar) }
    if (v != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("${Params.format(kit.param, v)} $un", fontFamily = Display, fontWeight = FontWeight.SemiBold, fontSize = 28.sp, color = Luluco.PoolText)
        Text("já está na roleta: é só salvar", color = Luluco.Ok, fontSize = 14.sp, fontWeight = FontWeight.Medium)
    } else if (a != null && b != null) Muted("A cor de cima tem que ser maior que a de baixo.")
    else Muted("Se a cor bateu certinho com uma da cartela, é só girar a roleta até o valor.")
}
