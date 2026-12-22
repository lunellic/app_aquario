package br.com.lunelli.lulucoreef.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay

/** O que acabou de ser marcado no Painel e como voltar atras. Um por vez: o novo toma o lugar do anterior. */
class Aviso(val texto: String, val desfazer: () -> Unit)

/**
 * Certo que se desenha: o circulo fecha e o traco corre. Dura 0,7 s num quadradinho de poucos pixels e
 * roda uma vez so, entao fica ligado mesmo com "Animacoes da interface" desligada: aqui ele responde
 * "gravou", que e o que se quer saber com a mao molhada. `animar` falso mostra o desenho pronto.
 */
@Composable
fun CertoDesenhado(size: Dp, color: Color, modifier: Modifier = Modifier, animar: Boolean = true) {
    val p = remember { Animatable(if (animar) 0f else 1f) }
    LaunchedEffect(Unit) { if (animar) p.animateTo(1f, tween(700, easing = LinearEasing)) }
    Canvas(modifier.size(size)) {
        val w = this.size.minDimension
        val traco = w * 0.095f
        val volta = (p.value / 0.62f).coerceIn(0f, 1f)
        val arco = 1f - (1f - volta) * (1f - volta)
        drawArc(
            color, startAngle = -90f, sweepAngle = 360f * arco, useCenter = false,
            topLeft = Offset(traco, traco), size = Size(w - 2 * traco, w - 2 * traco),
            style = Stroke(width = traco, cap = StrokeCap.Round),
        )
        // o traco comeca com o circulo quase fechado: desce curto e sobe longo, como se escreve
        val c = ((p.value - 0.52f) / 0.48f).coerceIn(0f, 1f)
        if (c > 0f) {
            val a = Offset(w * 0.31f, w * 0.52f)
            val b = Offset(w * 0.445f, w * 0.65f)
            val d = Offset(w * 0.69f, w * 0.375f)
            val corte = 0.34f
            val t1 = (c / corte).coerceAtMost(1f)
            drawLine(color, a, Offset(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1), strokeWidth = traco, cap = StrokeCap.Round)
            if (c > corte) {
                val t2 = (c - corte) / (1f - corte)
                drawLine(color, b, Offset(b.x + (d.x - b.x) * t2, b.y + (d.y - b.y) * t2), strokeWidth = traco, cap = StrokeCap.Round)
            }
        }
    }
}

/**
 * Aviso com Desfazer, numa faixa propria embaixo da tela, por 8 segundos. Botao do tamanho dos outros do Painel, porque
 * aqui se toca com a mao molhada e o toque errado e justamente o caso. Sem pilha, sem gesto e sem
 * desfoque: no Fire de 2017 tudo isso custaria quadros.
 */
@Composable
fun AvisoComDesfazer(vm: MainViewModel, modifier: Modifier = Modifier) {
    val aviso by vm.aviso.collectAsStateWithLifecycle()
    // guarda o ultimo para o texto nao sumir antes de o aviso terminar de sair
    var ultimo by remember { mutableStateOf<Aviso?>(null) }
    LaunchedEffect(aviso) {
        val a = aviso ?: return@LaunchedEffect
        ultimo = a
        delay(8_000)
        vm.fechaAviso(a)
    }
    AnimatedVisibility(
        aviso != null, modifier,
        enter = fadeIn(tween(160)) + slideInVertically(tween(220)) { it / 2 },
        exit = fadeOut(tween(160)) + slideOutVertically(tween(180)) { it / 2 },
    ) {
        val a = aviso ?: ultimo
        if (a != null) {
            val forma = RoundedCornerShape(18.dp)
            Row(
                // sombra para destacar do que esta embaixo, agora que o aviso fica por cima da tela
                Modifier.widthIn(min = 360.dp, max = 620.dp).heightIn(min = 68.dp).shadow(14.dp, forma).clip(forma).background(Luluco.SolidHigh)
                    .border(1.dp, Luluco.Pool.copy(alpha = 0.45f), forma).padding(start = 18.dp, end = 8.dp, top = 8.dp, bottom = 8.dp)
                    .testTag("aviso").semantics { liveRegion = LiveRegionMode.Polite },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(a.texto, Modifier.weight(1f, fill = false).widthIn(min = 180.dp), fontSize = 16.sp, fontWeight = FontWeight.Medium, color = Luluco.Cream, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Spacer(Modifier.width(16.dp))
                BigButton("Desfazer", Modifier.widthIn(min = 132.dp)) { if (vm.fechaAviso(a)) a.desfazer() }
            }
        }
    }
}
