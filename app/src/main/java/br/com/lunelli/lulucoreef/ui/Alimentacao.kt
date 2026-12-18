package br.com.lunelli.lulucoreef.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.draw.clip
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

    // v1.0.1: bloco compacto. Roleta a esquerda; a direita o Alimentei e, embaixo dele, a
    // quantidade. Antes eram tres faixas empilhadas e o bloco tomava meia coluna.
    Panel(Modifier.fillMaxWidth().testTag("alimentacao"), padding = 14.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconeRedondo(Icons.Outlined.Favorite, Luluco.AreaAnimal)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text("Alimentação", fontWeight = FontWeight.SemiBold, color = Luluco.Cream, fontSize = 16.sp)
                val resumo = if (hoje.isEmpty()) "Ainda não alimentou hoje."
                else "Hoje: " + hoje.joinToString(" · ") { e -> fmtTime(e.ocorridoEm) + " " + (ALIM_RE.find(e.texto)?.let { m -> m.groupValues[1] + if (m.groupValues[2].isNotEmpty()) " (${m.groupValues[2]})" else "" } ?: e.texto) }
                // ja alimentou: verde, para bater o olho e saber
                Text(resumo, color = if (hoje.isEmpty()) Luluco.TextSoft else lift(Luluco.Ok), fontSize = 13.sp, fontWeight = if (hoje.isEmpty()) FontWeight.Normal else FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            // errou o toque: desfaz a ultima, se foi agora ha pouco
            val ultima = hoje.lastOrNull()
            if (ultima != null && now - ultima.ocorridoEm < 10 * 60_000L) TextButton(onClick = { vm.delete(ultima) }) { Text("Desfazer", color = Luluco.PoolText) }
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            WheelPicker(RACOES, idx, { idx = it }, Modifier.weight(1.1f).testTag("roleta_racao"), itemH = 34.dp, fonte = 18f)
            Column(Modifier.weight(1f).height(102.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // tingido de verde com contorno, no estilo dos outros botoes (o verde chapado parecia outro app)
                val shape = RoundedCornerShape(14.dp)
                val source = remember { MutableInteractionSource() }
                Button(
                    onClick = {
                        vm.save(Event(ocorridoEm = System.currentTimeMillis(), texto = textoAlimentacao(RACOES[idx], qtd), tipo = "alimentacao"))
                        qtd = "padrao"
                    },
                    modifier = Modifier.fillMaxWidth().weight(1f).pressSpring(source).border(1.5.dp, Luluco.Ok.copy(alpha = 0.55f), shape).testTag("alimentei"),
                    shape = shape, interactionSource = source, contentPadding = PaddingValues(horizontal = 8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = tint(Luluco.Ok, 0.16f), contentColor = lift(Luluco.Ok)),
                ) {
                    Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(22.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Alimentei", fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                }
                // quantidade: segmentado fino, so muda quando foge do padrao
                val seg = RoundedCornerShape(12.dp)
                Row(Modifier.fillMaxWidth().height(36.dp).clip(seg).background(Luluco.Solid).border(1.dp, Luluco.CardBorder, seg).padding(3.dp)) {
                    QTDS.forEach { (k, rotulo) ->
                        val sel = qtd == k
                        Box(
                            Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(9.dp)).background(if (sel) Luluco.Cream else androidx.compose.ui.graphics.Color.Transparent)
                                .clickable { qtd = k },
                            contentAlignment = Alignment.Center,
                        ) { Text(rotulo, fontSize = 13.sp, maxLines = 1, softWrap = false, fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Normal, color = if (sel) Luluco.Navy else Luluco.TextSoft) }
                    }
                }
            }
        }
    }
}
