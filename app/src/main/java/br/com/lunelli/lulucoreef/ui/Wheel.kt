package br.com.lunelli.lulucoreef.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.lunelli.lulucoreef.domain.Params
import kotlin.math.abs
import kotlinx.coroutines.ensureActive
import kotlin.math.roundToInt

/** Faixa e passo da roleta de cada parametro. */
fun wheelValues(p: String): List<Double> {
    val (lo, hi, step) = when (p) {
        "kh" -> Triple(0.0, 15.0, 0.05)
        "ca" -> Triple(0.0, 800.0, 5.0)
        "mg" -> Triple(0.0, 2000.0, 10.0)
        "salinidade" -> Triple(1.000, 1.035, 0.001)
        "no3" -> Triple(0.0, 50.0, 0.5)
        "po4" -> Triple(0.0, 1.0, 0.01)
        else -> Triple(0.0, 100.0, 1.0)
    }
    val n = ((hi - lo) / step).roundToInt()
    return (0..n).map { Math.round((lo + it * step) * 10000) / 10000.0 }
}

/** Roleta vertical (como a do iPhone): gira, encaixa no valor do meio. Sem teclado. */
@Composable
fun WheelPicker(items: List<String>, index: Int, onIndex: (Int) -> Unit, modifier: Modifier = Modifier, active: Boolean = true, onTouch: () -> Unit = {}, linhas: Int = 3, itemH: androidx.compose.ui.unit.Dp = 40.dp, fonte: Float = 22f) {
    // Linhas visiveis, sempre impar para haver uma do meio. Cada respiro em cima e embaixo e um
    // item do mesmo tamanho dos numeros, e nao um espaco so: assim o item do topo da lista
    // continua sendo, exatamente, o numero que esta na faixa do meio, e a conta do centro nao muda.
    val respiro = (linhas.coerceAtLeast(3) - 1) / 2
    val itemHpx = with(androidx.compose.ui.platform.LocalDensity.current) { itemH.toPx() }
    val state = rememberLazyListState(initialFirstVisibleItemIndex = index.coerceIn(0, items.lastIndex))
    val fling = rememberSnapFlingBehavior(lazyListState = state)
    val touch by rememberUpdatedState(onTouch)
    val pick by rememberUpdatedState(onIndex)

    // O valor escolhido e o que esta NA FAIXA DO MEIO, contando o quanto a lista andou dentro do
    // item. Antes era so firstVisibleItemIndex: soltando o dedo devagar (sem arremesso, entao sem
    // o encaixe automatico) a lista parava, por exemplo, 30 dos 40 px adiante, a faixa mostrava
    // 480 e o app gravava 475, o de cima. Agora passou da metade do item, conta o de baixo.
    val centro by remember {
        derivedStateOf {
            val i = state.firstVisibleItemIndex + if (state.firstVisibleItemScrollOffset > itemHpx / 2) 1 else 0
            i.coerceIn(0, items.lastIndex)
        }
    }
    LaunchedEffect(state) {
        snapshotFlow { state.isScrollInProgress }.collect { moving -> if (moving) touch() }
    }
    LaunchedEffect(state) {
        // collect, e nao collectLatest: a propria animacao de encaixe liga o "em movimento", e o
        // collectLatest cancelaria o encaixe que ele mesmo comecou, para sempre.
        snapshotFlow { state.isScrollInProgress }.collect { moving ->
            if (moving) return@collect
            val alvo = centro
            // O valor e entregue ANTES de encaixar. Antes era depois, e tocar na roleta de novo
            // durante a animacao de encaixe (girar, soltar, girar) interrompia a animacao com uma
            // excecao de cancelamento que matava este coletor: dali em diante a roleta girava na
            // tela mas nunca mais entregava valor, e o teste era salvo com o numero antigo.
            pick(alvo)
            // Encaixa de verdade no item, para o numero ficar centrado na faixa e nao a meio
            // caminho: o que se ve e o que se grava.
            try {
                if (state.firstVisibleItemIndex != alvo || state.firstVisibleItemScrollOffset != 0) state.animateScrollToItem(alvo)
            } catch (e: kotlinx.coroutines.CancellationException) {
                // encaixe interrompido por um novo toque: segue ouvindo (so sai se o efeito acabou)
                kotlinx.coroutines.currentCoroutineContext().ensureActive()
            }
        }
    }
    LaunchedEffect(index) { if (!state.isScrollInProgress && centro != index) state.scrollToItem(index.coerceIn(0, items.lastIndex)) }
    val shape = RoundedCornerShape(12.dp)
    Box(modifier.height(itemH * (respiro * 2 + 1)).clip(shape).background(Luluco.Solid)) {
        // faixa do meio
        Box(Modifier.align(Alignment.Center).fillMaxWidth().height(itemH).padding(horizontal = 6.dp).clip(RoundedCornerShape(10.dp)).background(Color.White.copy(alpha = if (active) 0.07f else 0.03f)))
        LazyColumn(state = state, flingBehavior = fling, modifier = Modifier.fillMaxSize()) {
            // um item vazio em cima e outro embaixo para o primeiro e o ultimo valor poderem ficar no meio
            items(respiro) { Spacer(Modifier.height(itemH)) }
            items(items.size) { i ->
                val dist = abs(i - centro)
                Box(Modifier.height(itemH).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Text(items[i], fontSize = if (dist == 0) fonte.sp else (fonte * 0.73f).sp, fontWeight = if (dist == 0) FontWeight.SemiBold else FontWeight.Normal,
                        color = when { dist == 0 && active -> Luluco.Cream; dist == 0 -> Luluco.TextSoft; else -> Luluco.TextFaint },
                        // nunca quebra linha: "Vitalis flocos" em duas linhas saia cortado pela faixa
                        maxLines = 1, softWrap = false, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 10.dp))
                }
            }
            items(respiro) { Spacer(Modifier.height(itemH)) }
        }
        // esmaecer em cima e embaixo
        Box(Modifier.align(Alignment.TopCenter).fillMaxWidth().height(itemH).background(Brush.verticalGradient(listOf(Luluco.Solid, Luluco.Solid.copy(alpha = 0f)))))
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(itemH).background(Brush.verticalGradient(listOf(Luluco.Solid.copy(alpha = 0f), Luluco.Solid))))
    }
}

