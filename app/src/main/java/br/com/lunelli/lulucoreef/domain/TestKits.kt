package br.com.lunelli.lulucoreef.domain

/**
 * Kits Aquaforest TestPro de KH, Ca e Mg, transcritos das bulas e das tabelas que vem na caixa
 * (fotos do Lucas, 02/12/2026), para ele nao depender dos papeis. Mesmos dados no PWA (testkits.js).
 *
 * A leitura e o volume que sobrou na seringa de 1 mL no fim da titulacao. A tabela e a da caixa,
 * linha a linha; leitura entre duas linhas e interpolada. Acima do fim da escala a bula manda
 * recarregar a seringa e somar o maximo ao valor da segunda leitura.
 */
data class CorDoTeste(val rotulo: String, val argb: Long)

data class KitDeTeste(
    val param: String,
    val nome: String,
    val amostraMl: Double,
    val passos: List<String>,
    /** Cores na ordem em que aparecem; a ultima e o fim da titulacao. */
    val cores: List<CorDoTeste>,
    /** Leitura da seringa (mL) -> valor, da leitura 1,00 (zero) ate 0,00 (maximo). */
    val tabela: List<Pair<Double, Double>>,
    val maximo: Double,
    val acimaDoMaximo: String,
    val tolerancia: String = "Repetindo o teste, o resultado pode variar uma linha da tabela para cima ou para baixo.",
    /** Dicas de leitura (kits de comparar cor). */
    val dicas: List<String> = emptyList(),
) {
    /** Kit de comparar cor com cartela (NYOS): nao tem seringa nem tabela; o valor sai da cartela. */
    val porCor get() = tabela.isEmpty()

    /** Valor da leitura; com `recarregou`, a seringa foi recarregada e a leitura e da segunda carga. */
    fun valor(leitura: Double, recarregou: Boolean = false): Double? {
        if (leitura < 0 || leitura > 1.0) return null
        val t = tabela.sortedByDescending { it.first }
        val v = t.firstOrNull { kotlin.math.abs(it.first - leitura) < 1e-6 }?.second ?: run {
            val i = t.indexOfFirst { it.first < leitura }
            if (i <= 0) return null
            val (r1, v1) = t[i - 1]; val (r2, v2) = t[i]
            v1 + (v2 - v1) * (r1 - leitura) / (r1 - r2)
        }
        return v + if (recarregou) maximo else 0.0
    }

    /** As linhas vizinhas da tabela (a tolerancia da bula), para mostrar a faixa provavel. */
    fun vizinhas(leitura: Double): Pair<Double, Double>? {
        val t = tabela.sortedByDescending { it.first }
        val i = t.indexOfFirst { it.first <= leitura + 1e-6 }
        if (i < 0) return null
        return t[(i + 1).coerceAtMost(t.size - 1)].second to t[(i - 1).coerceAtLeast(0)].second
    }
}

object TestKits {
    /** Gotas de A-Mg conforme o calcio (a bula pede medir o Ca antes do Mg). */
    fun gotasAMg(calcio: Double): Int = when {
        calcio >= 535 -> 7
        calcio >= 465 -> 6
        calcio >= 375 -> 5
        calcio >= 295 -> 4
        calcio >= 215 -> 3
        calcio >= 125 -> 2
        else -> 1
    }

    val GOTAS_AMG = listOf("540 ou mais" to 7, "470 a 530" to 6, "380 a 460" to 5, "300 a 370" to 4, "220 a 290" to 3, "130 a 210" to 2, "120 ou menos" to 1)

    private fun linhas(vararg p: Pair<Double, Double>) = p.toList()

    val KH = KitDeTeste(
        param = "kh", nome = "KH · Aquaforest TestPro", amostraMl = 3.0,
        passos = listOf(
            "Com a seringa de 3 mL, coloque 3 mL da água do aquário no frasco. Sem bolhas de ar.",
            "Agite o reagente A-KH e pingue 3 gotas direto na água, sem encostar na parede do frasco. Misture uns 5 s.",
            "Ponha a ponta na seringa de 1 mL, enxágue no B-KH (puxa e solta) e puxe até a base do pistão preto marcar 1,0 mL. Sem bolhas; o ar embaixo do pistão não atrapalha.",
            "Pingue o B-KH gota a gota, misturando a cada gota. A cor passa de verde para cinza e violeta e termina em rosa forte: pare no rosa.",
            "Vire a seringa com a ponta para cima e leia o valor no topo do pistão preto.",
        ),
        cores = listOf(CorDoTeste("verde (início)", 0xFF3E9C8C), CorDoTeste("cinza / violeta", 0xFF7D7A9C), CorDoTeste("rosa forte (fim)", 0xFFE0457B)),
        tabela = linhas(1.00 to 0.0, 0.98 to 0.3, 0.96 to 0.6, 0.94 to 0.8, 0.92 to 1.1, 0.90 to 1.4, 0.88 to 1.7, 0.86 to 2.0,
            0.84 to 2.2, 0.82 to 2.5, 0.80 to 2.8, 0.78 to 3.1, 0.76 to 3.4, 0.74 to 3.6, 0.72 to 3.9, 0.70 to 4.2, 0.68 to 4.5,
            0.66 to 4.8, 0.64 to 5.0, 0.62 to 5.3, 0.60 to 5.6, 0.58 to 5.9, 0.56 to 6.2, 0.54 to 6.4, 0.52 to 6.7, 0.50 to 7.0,
            0.48 to 7.3, 0.46 to 7.6, 0.44 to 7.8, 0.42 to 8.0, 0.40 to 8.4, 0.38 to 8.7, 0.36 to 9.0, 0.34 to 9.3, 0.32 to 9.5,
            0.30 to 9.8, 0.28 to 10.1, 0.26 to 10.4, 0.24 to 10.7, 0.22 to 10.9, 0.20 to 11.2, 0.18 to 11.5, 0.16 to 11.8,
            0.14 to 12.1, 0.12 to 12.3, 0.10 to 12.6, 0.08 to 12.9, 0.06 to 13.2, 0.04 to 13.5, 0.02 to 13.7, 0.00 to 14.0),
        maximo = 14.0,
        acimaDoMaximo = "Se o 1 mL de B-KH acabar e a água não ficar rosa (KH acima de 14 dKH), recarregue a seringa como no passo 3 e continue. O KH é 14 somado ao valor da segunda leitura. Ex.: 14 + 2,0 (seringa em 0,86 mL) = 16,0 dKH.",
    )

