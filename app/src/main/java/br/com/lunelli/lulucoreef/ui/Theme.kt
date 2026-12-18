package br.com.lunelli.lulucoreef.ui

import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.lunelli.lulucoreef.R

/**
 * Tema v0.5: escuro com fundo violeta-tinta, acento actinico, cor so com funcao.
 * Os nomes antigos foram mantidos para nao mexer em todas as telas; os valores mudaram.
 *
 * Por que o acento deixou de ser verde-agua: o verde do app significa "dentro da faixa". Tendo
 * tambem um acento verde, botao, icone e brilho da interface entravam na mesma familia de quem
 * julga o parametro, e a tela inteira parecia dizer que estava tudo bem. Agora o unico verde da
 * tela e o da zona ideal.
 *
 * E por que violeta: e a cor da luz actinica sobre o aquario. O recife do Lucas e visto nessa luz
 * todo dia, e os corais fluorescem em verde, laranja e rosa justamente CONTRA ela. Entao a cor da
 * marca e a agua, e as cores que julgam sao o que aparece dentro dela.
 */
object Luluco {
    // um unico destaque: violeta actinico
    val Pool = Color(0xFF7B61FF)
    val PoolText = Color(0xFFB2A3FF)
    val Royal = Color(0xFF4C8DF6)
    // estado
    val Coral = Color(0xFFE8734A)
    val CoralText = Color(0xFFF0A267)
    val Ok = Color(0xFF34C77B)
    val Critical = Color(0xFFE5534B)
    val Neutral = Color(0xFF8A9CB8)
    // categorias (usadas com parcimonia)
    val Violet = Color(0xFF8B7CF6)
    val Blue = Color(0xFF4C8DF6)
    val Amber = Color(0xFFE5A23C)
    val Pink = Color(0xFFE06C9F)
    val Cyan = Color(0xFF38BDF8)
    // fundo e superficies: v1.0 (18/12) azul-marinho de agua funda no lugar do preto-tinta. O tablet
    // fica embaixo de um aquario azul e violeta; a tela tem que parecer continuacao dele. Os degraus
    // ficaram mais separados porque na tela do Fire de 2017 os dois cinzas de antes viravam um so.
    val DeepTop = Color(0xFF0A1C36)
    val DeepBottom = Color(0xFF050E1C)
    val Navy = Color(0xFF061224)
    val Card = Color(0xFF0E203B)
    val CardBorder = Color(0xFF223A5E)
    val Solid = Color(0xFF14294A)
    val SolidHigh = Color(0xFF1C365C)
    val Divider = Color(0xFF223A5E)
    // cor de cada area (menu e jornal)
    // ------------------------------------------------------------------ areas
    //
    // Area so identifica de que parte do app o item e. Nunca diz se esta bom ou ruim: para isso sao
    // as zonas acima.
    val AreaPainel = Color(0xFF2CC5A8) // verde-agua: era o acento antigo, agora so identifica o Painel
    val AreaTeste = Color(0xFF4C8DF6)
    val AreaTpa = Color(0xFF38BDF8)
    val AreaDose = Color(0xFFC2855A)
    val AreaJornal = Color(0xFFE06C9F)
    val AreaAnimal = Color(0xFF8FD14F)
    val AreaSaude = Color(0xFFB07BE8)
    val AreaEquip = Color(0xFF94A3B8)
    val AreaGrafico = Color(0xFF8B7CF6)
    val AreaRelatorio = Color(0xFF6E7FF3)
    val AreaCalc = Color(0xFFEAB308)
    val AreaFinancas = Color(0xFF10B981)
    val AreaAjustes = Color(0xFF8B95A3)
    // faixas de parametro: ideal, fora do ideal (ok/atencao) e critico
    // ------------------------------------------------------------------ zonas
    //
    // Nomeadas por funcao, nao por cor. O nome diz onde a cor pode aparecer, e isso sobrevive a
    // troca de tom: se um dia o verde virar outro verde, quem escreveu "dentro da faixa" continua
    // certo, quem escreveu "verde" nao.
    //
    // Este e o unico grupo que carrega julgamento: diz em que pe o numero esta. Nenhuma outra parte
    // do app usa estes tons, senao verde deixa de significar "esta bom".
    //
    // Os tons aqui sao os mesmos do PWA, para os dois nao divergirem.
    // Nenhuma cor de area pode ser igual a uma cor de zona, nem quase. Dose era o mesmo
    // ambar do "atencao", animal o mesmo verde do "na faixa" e saude o mesmo vermelho do
    // "critico": os protocolos de quarentena pareciam alarme sendo so identidade de area.
    val ZoneIdeal = Color(0xFF34C77B)
    val ZoneWarn = Color(0xFFE8A33C)
    val ZoneCrit = Color(0xFFE5534B)
    val ZoneNone = Color(0xFF7F91AD)