/** Parametro com roleta. Comeca no ultimo valor medido, apagado; girar marca como medido. */
@Composable
fun ParamWheel(p: String, value: String?, start: Double?, onChange: (String?) -> Unit, modifier: Modifier = Modifier, linhas: Int = 3) {
    val vals = remember(p) { wheelValues(p) }
    val labels = remember(p) { vals.map { Params.format(p, it) } }
    val startIdx = remember(p, start) { start?.let { s -> vals.indices.minByOrNull { abs(vals[it] - s) } } ?: (vals.size / 2) }
    var idx by remember(p) { mutableIntStateOf(value?.let { v -> labels.indexOf(v).takeIf { it >= 0 } } ?: startIdx) }
    val active = value != null
    // valor vindo de fora (o "Usar" do guia do kit): a roleta vai ate ele
    LaunchedEffect(value) { value?.let { v -> labels.indexOf(v).takeIf { it >= 0 && it != idx }?.let { idx = it } } }
    Column(modifier.testTag("roleta_$p")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Eyebrow(Params.label(p) + " · " + Params.unit(p), Modifier.weight(1f), color = if (active) Luluco.PoolText else Luluco.TextSoft)
            if (active) Text("limpar", fontSize = 12.sp, color = Luluco.TextSoft, modifier = Modifier.clickable { onChange(null) }.padding(4.dp))
            else Text("gire para marcar", fontSize = 12.sp, color = Luluco.TextFaint)
        }
        Spacer(Modifier.height(6.dp))
        WheelPicker(labels, idx, { i -> idx = i; if (active) onChange(labels[i]) },
            Modifier.fillMaxWidth().then(if (active) Modifier.border(1.dp, Luluco.Pool.copy(alpha = 0.5f), RoundedCornerShape(12.dp)) else Modifier),
            active = active, onTouch = { if (!active) onChange(labels[idx]) }, linhas = linhas)
    }
}