    val CA = KitDeTeste(
        param = "ca", nome = "Cálcio · Aquaforest TestPro", amostraMl = 2.0,
        passos = listOf(
            "Com a seringa de 3 mL, coloque 2 mL da água do aquário no frasco. Sem bolhas de ar.",
            "Adicione 1 colher medida do reagente A-Ca. Não misture.",
            "Com a seringa de 1 mL, pegue 0,4 mL do B-Ca e adicione. Misture até o pó dissolver (uns 10 s): a água fica rosa.",
            "Ponha a ponta na outra seringa de 1 mL, enxágue no C-Ca (enche e esvazia dentro do frasco) e puxe 1,0 mL. Ar embaixo do êmbolo não atrapalha.",
            "Pingue o C-Ca gota a gota, agitando a cada gota. A cor vai de rosa para roxo e de roxo para azul.",
            "Quando ficar roxo, espere uns 10 s e misture. Se não mudar, mais uma gota. Azul é o fim.",
            "Vire a seringa de cabeça para baixo e leia a escala no topo do êmbolo.",
        ),
        cores = listOf(CorDoTeste("rosa (início)", 0xFFE0709E), CorDoTeste("roxo", 0xFF7B4FA0), CorDoTeste("azul (fim)", 0xFF3D6FC4)),
        // a tabela da caixa e exatamente 500 x (1 - leitura): de 0,02 em 0,02 ate 0,24 e de 0,01 em 0,01 na faixa boa
        tabela = (0..100 step 2).map { (100 - it) / 100.0 }.plus((9..23).map { it / 100.0 }).distinct()
            .map { r -> r to Math.round(500 * (1 - r)).toDouble() },
        maximo = 500.0,
        acimaDoMaximo = "Se o C-Ca da seringa não bastar e a água não ficar azul (cálcio acima de 500 mg/L), recarregue o C-Ca como no passo 4 e continue. O cálcio é 500 somado ao valor da segunda leitura. Ex.: 500 + 30 (seringa em 0,94 mL) = 530 mg/L.",
    )

    val MG = KitDeTeste(
        param = "mg", nome = "Magnésio · Aquaforest TestPro", amostraMl = 2.0,
        passos = listOf(
            "Com a seringa de 3 mL, coloque 2 mL da água do aquário no frasco. Sem bolhas de ar.",
            "Pingue o A-Mg conforme o cálcio (meça o cálcio antes): veja a tabela de gotas abaixo. Frasco de cabeça para baixo, gotas direto na água, sem misturar. Gota com ar não vale: descarte e refaça.",
            "Adicione 3 gotas do B-Mg e misture uns 5 s.",
            "Adicione 1 colher do C-Mg e misture até dissolver (uns 10 s): a água fica rosa escuro.",
            "Ponha a ponta na seringa de 1 mL, enxágue no D-Mg e puxe até a base do pistão preto marcar 1,0 mL. Sem bolhas.",
            "Pingue o D-Mg gota a gota, misturando a cada gota. A cor vai de rosa escuro para violeta e azul. Pare no azul.",
            "Vire a seringa com a ponta para cima e leia no topo do pistão preto.",
        ),
        cores = listOf(CorDoTeste("rosa escuro (início)", 0xFFB8336A), CorDoTeste("violeta", 0xFF7A4FA8), CorDoTeste("azul (fim)", 0xFF3F7FD0)),
        tabela = (0..50).map { (100 - 2 * it) / 100.0 to (30.0 * it) }.filter { it.first >= 0.20 } + linhas(
            0.19 to 1220.0, 0.18 to 1230.0, 0.17 to 1250.0, 0.16 to 1260.0, 0.15 to 1280.0, 0.14 to 1290.0, 0.13 to 1310.0,
            0.12 to 1320.0, 0.11 to 1340.0, 0.10 to 1350.0, 0.09 to 1370.0, 0.08 to 1380.0, 0.07 to 1400.0, 0.06 to 1410.0,
            0.04 to 1440.0, 0.02 to 1470.0, 0.00 to 1500.0),
        maximo = 1500.0,
        acimaDoMaximo = "Se o D-Mg da seringa não bastar e a água não ficar azul (magnésio acima de 1500 mg/L), recarregue o D-Mg como no passo 5 e continue. O magnésio é 1500 somado ao valor da segunda leitura. Ex.: 1500 + 30 (seringa em 0,98 mL) = 1530 mg/L.",
    )