    /** Versoes de fundo das zonas, para a pilula tingida. */
    fun zoneBg(c: Color) = c.copy(alpha = 0.12f)

    /**
     * Forma de marca: quadrado muito arredondado com UM canto vivo, em cima a esquerda.
     * Vem do Gluco. Repetida em todo card, ela vira assinatura sem custar cor nenhuma, e num app de
     * recife lembra folha de coral. E o unico canto reto da tela inteira, entao o olho acha.
     */
    val RaioCard = 20.dp
    val RaioVivo = 5.dp
    // texto
    val Cream = Color(0xFFF1F5FA)
    val TextSoft = Color(0xFFB0BFD4)
    val TextFaint = Color(0xFF8A9CB8)
    val Abyss = Navy
    val Deep = Solid
    val DeepHigh = SolidHigh
}

/** Texto com contraste garantido sobre um preenchimento. */
fun onColor(bg: Color): Color = if (bg.luminance() > 0.22f) Luluco.Navy else Luluco.Cream

/** Fundo em tom da cor (quadradinho de icone, selo, chip). */
fun tint(c: Color, a: Float = 0.16f): Color = c.copy(alpha = a)

/** SF Pro Display (arquivos enviados pelo Lucas): so os pesos do meio para cima. Light cai no Regular. */
val Jakarta = FontFamily(
    Font(R.font.sf_regular, FontWeight.Light),
    Font(R.font.sf_regular, FontWeight.Normal),
    Font(R.font.sf_medium, FontWeight.Medium),
    Font(R.font.sf_bold, FontWeight.SemiBold),
    Font(R.font.sf_bold, FontWeight.Bold),
)
val Display = Jakarta
val Manrope = Jakarta

private val OceanColors = darkColorScheme(
    primary = Luluco.PoolText,
    onPrimary = Luluco.Navy,
    primaryContainer = Luluco.Royal,
    onPrimaryContainer = Luluco.Cream,
    secondary = Luluco.Pool,
    onSecondary = Luluco.Navy,
    secondaryContainer = Luluco.Royal,
    onSecondaryContainer = Luluco.Cream,
    tertiary = Luluco.Pool,
    onTertiary = Luluco.Navy,
    background = Luluco.Navy,
    onBackground = Luluco.Cream,
    surface = Luluco.Solid,
    onSurface = Luluco.Cream,
    surfaceVariant = Luluco.SolidHigh,
    onSurfaceVariant = Luluco.TextSoft,
    surfaceContainer = Luluco.Solid,
    surfaceContainerLow = Luluco.Solid,
    surfaceContainerHigh = Luluco.Solid,
    surfaceContainerHighest = Luluco.SolidHigh,
    outline = Color(0xFF2E4A72),
    outlineVariant = Color(0xFF223A5E),
    error = Luluco.Critical,
    onError = Luluco.Navy,
    scrim = Color(0xCC020812),
)

private fun body(size: Int, weight: FontWeight = FontWeight.Normal) = TextStyle(fontFamily = Jakarta, fontWeight = weight, fontSize = size.sp, lineHeight = (size * 1.4).sp, letterSpacing = (-0.1).sp, fontFeatureSettings = "tnum")
private fun title(size: Int) = TextStyle(fontFamily = Jakarta, fontWeight = FontWeight.SemiBold, fontSize = size.sp, lineHeight = (size * 1.2).sp, letterSpacing = (-0.4).sp, fontFeatureSettings = "tnum")

private val LulucoType = Typography(
    displayLarge = title(56), displayMedium = title(44), displaySmall = title(36),
    headlineLarge = title(32), headlineMedium = title(28), headlineSmall = title(24),
    titleLarge = title(22), titleMedium = title(18), titleSmall = title(16),
    bodyLarge = body(16), bodyMedium = body(15), bodySmall = body(13),
    labelLarge = body(15, FontWeight.SemiBold), labelMedium = body(13, FontWeight.Bold), labelSmall = body(12, FontWeight.Bold),
)

@Composable
fun LulucoTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = OceanColors, typography = LulucoType) {
        // Texto sem cor explicita sai sempre claro (creme) e em Manrope: nunca texto escuro sobre fundo escuro.
        CompositionLocalProvider(LocalContentColor provides Luluco.Cream) {
            ProvideTextStyle(LulucoType.bodyLarge, content)
        }
    }
}
