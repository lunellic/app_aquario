package br.com.lunelli.lulucoreef.ui

import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Favorite
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.lunelli.lulucoreef.data.Event
import br.com.lunelli.lulucoreef.domain.toLocalDate

/**
 * Alimentacao (v1.0, 18/12/2026). Um toque em "Alimentei", com a racao escolhida na roleta. Sem
 * contar vezes: alimentou de novo, toca de novo. Quantidade so muda quando foge do padrao.
 *
 * Vira um registro do Jornal (events, tipo "alimentacao", texto "Alimentei: <racao>" e "(mais)" ou
 * "(menos)"), que ja sincroniza com o celular e entra na leitura do assistente. Nada mudou no banco.
 * Mesmas racoes e mesmo texto do celular (pwa/novo.js).
 */
val RACOES = listOf("Vitalis flocos", "Vitalis grãos", "TDO Extra Small", "Artêmia")
private val QTDS = listOf("padrao" to "Padrão", "menos" to "Menos", "mais" to "Mais")
private val ALIM_RE = Regex("^Alimentei: (.+?)(?: \\((mais|menos)\\))?$")

fun textoAlimentacao(racao: String, qtd: String) = "Alimentei: $racao" + if (qtd != "padrao") " ($qtd)" else ""

@Composable
fun FeedingBlock(vm: MainViewModel) {
    val events by vm.events.collectAsStateWithLifecycle()
    val now by vm.now.collectAsStateWithLifecycle()
    val zone = vm.zone
    val feitas = remember(events) { events.filter { it.tipo == "alimentacao" && it.deletedAt == null }.sortedBy { it.ocorridoEm } }
    val hoje = remember(feitas, now) { feitas.filter { it.ocorridoEm.toLocalDate(zone) == now.toLocalDate(zone) } }
    // a roleta comeca na ultima racao usada
    val ultimaRacao = feitas.lastOrNull()?.let { ALIM_RE.find(it.texto)?.groupValues?.get(1) }
    var idx by remember { mutableIntStateOf(RACOES.indexOf(ultimaRacao).coerceAtLeast(0)) }
    var qtd by remember { mutableStateOf("padrao") }

    Panel(Modifier.fillMaxWidth().testTag("alimentacao")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconeRedondo(Icons.Outlined.Favorite, Luluco.AreaAnimal)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text("Alimentação", fontWeight = FontWeight.SemiBold, color = Luluco.Cream, fontSize = 17.sp)
                val resumo = if (hoje.isEmpty()) "Ainda não alimentou hoje."
                else "Hoje: " + hoje.joinToString(" · ") { e -> fmtTime(e.ocorridoEm) + " " + (ALIM_RE.find(e.texto)?.let { m -> m.groupValues[1] + if (m.groupValues[2].isNotEmpty()) " (${m.groupValues[2]})" else "" } ?: e.texto) }
                Text(resumo, color = Luluco.TextSoft, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            // errou o toque: desfaz a ultima, se foi agora ha pouco
            val ultima = hoje.lastOrNull()
            if (ultima != null && now - ultima.ocorridoEm < 10 * 60_000L) TextButton(onClick = { vm.delete(ultima) }) { Text("Desfazer", color = Luluco.PoolText) }
        }
        Spacer(Modifier.height(12.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            WheelPicker(RACOES, idx, { idx = it }, Modifier.weight(1.15f).testTag("roleta_racao"))
            // v1.0.1: tingido de verde com contorno, no estilo dos outros botoes. O verde chapado
            // com letra preta parecia outro app.
            val shape = RoundedCornerShape(16.dp)
            val source = remember { MutableInteractionSource() }
            Button(
                onClick = {
                    vm.save(Event(ocorridoEm = System.currentTimeMillis(), texto = textoAlimentacao(RACOES[idx], qtd), tipo = "alimentacao"))
                    qtd = "padrao"
                },
                modifier = Modifier.weight(1f).height(120.dp).pressSpring(source).border(1.5.dp, Luluco.Ok.copy(alpha = 0.55f), shape).testTag("alimentei"),
                shape = shape, interactionSource = source, contentPadding = PaddingValues(8.dp),
                colors = ButtonDefaults.buttonColors(containerColor = tint(Luluco.Ok, 0.16f), contentColor = lift(Luluco.Ok)),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(30.dp))
                    Spacer(Modifier.height(4.dp))
                    Text("Alimentei", fontSize = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                }
            }
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QTDS.forEach { (k, rotulo) -> Chip(rotulo, qtd == k, Modifier.weight(1f)) { qtd = k } }
        }
    }
}