    private val DICAS_NYOS = listOf(
        "Olhe os dois vidros de cima, com o comparador sobre a cartela, e deslize até as duas cores ficarem iguais.",
        "Leia em luz branca ou do dia, nunca sob a luz azul do aquário, e sempre com a mesma luz: o que importa é comparar uma semana com a outra.",
        "Leia no tempo certo. A cor continua mudando depois, e ler atrasado dá valor errado.",
        "Ficou entre duas cores? A bula manda estimar. O jeito mais usado é ficar com o meio entre os dois valores; se estiver bem mais perto de uma das cores, puxe para ela.",
        "A cartela não dá mais precisão que isso: 7 ou 8 é a mesma leitura. Não vale a pena cravar casa decimal.",
    )

    /** NYOS Reefer Nitrato: bula do fabricante. Faixa de 1 a 160 mg/L. A cartela precisa estar a mao. */
    val NO3 = KitDeTeste(
        param = "no3", nome = "Nitrato · NYOS Reefer", amostraMl = 5.0,
        passos = listOf(
            "Enxágue os dois vidros algumas vezes com água do aquário.",
            "Com a seringa, coloque 5 mL de água do aquário em cada vidro.",
            "Em um dos vidros, pingue 5 gotas do NO3-1. Feche e agite.",
            "No mesmo vidro, coloque 1 colher medida do NO3-2. Feche e agite forte por 1 minuto, na hora.",
            "Espere 5 minutos e tire as tampas.",
            "Ponha os dois vidros no comparador (o de água pura fica sobre a cor da cartela) e deslize sobre a cartela até as cores baterem, olhando de cima. Leia o valor em mg/L.",
        ),
        cores = listOf(CorDoTeste("amarelo claro (baixo)", 0xFFF3E08AL), CorDoTeste("laranja", 0xFFF0A24AL), CorDoTeste("vermelho (alto)", 0xFFD9483BL)),
        tabela = emptyList(), maximo = 160.0,
        acimaDoMaximo = "Mais escuro que a última cor (acima de 160 mg/L): misture metade água do aquário e metade água de osmose, refaça o teste e multiplique o resultado por 2.",
        tolerancia = "Meta em aquário marinho, pela bula: abaixo de 20 mg/L.",
        dicas = DICAS_NYOS,
    )

    /** NYOS Reefer Fosfato: bula do fabricante. Faixa de 0,025 a 1 mg/L. */
    val PO4 = KitDeTeste(
        param = "po4", nome = "Fosfato · NYOS Reefer", amostraMl = 20.0,
        passos = listOf(
            "Enxágue os dois vidros algumas vezes com água do aquário.",
            "Com a seringa, coloque 20 mL de água do aquário em cada vidro.",
            "Em um dos vidros, pingue 10 gotas do PO4-1, uma por segundo, com o frasco bem na vertical. Feche e gire de leve para misturar. Cuidado: o PO4-1 é ácido forte, não deixe encostar na pele.",
            "Abra o mesmo vidro e coloque 1 colher medida do PO4-2. Feche e agite por uns 15 segundos.",
            "Espere 10 minutos e tire as tampas.",
            "Ponha os dois vidros no comparador e deslize sobre a cartela até as cores baterem, olhando de cima. Leia o valor em mg/L.",
        ),
        cores = listOf(CorDoTeste("quase incolor (baixo)", 0xFFE4EEF6L), CorDoTeste("azul claro", 0xFF9CC3E6L), CorDoTeste("azul (alto)", 0xFF3F7FD0L)),
        tabela = emptyList(), maximo = 1.0,
        acimaDoMaximo = "Mais escuro que a última cor (acima de 1 mg/L): misture metade água do aquário e metade água de osmose, refaça o teste e multiplique o resultado por 2.",
        tolerancia = "Meta em aquário marinho, pela bula: abaixo de 0,1 mg/L. Entre 0 e 0,1 as cores são muito parecidas: ali a leitura é aproximada mesmo.",
        dicas = DICAS_NYOS,
    )

    /** Valor entre duas cores da cartela: `posicao` 0 = na cor de baixo, 0,5 = no meio, 1 = na de cima. */
    fun entreCores(baixo: Double, cima: Double, posicao: Double): Double = baixo + (cima - baixo) * posicao

    val TODOS = listOf(KH, CA, MG, NO3, PO4)
    fun de(param: String) = TODOS.firstOrNull { it.param == param }
}
